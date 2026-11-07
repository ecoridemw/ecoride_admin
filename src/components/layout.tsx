import {
  Suspense,
  useState,
  useEffect,
  useRef,
  type ReactNode,
  type ElementType,
} from 'react';
import {
  Outlet,
  NavLink,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import {
  useSignalR,
  type AdminNotification,
} from '../context/signal-r-context';
import { useQuery } from '@tanstack/react-query';
import { isCorporatePortal } from '../config/portal-scope';
import { usePageTour } from '../tours/page-tour-provider';
import {
  getAdminShellSummary,
  getAdminUnreadMessageCount,
  getPendingVehicleRequestsCount,
  getSpecialRewards,
} from '../api';
import {
  getPrimaryAdminRole,
  hasAnyAdminTier,
  hasAdminTier,
} from '../utils/admin-access';
import {
  adminQueryKeys,
  adminPollingTiers,
} from '../utils/admin-query';
import { formatDate } from '../utils/formatters';
import './layout.css';
import logo from '../assets/ecoride-logo.webp';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
// import CalendarTodayRoundedIcon from '@mui/icons-material/CalendarTodayRounded';
// import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import MonetizationOnRoundedIcon from '@mui/icons-material/MonetizationOnRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import LocalTaxiRoundedIcon from '@mui/icons-material/LocalTaxiRounded';
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import CardGiftcardRoundedIcon from '@mui/icons-material/CardGiftcardRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
// import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import GroupRoundedIcon from '@mui/icons-material/GroupRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import CommuteRoundedIcon from '@mui/icons-material/CommuteRounded';
import BusinessRoundedIcon from '@mui/icons-material/BusinessRounded';
import SettingsSuggestRoundedIcon from '@mui/icons-material/SettingsSuggestRounded';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import KeyboardDoubleArrowLeftRoundedIcon from '@mui/icons-material/KeyboardDoubleArrowLeftRounded';
import KeyboardDoubleArrowRightRoundedIcon from '@mui/icons-material/KeyboardDoubleArrowRightRounded';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import RefreshIcon from '@mui/icons-material/Refresh';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import { usePageRefresh } from '../context/page-refresh-context';
import { GlobalSearchModal } from './global-search-modal';
import { SearchInputControl } from './form-controls';
import {
  // EcorideMenuIcon,
  EcorideNotificationsActiveIcon,
  EcorideCloseIcon,
} from '@/icons-barrel';
import {
  CalendarTodayRounded,
  CurrencyExchangeRounded,
  DashboardCustomize,
  Groups2Rounded,
  HailRounded,
  HowToRegRounded,
  MonetizationOnRounded,
  NextWeekRounded,
  Person,
  PersonAddAlt1Rounded,
} from '@mui/icons-material';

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

type NavIcon = ElementType<{
  className?: string;
  sx?: { fontSize?: number | string };
}>;

function renderNavIcon(icon: NavIcon, extraClass?: string) {
  const Icon = icon;
  return (
    <Icon
      sx={{ fontSize: 16 }}
      className={`flex-shrink-0 justify-center items-center ${extraClass || ''}`}
    />
  );
}

function formatCompactRevenue(value: number) {
  const amount = Math.max(0, value);

  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `${millions >= 100 ? millions.toFixed(0) : millions.toFixed(1).replace(/\.0$/, '')}M`;
  }

  if (amount >= 1_000) {
    const thousands = amount / 1_000;
    return `${thousands >= 100 ? thousands.toFixed(0) : thousands.toFixed(1).replace(/\.0$/, '')}K`;
  }

  return amount.toLocaleString('en-US', {
    maximumFractionDigits: 0,
  });
}

export default function Layout() {
  const portalName = isCorporatePortal
    ? 'Corporate Portal'
    : 'Admin Portal';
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
  const isCorporateAdmin =
    primaryAdminRole === 'corporate_admin';
  const isFleetManager =
    primaryAdminRole === 'fleet_manager';
  const isAdminTier = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const showOperationalBadges =
    isAdminTier && !isCorporateAdmin && !isFleetManager;

  const { isRefreshing, refreshPageData } =
    usePageRefresh();
  const { canReplay, replayCurrentTour } = usePageTour();
  const [sidebarCollapsed, setSidebarCollapsed] =
    useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);
  const [
    isNotificationCenterOpen,
    setIsNotificationCenterOpen,
  ] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] =
    useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= 1024
      : true,
  );
  const sidebarNavRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const updateMedia = (
      e: MediaQueryListEvent | MediaQueryList,
    ) => setIsDesktop(e.matches);
    updateMedia(media);
    if (media.addEventListener) {
      media.addEventListener('change', updateMedia);
      return () =>
        media.removeEventListener('change', updateMedia);
    } else {
      media.addListener(updateMedia);
      return () => media.removeListener(updateMedia);
    }
  }, []);

  const isCollapsed = isDesktop && sidebarCollapsed;

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () =>
      window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Group expansion states
  const [
    criticalActionsExpanded,
    setCriticalActionsExpanded,
  ] = useState(true);
  const [userCentreExpanded, setUserCentreExpanded] =
    useState(true);
  const [financesExpanded, setFinancesExpanded] =
    useState(true);
  const [ridesActivityExpanded, setRidesActivityExpanded] =
    useState(true);
  const [servicesExpanded, setServicesExpanded] =
    useState(true);
  const [controlCentreExpanded, setControlCentreExpanded] =
    useState(true);

  const { data: shellSummary } = useQuery({
    queryKey: adminQueryKeys.shell.summary,
    queryFn: getAdminShellSummary,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges,
  });

  const { data: rewards } = useQuery({
    queryKey: ['adminSpecialRewards'],
    queryFn: ({ signal }) => getSpecialRewards(signal),
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges && !isCorporatePortal,
  });

  const { data: fleetPendingVehicleRequestsCountData } =
    useQuery({
      queryKey: adminQueryKeys.shell.pendingVehicleRequests,
      queryFn: getPendingVehicleRequestsCount,
      refetchInterval: adminPollingTiers.standard,
      staleTime: adminPollingTiers.standard,
      enabled: isFleetManager,
    });

  const { data: inboxUnread } = useQuery({
    queryKey: adminQueryKeys.messages.unreadCount,
    queryFn: getAdminUnreadMessageCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  // Derived state
  const pendingVehicleRequestCount = isFleetManager
    ? (fleetPendingVehicleRequestsCountData?.count ?? 0)
    : (shellSummary?.pendingVehicleRequests ?? 0);
  const pendingApprovalCount =
    (shellSummary?.pendingApprovals ?? 0) +
    (shellSummary?.pendingDocuments ?? 0) +
    (shellSummary?.pendingCorporateRequests ?? 0) +
    pendingVehicleRequestCount;
  const unreadMessageCount = isAdminTier
    ? (shellSummary?.unreadMessages ?? 0)
    : 0;
  const weeklyCalendarEventCount =
    shellSummary?.upcomingCalendar ?? 0;
  const unifiedUnreadCount = Math.max(
    unreadMessageCount,
    unreadCount,
  );
  const messagesBadgeCount = isAdminTier
    ? inboxUnread?.count
    : unreadCount;
  const normalRidesCount = shellSummary?.normalRides ?? 0;
  const corporateRidesCount =
    shellSummary?.corporateRides ?? 0;
  const totalRevenue = shellSummary?.totalRevenueMwk;
  const totalRevenueLabel =
    totalRevenue == null
      ? '—'
      : formatCompactRevenue(Math.round(totalRevenue));
  const totalDriverPayments =
    shellSummary?.totalDriverPayments ?? '—';
  const totalReferrals =
    shellSummary?.totalReferrals ?? '—';

  // Keep "View Drivers" active for /drivers and /drivers/:id etc, but NOT for /drivers/new
  const driversNavActive =
    (location.pathname === '/drivers' ||
      location.pathname.startsWith('/drivers/')) &&
    !location.pathname.startsWith('/drivers/new');

  const ridersNavActive =
    location.pathname === '/riders' ||
    location.pathname.startsWith('/riders/');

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

  useEffect(() => {
    const sidebarNav = sidebarNavRef.current;
    if (!sidebarNav) return;

    const animationFrame = window.requestAnimationFrame(
      () => {
        const activeLink =
          sidebarNav.querySelector<HTMLElement>(
            '[data-sidebar-active="true"]',
          );
        if (!activeLink) return;

        const sidebarBounds =
          sidebarNav.getBoundingClientRect();
        const activeLinkBounds =
          activeLink.getBoundingClientRect();
        const revealMargin = 12;
        const visibleTop = sidebarBounds.top + revealMargin;
        const visibleBottom =
          sidebarBounds.bottom - revealMargin;
        let nextScrollTop = sidebarNav.scrollTop;

        if (activeLinkBounds.top < visibleTop) {
          nextScrollTop -=
            visibleTop - activeLinkBounds.top;
        } else if (
          activeLinkBounds.bottom > visibleBottom
        ) {
          nextScrollTop +=
            activeLinkBounds.bottom - visibleBottom;
        } else {
          return;
        }

        const prefersReducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches;
        sidebarNav.scrollTo({
          top: Math.max(0, nextScrollTop),
          behavior: prefersReducedMotion
            ? 'auto'
            : 'smooth',
        });
      },
    );

    return () =>
      window.cancelAnimationFrame(animationFrame);
  }, [pageTransitionKey, mobileMenuOpen]);

  // Navigation items are rendered dynamically using custom lists below.

  const handleNotificationSelect = (
    notification: AdminNotification,
  ) => {
    markNotificationRead(notification.id);
    setIsNotificationCenterOpen(false);

    const target = `/messages?messageId=${encodeURIComponent(notification.id)}`;
    if (
      target !== `${location.pathname}${location.search}`
    ) {
      navigate(target);
    }
  };

  // Derive counts for the sidebar bubbles requested
  const totalDrivers = shellSummary?.totalDrivers ?? 0;
  const totalRiders = shellSummary?.totalRiders ?? 0;
  const totalTransactions =
    shellSummary?.totalTransactions ?? 0;
  const totalWallets = shellSummary?.totalWallets ?? 0;
  const totalCriticality =
    shellSummary?.unassignedOpenCriticality ?? 0;
  const totalPromotions =
    shellSummary?.totalPromotions ?? '—';
  const totalRewards = rewards?.length ?? '—';
  const totalMarketingShowcases =
    shellSummary?.totalMarketingShowcases ?? '—';
  const totalFleets = shellSummary?.totalFleets ?? '—';
  const totalCompanies = shellSummary?.totalCompanies ?? 0;
  const totalRidesAllStatuses =
    shellSummary?.totalRides ?? 0;

  return (
    // Overall container with background and padding
    <div className="flex h-[100dvh] overflow-hidden bg-background">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="admin-backdrop-enter fixed inset-0 z-[1200] bg-black bg-opacity-50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar - Desktop persistent, Mobile sliding */}
      <aside
        data-tour="app-navigation"
        className={`
          fixed inset-y-0 left-0 z-[1300] flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden
          w-64 ${isCollapsed ? 'lg:w-24' : 'lg:w-72'}
          bg-white text-slate-900 border-r border-border
          lg:static lg:z-auto lg:h-full
          transform transition-[width,transform] duration-200 ease-in-out motion-reduce:transition-none
          lg:overflow-hidden
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Sidebar Header */}
        <div
          className={`
            flex py-5 border-b border-border shrink-0 
            items-center justify-between pl-2 pr-5  ${isCollapsed ? 'lg:justify-center' : ''} transition-all
            `}
        >
          {!isCollapsed && (
            <div className="flex items-center ml-2 gap-2">
              <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                <img
                  src={logo}
                  alt="Ecoride"
                  className="h-8 w-8 object-contain"
                  decoding="async"
                />
              </div>
              <span className="mt-0.5 font-semibold text-foreground text-base">
                {portalName}
              </span>
            </div>
          )}
          <button
            onClick={() => {
              if (isDesktop) {
                setSidebarCollapsed(!sidebarCollapsed);
              } else {
                setMobileMenuOpen(false);
              }
            }}
            className="btn-secondary-round hover:bg-muted transition-all"
            title={
              isDesktop
                ? isCollapsed
                  ? 'Expand sidebar'
                  : 'Collapse sidebar'
                : 'Close navigation menu'
            }
          >
            {isDesktop ? (
              isCollapsed ? (
                <KeyboardDoubleArrowRightRoundedIcon
                  sx={{ fontSize: 16 }}
                />
              ) : (
                <KeyboardDoubleArrowLeftRoundedIcon
                  sx={{ fontSize: 16 }}
                />
              )
            ) : (
              <KeyboardDoubleArrowLeftRoundedIcon
                sx={{ fontSize: 16 }}
              />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          ref={sidebarNavRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain py-2 space-y-2"
        >
          {isCorporateAdmin ? (
            <>
              <div className="space-y-0">
                <SidebarNavLink
                  to="/"
                  end
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(DashboardRoundedIcon)}
                  {!isCollapsed && <span>Dashboard</span>}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/company-detail"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(BusinessRoundedIcon)}
                  {!isCollapsed && (
                    <span>Company Profile</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/company-rides"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(LocalTaxiRoundedIcon)}
                  {!isCollapsed && (
                    <span>Ride History</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/company-spending"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(MonetizationOnRoundedIcon)}
                  {!isCollapsed && (
                    <span>Departmental Spending</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/company-employees"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(GroupRoundedIcon)}
                  {!isCollapsed && <span>Employees</span>}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/company-drivers"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(BadgeRoundedIcon)}
                  {!isCollapsed && <span>Our Drivers</span>}
                </SidebarNavLink>
                {/* <SidebarNavLink to="/company-workforce" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(CommuteRoundedIcon)}
                  {!isCollapsed && <span>Workforce & Safety</span>}
                </SidebarNavLink> */}
                <SidebarNavLink
                  to="/company-policies"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(
                    SettingsSuggestRoundedIcon,
                  )}
                  {!isCollapsed && (
                    <span>Policies & Budgets</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/company-billing"
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(ReceiptLongRoundedIcon)}
                  {!isCollapsed && (
                    <span>Billing & Reports</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/messages"
                  collapsed={isCollapsed}
                  badge={messagesBadgeCount}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(MailOutlineRoundedIcon)}
                  {!isCollapsed && <span>Messages</span>}
                </SidebarNavLink>
              </div>
            </>
          ) : isFleetManager ? (
            <>
              <div className="space-y-0">
                <SidebarNavLink
                  to="/"
                  end
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(DashboardRoundedIcon)}
                  {!isCollapsed && <span>Dashboard</span>}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/drivers"
                  collapsed={isCollapsed}
                  activeOverride={driversNavActive}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(GroupRoundedIcon)}
                  {!isCollapsed && (
                    <span>Fleet Drivers</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/pending-approvals?tab=vehicles"
                  collapsed={isCollapsed}
                  badge={pendingVehicleRequestCount}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(BadgeRoundedIcon)}
                  {!isCollapsed && (
                    <span>Vehicle Requests</span>
                  )}
                </SidebarNavLink>
                <SidebarNavLink
                  to="/messages"
                  collapsed={isCollapsed}
                  badge={messagesBadgeCount}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(MailOutlineRoundedIcon)}
                  {!isCollapsed && <span>Messages</span>}
                </SidebarNavLink>
              </div>
            </>
          ) : (
            <>
              {/* Standard full admin nav */}
              <div className="space-y-0">
                <SidebarNavLink
                  to="/"
                  end
                  collapsed={isCollapsed}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(DashboardCustomize)}
                  {!isCollapsed && <span>Dashboard</span>}
                </SidebarNavLink>

                {hasAnyAdminTier(user, [
                  'admin',
                  'super_admin',
                ]) && (
                  <SidebarNavLink
                    to="/analytics"
                    collapsed={isCollapsed}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {renderNavIcon(TrendingUpRoundedIcon)}
                    {!isCollapsed && <span>Analytics</span>}
                  </SidebarNavLink>
                )}

                <SidebarNavLink
                  to="/calendar"
                  collapsed={isCollapsed}
                  badge={weeklyCalendarEventCount}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {renderNavIcon(CalendarTodayRounded)}
                  {!isCollapsed && <span>Schedules</span>}
                </SidebarNavLink>
              </div>

              {/* Accordion: Critical Actions */}
              <div className="space-y-0">
                <button
                  onClick={() =>
                    setCriticalActionsExpanded(
                      !criticalActionsExpanded,
                    )
                  }
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Critical Actions</span>
                  {criticalActionsExpanded ? (
                    <ExpandLessIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <ExpandMoreIcon sx={{ fontSize: 16 }} />
                  )}
                </button>
                {criticalActionsExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink
                      to="/pending-approvals"
                      collapsed={isCollapsed}
                      badge={pendingApprovalCount}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(HowToRegRounded)}
                      {!isCollapsed && (
                        <span>Pending Approvals</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/criticality"
                      collapsed={isCollapsed}
                      badge={totalCriticality}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(
                        WarningAmberRoundedIcon,
                      )}
                      {!isCollapsed && (
                        <span>Criticality Centre</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/fare-disputes"
                      collapsed={isCollapsed}
                      badge={shellSummary?.openFareDisputes}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(GavelRoundedIcon)}
                      {!isCollapsed && (
                        <span>Fare Disputes</span>
                      )}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: User Centre */}
              <div className="space-y-0">
                <button
                  onClick={() =>
                    setUserCentreExpanded(
                      !userCentreExpanded,
                    )
                  }
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>User Centre</span>
                  {userCentreExpanded ? (
                    <ExpandLessIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <ExpandMoreIcon sx={{ fontSize: 16 }} />
                  )}
                </button>
                {userCentreExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink
                      to="/drivers"
                      collapsed={isCollapsed}
                      badge={totalDrivers}
                      activeOverride={driversNavActive}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(Person)}
                      {!isCollapsed && <span>Drivers</span>}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/riders"
                      collapsed={isCollapsed}
                      badge={totalRiders}
                      activeOverride={ridersNavActive}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(Groups2Rounded)}
                      {!isCollapsed && <span>Riders</span>}
                    </SidebarNavLink>
                    {isAdminTier && (
                      <SidebarNavLink
                        to="/relations"
                        collapsed={isCollapsed}
                        badge={
                          shellSummary?.totalFavoriteRelations
                        }
                        onClick={() =>
                          setMobileMenuOpen(false)
                        }
                      >
                        {renderNavIcon(Groups2Rounded)}
                        {!isCollapsed && (
                          <span>Relations</span>
                        )}
                      </SidebarNavLink>
                    )}
                    <SidebarNavLink
                      to="/drivers/new"
                      collapsed={isCollapsed}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(PersonAddAlt1Rounded)}
                      {!isCollapsed && (
                        <span>Register Driver</span>
                      )}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Finances */}
              <div className="space-y-0">
                <button
                  onClick={() =>
                    setFinancesExpanded(!financesExpanded)
                  }
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Finances</span>
                  {financesExpanded ? (
                    <ExpandLessIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <ExpandMoreIcon sx={{ fontSize: 16 }} />
                  )}
                </button>
                {financesExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink
                      to="/finances"
                      end
                      collapsed={isCollapsed}
                      badge={totalRevenueLabel}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(MonetizationOnRounded)}
                      {!isCollapsed && <span>Summary</span>}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/finances/transactions"
                      collapsed={isCollapsed}
                      badge={totalTransactions}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(
                        ReceiptLongRoundedIcon,
                      )}
                      {!isCollapsed && (
                        <span>Transactions</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/finances/disbursements"
                      collapsed={isCollapsed}
                      badge={totalDriverPayments}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(
                        CurrencyExchangeRounded,
                      )}
                      {!isCollapsed && (
                        <span>Driver Payments</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/admin/wallets"
                      collapsed={isCollapsed}
                      badge={totalWallets}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(
                        AccountBalanceWalletRoundedIcon,
                      )}
                      {!isCollapsed && (
                        <span>Wallet Audit</span>
                      )}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Rides Activity right below Critical Actions, User Centre, and Finances */}
              <div className="space-y-0">
                <button
                  onClick={() =>
                    setRidesActivityExpanded(
                      !ridesActivityExpanded,
                    )
                  }
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>
                    Rides Activity ({totalRidesAllStatuses})
                  </span>
                  {ridesActivityExpanded ? (
                    <ExpandLessIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <ExpandMoreIcon sx={{ fontSize: 16 }} />
                  )}
                </button>
                {ridesActivityExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink
                      to="/rides-activity?scope=normal"
                      collapsed={isCollapsed}
                      badge={normalRidesCount}
                      activeOverride={
                        location.pathname ===
                          '/rides-activity' &&
                        (location.search.includes(
                          'scope=normal',
                        ) ||
                          !location.search.includes(
                            'scope=corporate',
                          ))
                      }
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(HailRounded)}
                      {!isCollapsed && (
                        <span>Normal Rides</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/rides-activity?scope=corporate"
                      collapsed={isCollapsed}
                      badge={corporateRidesCount}
                      activeOverride={
                        location.pathname ===
                          '/rides-activity' &&
                        location.search.includes(
                          'scope=corporate',
                        )
                      }
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(NextWeekRounded)}
                      {!isCollapsed && (
                        <span>Corporate Rides</span>
                      )}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Services */}
              <div className="space-y-0">
                <button
                  onClick={() =>
                    setServicesExpanded(!servicesExpanded)
                  }
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Services</span>
                  {servicesExpanded ? (
                    <ExpandLessIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <ExpandMoreIcon sx={{ fontSize: 16 }} />
                  )}
                </button>
                {servicesExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink
                      to="/promotions"
                      collapsed={isCollapsed}
                      badge={totalPromotions}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(LocalOfferRoundedIcon)}
                      {!isCollapsed && (
                        <span>Promotions</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/rewards"
                      collapsed={isCollapsed}
                      badge={totalRewards}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(
                        CardGiftcardRoundedIcon,
                      )}
                      {!isCollapsed && <span>Rewards</span>}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/referrals"
                      collapsed={isCollapsed}
                      badge={totalReferrals}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(PersonAddAlt1Rounded)}
                      {!isCollapsed && (
                        <span>Referrals</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/marketing-showcases"
                      collapsed={isCollapsed}
                      badge={totalMarketingShowcases}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(CampaignRoundedIcon)}
                      {!isCollapsed && (
                        <span>Marketing Showcases</span>
                      )}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/fleets"
                      collapsed={isCollapsed}
                      badge={totalFleets}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(CommuteRoundedIcon)}
                      {!isCollapsed && <span>Fleets</span>}
                    </SidebarNavLink>
                    <SidebarNavLink
                      to="/corporate"
                      collapsed={isCollapsed}
                      badge={totalCompanies}
                      onClick={() =>
                        setMobileMenuOpen(false)
                      }
                    >
                      {renderNavIcon(BusinessRoundedIcon)}
                      {!isCollapsed && (
                        <span>Corporate</span>
                      )}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Control Centre */}
              {(isSuperAdmin || isAdminTier) && (
                <div className="space-y-0">
                  <button
                    onClick={() =>
                      setControlCentreExpanded(
                        !controlCentreExpanded,
                      )
                    }
                    className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                  >
                    <span>Control Centre</span>
                    {controlCentreExpanded ? (
                      <ExpandLessIcon
                        sx={{ fontSize: 16 }}
                      />
                    ) : (
                      <ExpandMoreIcon
                        sx={{ fontSize: 16 }}
                      />
                    )}
                  </button>
                  {controlCentreExpanded && (
                    <div className="space-y-0">
                      {isSuperAdmin && (
                        <SidebarNavLink
                          to="/super-admin"
                          collapsed={isCollapsed}
                          badge={
                            shellSummary?.totalAdminUsers ??
                            undefined
                          }
                          activeOverride={
                            superAdminNavActive
                          }
                          onClick={() =>
                            setMobileMenuOpen(false)
                          }
                        >
                          {renderNavIcon(ShieldRoundedIcon)}
                          {!isCollapsed && (
                            <span>Super Admin</span>
                          )}
                        </SidebarNavLink>
                      )}
                      {isAdminTier && (
                        <>
                          <SidebarNavLink
                            to="/system-configs"
                            collapsed={isCollapsed}
                            badge={
                              shellSummary?.totalSystemConfigurations
                            }
                            onClick={() =>
                              setMobileMenuOpen(false)
                            }
                          >
                            {renderNavIcon(
                              SettingsSuggestRoundedIcon,
                            )}
                            {!isCollapsed && (
                              <span>System Configs</span>
                            )}
                          </SidebarNavLink>
                          <SidebarNavLink
                            to="/external-balances"
                            collapsed={isCollapsed}
                            onClick={() =>
                              setMobileMenuOpen(false)
                            }
                          >
                            {renderNavIcon(
                              TrendingUpRoundedIcon,
                            )}
                            {!isCollapsed && (
                              <span>External Balances</span>
                            )}
                          </SidebarNavLink>
                          <SidebarNavLink
                            to="/admin-actions"
                            collapsed={isCollapsed}
                            badge={
                              shellSummary?.adminActionsLast24Hours
                            }
                            onClick={() =>
                              setMobileMenuOpen(false)
                            }
                          >
                            {renderNavIcon(
                              HistoryRoundedIcon,
                            )}
                            {!isCollapsed && (
                              <span>Admin Actions</span>
                            )}
                          </SidebarNavLink>
                          <SidebarNavLink
                            to="/messages"
                            collapsed={isCollapsed}
                            badge={messagesBadgeCount}
                            onClick={() =>
                              setMobileMenuOpen(false)
                            }
                          >
                            {renderNavIcon(
                              MailOutlineRoundedIcon,
                            )}
                            {!isCollapsed && (
                              <span>Messages</span>
                            )}
                          </SidebarNavLink>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </nav>

        {/* User Section at bottom */}
        <div
          className={`border-t border-border shrink-0 p-3 ${isCollapsed ? 'p-2' : ''}`}
        >
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              navigate('/account');
            }}
            className={`w-full flex items-center gap-2 rounded-md border border-transparent transition-colors ${
              accountNavActive
                ? 'bg-teal-300 text-slate-900 border-teal-300'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            } ${isCollapsed ? 'justify-center p-2' : 'px-4 py-2'}`}
            title="Account settings"
          >
            {/* Picture or initials */}
            <div
              className={`${isCollapsed ? 'w-8 h-8' : 'w-8 h-8'} bg-muted rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden`}
            >
              {user?.profilePictureUrl ? (
                <img
                  src={user.profilePictureUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs font-medium">
                  {user?.firstName?.[0]}
                  {user?.lastName?.[0]}
                </span>
              )}
            </div>
            {!isCollapsed && (
              <div className="text-left min-w-0">
                <div className="text-xs font-semibold text-foreground truncate">
                  {user?.firstName} {user?.lastName}
                </div>
                <div
                  className={`text-xs ${accountNavActive ? 'text-muted-foreground' : 'text-muted-foreground'} truncate`}
                >
                  {user?.email}
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {/* Top Header Bar (Unified for Desktop & Mobile - Matching Requested Screenshot Design) */}
        <header
          data-tour="app-shell-actions"
          className="sticky top-0 z-20 flex py-5 shrink-0 items-center justify-between border-b border-border bg-card px-5"
        >
          {/* Left: Navigation Toggle & Search Bar Trigger */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Menu */}
            {/* <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-full border-border p-1.5 hover:bg-muted lg:hidden text-foreground"
              aria-label="Open menu"
            >
              <EcorideMenuIcon sx={{ fontSize: 16 }} />
            </button> */}

            {/* Navigation Back Button */}
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="btn-secondary-round transition"
              title="Go back to previous page"
              aria-label="Go back to previous page"
            >
              <ArrowBackRoundedIcon sx={{ fontSize: 16 }} />
            </button>

            {/* Global Search Bar Input Trigger using SearchInputControl */}
            <div
              onClick={() => setIsSearchModalOpen(true)}
              className="cursor-pointer hidden lg:block w-48 sm:w-72 md:w-96 pointer-events-auto"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsSearchModalOpen(true);
                }
              }}
            >
              <SearchInputControl
                value=""
                readOnly
                placeholder="Search pages &amp; tables..."
                variant="pill"
                shortcutBadge={
                  <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-muted-foreground/20 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-muted-foreground shadow-sm">
                    ⌘K
                  </kbd>
                }
              />
            </div>

            {/* Vertical Divider */}
            {/* <div className="h-5 w-px bg-border/80 mx-0.5" aria-hidden="true" /> */}

            {/* Page-Level Data Refresh Button */}
            <div className=" hidden lg:block">
              <button
                type="button"
                onClick={refreshPageData}
                disabled={isRefreshing}
                className="btn-secondary flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground transition shadow-sm disabled:opacity-70"
                title="Refresh page level data"
              >
                <RefreshIcon
                  sx={{ fontSize: 16 }}
                  className={
                    isRefreshing
                      ? 'animate-spin text-primary'
                      : ''
                  }
                />
                <span className="hidden sm:inline">
                  Refresh Data
                </span>
              </button>
            </div>
          </div>

          {/* Right: Notifications, Refresh Button, Profile Avatar */}
          <div className="flex items-center gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={replayCurrentTour}
              disabled={!canReplay}
              className="btn-secondary inline-flex items-center gap-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Replay this page guide"
              title="Replay this page guide"
            >
              <HelpOutlineRoundedIcon
                sx={{ fontSize: 16 }}
              />
              <span className="hidden sm:inline">
                Page guide
              </span>
            </button>

            {/* Notification Bell Trigger */}
            <button
              type="button"
              onClick={() =>
                setIsNotificationCenterOpen(
                  (current) => !current,
                )
              }
              className="btn-secondary-round relative !overflow-visible items-center justify-center rounded-lg border border-border/80 bg-background text-foreground shadow-sm transition hover:bg-muted"
              aria-label="Open notification center"
            >
              <EcorideNotificationsActiveIcon
                sx={{ fontSize: 16 }}
              />
              {unifiedUnreadCount > 0 ? (
                <span className="absolute -top-1.5 -right-1.5 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-semibold leading-none text-white shadow-sm ring-2 ring-card pointer-events-none">
                  {unifiedUnreadCount > 99
                    ? '99+'
                    : unifiedUnreadCount}
                </span>
              ) : null}
            </button>

            {/* Account Quick Avatar */}
            <button
              type="button"
              onClick={
                isDesktop
                  ? () => navigate('/account')
                  : () => setMobileMenuOpen(true)
              }
              className="btn-clear overflow-hidden hover:ring-2 hover:ring-primary/40 transition"
              title={
                isDesktop
                  ? 'Account settings'
                  : 'Open navigation menu'
              }
              aria-label={
                isDesktop
                  ? 'Account settings'
                  : 'Open navigation menu'
              }
            >
              {user?.profilePictureUrl ? (
                <img
                  src={user.profilePictureUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs font-semibold text-foreground">
                  {user?.firstName?.[0]}
                  {user?.lastName?.[0]}
                </span>
              )}
            </button>
          </div>
        </header>

        {isNotificationCenterOpen ? (
          <div
            className="fixed inset-0 z-[1400] bg-black/20 backdrop-blur-[1px] lg:bg-transparent"
            onClick={() =>
              setIsNotificationCenterOpen(false)
            }
          >
            <div
              className="admin-popover-enter absolute right-4 top-20 w-[min(92vw,24rem)]"
              onClick={(event) => event.stopPropagation()}
            >
              <NotificationCenterPanel
                notifications={notifications}
                unreadCount={unifiedUnreadCount}
                onClose={() =>
                  setIsNotificationCenterOpen(false)
                }
                onSelect={handleNotificationSelect}
                onMarkAllRead={markAllNotificationsRead}
                onClear={clearNotifications}
              />
            </div>
          </div>
        ) : null}

        {/* Page Content */}
        <main
          data-tour="page-content"
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 lg:p-5"
        >
          <div className="min-w-0 max-w-full">
            <Suspense fallback={<RouteLoadingFallback />}>
              <div
                key={pageTransitionKey}
                className="admin-page-transition"
              >
                <Outlet />
              </div>
            </Suspense>
          </div>
        </main>

        {/* Global Command Palette / Search Modal */}
        <GlobalSearchModal
          isOpen={isSearchModalOpen}
          onClose={() => setIsSearchModalOpen(false)}
        />
      </div>
    </div>
  );
}

/** Shown while a route chunk downloads; fades in after a beat so fast loads never flash it. */
function RouteLoadingFallback() {
  return (
    <div
      className="admin-route-fallback flex min-h-[40vh] items-center justify-center"
      role="status"
      aria-live="polite"
    >
      <span
        className="spinner h-8 w-8 border-2 text-muted-foreground"
        aria-hidden="true"
      />
      <span className="sr-only">Loading page</span>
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
          <p className="text-xs font-medium text-slate-900">
            Admin Notifications
          </p>
          <p className="text-xs text-slate-500">
            {unreadCount} unread
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-xs font-medium text-primary hover:opacity-80"
          >
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-teal-500 hover:text-foreground"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close notification center"
          >
            <EcorideCloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
      </div>

      <div className="max-h-[70vh] overflow-y-auto">
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-xs font-medium text-slate-700">
              No notifications yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Live admin activity will appear here.
            </p>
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
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-900">
                      {notification.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatNotificationTimestamp(
                        notification.createdAt,
                      )}
                    </p>
                  </div>
                  {!notification.isRead ? (
                    <span className="mt-1 h-2.5 w-2.5 rounded-full bg-primary" />
                  ) : null}
                </div>
                <p className="text-xs leading-5 text-slate-600">
                  {notification.message}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatNotificationTimestamp(value: string) {
  return formatDate(value);
}

// Helper component for navigation links in the sidebar
function isSidebarRouteActive(
  pathname: string,
  destination: string,
  end = false,
): boolean {
  const destinationPathname =
    destination.split(/[?#]/, 1)[0] || '/';
  const normalizedPathname =
    pathname.length > 1
      ? pathname.replace(/\/+$/, '')
      : pathname;
  const normalizedDestination =
    destinationPathname.length > 1
      ? destinationPathname.replace(/\/+$/, '')
      : destinationPathname;

  if (end)
    return normalizedPathname === normalizedDestination;
  return (
    normalizedPathname === normalizedDestination ||
    normalizedPathname.startsWith(
      `${normalizedDestination}/`,
    )
  );
}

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
  badge?: number | string;
  activeOverride?: boolean;
  onClick?: () => void;
}) {
  const location = useLocation();
  const computedIsActive =
    activeOverride ??
    isSidebarRouteActive(location.pathname, to, end);

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      aria-current={computedIsActive ? 'page' : false}
      data-sidebar-active={
        computedIsActive ? 'true' : undefined
      }
      className={`
        relative mx-4 flex items-center gap-2 rounded-md border px-2 py-2 text-xs transition-all
        ${collapsed ? 'justify-center px-2' : ''}
        ${
          computedIsActive
            ? 'bg-teal-600/25 text-teal-600 font-semibold border-teal-600'
            : 'text-foreground hover:bg-muted hover:text-teal-600 border-transparent'
        }
      `}
    >
      {children}
      {badge !== undefined && badge !== 0 ? (
        collapsed ? (
          <span className="absolute -right-1 -top-1 inline-flex min-h-4 min-w-5 items-center justify-center rounded-md bg-teal-600 px-1 text-[9px] font-medium text-white">
            {badge}
          </span>
        ) : (
          <span className="ml-auto inline-flex min-h-4 min-w-[20px] px-1.5 items-center justify-center rounded-md bg-teal-600 text-[9px] font-medium text-white">
            {badge}
          </span>
        )
      ) : null}
    </NavLink>
  );
}
