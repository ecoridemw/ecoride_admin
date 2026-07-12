import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/auth-context';
import { SignalRProvider } from './context/signal-r-context';
import AuthLayout from './components/auth-layout';
import Layout from './components/layout';
import LoginPage from './pages/login-page';
import ForgotPasswordPage from './pages/forgot-password-page';
import DashboardPage from './pages/dashboard-page';
import CalendarPage from './pages/calendar-page';
import DriversPage from './pages/drivers-page';
import RidersPage from './pages/riders-page';
import DeactivatedDriversPage from './pages/deactivated-drivers-page';
import DriverDetailPage from './pages/driver-detail-page';
import RegisterDriverPage from './pages/register-driver-page';
import PendingDriversPage from './pages/pending-drivers-page';
import GrantAdminPage from './pages/grant-admin-page';
import SuperAdminPage from './pages/super-admin-page';
import AccountSettingsPage from './pages/account-settings-page';
import PromotionsPage from './pages/promotions-page';
import FleetsPage from './pages/fleets-page';
import CorporatePage from './pages/corporate-page';
import CorporateAdminDashboardPage from './pages/corporate-admin-dashboard-page';
import CorporateAdminRidesPage from './pages/corporate-admin-rides-page';
import CorporateAdminDriversPage from './pages/corporate-admin-drivers-page';
import CorporateAdminDepartmentSpendingPage from './pages/corporate-admin-department-spending-page';
import CorporateAdminEmployeesPage from './pages/corporate-admin-employees-page';
import FleetManagerDashboardPage from './pages/fleet-manager-dashboard-page';
import FinancesPage from './pages/finances-page';
import DisbursementsPage from './pages/disbursements-page';
import SystemConfigsPage from './pages/system-configs-page';
import AdminMessagesPage from './pages/admin-messages-page';
import RidesActivityPage from './pages/rides-activity-page';
import AllTransactionsPage from './pages/all-transactions-page';
import CriticalityCentrePage from './pages/criticality-centre-page';
import { getPrimaryAdminRole } from './utils/admin-access';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <SignalRProvider>
      {children}
    </SignalRProvider>
  );
}

// Component that renders appropriate dashboard based on admin role
function RoleBasedDashboard() {
  const { user } = useAuth();
  const primaryAdminRole = getPrimaryAdminRole(user);
  
  if (primaryAdminRole === 'corporate_admin') {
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
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<RoleBasedDashboard />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="account" element={<AccountSettingsPage />} />
        <Route path="pending-approvals" element={<PendingDriversPage />} />
        <Route path="drivers" element={<DriversPage />} />
        <Route path="riders" element={<RidersPage />} />
        <Route path="drivers/deactivated" element={<DeactivatedDriversPage />} />
        <Route path="drivers/new" element={<RegisterDriverPage />} />
        <Route path="drivers/:id" element={<DriverDetailPage />} />
        <Route path="promotions" element={<PromotionsPage />} />
        <Route path="finances" element={<FinancesPage />} />
        <Route path="messages" element={<AdminMessagesPage />} />
        <Route path="rides-activity" element={<RidesActivityPage />} />
        <Route path="finances/payments" element={<Navigate to="/finances/transactions" replace />} />
        <Route path="finances/transactions" element={<AllTransactionsPage />} />
        <Route path="finances/disbursements" element={<DisbursementsPage />} />
        <Route path="criticality" element={<CriticalityCentrePage />} />
        <Route path="vehicle-requests" element={<Navigate to="/pending-approvals?tab=vehicles" replace />} />
        <Route path="fleets" element={<FleetsPage />} />
        <Route path="corporate" element={<CorporatePage />} />
        <Route path="grant-admin" element={<GrantAdminPage />} />
        <Route path="super-admin" element={<SuperAdminPage />} />
        <Route path="system-configs" element={<SystemConfigsPage />} />
        {/* Corporate Admin Routes */}
        <Route path="company-rides" element={<CorporateAdminRidesPage />} />
        <Route path="company-spending" element={<CorporateAdminDepartmentSpendingPage />} />
        <Route path="company-employees" element={<CorporateAdminEmployeesPage />} />
        <Route path="company-drivers" element={<CorporateAdminDriversPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
