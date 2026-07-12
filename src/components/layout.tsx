import { useState, type ReactNode, type ElementType } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { useSignalR, type AdminNotification } from '../context/signal-r-context';
import { useQuery } from '@tanstack/react-query';
import {
  getAdminUnreadMessageCount,
  getAdminUpcomingCalendarCount,
  getPendingApprovalCount,
  getPendingCorporateRequestsCount,
  getPendingDocumentsCount,
  getPendingVehicleRequestsCount,
} from '../api';
import { getPrimaryAdminRole, hasAnyAdminTier, hasAdminTier } from '../utils/admin-access';
import { adminQueryKeys, adminPollingTiers } from '../utils/admin-query';
import './layout.css';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import MonetizationOnOutlinedIcon from '@mui/icons-material/MonetizationOnOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import CommuteOutlinedIcon from '@mui/icons-material/CommuteOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import SettingsSuggestOutlinedIcon from '@mui/icons-material/SettingsSuggestOutlined';
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import KeyboardDoubleArrowLeftOutlinedIcon from '@mui/icons-material/KeyboardDoubleArrowLeftOutlined';
import KeyboardDoubleArrowRightOutlinedIcon from '@mui/icons-material/KeyboardDoubleArrowRightOutlined';
import { 
  EcorideMenuIcon,
  EcorideNotificationsActiveIcon, EcorideCloseIcon
} from '@/icons-barrel';

/*
 * Admin Dashboard Layout with Left Sidebar Navigation
 * Design principles:
 * - Persistent left-hand navigation pane
 * - Rounded, layered surfaces for better hierarchy
 * - Solid fill colors for active states, flat text for secondary
 * - Notification badges for pending approvals
 * - High-contrast, utility-first, professional logistics tool
 * - Pure Red (#FF0000) as the primary functional accent
 */

type NavIcon = ElementType<{ className?: string; sx?: { fontSize?: number | string } }>;

interface NavItem {
  to: string;
  label: string;
  icon: NavIcon;
  end?: boolean;
  badge?: number;
  activeOverride?: boolean;
}

function renderNavIcon(icon: NavIcon) {
  const Icon = icon;
  return <Icon sx={{ fontSize: 16 }} className="flex-shrink-0 justify-center items-center" />;
}

export default function Layout() {
  const { user } = useAuth();
  const {
    unreadCount,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useSignalR();
  const navigate = useNavigate();
  const location = useLocation();
  const pageTransitionKey = `${location.pathname}${location.search}${location.hash}`;
  const primaryAdminRole = getPrimaryAdminRole(user);
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const isCorporateAdmin = primaryAdminRole === 'corporate_admin';
  const isFleetManager = primaryAdminRole === 'fleet_manager';
  const isAdminTier = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const showOperationalBadges = isAdminTier && !isCorporateAdmin && !isFleetManager;
  const showVehicleRequestBadge = !isCorporateAdmin;

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);

  const { data: pendingApprovalsCountData } = useQuery({
    queryKey: adminQueryKeys.shell.pendingApprovals,
    queryFn: getPendingApprovalCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges,
  });

  const { data: pendingDocumentsCountData } = useQuery({
    queryKey: adminQueryKeys.shell.pendingDocuments,
    queryFn: getPendingDocumentsCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges,
  });

  const { data: pendingCorporateCountData } = useQuery({
    queryKey: adminQueryKeys.shell.pendingCorporateRequests,
    queryFn: getPendingCorporateRequestsCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges,
  });

  const { data: pendingVehicleRequestsCountData } = useQuery({
    queryKey: adminQueryKeys.shell.pendingVehicleRequests,
    queryFn: getPendingVehicleRequestsCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showVehicleRequestBadge,
  });

  const { data: unreadMessageCountData } = useQuery({
    queryKey: adminQueryKeys.messages.unreadCount,
    queryFn: getAdminUnreadMessageCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
  });

  const { data: upcomingCalendarCountData } = useQuery({
    queryKey: adminQueryKeys.shell.upcomingCalendar,
    queryFn: getAdminUpcomingCalendarCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges,
  });

  // Derived state
  const pendingVehicleRequestCount = pendingVehicleRequestsCountData?.count ?? 0;
  const pendingApprovalCount =
    (pendingApprovalsCountData?.count ?? 0) +
    (pendingDocumentsCountData?.count ?? 0) +
    (pendingCorporateCountData?.count ?? 0) +
    pendingVehicleRequestCount;
  const unreadMessageCount = unreadMessageCountData?.count ?? 0;
  const weeklyCalendarEventCount = upcomingCalendarCountData?.count ?? 0;
  const unifiedUnreadCount = Math.max(unreadMessageCount, unreadCount);

  // Keep "View Drivers" active for /drivers and /drivers/:id etc, but NOT for /drivers/new
  const driversNavActive =
    (location.pathname === '/drivers' || location.pathname.startsWith('/drivers/')) &&
    !location.pathname.startsWith('/drivers/new');

  const ridersNavActive =
    location.pathname === '/riders' || location.pathname.startsWith('/riders/');

  // Super admin nav active for /super-admin and all its subroutess
  const superAdminNavActive =
    location.pathname === '/super-admin' ||
    location.pathname.startsWith('/super-admin/');

  // Account nav active for /account and /grant-admin (since it's account related)
  const accountNavActive =
    location.pathname === '/account' ||
    location.pathname.startsWith('/account/') ||
    location.pathname === '/grant-admin' ||
    location.pathname.startsWith('/grant-admin/');

  // Full admin nav items (super_admin and admin)
  const fullAdminNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: DashboardOutlinedIcon, end: true },
    { to: '/calendar', label: 'Schedules', icon: CalendarTodayOutlinedIcon, badge: weeklyCalendarEventCount },
    { to: '/pending-approvals', label: 'Pending Approvals', icon: HowToRegOutlinedIcon, badge: pendingApprovalCount },
    ...(isAdminTier
      ? [
          {
            to: '/finances',
            label: 'Finances',
            icon: MonetizationOnOutlinedIcon,
            end: true,
          },
          {
            to: '/finances/transactions',
            label: 'All Transactions',
            icon: ReceiptLongOutlinedIcon,
          },
          {
            to: '/criticality',
            label: 'Criticality Centre',
            icon: WarningAmberOutlinedIcon,
          },
          {
            to: '/finances/disbursements',
            label: 'Disbursements',
            icon: AccountBalanceWalletOutlinedIcon,
          },
          {
            to: '/rides-activity',
            label: 'Rides Activity',
            icon: LocalTaxiOutlinedIcon,
          },
          {
            to: '/promotions',
            label: 'Promotions',
            icon: LocalOfferOutlinedIcon,
          },
        ]
      : []),
    { to: '/drivers/new', label: 'Register Driver', icon: PersonAddAltOutlinedIcon },
    { to: '/drivers', label: 'View Drivers', icon: GroupOutlinedIcon, activeOverride: driversNavActive },
    { to: '/riders', label: 'View Riders', icon: GroupOutlinedIcon, activeOverride: ridersNavActive },
    { to: '/fleets', label: 'Fleets', icon: CommuteOutlinedIcon },
    { to: '/corporate', label: 'Corporate', icon: BusinessOutlinedIcon },
    ...(isSuperAdmin
      ? [
          {
            to: '/super-admin',
            label: 'Super Admin',
            icon: ShieldOutlinedIcon,
            activeOverride: superAdminNavActive,
          },
        ]
      : []),
    ...(isAdminTier
      ? [
          {
            to: '/system-configs',
            label: 'System Configs',
            icon: SettingsSuggestOutlinedIcon,
          },
          {
            to: '/messages',
            label: 'Messages',
            icon: MailOutlineOutlinedIcon,
            badge: unifiedUnreadCount,
          },
        ]
      : []),
  ];

  // Corporate admin nav items (restricted view)
  const corporateAdminNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: DashboardOutlinedIcon, end: true },
    { to: '/company-rides', label: 'Ride History', icon: LocalTaxiOutlinedIcon },
    { to: '/company-spending', label: 'Departmental Spending', icon: MonetizationOnOutlinedIcon },
    { to: '/company-employees', label: 'Employees', icon: GroupOutlinedIcon },
    { to: '/company-drivers', label: 'Our Drivers', icon: BadgeOutlinedIcon },
    { to: '/messages', label: 'Messages', icon: MailOutlineOutlinedIcon, badge: unifiedUnreadCount },
  ];

  // Fleet manager nav items (restricted view)
  const fleetManagerNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: DashboardOutlinedIcon, end: true },
    { to: '/drivers', label: 'Fleet Drivers', icon: GroupOutlinedIcon, activeOverride: driversNavActive },
    { to: '/pending-approvals?tab=vehicles', label: 'Vehicle Requests', icon: BadgeOutlinedIcon, badge: pendingVehicleRequestCount },
    { to: '/messages', label: 'Messages', icon: MailOutlineOutlinedIcon, badge: unifiedUnreadCount },
  ];

  // Select nav items based on role
  const navItems = isCorporateAdmin 
    ? corporateAdminNavItems 
    : isFleetManager 
      ? fleetManagerNavItems 
      : fullAdminNavItems;

  const handleNotificationSelect = (notification: AdminNotification) => {
    markNotificationRead(notification.id);
    setIsNotificationCenterOpen(false);

    const target = `/messages?messageId=${encodeURIComponent(notification.id)}`;
    if (target !== `${location.pathname}${location.search}`) {
      navigate(target);
    }
  };

  return (
    // Overall container with background and padding
    <div className="flex h-[100dvh] overflow-hidden bg-background">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 z-[1200] bg-black bg-opacity-50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar - Desktop persistent, Mobile sliding */}
      <aside 
          className={`
          fixed inset-y-0 left-0 z-[1300] flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden
          w-64 ${sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'}
          bg-white text-slate-900
          lg:static lg:z-auto lg:h-full
          transform transition-all duration-200 ease-in-out
          lg:overflow-hidden
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Sidebar Header */}
        <div className="flex h-16 shrink-0 items-center justify-between px-4 transition-all">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                <img src="/ecoride.svg" alt="Ecoride" className="h-8 w-8 object-contain" />
              </div>
              <span className="font-semibold text-sm tracking-wide">ECORIDE ADMIN</span>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden rounded-md p-1 hover:bg-muted lg:block transition-all"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <KeyboardDoubleArrowRightOutlinedIcon sx={{ fontSize: 20 }} /> : <KeyboardDoubleArrowLeftOutlinedIcon sx={{ fontSize: 20 }} />}
          </button>
        </div>

        {/* Connection Status */}
        {/* <div className={`px-6 pb-4 border-b border-white/20 ${sidebarCollapsed ? 'px-6' : ''}`}>
          <div className="flex items-center gap-2" title={isConnected ? 'Real-time updates active' : 'Connecting...'}>
            <span className={`${sidebarCollapsed ? 'w-3 h-3' : 'w-4 h-4'} rounded-full shadow-[0_0_0_4px_rgba(255,255,255,0.08)] ${isConnected ? 'bg-[#00FF00]' : 'bg-yellow-500 animate-pulse'}`}></span>
            {!sidebarCollapsed && (
              <span className="text-sm font-semibold text-[#00FF00]">{isConnected ? 'Live' : 'Connecting...'}</span>
            )}
          </div>
        </div> */}

        {/* Navigation Links */}
        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain pb-4 space-y-1">
          {navItems.map((item) => (
            <SidebarNavLink
              key={item.to}
              to={item.to}
              end={item.end}
              collapsed={sidebarCollapsed}
              badge={item.badge}
              activeOverride={item.activeOverride}
              onClick={() => setMobileMenuOpen(false)}
            >
              {renderNavIcon(item.icon)}
              {!sidebarCollapsed && (
                <span className="flex-1 flex items-center justify-between text-sm font-medium">
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span 
                      className={`
                        min-w-[20px] h-5 w-5 flex items-center justify-center rounded-md
                        text-[10px] font-semibold text-white
                        ${item.badge > 0 ? 'bg-teal-600' : 'bg-teal-600'}
                      `}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
              )}
            </SidebarNavLink>
          ))}
        </nav>

        {/* User Section at bottom */}
        <div className={`shrink-0 p-3 ${sidebarCollapsed ? 'p-2' : ''}`}>
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              navigate('/account');
            }}
            className={`w-full flex items-center gap-3 rounded-md border border-transparent transition-colors ${
              accountNavActive
                ? 'bg-teal-300 text-slate-900 border-teal-300'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            } ${sidebarCollapsed ? 'justify-center p-2' : 'px-4 py-2'}`}
            title="Account settings"
          >
            {/* Picture or initials */}
            <div className={`${sidebarCollapsed ? 'w-8 h-8' : 'w-8 h-8'} bg-muted rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden`}>
              {user?.profilePictureUrl ? (
                <img src={user.profilePictureUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs font-semibold">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </span>
              )}
            </div>
            {!sidebarCollapsed && (
              <div className="text-left min-w-0">
                <div className="text-xs sm:text-sm lg:text-sm font-medium truncate">
                  {user?.firstName} {user?.lastName}
                </div>
                <div className={`text-xs ${accountNavActive ? 'text-muted-foreground' : 'text-muted-foreground'} truncate`}>{user?.email}</div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {/* <div className="pointer-events-none absolute right-4 top-4 z-20 hidden lg:block">
          <button
            type="button"
            onClick={() => setIsNotificationCenterOpen((current) => !current)}
            className="pointer-events-auto relative flex h-10 w-10 items-center justify-center rounded-md border border-border bg-background text-foreground shadow-sm transition hover:bg-muted"
            aria-label="Open notification center"
          >
            <EcorideNotificationsActiveIcon sx={{ fontSize: 22 }} />
            {unifiedUnreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-md bg-teal-600 px-1.5 text-[10px] font-semibold text-white">
                {unifiedUnreadCount > 99 ? '99+' : unifiedUnreadCount}
              </span>
            ) : null}
          </button>
        </div> */}

        {/* Mobile Header */}
        <header className="flex h-16 shrink-0 items-center justify-between bg-card px-4 lg:hidden">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-md p-1 hover:bg-muted"
            aria-label="Open menu"
          >
            <EcorideMenuIcon sx={{ fontSize: 28 }} />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsNotificationCenterOpen((current) => !current)}
              className="relative rounded-md p-2 hover:bg-muted"
              aria-label="Open notification center"
            >
              <EcorideNotificationsActiveIcon sx={{ fontSize: 24 }} />
              {unifiedUnreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-md bg-teal-600 px-1.5 text-[10px] font-semibold text-white">
                  {unifiedUnreadCount > 99 ? '99+' : unifiedUnreadCount}
                </span>
              ) : null}
            </button>

            <button
              onClick={() => navigate('/account')}
              className="rounded-full"
              title="Account"
            >
              {/* Picture or initials */}
              <div className={`${sidebarCollapsed ? 'w-8 h-8' : 'w-8 h-8'} bg-muted rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden`}>
                {user?.profilePictureUrl ? (
                  <img src={user.profilePictureUrl} alt="" className="h-auto w-auto object-fill" />
                ) : (
                  <span className="p-2 text-sm font-semibold">
                    {user?.firstName?.[0]}{user?.lastName?.[0]}
                  </span>
                )}
              </div>
            </button>
          </div>
        </header>

        {isNotificationCenterOpen ? (
          <div
            className="fixed inset-0 z-[1400] bg-black/20 backdrop-blur-[1px] lg:bg-transparent"
            onClick={() => setIsNotificationCenterOpen(false)}
          >
            <div className="absolute right-4 top-20 w-[min(92vw,24rem)]" onClick={(event) => event.stopPropagation()}>
              <NotificationCenterPanel
                notifications={notifications}
                unreadCount={unifiedUnreadCount}
                onClose={() => setIsNotificationCenterOpen(false)}
                onSelect={handleNotificationSelect}
                onMarkAllRead={markAllNotificationsRead}
                onClear={clearNotifications}
              />
            </div>
          </div>
        ) : null}

        {/* Page Content */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 lg:p-6">
          <div className="min-w-0 max-w-full">
            <div key={pageTransitionKey} className="admin-page-transition">
              <Outlet />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function NotificationCenterPanel({
  notifications,
  unreadCount,
  onClose,
  onSelect,
  onMarkAllRead,
  onClear,
}: {
  notifications: AdminNotification[];
  unreadCount: number;
  onClose: () => void;
  onSelect: (notification: AdminNotification) => void;
  onMarkAllRead: () => void;
  onClear: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-lg bg-card shadow-sm">
      <div className="flex items-center justify-between px-4 py-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Admin Notifications</p>
          <p className="text-xs text-slate-500">{unreadCount} unread</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onMarkAllRead} className="text-xs font-semibold text-primary hover:opacity-80">
            Mark all read
          </button>
          <button type="button" onClick={onClear} className="text-xs font-semibold text-muted-foreground hover:text-foreground">
            Clear
          </button>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close notification center">
            <EcorideCloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
      </div>

      <div className="max-h-[70vh] overflow-y-auto">
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-700">No notifications yet.</p>
            <p className="mt-1 text-xs text-slate-500">Live admin activity will appear here.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {notifications.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() => onSelect(notification)}
                className={`flex w-full flex-col gap-2 px-4 py-4 text-left transition hover:bg-muted ${notification.isRead ? 'bg-card' : 'bg-muted/40'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{notification.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatNotificationTimestamp(notification.createdAt)}</p>
                  </div>
                  {!notification.isRead ? <span className="mt-1 h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                </div>
                <p className="text-sm leading-5 text-slate-600">{notification.message}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatNotificationTimestamp(value: string) {
  return new Date(value).toLocaleString();
}

// Helper component for navigation links in the sidebar
function SidebarNavLink({
  to,
  end,
  children,
  collapsed,
  badge,
  activeOverride,
  onClick,
}: {
  to: string;
  end?: boolean;
  children: ReactNode;
  collapsed: boolean;
  badge?: number;
  activeOverride?: boolean;
  onClick?: () => void;
}) {
  return (
    // NavLink will apply "active" class when the route matches, we can use that to style active links
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) => {
        const computedIsActive = activeOverride ?? isActive;
        return `
          relative mx-3 flex items-center gap-3 rounded-md border border-transparent px-4 py-2.5 text-sm font-medium transition-colors
          ${collapsed ? 'justify-center px-2' : ''}
          ${computedIsActive 
            ? 'bg-teal-300 text-slate-900 border-teal-300' 
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }
        `;
      }}
    >
      {children}
      {collapsed && badge !== undefined && badge > 0 ? (
        <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-md bg-teal-600 px-1 text-[10px] font-semibold text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </NavLink>
  );
}
