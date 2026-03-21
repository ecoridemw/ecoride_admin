import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SignalRProvider } from './context/SignalRContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import DriversPage from './pages/DriversPage';
import DeactivatedDriversPage from './pages/DeactivatedDriversPage';
import DriverDetailPage from './pages/DriverDetailPage';
import RegisterDriverPage from './pages/RegisterDriverPage';
import PendingDriversPage from './pages/PendingDriversPage';
import GrantAdminPage from './pages/GrantAdminPage';
import AccountSettingsPage from './pages/AccountSettingsPage';
import PromotionsPage from './pages/PromotionsPage';
import VehicleApprovalsPage from './pages/VehicleApprovalsPage';
import FleetsPage from './pages/FleetsPage';
import CorporatePage from './pages/CorporatePage';
import CorporateAdminDashboardPage from './pages/CorporateAdminDashboardPage';
import CorporateAdminRidesPage from './pages/CorporateAdminRidesPage';
import FleetManagerDashboardPage from './pages/FleetManagerDashboardPage';
import FinancesPage from './pages/FinancesPage';
import PaymentsHistoryPage from './pages/PaymentsHistoryPage';
import DisbursementsPage from './pages/DisbursementsPage';
import SystemConfigsPage from './pages/SystemConfigsPage';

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
  
  if (user?.adminRole === 'corporate_admin') {
    return <CorporateAdminDashboardPage />;
  }
  
  if (user?.adminRole === 'fleet_manager') {
    return <FleetManagerDashboardPage />;
  }
  
  // Default dashboard for super_admin and admin
  return <DashboardPage />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<RoleBasedDashboard />} />
        <Route path="account" element={<AccountSettingsPage />} />
        <Route path="pending-approvals" element={<PendingDriversPage />} />
        <Route path="drivers" element={<DriversPage />} />
        <Route path="drivers/deactivated" element={<DeactivatedDriversPage />} />
        <Route path="drivers/new" element={<RegisterDriverPage />} />
        <Route path="drivers/:id" element={<DriverDetailPage />} />
        <Route path="promotions" element={<PromotionsPage />} />
        <Route path="finances" element={<FinancesPage />} />
        <Route path="finances/payments" element={<PaymentsHistoryPage />} />
        <Route path="finances/disbursements" element={<DisbursementsPage />} />
        <Route path="vehicle-requests" element={<VehicleApprovalsPage />} />
        <Route path="fleets" element={<FleetsPage />} />
        <Route path="corporate" element={<CorporatePage />} />
        <Route path="grant-admin" element={<GrantAdminPage />} />
        <Route path="system-configs" element={<SystemConfigsPage />} />
        {/* Corporate Admin Routes */}
        <Route path="company-rides" element={<CorporateAdminRidesPage />} />
        <Route path="company-employees" element={<div className="p-6"><h1 className="text-2xl font-bold">Company Employees</h1><p className="mt-2 text-gray-600">Coming soon...</p></div>} />
        <Route path="company-drivers" element={<div className="p-6"><h1 className="text-2xl font-bold">Our Drivers</h1><p className="mt-2 text-gray-600">Coming soon...</p></div>} />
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
