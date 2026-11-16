// import { Link } from 'react-router-dom';
import { DataState, InlineNotice, PageHeader } from '../../components';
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
        <DataState
          kind="empty"
          title="You do not have access to driver financial operations."
        />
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
        <InlineNotice
          tone="info"
          className="mb-3"
        >
          You have read-only payout oversight. Execution, reconciliation,
          approval, reversal, and retry actions require a super administrator.
        </InlineNotice>
      ) : null}

      <DriverDisbursementOperations canManage={canManage} />
    </div>
  );
}
