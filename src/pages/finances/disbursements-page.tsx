// import { Link } from 'react-router-dom';
import { PageHeader } from '../../components';
import { DriverDisbursementOperations } from '../../components/driver-disbursement-operations';
import { useAuth } from '../../context/auth-context';
import { hasAdminTier, hasAnyAdminTier } from '../../utils/admin-access';

export default function DisbursementsPage() {
  const { user } = useAuth();
  const isAdminTier = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const canManage = hasAdminTier(user, 'super_admin');

  if (!isAdminTier) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Driver Disbursements"
          subtitle="This workspace is available to finance administrators."
        />
        <div className="admin-panel p-8 text-center text-sm text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:p-0 max-sm:text-xs">
          You do not have access to driver financial operations.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title="Driver Disbursements"
          subtitle="Run, reconcile, and audit automated and manual driver payouts."
        />
      </div> */}

      {!canManage ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/90 dark:border-blue-700 dark:bg-blue-50/5 p-3 text-xs text-blue-900 shadow-sm backdrop-blur-sm max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
          You have read-only payout oversight. Execution, reconciliation,
          approval, reversal, and retry actions require a super administrator.
        </div>
      ) : null}

      <DriverDisbursementOperations canManage={canManage} />
    </div>
  );
}
