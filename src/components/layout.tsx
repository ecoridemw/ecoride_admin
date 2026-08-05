import { useState, useEffect, useMemo, useRef, type ReactNode, type ElementType } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { useSignalR, type AdminNotification } from '../context/signal-r-context';
import { useQuery } from '@tanstack/react-query';
import { isCorporatePortal } from "../config/portal-scope";
import { usePageTour } from '../tours/page-tour-provider';
import {
  getAdminUnreadMessageCount,
  getAdminUpcomingCalendarCount,
  getPendingApprovalCount,
  getPendingCorporateRequestsCount,
  getPendingDocumentsCount,
  getPendingVehicleRequestsCount,
  getDrivers,
  getRiders,
  getAdminTransactions,
  getCriticalityCases,
  getPromotions,
  getMarketingShowcases,
  getFleets,
  getCompanies,
  getLiveRides,
  getFinanceOverview,
  getDriverFinancialPositions,
  getDriverDisbursements,
  searchAdminWallets,
} from '../api';
import { getPrimaryAdminRole, hasAnyAdminTier, hasAdminTier } from '../utils/admin-access';
import { adminQueryKeys, adminPollingTiers } from '../utils/admin-query';
import { formatDate } from '../utils/formatters';
import './layout.css';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import MonetizationOnOutlinedIcon from '@mui/icons-material/MonetizationOnOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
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
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import RefreshIcon from '@mui/icons-material/Refresh';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import { usePageRefresh } from '../context/page-refresh-context';
import { GlobalSearchModal } from './global-search-modal';
import { SearchInputControl } from './form-controls';
import { 
  // EcorideMenuIcon,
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

function renderNavIcon(icon: NavIcon) {
  const Icon = icon;
  return <Icon sx={{ fontSize: 16 }} className="flex-shrink-0 justify-center items-center" />;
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

  return amount.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export default function Layout() {
  const portalName = isCorporatePortal ? "Corporate Portal" : "Admin Portal";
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

  const { isRefreshing, refreshPageData } = usePageRefresh();
  const { canReplay, replayCurrentTour } = usePageTour();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
  const sidebarNavRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const updateMedia = (e: MediaQueryListEvent | MediaQueryList) => setIsDesktop(e.matches);
    updateMedia(media);
    if (media.addEventListener) {
      media.addEventListener('change', updateMedia);
      return () => media.removeEventListener('change', updateMedia);
    } else {
      media.addListener(updateMedia);
      return () => media.removeListener(updateMedia);
    }
  }, []);

  const isCollapsed = isDesktop && sidebarCollapsed;

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Group expansion states
  const [criticalActionsExpanded, setCriticalActionsExpanded] = useState(true);
  const [userCentreExpanded, setUserCentreExpanded] = useState(true);
  const [financesExpanded, setFinancesExpanded] = useState(true);
  const [ridesActivityExpanded, setRidesActivityExpanded] = useState(true);
  const [servicesExpanded, setServicesExpanded] = useState(true);
  const [controlCentreExpanded, setControlCentreExpanded] = useState(true);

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
    enabled: isAdminTier,
  });

  const { data: upcomingCalendarCountData } = useQuery({
    queryKey: adminQueryKeys.shell.upcomingCalendar,
    queryFn: getAdminUpcomingCalendarCount,
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
    enabled: showOperationalBadges,
  });

  // Additional Queries for counts requested by the user
  const { data: driversCountData } = useQuery({
    queryKey: ['adminCountDrivers'],
    queryFn: () => getDrivers({ pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: ridersCountData } = useQuery({
    queryKey: ['adminCountRiders'],
    queryFn: () => getRiders({ pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: transactionsCountData } = useQuery({
    queryKey: ['adminCountTransactions'],
    queryFn: () => getAdminTransactions({ pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: criticalityCountData } = useQuery({
    queryKey: ['adminCountCriticality'],
    queryFn: () => getCriticalityCases({ pageSize: 100 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: promotionsCountData } = useQuery({
    queryKey: ['adminCountPromotions'],
    queryFn: () => getPromotions(true),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: marketingShowcasesCountData } = useQuery({
    queryKey: ['adminCountMarketingShowcases'],
    queryFn: () => getMarketingShowcases(true),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: fleetsCountData } = useQuery({
    queryKey: ['adminCountFleets'],
    queryFn: () => getFleets(),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: companiesCountData } = useQuery({
    queryKey: ['adminCountCompanies'],
    queryFn: () => getCompanies(),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: ridesCountData } = useQuery({
    queryKey: ['adminCountRidesTotal'],
    queryFn: () => getLiveRides({ pageSize: 1, liveOnly: false }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  // Separate sub-queries for normal and corporate rides totals
  const { data: normalRidesData } = useQuery({
    queryKey: ['adminCountNormalRides'],
    queryFn: () => getLiveRides({ pageSize: 1, limit: 1, liveOnly: false, scope: 'normal' }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: corporateRidesData } = useQuery({
    queryKey: ['adminCountCorporateRides'],
    queryFn: () => getLiveRides({ pageSize: 1, limit: 1, liveOnly: false, scope: 'corporate' }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: walletsCountData } = useQuery({
    queryKey: ['adminCountWallets'],
    queryFn: () => searchAdminWallets({ pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  // Queries for Total Revenue and Owed/Owing/Needs Attention Driver counts
  const { data: financeOverviewData } = useQuery({
    queryKey: ['adminFinanceOverviewSummary'],
    queryFn: () => getFinanceOverview(),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: driverPositionsOwedData } = useQuery({
    queryKey: ['driverFinancialPositionsCount', 'owed'],
    queryFn: () => getDriverFinancialPositions({ position: 'owed', page: 1, pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: driverPositionsOwingData } = useQuery({
    queryKey: ['driverFinancialPositionsCount', 'owing'],
    queryFn: () => getDriverFinancialPositions({ position: 'owing', page: 1, pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  const { data: disbursementsRequiresReviewData } = useQuery({
    queryKey: ['driverDisbursementsCount', 'requires_review'],
    queryFn: () => getDriverDisbursements({ status: 'requires_review', pageSize: 1 }),
    staleTime: adminPollingTiers.standard,
    enabled: isAdminTier,
  });

  // Derived state
  const pendingVehicleRequestCount = pendingVehicleRequestsCountData?.count ?? 0;
  const pendingApprovalCount =
    (pendingApprovalsCountData?.count ?? 0) +
    (pendingDocumentsCountData?.count ?? 0) +
    (pendingCorporateCountData?.count ?? 0) +
    pendingVehicleRequestCount;
  const unreadMessageCount = isAdminTier ? unreadMessageCountData?.count ?? 0 : 0;
  const weeklyCalendarEventCount = upcomingCalendarCountData?.count ?? 0;
  const unifiedUnreadCount = Math.max(unreadMessageCount, unreadCount);

  // Compute normal vs corporate rides counts
  const normalRidesCount = useMemo(() => {
    return normalRidesData?.totalCount ?? 0;
  }, [normalRidesData]);

  const corporateRidesCount = useMemo(() => {
    return corporateRidesData?.totalCount ?? 0;
  }, [corporateRidesData]);

  // Total Revenue value derived from headline metrics
  const totalRevenue = useMemo(() => {
    const grossRev = financeOverviewData?.headlineMetrics?.find(m => m.key === 'gross_revenue' || m.key === 'total_revenue' || m.label.toLowerCase().includes('revenue'));
    return grossRev ? Math.round(grossRev.currentValue) : 0;
  }, [financeOverviewData]);
  const totalRevenueLabel = formatCompactRevenue(totalRevenue);

  // Count of owed / owing / needs attention drivers
  const owedOrOwingDriversCount = useMemo(() => {
    const owedVal = driverPositionsOwedData?.totalCount ?? 0;
    const owingVal = driverPositionsOwingData?.totalCount ?? 0;
    const reviewVal = disbursementsRequiresReviewData?.totalCount ?? 0;
    return owedVal + owingVal + reviewVal;
  }, [driverPositionsOwedData, driverPositionsOwingData, disbursementsRequiresReviewData]);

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

  useEffect(() => {
    const sidebarNav = sidebarNavRef.current;
    if (!sidebarNav) return;

    const animationFrame = window.requestAnimationFrame(() => {
      const activeLink = sidebarNav.querySelector<HTMLElement>('[data-sidebar-active="true"]');
      if (!activeLink) return;

      const sidebarBounds = sidebarNav.getBoundingClientRect();
      const activeLinkBounds = activeLink.getBoundingClientRect();
      const revealMargin = 12;
      const visibleTop = sidebarBounds.top + revealMargin;
      const visibleBottom = sidebarBounds.bottom - revealMargin;
      let nextScrollTop = sidebarNav.scrollTop;

      if (activeLinkBounds.top < visibleTop) {
        nextScrollTop -= visibleTop - activeLinkBounds.top;
      } else if (activeLinkBounds.bottom > visibleBottom) {
        nextScrollTop += activeLinkBounds.bottom - visibleBottom;
      } else {
        return;
      }

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      sidebarNav.scrollTo({
        top: Math.max(0, nextScrollTop),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [pageTransitionKey, mobileMenuOpen]);

  // Navigation items are rendered dynamically using custom lists below.

  const handleNotificationSelect = (notification: AdminNotification) => {
    markNotificationRead(notification.id);
    setIsNotificationCenterOpen(false);

    const target = `/messages?messageId=${encodeURIComponent(notification.id)}`;
    if (target !== `${location.pathname}${location.search}`) {
      navigate(target);
    }
  };

  // Derive counts for the sidebar bubbles requested
  const totalDrivers = driversCountData?.totalCount ?? 0;
  const totalRiders = ridersCountData?.totalCount ?? 0;
  const totalTransactions = transactionsCountData?.totalCount ?? 0;
  const totalWallets = walletsCountData?.metrics?.totalUserWallets ?? walletsCountData?.totalCount ?? 0;
  const totalCriticality = useMemo(() => {
    if (!criticalityCountData?.items) return 0;
    return criticalityCountData.items.filter(item => 
      !item.assignedTo && !['resolved', 'dismissed'].includes(item.status)
    ).length;
  }, [criticalityCountData]);
  const activePromotions = useMemo(() => {
    if (!promotionsCountData) return 0;
    return promotionsCountData.filter(p => p.isActive).length;
  }, [promotionsCountData]);
  const activeMarketingShowcases = useMemo(() => {
    if (!marketingShowcasesCountData) return 0;
    return marketingShowcasesCountData.filter(m => m.isActive).length;
  }, [marketingShowcasesCountData]);
  const activeFleets = useMemo(() => {
    if (!fleetsCountData) return 0;
    return fleetsCountData.filter(f => f.isActive).length;
  }, [fleetsCountData]);
  const totalCompanies = companiesCountData?.length ?? 0;
  const totalRidesAllStatuses = ridesCountData?.totalCount ?? 0;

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
          data-tour="app-navigation"
          className={`
          fixed inset-y-0 left-0 z-[1300] flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden
          w-64 ${isCollapsed ? 'lg:w-16' : 'lg:w-64'}
          bg-white text-slate-900 border-r border-border
          lg:static lg:z-auto lg:h-full
          transform transition-all duration-200 ease-in-out
          lg:overflow-hidden
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Sidebar Header */}
        <div className="flex py-5 border-b border-border shrink-0 items-center justify-between px-4 transition-all">
          {!isCollapsed && (
            <div className="flex items-center ml-2 gap-2">
              <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                <img src="/ecoride.svg" alt="Ecoride" className="h-8 w-8 object-contain" />
              </div>
              <span className="mt-0.5 font-semibold text-foreground text-base">{portalName}</span>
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
            title={isDesktop ? (isCollapsed ? 'Expand sidebar' : 'Collapse sidebar') : 'Close navigation menu'}
          >
            {isDesktop ? (
              isCollapsed ? <KeyboardDoubleArrowRightOutlinedIcon sx={{ fontSize: 16 }} /> : <KeyboardDoubleArrowLeftOutlinedIcon sx={{ fontSize: 16 }} />
            ) : (
              <KeyboardDoubleArrowLeftOutlinedIcon sx={{ fontSize: 16 }} />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav ref={sidebarNavRef} className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain py-4 space-y-3">
          {isCorporateAdmin ? (
            <>
              <div className="space-y-0">
                <SidebarNavLink to="/" end collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(DashboardOutlinedIcon)}
                  {!isCollapsed && <span>Dashboard</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/company-detail" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(BusinessOutlinedIcon)}
                  {!isCollapsed && <span>Company Profile</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/company-rides" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(LocalTaxiOutlinedIcon)}
                  {!isCollapsed && <span>Ride History</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/company-spending" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(MonetizationOnOutlinedIcon)}
                  {!isCollapsed && <span>Departmental Spending</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/company-employees" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(GroupOutlinedIcon)}
                  {!isCollapsed && <span>Employees</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/company-drivers" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(BadgeOutlinedIcon)}
                  {!isCollapsed && <span>Our Drivers</span>}
                </SidebarNavLink>
                {/* <SidebarNavLink to="/company-workforce" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(CommuteOutlinedIcon)}
                  {!isCollapsed && <span>Workforce & Safety</span>}
                </SidebarNavLink> */}
                <SidebarNavLink to="/company-policies" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(SettingsSuggestOutlinedIcon)}
                  {!isCollapsed && <span>Policies & Budgets</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/company-billing" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(ReceiptLongOutlinedIcon)}
                  {!isCollapsed && <span>Billing & Reports</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/messages" collapsed={isCollapsed} badge={unifiedUnreadCount} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(MailOutlineOutlinedIcon)}
                  {!isCollapsed && <span>Messages</span>}
                </SidebarNavLink>
              </div>
            </>
          ) : isFleetManager ? (
            <>
              <div className="space-y-0">
                <SidebarNavLink to="/" end collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(DashboardOutlinedIcon)}
                  {!isCollapsed && <span>Dashboard</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/drivers" collapsed={isCollapsed} activeOverride={driversNavActive} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(GroupOutlinedIcon)}
                  {!isCollapsed && <span>Fleet Drivers</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/pending-approvals?tab=vehicles" collapsed={isCollapsed} badge={pendingVehicleRequestCount} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(BadgeOutlinedIcon)}
                  {!isCollapsed && <span>Vehicle Requests</span>}
                </SidebarNavLink>
                <SidebarNavLink to="/messages" collapsed={isCollapsed} badge={unifiedUnreadCount} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(MailOutlineOutlinedIcon)}
                  {!isCollapsed && <span>Messages</span>}
                </SidebarNavLink>
              </div>
            </>
          ) : (
            <>
              {/* Standard full admin nav */}
              <div className="space-y-0">
                <SidebarNavLink to="/" end collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(DashboardOutlinedIcon)}
                  {!isCollapsed && <span>Dashboard</span>}
                </SidebarNavLink>

                <SidebarNavLink to="/calendar" collapsed={isCollapsed} badge={weeklyCalendarEventCount} onClick={() => setMobileMenuOpen(false)}>
                  {renderNavIcon(CalendarTodayOutlinedIcon)}
                  {!isCollapsed && <span>Schedules</span>}
                </SidebarNavLink>
              </div>

              {/* Accordion: Critical Actions */}
              <div className="space-y-0">
                <button
                  onClick={() => setCriticalActionsExpanded(!criticalActionsExpanded)}
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Critical Actions</span>
                  {criticalActionsExpanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                </button>
                {criticalActionsExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink to="/pending-approvals" collapsed={isCollapsed} badge={pendingApprovalCount} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(HowToRegOutlinedIcon)}
                      {!isCollapsed && <span>Pending Approvals</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/criticality" collapsed={isCollapsed} badge={totalCriticality} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(WarningAmberOutlinedIcon)}
                      {!isCollapsed && <span>Criticality Centre</span>}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: User Centre */}
              <div className="space-y-0">
                <button
                  onClick={() => setUserCentreExpanded(!userCentreExpanded)}
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>User Centre</span>
                  {userCentreExpanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                </button>
                {userCentreExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink to="/drivers" collapsed={isCollapsed} badge={totalDrivers} activeOverride={driversNavActive} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(GroupOutlinedIcon)}
                      {!isCollapsed && <span>Drivers</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/riders" collapsed={isCollapsed} badge={totalRiders} activeOverride={ridersNavActive} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(GroupOutlinedIcon)}
                      {!isCollapsed && <span>Riders</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/drivers/new" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(PersonAddAltOutlinedIcon)}
                      {!isCollapsed && <span>Register Driver</span>}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Finances */}
              <div className="space-y-0">
                <button
                  onClick={() => setFinancesExpanded(!financesExpanded)}
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Finances</span>
                  {financesExpanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                </button>
                {financesExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink to="/finances" end collapsed={isCollapsed} badge={totalRevenueLabel} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(MonetizationOnOutlinedIcon)}
                      {!isCollapsed && <span>Summary</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/finances/transactions" collapsed={isCollapsed} badge={totalTransactions} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(ReceiptLongOutlinedIcon)}
                      {!isCollapsed && <span>Transactions</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/finances/disbursements" collapsed={isCollapsed} badge={owedOrOwingDriversCount} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(AccountBalanceWalletOutlinedIcon)}
                      {!isCollapsed && <span>Driver Disbursements</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/admin/wallets" collapsed={isCollapsed} badge={totalWallets} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(AccountBalanceWalletOutlinedIcon)}
                      {!isCollapsed && <span>Wallet Audit</span>}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Rides Activity right below Critical Actions, User Centre, and Finances */}
              <div className="space-y-0">
                <button
                  onClick={() => setRidesActivityExpanded(!ridesActivityExpanded)}
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Rides Activity ({totalRidesAllStatuses})</span>
                  {ridesActivityExpanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                </button>
                {ridesActivityExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink to="/rides-activity?scope=normal" collapsed={isCollapsed} badge={normalRidesCount} activeOverride={location.pathname === '/rides-activity' && (location.search.includes('scope=normal') || !location.search.includes('scope=corporate'))} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(LocalTaxiOutlinedIcon)}
                      {!isCollapsed && <span>Normal & Fast Rides</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/rides-activity?scope=corporate" collapsed={isCollapsed} badge={corporateRidesCount} activeOverride={location.pathname === '/rides-activity' && location.search.includes('scope=corporate')} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(LocalTaxiOutlinedIcon)}
                      {!isCollapsed && <span>Corporate Rides</span>}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Services */}
              <div className="space-y-0">
                <button
                  onClick={() => setServicesExpanded(!servicesExpanded)}
                  className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                >
                  <span>Services</span>
                  {servicesExpanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                </button>
                {servicesExpanded && (
                  <div className="space-y-0">
                    <SidebarNavLink to="/promotions" collapsed={isCollapsed} badge={activePromotions} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(LocalOfferOutlinedIcon)}
                      {!isCollapsed && <span>Promotions</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/marketing-showcases" collapsed={isCollapsed} badge={activeMarketingShowcases} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(CampaignOutlinedIcon)}
                      {!isCollapsed && <span>Marketing Showcases</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/fleets" collapsed={isCollapsed} badge={activeFleets} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(CommuteOutlinedIcon)}
                      {!isCollapsed && <span>Fleets</span>}
                    </SidebarNavLink>
                    <SidebarNavLink to="/corporate" collapsed={isCollapsed} badge={totalCompanies} onClick={() => setMobileMenuOpen(false)}>
                      {renderNavIcon(BusinessOutlinedIcon)}
                      {!isCollapsed && <span>Corporate</span>}
                    </SidebarNavLink>
                  </div>
                )}
              </div>

              {/* Accordion: Control Centre */}
              {(isSuperAdmin || isAdminTier) && (
                <div className="space-y-0">
                  <button
                    onClick={() => setControlCentreExpanded(!controlCentreExpanded)}
                    className={`mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between px-4 py-2 text-left text-xs text-teal-600 font-semibold hover:text-foreground ${isCollapsed ? 'hidden' : ''}`}
                  >
                    <span>Control Centre</span>
                    {controlCentreExpanded ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
                  </button>
                  {controlCentreExpanded && (
                    <div className="space-y-0">
                      {isSuperAdmin && (
                        <SidebarNavLink to="/super-admin" collapsed={isCollapsed} activeOverride={superAdminNavActive} onClick={() => setMobileMenuOpen(false)}>
                          {renderNavIcon(ShieldOutlinedIcon)}
                          {!isCollapsed && <span>Super Admin</span>}
                        </SidebarNavLink>
                      )}
                      {isAdminTier && (
                        <>
                          <SidebarNavLink to="/system-configs" collapsed={isCollapsed} onClick={() => setMobileMenuOpen(false)}>
                            {renderNavIcon(SettingsSuggestOutlinedIcon)}
                            {!isCollapsed && <span>System Configs</span>}
                          </SidebarNavLink>
                          <SidebarNavLink to="/messages" collapsed={isCollapsed} badge={unifiedUnreadCount} onClick={() => setMobileMenuOpen(false)}>
                            {renderNavIcon(MailOutlineOutlinedIcon)}
                            {!isCollapsed && <span>Messages</span>}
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
        <div className={`border-t border-border shrink-0 p-3 ${isCollapsed ? 'p-2' : ''}`}>
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              navigate('/account');
            }}
            className={`w-full flex items-center gap-3 rounded-md border border-transparent transition-colors ${
              accountNavActive
                ? 'bg-teal-300 text-slate-900 border-teal-300'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            } ${isCollapsed ? 'justify-center p-2' : 'px-4 py-2'}`}
            title="Account settings"
          >
            {/* Picture or initials */}
            <div className={`${isCollapsed ? 'w-8 h-8' : 'w-8 h-8'} bg-muted rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden`}>
              {user?.profilePictureUrl ? (
                <img src={user.profilePictureUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs font-medium">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </span>
              )}
            </div>
            {!isCollapsed && (
              <div className="text-left min-w-0">
                <div className="text-xs font-semibold text-foreground truncate">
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
        {/* Top Header Bar (Unified for Desktop & Mobile - Matching Requested Screenshot Design) */}
        <header data-tour="app-shell-actions" className="sticky top-0 z-20 flex py-5 shrink-0 items-center justify-between border-b border-border bg-card px-5 backdrop-blur-md">
          {/* Left: Navigation Toggle & Search Bar Trigger */}
          <div className="flex items-center gap-3 min-w-0">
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
              <ArrowBackOutlinedIcon sx={{ fontSize: 16 }} />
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
            <div className=' hidden lg:block'>
              <button
                type="button"
                onClick={refreshPageData}
                disabled={isRefreshing}
                className="btn-secondary flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-foreground transition shadow-sm disabled:opacity-70"
                title="Refresh page level data"
              >
                <RefreshIcon sx={{ fontSize: 16 }} className={isRefreshing ? 'animate-spin text-primary' : ''} />
                <span className="hidden sm:inline">Refresh Data</span>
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
              <HelpOutlineOutlinedIcon sx={{ fontSize: 16 }} />
              <span className="hidden sm:inline">Page guide</span>
            </button>

            {/* Notification Bell Trigger */}
            <button
              type="button"
              onClick={() => setIsNotificationCenterOpen((current) => !current)}
              className="btn-secondary-round items-center justify-center rounded-lg border border-border/80 bg-background text-foreground shadow-sm transition hover:bg-muted"
              aria-label="Open notification center"
            >
              <EcorideNotificationsActiveIcon sx={{ fontSize: 16 }} />
              {unifiedUnreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-semibold text-white shadow-sm">
                  {unifiedUnreadCount}
                </span>
              ) : null}
            </button>

            {/* Account Quick Avatar */}
            <button
              type="button"
              onClick={isDesktop 
                ? () => navigate('/account') 
                : () => setMobileMenuOpen(true)
              }
              className="btn-clear overflow-hidden hover:ring-2 hover:ring-primary/40 transition"
              title="Account settings"
            >
              {user?.profilePictureUrl ? (
                <img src={user.profilePictureUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs font-semibold text-foreground">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </span>
              )}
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
        <main data-tour="page-content" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 lg:p-5">
          <div className="min-w-0 max-w-full">
            <div key={pageTransitionKey} className="admin-page-transition">
              <Outlet />
            </div>
          </div>
        </main>

        {/* Global Command Palette / Search Modal */}
        <GlobalSearchModal isOpen={isSearchModalOpen} onClose={() => setIsSearchModalOpen(false)} />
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
          <p className="text-xs font-medium text-slate-900">Admin Notifications</p>
          <p className="text-xs text-slate-500">{unreadCount} unread</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onMarkAllRead} className="text-xs font-medium text-primary hover:opacity-80">
            Mark all read
          </button>
          <button type="button" onClick={onClear} className="text-xs font-medium text-teal-500 font-semibold hover:text-foreground">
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
            <p className="text-xs font-medium text-slate-700">No notifications yet.</p>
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
                    <p className="text-xs font-medium text-slate-900">{notification.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatNotificationTimestamp(notification.createdAt)}</p>
                  </div>
                  {!notification.isRead ? <span className="mt-1 h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                </div>
                <p className="text-xs leading-5 text-slate-600">{notification.message}</p>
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
function isSidebarRouteActive(pathname: string, destination: string, end = false): boolean {
  const destinationPathname = destination.split(/[?#]/, 1)[0] || '/';
  const normalizedPathname = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const normalizedDestination = destinationPathname.length > 1
    ? destinationPathname.replace(/\/+$/, '')
    : destinationPathname;

  if (end) return normalizedPathname === normalizedDestination;
  return normalizedPathname === normalizedDestination
    || normalizedPathname.startsWith(`${normalizedDestination}/`);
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
  const computedIsActive = activeOverride ?? isSidebarRouteActive(location.pathname, to, end);

  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      aria-current={computedIsActive ? 'page' : false}
      data-sidebar-active={computedIsActive ? 'true' : undefined}
      className={`
        relative mx-3 flex items-center gap-3 rounded-md border px-4 py-2.5 text-xs transition-all
        ${collapsed ? 'justify-center px-2' : ''}
        ${computedIsActive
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
