import { useState, type ReactNode } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSignalR } from '../context/SignalRContext';
import { useQuery } from '@tanstack/react-query';
import { getStats } from '../api';
import './Layout.css';

/**
 * Admin Dashboard Layout with Left Sidebar Navigation
 * Design principles:
 * - Persistent left-hand navigation pane
 * - Rounded, layered surfaces for better hierarchy
 * - Solid fill colors for active states, flat text for secondary
 * - Notification badges for pending approvals
 * - High-contrast, utility-first, professional logistics tool
 * - Pure Red (#FF0000) as the primary functional accent
 */

interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  badge?: number;
  activeOverride?: boolean;
}

export default function Layout() {
  const { user } = useAuth();
  const { isConnected } = useSignalR();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  // Fetch pending approval count for badge
  const { data: stats } = useQuery({
    queryKey: ['adminStats'],
    queryFn: getStats,
    refetchInterval: 30000,
  });

  const pendingApprovalCount = stats?.pendingApprovalCount ?? 0;
  const isCorporateAdmin = user?.adminRole === 'corporate_admin';
  const isFleetManager = user?.adminRole === 'fleet_manager';
  const isAdminTier = user?.adminRole === 'admin' || user?.adminRole === 'super_admin';

  // Keep "View Drivers" active for /drivers and /drivers/:id etc, but NOT for /drivers/new
  const driversNavActive =
    (location.pathname === '/drivers' || location.pathname.startsWith('/drivers/')) &&
    !location.pathname.startsWith('/drivers/new');

  // Full admin nav items (super_admin and admin)
  const fullAdminNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', end: true },
    { to: '/pending-approvals', label: 'Pending Approvals', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', badge: pendingApprovalCount },
    { to: '/drivers/new', label: 'Register Driver', icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z' },
    { to: '/drivers', label: 'View Drivers', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z', activeOverride: driversNavActive },
    { to: '/vehicle-requests', label: 'Vehicle Requests', icon: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l2-2h7a1 1 0 001-1z' },
    { to: '/fleets', label: 'Fleets', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
    { to: '/corporate', label: 'Corporate', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    ...(isAdminTier
      ? [
          {
            to: '/finances',
            label: 'Finances',
            icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-10V6m0 12v2m8-10a8 8 0 11-16 0 8 8 0 0116 0z',
          },
          {
            to: '/promotions',
            label: 'Promotions',
            icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
          },
          {
            to: '/system-configs',
            label: 'System Configs',
            icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.26 2.632 1.732-.203.54.406 1.143.947.923a4.35 4.35 0 005.738 5.738c.22-.548.383-1.15.923-.947 1.472.678 2.672-.089 1.732-2.632.86-.735.194-2.146-1.066-2.573-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 00-1.066-2.573c.94-1.543-.26-3.31-1.732-2.632-.54.203-1.143-.406-.923-.947a4.35 4.35 0 00-5.738-5.738c-.22.548-.383 1.15-.923.947-1.472-.678-2.672.089-1.732 2.632-.86.735-.194 2.146 1.066 2.573z',
          },
        ]
      : []),
  ];

  // Corporate admin nav items (restricted view)
  const corporateAdminNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', end: true },
    { to: '/company-rides', label: 'Ride History', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
    { to: '/company-employees', label: 'Employees', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
    { to: '/company-drivers', label: 'Our Drivers', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z' },
  ];

  // Fleet manager nav items (restricted view)
  const fleetManagerNavItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', end: true },
    { to: '/drivers', label: 'Fleet Drivers', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z', activeOverride: driversNavActive },
    { to: '/vehicle-requests', label: 'Vehicle Requests', icon: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l2-2h7a1 1 0 001-1z' },
  ];

  // Select nav items based on role
  const navItems = isCorporateAdmin 
    ? corporateAdminNavItems 
    : isFleetManager 
      ? fleetManagerNavItems 
      : fullAdminNavItems;

  return (
    <div className="min-h-screen bg-transparent lg:p-4 flex gap-4">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar - Desktop persistent, Mobile sliding */}
      <aside 
        className={`
          fixed lg:static inset-y-0 left-0 z-50
          ${sidebarCollapsed ? 'w-16' : 'w-64'}
          admin-header-bg text-white
          transform transition-all duration-200 ease-in-out
          lg:rounded-[28px] lg:overflow-hidden lg:border lg:border-white/10
          lg:shadow-[0_32px_90px_-56px_rgba(15,23,42,0.82)]
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Sidebar Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/20">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 flex items-center justify-center flex-shrink-0">
                <img src="/ecoride.svg" alt="Ecoride" className="h-7 w-7 object-contain" />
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
        <div className={`px-6 py-3 border-b border-white/20 ${sidebarCollapsed ? 'px-6' : ''}`}>
          <div className="flex items-center gap-2" title={isConnected ? 'Real-time updates active' : 'Connecting...'}>
            <span className={`${sidebarCollapsed ? 'w-3 h-3' : 'w-4 h-4'} rounded-full shadow-[0_0_0_4px_rgba(255,255,255,0.08)] ${isConnected ? 'bg-[#00FF00]' : 'bg-yellow-500 animate-pulse'}`}></span>
            {!sidebarCollapsed && (
              <span className="text-sm font-semibold text-[#00FF00]">{isConnected ? 'Live' : 'Connecting...'}</span>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 py-4 overflow-y-auto space-y-1">
          {navItems.map((item) => (
            <SidebarNavLink
              key={item.to}
              to={item.to}
              end={item.end}
              collapsed={sidebarCollapsed}
              activeOverride={item.activeOverride}
              onClick={() => setMobileMenuOpen(false)}
            >
              <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
              </svg>
              {!sidebarCollapsed && (
                <span className="flex-1 flex items-center justify-between text-xs font-medium">
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span 
                      className={`
                        min-w-[20px] h-5.5 w-5,5 flex items-center justify-center rounded-full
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
                <span className="absolute top-0 right-0 w-2 h-2 bg-[#FF0000]"></span>
              )}
            </SidebarNavLink>
          ))}
        </nav>

        {/* User Section at bottom */}
        <div className={`border-t border-white/20 p-4 ${sidebarCollapsed ? 'p-2' : ''}`}>
          <button
            onClick={() => navigate('/account')}
            className="w-full flex items-center gap-3 p-0 rounded-[18px] hover:bg-white/10 transition-colors"
            title="Account settings"
          >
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
                <div className="text-sm font-medium truncate">
                  {user?.firstName} {user?.lastName}
                </div>
                <div className="text-xs text-gray-400 truncate">{user?.email}</div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:rounded-[28px] lg:border lg:border-white/60 lg:bg-white/55 lg:backdrop-blur-sm lg:shadow-[0_32px_90px_-60px_rgba(15,23,42,0.38)]">
        {/* Mobile Header */}
        <header className="lg:hidden h-16 bg-white/95 backdrop-blur-sm border-b border-gray-200 flex items-center justify-between px-4">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-[14px] hover:bg-gray-100"
            aria-label="Open menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8">
              <img src="/ecoride.svg" alt="Ecoride" className="h-full w-full object-contain" />
            </div>
            <span className="font-bold text-sm">ECORIDE ADMIN</span>
          </div>
          <button
            onClick={() => navigate('/account')}
            className="p-2 rounded-[14px] hover:bg-gray-100"
            title="Account"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </button>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto lg:rounded-[28px]">
          <div className="p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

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
            ? 'bg-[#FF0000] text-white shadow-[0_18px_40px_-26px_rgba(220,38,38,0.85)]' 
            : 'text-white/90 hover:bg-white/10 hover:text-white'
          }
        `;
      }}
    >
      {children}
    </NavLink>
  );
}
