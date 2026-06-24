import { Link } from 'react-router-dom';
import { PageHeader } from '../components';
import { DriverDisbursementOperations } from '../components/driver-disbursement-operations';
import { useAuth } from '../context/auth-context';
import { hasAdminTier, hasAnyAdminTier } from '../utils/admin-access';

export default function DisbursementsPage() {
  const { user } = useAuth();
  const isAdminTier = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const canManage = hasAdminTier(user, 'super_admin');

  if (!isAdminTier) {
    return (
      <div className="space-y-4">
        <PageHeader title="Driver Disbursements" subtitle="This workspace is available to finance administrators." />
        <div className="admin-panel p-8 text-center text-sm text-muted-foreground">You do not have access to driver financial operations.</div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title="Driver Disbursements"
          subtitle="Run, reconcile, and audit automated and manual driver payouts."
        />
        <Link to="/system-configs" className="btn-outline inline-flex items-center justify-center">
          Disbursement settings
        </Link>
      </div>

      {!canManage ? (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
          You have read-only payout oversight. Execution, reconciliation, approval, reversal, and retry actions require a super administrator.
        </div>
      ) : null}

      <DriverDisbursementOperations canManage={canManage} />
    </div>
  );
}
