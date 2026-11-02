import { AdminDialogProvider } from './context/admin-dialog-context';
import { Routes, Route, Navigate } from 'react-router-dom';
import {
  AuthProvider,
  useAuth,
} from './context/auth-context';
import { SignalRProvider } from './context/signal-r-context';
import { PageRefreshProvider } from './context/page-refresh-context';
import AuthLayout from './components/auth-layout';
import Layout from './components/layout';
import LoginPage from './pages/root/login-page';
import ForgotPasswordPage from './pages/root/forgot-password-page';
import AdminCredentialResetPage from './pages/root/admin-credential-reset-page';
import DashboardPage from './pages/root/dashboard-page';
import AnalyticsPage from './pages/analytics/analytics-page';
import CalendarPage from './pages/rides/calendar-page';
import DriversPage from './pages/user-centre/drivers-page';
import RidersPage from './pages/user-centre/riders-page';
import RelationsPage from './pages/user-centre/relations-page';
import DeactivatedDriversPage from './pages/user-centre/deactivated-drivers-page';
import DriverDetailPage from './pages/user-centre/driver-detail-page';
import DriverLiveTrackingPage from './pages/user-centre/driver-live-tracking-page';
import RegisterDriverPage from './pages/user-centre/register-driver-page';
import PendingDriversPage from './pages/user-centre/pending-drivers-page';
import GrantAdminPage from './pages/user-centre/grant-admin-page';
import SuperAdminPage from './pages/user-centre/super-admin-page';
import AccountSettingsPage from './pages/settings/account-settings-page';
import PromotionsPage from './pages/services/promotions-page';
import RewardsPage from './pages/services/rewards-page';
import ReferralsPage from './pages/services/referrals-page';
import MarketingShowcasesPage from './pages/services/marketing-showcases-page';
import FleetsPage from './pages/services/fleets-page';
import CorporatePage from './pages/corporate/corporate-page';
import CorporateCompanyDetailPage from './pages/corporate/corporate-company-detail-page';
import CorporateAdminDashboardPage from './pages/corporate/corporate-admin-dashboard-page';
import CorporateAdminRidesPage from './pages/corporate/corporate-admin-rides-page';
import CorporateAdminDriversPage from './pages/corporate/corporate-admin-drivers-page';
import CorporateAdminDepartmentSpendingPage from './pages/corporate/corporate-admin-department-spending-page';
import CorporateAdminEmployeesPage from './pages/corporate/corporate-admin-employees-page';
import CorporateAdminControlsPage from './pages/corporate/corporate-admin-controls-page';
import CorporateAdminFinancePage from './pages/corporate/corporate-admin-finance-page';
// import CorporateAdminWorkforcePage from './pages/corporate/corporate-admin-workforce-page';
import FleetManagerDashboardPage from './pages/services/fleet-manager-dashboard-page';
import FinancesPage from './pages/finances/finances-page';
import DisbursementsPage from './pages/finances/disbursements-page';
import SystemConfigsPage from './pages/settings/system-configs-page';
import ExternalBalancesPage from './pages/settings/external-balances-page';
import AdminActionsPage from './pages/settings/admin-actions-page';
import AdminMessagesPage from './pages/services/admin-messages-page';
import RidesActivityPage from './pages/rides/rides-activity-page';
import AllTransactionsPage from './pages/finances/all-transactions-page';
import CriticalityCentrePage from './pages/services/criticality-centre-page';
import FareDisputesPage from './pages/services/fare-disputes-page';
import FareDisputeNewPage from './pages/services/fare-dispute-new-page';
import FareDisputeGuidePage from './pages/services/fare-dispute-guide-page';
import FareDisputeDetailPage from './pages/services/fare-dispute-detail-page';
import AdminWalletAuditPage from './pages/finances/admin-wallet-audit-page';
import {
  getPrimaryAdminRole,
  hasAnyAdminTier,
} from './utils/admin-access';
import {
  isCorporatePortal,
  isExpectedCorporateHost,
  isPortalCompatibleUser,
} from './config/portal-scope';
import { CorporateReportingProvider } from './context/corporate-reporting-context';
import { AuthenticatedPageTourProvider } from './tours/page-tour-provider';

function DeploymentConfigurationGate({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isCorporatePortal && !isExpectedCorporateHost()) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 p-5 text-white">
        <section className="max-w-lg rounded-2xl border border-red-400/30 bg-slate-900 p-5 text-center shadow-2xl">
          <h1 className="text-xl font-semibold">
            Corporate portal configuration error
          </h1>
          <p className="mt-3 text-sm text-slate-300">
            This corporate build is not running on its
            configured hostname. Access has been disabled.
          </p>
        </section>
      </main>
    );
  }
  return children;
}

function CorporatePortalRoute({
  children,
}: {
  children: React.ReactNode;
}) {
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

function OperationsPortalRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  return !isCorporatePortal &&
    isPortalCompatibleUser(user) ? (
    children
  ) : (
    <Navigate
      to="/"
      replace
    />
  );
}

function AdminTierRoute({
  children,
}: {
  children: React.ReactNode;
}) {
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

function GrantAdminRoute({
  children,
}: {
  children: React.ReactNode;
}) {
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

function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading } = useAuth();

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

  return <SignalRProvider>{children}</SignalRProvider>;
}

// Component that renders appropriate dashboard based on admin role
function RoleBasedDashboard() {
  const { user } = useAuth();
  const primaryAdminRole = getPrimaryAdminRole(user);

  if (
    isCorporatePortal &&
    primaryAdminRole === 'corporate_admin'
  ) {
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
          path="finances"
          element={
            <OperationsPortalRoute>
              <FinancesPage />
            </OperationsPortalRoute>
          }
        />
        <Route
          path="messages"
          element={<AdminMessagesPage />}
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
