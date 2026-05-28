import { useState, type ReactNode, type ElementType } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import { useAuth } from '../context/auth-context';
import { useSignalR, type AdminNotification } from '../context/signal-r-context';
import { useQuery } from '@tanstack/react-query';
import { getAdminCalendarRange, getAdminMessages, getCorporateDriverRequests, getDrivers, getPendingDocuments, getStats } from '../api';
import { getPrimaryAdminRole, hasAnyAdminTier, hasAdminTier } from '../utils/admin-access';
import { adminQueryKeys, adminPollingTiers } from '../utils/admin-query';
import './layout.css';
import { 
  EcorideConfigsIcon, EcorideDashboardIcon, 
  EcorideFinancesIcon, EcorideRidesIcon,
  EcorideFleetsIcon, EcorideMenuIcon, EcorideSuperAdminIcon, EcorideCalendarIcon,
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

type NavIcon = string | ElementType<{ className?: string; sx?: { fontSize?: number | string } }>; // Allow either SVG path string or React component for icons

interface NavItem {
  to: string;
  label: string;
  icon: NavIcon;
  end?: boolean;
  badge?: number;
  activeOverride?: boolean;
}

const MESSAGE_BADGE_LIMIT = 200;

function renderNavIcon(icon: NavIcon) {
  if (typeof icon === 'string') {
    return (
      <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
      </svg>
    );
  }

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
  const weeklyCalendarStart = dayjs().startOf('day');
  const weeklyCalendarEnd = weeklyCalendarStart.add(7, 'day').endOf('day');
  const weeklyCalendarFromDate = weeklyCalendarStart.format('YYYY-MM-DD');
  const weeklyCalendarToDate = weeklyCalendarEnd.format('YYYY-MM-DD');

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  
  // Fetch pending approval count for badge
  const { data: stats } = useQuery({
    queryKey: adminQueryKeys.stats.all,
    queryFn: getStats,
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: pendingDriversData } = useQuery({
    queryKey: adminQueryKeys.drivers.pendingCount,
    queryFn: () => getDrivers({ approvalStatus: 'pending_approval', page: 1, pageSize: 1 }),
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: pendingDocumentsData } = useQuery({
    queryKey: adminQueryKeys.compliance.pendingDocumentsCount,
    queryFn: () => getPendingDocuments(),
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: pendingCorporateData } = useQuery({
    queryKey: adminQueryKeys.corporate.pendingRequestsCount,
    queryFn: () => getCorporateDriverRequests({ status: 'pending', page: 1, pageSize: 1 }),
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: adminMessagesData } = useQuery({
    queryKey: adminQueryKeys.messages.list(MESSAGE_BADGE_LIMIT, 0),
    queryFn: () => getAdminMessages(MESSAGE_BADGE_LIMIT, 0),
    refetchInterval: adminPollingTiers.frequent,
  });

  const { data: weeklyCalendarData } = useQuery({
    queryKey: adminQueryKeys.calendar.range(weeklyCalendarFromDate, weeklyCalendarToDate, 'all'),
    queryFn: () =>
      getAdminCalendarRange({
        fromDate: weeklyCalendarFromDate,
        toDate: weeklyCalendarToDate,
      }),
    refetchInterval: adminPollingTiers.standard,
    enabled: !isCorporateAdmin && !isFleetManager,
  });

  // Derived state
  const pendingApprovalCount =
    (pendingDriversData?.totalCount ?? stats?.pendingApprovalCount ?? 0) +
    (pendingDocumentsData?.length ?? 0) +
    (pendingCorporateData?.total ?? 0);
  const pendingVehicleRequestCount = stats?.pendingVehicleRequestCount ?? 0;
  const unreadMessageCount = (adminMessagesData?.items?.length ?? 0) > 0
    ? adminMessagesData!.items.reduce((count, message) => count + (message.isReadByMe ? 0 : 1), 0)
    : unreadCount;
  const weeklyCalendarEventCount = (weeklyCalendarData?.events ?? []).filter(
    (event) => dayjs(event.endAt || event.startAt).isAfter(dayjs()),
  ).length;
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
    { to: '/', label: 'Dashboard', icon: EcorideDashboardIcon, end: true },
    { to: '/calendar', label: 'Schedules', icon: EcorideCalendarIcon, badge: weeklyCalendarEventCount },
    { to: '/pending-approvals', label: 'Pending Approvals', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', badge: pendingApprovalCount },
    ...(isAdminTier
      ? [
          {
            to: '/finances',
            label: 'Finances',
            icon: EcorideFinancesIcon,
          },
          {
            to: '/rides-activity',
            label: 'Rides Activity',
            icon: EcorideRidesIcon,
          },
          {
            to: '/promotions',
            label: 'Promotions',
            icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
          },
        ]
      : []),
    { to: '/drivers/new', label: 'Register Driver', icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z' },
    { to: '/drivers', label: 'View Drivers', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z', activeOverride: driversNavActive },
    { to: '/riders', label: 'View Riders', icon: 'M5.121 17.804A9.97 9.97 0 0112 15c2.34 0 4.49.805 6.189 2.153M15 11a3 3 0 11-6 0 3 3 0 016 0zm6 1a9 9 0 11-18 0 9 9 0 0118 0z', activeOverride: ridersNavActive },
    { to: '/vehicle-requests', label: 'Vehicle Requests', icon: EcorideRidesIcon, badge: pendingVehicleRequestCount },
    { to: '/fleets', label: 'Fleets', icon: EcorideFleetsIcon },
    { to: '/corporate', label: 'Corporate', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    ...(isSuperAdmin
      ? [
          {
            to: '/super-admin',
            label: 'Super Admin',
            icon: EcorideSuperAdminIcon,
            activeOverride: superAdminNavActive,
          },
        ]
      : []),
    ...(isAdminTier
      ? [
          {
            to: '/system-configs',
            label: 'System Configs',
            icon: EcorideConfigsIcon,
          },
          {
            to: '/messages',
            label: 'Messages',
            icon: 'M8 10h8m-8 4h6m-9 7h14a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v12a2 2 0 002 2z',
            badge: unifiedUnreadCount,
          },
        ]
      : []),
  ];

  // Corporate admin nav items (restricted view)
  const corporateAdminNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: EcorideDashboardIcon, end: true },
    { to: '/company-rides', label: 'Ride History', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
    { to: '/company-employees', label: 'Employees', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
    { to: '/company-drivers', label: 'Our Drivers', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z' },
    { to: '/messages', label: 'Messages', icon: 'M8 10h8m-8 4h6m-9 7h14a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v12a2 2 0 002 2z', badge: unifiedUnreadCount },
  ];

  // Fleet manager nav items (restricted view)
  const fleetManagerNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: EcorideDashboardIcon, end: true },
    { to: '/drivers', label: 'Fleet Drivers', icon: EcorideRidesIcon, activeOverride: driversNavActive },
    { to: '/vehicle-requests', label: 'Vehicle Requests', icon: EcorideRidesIcon, badge: pendingVehicleRequestCount },
    { to: '/messages', label: 'Messages', icon: 'M8 10h8m-8 4h6m-9 7h14a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v12a2 2 0 002 2z', badge: unifiedUnreadCount },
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
    <div className="flex h-[100dvh] overflow-hidden bg-transparent lg:gap-6 lg:p-6">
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
          admin-header-bg text-white
          lg:static lg:z-auto lg:h-full
          transform transition-all duration-200 ease-in-out
          lg:rounded-[28px] lg:overflow-hidden lg:border lg:border-white/10
          lg:shadow-[0_32px_90px_-56px_rgba(15,23,42,0.82)]
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Sidebar Header */}
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                <img src="/ecoride.svg" alt="Ecoride" className="h-8 w-8 object-contain" />
              </div>
              <span className="font-bold text-sm tracking-wide">ECORIDE ADMIN</span>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1 rounded-[16px] hover:bg-white/10 hidden lg:block"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={sidebarCollapsed ? 'M13 5l7 7-7 7M5 5l7 7-7 7' : 'M11 19l-7-7 7-7m8 14l-7-7 7-7'} />
            </svg>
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
                        min-w-[20px] h-5 w-5 flex items-center justify-center rounded-full
                        text-sm font-bold text-white
                        ${item.badge > 0 ? 'bg-green-500' : 'bg-green-500'}
                      `}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
              )}
              {sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                <span 
                  className={`
                    min-w-[20px] h-5 w-5 topflex items-center justify-center rounded-full
                    text-sm font-bold text-white
                    ${item.badge > 0 ? 'bg-green-500' : 'bg-green-500'}
                  `}
                >
                  {item.badge}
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
            className={`w-full flex items-center gap-3 rounded-full transition-colors ${
              accountNavActive
                ? 'bg-teal-600/80 text-white shadow-[0_18px_40px_-26px_rgba(0,128,128,0.85)]'
                : 'hover:bg-white/10 text-white/90 hover:text-white'
            } ${sidebarCollapsed ? 'justify-center p-2' : 'px-4 py-3'}`}
            title="Account settings"
          >
            {/* Picture or initials */}
            <div className={`${sidebarCollapsed ? 'w-8 h-8' : 'w-8 h-8'} bg-gray-700 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden`}>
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
                <div className={`text-xs ${accountNavActive ? 'text-white/60' : 'text-gray-400'} truncate`}>{user?.email}</div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:rounded-[28px] lg:border lg:border-white/60 lg:bg-white/55 lg:backdrop-blur-sm lg:shadow-[0_32px_90px_-60px_rgba(15,23,42,0.38)]">
        <div className="pointer-events-none absolute right-4 top-4 z-20 hidden lg:block">
          <button
            type="button"
            onClick={() => setIsNotificationCenterOpen((current) => !current)}
            className="pointer-events-auto relative flex h-11 w-11 items-center justify-center rounded-full border border-white/70 bg-white/85 text-slate-700 shadow-[0_16px_40px_-24px_rgba(15,23,42,0.45)] backdrop-blur-sm transition hover:bg-white"
            aria-label="Open notification center"
          >
            <EcorideNotificationsActiveIcon sx={{ fontSize: 22 }} />
            {unifiedUnreadCount > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-teal-600 px-1.5 text-[10px] font-bold text-white">
                {unifiedUnreadCount > 99 ? '99+' : unifiedUnreadCount}
              </span>
            ) : null}
          </button>
        </div>

        {/* Mobile Header */}
        <header className="flex h-16 shrink-0 items-center justify-between px-4 admin-header-bg backdrop-blur-sm lg:hidden">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1 rounded-[32px] hover:bg-red-600/70"
            aria-label="Open menu"
          >
            <EcorideMenuIcon sx={{ fontSize: 32, color: 'white' }} />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsNotificationCenterOpen((current) => !current)}
              className="relative rounded-full p-2 text-white hover:bg-white/10"
              aria-label="Open notification center"
            >
              <EcorideNotificationsActiveIcon sx={{ fontSize: 28, color: 'white' }} />
              {unifiedUnreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-teal-500 px-1.5 text-[10px] font-bold text-white">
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
              <div className={`${sidebarCollapsed ? 'w-8 h-8' : 'w-8 h-8'} bg-gray-700 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden`}>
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
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 lg:rounded-[28px] lg:p-6">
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
    <div className="overflow-hidden rounded-[24px] border border-white/70 bg-white/95 shadow-[0_24px_80px_-42px_rgba(15,23,42,0.55)] backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Admin Notifications</p>
          <p className="text-xs text-slate-500">{unreadCount} unread</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onMarkAllRead} className="text-xs font-semibold text-teal-700 hover:text-teal-900">
            Mark all read
          </button>
          <button type="button" onClick={onClear} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
            Clear
          </button>
          <button type="button" onClick={onClose} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close notification center">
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
          <div className="divide-y divide-slate-200/80">
            {notifications.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() => onSelect(notification)}
                className={`flex w-full flex-col gap-2 px-4 py-4 text-left transition hover:bg-slate-50 ${notification.isRead ? 'bg-white' : 'bg-teal-50/60'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{notification.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatNotificationTimestamp(notification.createdAt)}</p>
                  </div>
                  {!notification.isRead ? <span className="mt-1 h-2.5 w-2.5 rounded-full bg-teal-600" /> : null}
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
  activeOverride,
  onClick,
}: {
  to: string;
  end?: boolean;
  children: ReactNode;
  collapsed: boolean;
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
          relative mx-3 flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-[18px] transition-colors
          ${collapsed ? 'justify-center px-2' : ''}
          ${computedIsActive 
            ? 'bg-teal-600/80 text-white shadow-[0_18px_40px_-26px_rgba(0,128,128,0.85)]' 
            : 'text-white/90 hover:bg-white/10 hover:text-white'
          }
        `;
      }}
    >
      {children}
    </NavLink>
  );
}
