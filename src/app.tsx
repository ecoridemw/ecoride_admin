import { AdminDialogProvider } from './context/admin-dialog-context';
import { lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/auth-context';
import { SignalRProvider } from './context/signal-r-context';
import { LiveChatProvider } from './context/live-chat-context';
import { PageRefreshProvider } from './context/page-refresh-context';
import AuthLayout from './components/auth-layout';
import Layout from './components/layout';
import LoginPage from './pages/root/login-page';
import ForgotPasswordPage from './pages/root/forgot-password-page';
import AdminCredentialResetPage from './pages/root/admin-credential-reset-page';
// import CorporateAdminWorkforcePage from './pages/corporate/corporate-admin-workforce-page';
import {
  getPrimaryAdminRole,
  hasAdminTier,
  hasAnyAdminTier,
} from './utils/admin-access';
import {
  isCorporatePortal,
  isExpectedCorporateHost,
  isPortalCompatibleUser,
} from './config/portal-scope';
import { CorporateReportingProvider } from './context/corporate-reporting-context';
import { AuthenticatedPageTourProvider } from './tours/page-tour-provider';

// Route-level code splitting: every authenticated page loads on first visit.
// Login, forgot-password and credential-reset stay eager for first paint.
const DashboardPage = lazy(() => import('./pages/root/dashboard-page'));
const LiveChatPage = lazy(() => import('./pages/live-chat/live-chat-page'));
const AnalyticsPage = lazy(() => import('./pages/analytics/analytics-page'));
const CalendarPage = lazy(() => import('./pages/rides/calendar-page'));
const VehiclesPage = lazy(() => import('./pages/user-centre/vehicles-page'));
const DriversPage = lazy(() => import('./pages/user-centre/drivers-page'));
const RidersPage = lazy(() => import('./pages/user-centre/riders-page'));
const RelationsPage = lazy(() => import('./pages/user-centre/relations-page'));
const SessionsPage = lazy(() => import('./pages/user-centre/sessions-page'));
const DeactivatedDriversPage = lazy(
  () => import('./pages/user-centre/deactivated-drivers-page'),
);
const DriverDetailPage = lazy(
  () => import('./pages/user-centre/driver-detail-page'),
);
const DriverLiveTrackingPage = lazy(
  () => import('./pages/user-centre/driver-live-tracking-page'),
);
const RegisterDriverPage = lazy(
  () => import('./pages/user-centre/register-driver-page'),
);
const PendingDriversPage = lazy(
  () => import('./pages/user-centre/pending-drivers-page'),
);
const GrantAdminPage = lazy(
  () => import('./pages/user-centre/grant-admin-page'),
);
const SuperAdminPage = lazy(
  () => import('./pages/user-centre/super-admin-page'),
);
const AccountSettingsPage = lazy(
  () => import('./pages/settings/account-settings-page'),
);
const PromotionsPage = lazy(() => import('./pages/services/promotions-page'));
const DriverPromotionsPage = lazy(
  () => import('./pages/services/driver-promotions-page'),
);
const RewardsPage = lazy(() => import('./pages/services/rewards-page'));
const ReferralsPage = lazy(() => import('./pages/services/referrals-page'));
const PlacesPage = lazy(() => import('./pages/services/places-page'));
const MarketingShowcasesPage = lazy(
  () => import('./pages/services/marketing-showcases-page'),
);
const FleetsPage = lazy(() => import('./pages/services/fleets-page'));
const CorporatePage = lazy(() => import('./pages/corporate/corporate-page'));
const CorporateCompanyDetailPage = lazy(
  () => import('./pages/corporate/corporate-company-detail-page'),
);
const CorporateAdminDashboardPage = lazy(
  () => import('./pages/corporate/corporate-admin-dashboard-page'),
);
const CorporateAdminRidesPage = lazy(
  () => import('./pages/corporate/corporate-admin-rides-page'),
);
const CorporateAdminDriversPage = lazy(
  () => import('./pages/corporate/corporate-admin-drivers-page'),
);
const CorporateAdminDepartmentSpendingPage = lazy(
  () => import('./pages/corporate/corporate-admin-department-spending-page'),
);
const CorporateAdminEmployeesPage = lazy(
  () => import('./pages/corporate/corporate-admin-employees-page'),
);
const CorporateAdminControlsPage = lazy(
  () => import('./pages/corporate/corporate-admin-controls-page'),
);
const CorporateAdminFinancePage = lazy(
  () => import('./pages/corporate/corporate-admin-finance-page'),
);
const FleetManagerDashboardPage = lazy(
  () => import('./pages/services/fleet-manager-dashboard-page'),
);
const FinancesPage = lazy(() => import('./pages/finances/finances-page'));
const DisbursementsPage = lazy(
  () => import('./pages/finances/disbursements-page'),
);
const SystemConfigsPage = lazy(
  () => import('./pages/settings/system-configs-page'),
);
const ExternalBalancesPage = lazy(
  () => import('./pages/settings/external-balances-page'),
);
const AdminActionsPage = lazy(
  () => import('./pages/settings/admin-actions-page'),
);
const SystemMessagesPage = lazy(
  () => import('./pages/services/system-messages-page'),
);
const MarketingMessagesPage = lazy(
  () => import('./pages/services/marketing-messages-page'),
);
const RidesActivityPage = lazy(
  () => import('./pages/rides/rides-activity-page'),
);
const AllTransactionsPage = lazy(
  () => import('./pages/finances/all-transactions-page'),
);
const CriticalityCentrePage = lazy(
  () => import('./pages/services/criticality-centre-page'),
);
const FareDisputesPage = lazy(
  () => import('./pages/services/fare-disputes-page'),
);
const FareDisputeNewPage = lazy(
  () => import('./pages/services/fare-dispute-new-page'),
);
const FareDisputeGuidePage = lazy(
  () => import('./pages/services/fare-dispute-guide-page'),
);
const FareDisputeDetailPage = lazy(
  () => import('./pages/services/fare-dispute-detail-page'),
);
const AdminWalletAuditPage = lazy(
  () => import('./pages/finances/admin-wallet-audit-page'),
);

function DeploymentConfigurationGate({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isCorporatePortal && !isExpectedCorporateHost()) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 p-5 text-white">
        <section className="max-w-lg rounded-2xl border border-red-400/30 bg-slate-900 p-5 text-center shadow-2xl">
          <h1 className="text-xl font-medium">
            Corporate portal configuration error
          </h1>
          <p className="mt-3 text-sm text-slate-300">
            This corporate build is not running on its configured hostname.
            Access has been disabled.
          </p>
        </section>
      </main>
    );
  }
  return children;
}

function CorporatePortalRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return isCorporatePortal &&
    isExpectedCorporateHost() &&
    isPortalCompatibleUser(user) ? (
    children
  ) : (
    <Navigate
      to="/"
      replace
    />
  );
}

function OperationsPortalRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return !isCorporatePortal && isPortalCompatibleUser(user) ? (
    children
  ) : (
    <Navigate
      to="/"
      replace
    />
  );
}

function AdminTierRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return !isCorporatePortal &&
    hasAnyAdminTier(user, ['admin', 'super_admin']) ? (
    children
  ) : (
    <Navigate
      to="/"
      replace
    />
  );
}

function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return !isCorporatePortal && hasAdminTier(user, 'super_admin') ? (
    children
  ) : (
    <Navigate
      to="/"
      replace
    />
  );
}

function GrantAdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const role = getPrimaryAdminRole(user);
  const canGrant = isCorporatePortal
    ? isExpectedCorporateHost() &&
      role === 'corporate_admin' &&
      Boolean(user?.companyId)
    : role === 'super_admin';
  return canGrant ? (
    children
  ) : (
    <Navigate
      to="/"
      replace
    />
  );
}

// Old /messages links (for example notification links with ?messageId=) open System Messages.
function MessagesRedirect() {
  const { search } = useLocation();
  return (
    <Navigate
      to={{ pathname: '/messages/system', search }}
      replace
    />
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  // Another tab can change who is signed in. Nothing that was open may stay for the next person.
  return (
    <SignalRProvider key={user?.id}>
      <LiveChatProvider>{children}</LiveChatProvider>
    </SignalRProvider>
  );
}

// Component that renders appropriate dashboard based on admin role
function RoleBasedDashboard() {
  const { user } = useAuth();
  const primaryAdminRole = getPrimaryAdminRole(user);

  if (isCorporatePortal && primaryAdminRole === 'corporate_admin') {
    return <CorporateAdminDashboardPage />;
  }

  if (primaryAdminRole === 'fleet_manager') {
    return <FleetManagerDashboardPage />;
  }

  // Default dashboard for super_admin and admin
  return <DashboardPage />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route
          path="/login"
          element={<LoginPage />}
        />
        <Route
          path="/forgot-password"
          element={<ForgotPasswordPage />}
        />
        <Route
          path="/login/reset-credentials"
          element={<AdminCredentialResetPage />}
        />
      </Route>
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AuthenticatedPageTourProvider>
              <Layout />
            </AuthenticatedPageTourProvider>
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={<RoleBasedDashboard />}
        />
        <Route
          path="live-chat"
          element={
            <AdminTierRoute>
              <LiveChatPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="calendar"
          element={
            <OperationsPortalRoute>
              <CalendarPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="analytics"
          element={
            <AdminTierRoute>
              <AnalyticsPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="account"
          element={<AccountSettingsPage />}
        />
        <Route
          path="pending-approvals"
          element={
            <OperationsPortalRoute>
              <PendingDriversPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="drivers"
          element={
            <OperationsPortalRoute>
              <DriversPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="vehicles"
          element={
            <AdminTierRoute>
              <VehiclesPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="riders"
          element={
            <OperationsPortalRoute>
              <RidersPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="relations"
          element={
            <AdminTierRoute>
              <RelationsPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="sessions"
          element={
            <SuperAdminRoute>
              <SessionsPage />
            </SuperAdminRoute>
          }
        />
        <Route
          path="drivers/deactivated"
          element={
            <OperationsPortalRoute>
              <DeactivatedDriversPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="drivers/new"
          element={
            <OperationsPortalRoute>
              <RegisterDriverPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="drivers/:id/live-tracking"
          element={
            <AdminTierRoute>
              <DriverLiveTrackingPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="drivers/:id"
          element={
            <OperationsPortalRoute>
              <DriverDetailPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="promotions"
          element={
            <OperationsPortalRoute>
              <PromotionsPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="driver-promotions"
          element={
            <SuperAdminRoute>
              <DriverPromotionsPage />
            </SuperAdminRoute>
          }
        />
        <Route
          path="rewards"
          element={
            <OperationsPortalRoute>
              <RewardsPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="referrals"
          element={
            <AdminTierRoute>
              <ReferralsPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="marketing-showcases"
          element={
            <AdminTierRoute>
              <MarketingShowcasesPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="places"
          element={
            <AdminTierRoute>
              <PlacesPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="finances"
          element={
            <OperationsPortalRoute>
              <FinancesPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="messages"
          element={<MessagesRedirect />}
        />
        <Route
          path="messages/system"
          element={<SystemMessagesPage />}
        />
        <Route
          path="messages/marketing"
          element={
            <AdminTierRoute>
              <MarketingMessagesPage />
            </AdminTierRoute>
          }
        />
        <Route
          path="rides-activity"
          element={
            <OperationsPortalRoute>
              <RidesActivityPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="finances/payments"
          element={
            <OperationsPortalRoute>
              <Navigate
                to="/finances/transactions"
                replace
              />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="finances/transactions"
          element={
            <OperationsPortalRoute>
              <AllTransactionsPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="finances/disbursements"
          element={
            <OperationsPortalRoute>
              <DisbursementsPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="criticality"
          element={
            <OperationsPortalRoute>
              <CriticalityCentrePage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="fare-disputes"
          element={
            <OperationsPortalRoute>
              <FareDisputesPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="fare-disputes/new"
          element={
            <OperationsPortalRoute>
              <FareDisputeNewPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="fare-disputes/guide"
          element={
            <OperationsPortalRoute>
              <FareDisputeGuidePage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="fare-disputes/:caseId"
          element={
            <OperationsPortalRoute>
              <FareDisputeDetailPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="admin/wallets"
          element={
            <OperationsPortalRoute>
              <AdminWalletAuditPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="vehicle-requests"
          element={
            <OperationsPortalRoute>
              <Navigate
                to="/pending-approvals?tab=vehicles"
                replace
              />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="fleets"
          element={
            <OperationsPortalRoute>
              <FleetsPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="corporate"
          element={
            <OperationsPortalRoute>
              <CorporatePage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="corporate/:companyId"
          element={
            <OperationsPortalRoute>
              <CorporateCompanyDetailPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="grant-admin"
          element={
            <GrantAdminRoute>
              <GrantAdminPage />
            </GrantAdminRoute>
          }
        />
        <Route
          path="super-admin"
          element={
            <OperationsPortalRoute>
              <SuperAdminPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="system-configs"
          element={
            <OperationsPortalRoute>
              <SystemConfigsPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="external-balances"
          element={
            <OperationsPortalRoute>
              <ExternalBalancesPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="admin-actions"
          element={
            <OperationsPortalRoute>
              <AdminActionsPage />
            </OperationsPortalRoute>
          }
        />
        {/* Corporate Admin Routes */}
        <Route
          path="company-detail"
          element={
            <CorporatePortalRoute>
              <CorporateCompanyDetailPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-profile"
          element={
            <CorporatePortalRoute>
              <CorporateCompanyDetailPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-rides"
          element={
            <CorporatePortalRoute>
              <CorporateAdminRidesPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-spending"
          element={
            <CorporatePortalRoute>
              <CorporateAdminDepartmentSpendingPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-employees"
          element={
            <CorporatePortalRoute>
              <CorporateAdminEmployeesPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-drivers"
          element={
            <CorporatePortalRoute>
              <CorporateAdminDriversPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-policies"
          element={
            <CorporatePortalRoute>
              <CorporateAdminControlsPage />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-budgets"
          element={
            <CorporatePortalRoute>
              <Navigate
                to="/company-policies"
                replace
              />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-approvals"
          element={
            <CorporatePortalRoute>
              <Navigate
                to="/company-policies"
                replace
              />
            </CorporatePortalRoute>
          }
        />
        <Route
          path="company-billing"
          element={
            <CorporatePortalRoute>
              <CorporateAdminFinancePage />
            </CorporatePortalRoute>
          }
        />
        {/* <Route path="company-workforce" element={<CorporatePortalRoute><CorporateAdminWorkforcePage /></CorporatePortalRoute>} /> */}
        {/* <Route path="company-safety" element={<CorporatePortalRoute><CorporateAdminWorkforcePage /></CorporatePortalRoute>} /> */}
      </Route>
      <Route
        path="*"
        element={
          <Navigate
            to="/"
            replace
          />
        }
      />
    </Routes>
  );
}

function App() {
  return (
    <DeploymentConfigurationGate>
      <AuthProvider>
        <CorporateReportingProvider>
          <PageRefreshProvider>
            <AdminDialogProvider>
              <AppRoutes />
            </AdminDialogProvider>
          </PageRefreshProvider>
        </CorporateReportingProvider>
      </AuthProvider>
    </DeploymentConfigurationGate>
  );
}

export default App;
