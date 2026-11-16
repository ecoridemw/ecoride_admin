import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { getCriticalityCase } from '../../api';
import {
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import {
  CaseReviewControls,
  type CaseReviewGuard,
} from '../../components/case-review-controls';
import { DetailItem } from '../../components/detail-item';
import { FareDisputeActors } from '../../components/fare-dispute-actors';
import { FareDisputeDriverPayouts } from '../../components/fare-dispute-driver-payouts';
import { FareDisputeEvidence } from '../../components/fare-dispute-evidence';
import { useAuth } from '../../context/auth-context';
import { hasAdminTier, hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers } from '../../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../../utils/formatters';

export default function FareDisputeDetailPage() {
  const { caseId = '' } = useParams();
  const { user } = useAuth();
  const allowed = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const [, setReviewGuard] = useState<CaseReviewGuard>();
  const updateReviewGuard = useCallback(
    (guard: CaseReviewGuard) => setReviewGuard(guard),
    [],
  );
  const detail = useQuery({
    queryKey: ['criticality', 'case', caseId],
    queryFn: () => getCriticalityCase(caseId),
    enabled: allowed && !!caseId,
    refetchInterval: adminPollingTiers.realtime,
  });
  const item = detail.data;

  if (!allowed) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        Fare disputes are available to administrators.
      </p>
    );
  }
  if (detail.isLoading) {
    return (
      <p
        role="status"
        className="text-sm text-muted-foreground"
      >
        Loading dispute…
      </p>
    );
  }
  if (detail.isError || !item) {
    return (
      <p
        role="alert"
        className="text-sm text-red-700"
      >
        This dispute could not be loaded.{' '}
        <button
          type="button"
          className="btn-secondary text-xs"
          onClick={() => void detail.refetch()}
        >
          Retry
        </button>
      </p>
    );
  }
  if (item.category !== 'fare_dispute') {
    return (
      <p className="text-sm text-muted-foreground">
        CR-{item.caseNumber} is not a fare dispute.{' '}
        <Link
          className="text-primary hover:underline"
          to={`/criticality?case=${encodeURIComponent(item.id)}`}
        >
          Open it in the Criticality Centre
        </Link>
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Fare dispute CR-${item.caseNumber}`}
        subtitle={item.summary}
        right={
          <span className="badge badge-blue">{formatStatus(item.status)}</span>
        }
      />

      <section
        data-tour="page-data"
        aria-label="Dispute summary"
        className="-mx-gutter grid grid-cols-2 gap-2 border-y border-border px-gutter py-4 xl:grid-cols-4"
      >
        <DetailItem
          label="Complaint type"
          value={formatStatus(item.fareDispute?.complaintType ?? '')}
        />
        <DetailItem
          label="Rider-reported amount"
          value={
            item.fareDispute?.reportedAmount == null
              ? '—'
              : formatMoney(item.fareDispute.reportedAmount, item.currency)
          }
        />
        <DetailItem
          label="Opened"
          value={formatDate(item.createdAt)}
        />
        <DetailItem
          label="Resolution"
          value={item.resolutionSummary ?? 'Not yet recorded'}
        />
      </section>

      <section
        data-tour="fare-dispute-actors"
        aria-labelledby="fare-dispute-actors-title"
        className="-mx-gutter border-b border-border px-gutter pb-4"
      >
        <h2
          id="fare-dispute-actors-title"
          className="mb-2 text-sm font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2 max-sm:text-xs"
        >
          People on this dispute
        </h2>
        <FareDisputeActors actors={item.actors} />
      </section>

      <div className="-mx-gutter !mt-0 grid border-b border-border xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:divide-x xl:divide-border">
        <div
          data-tour="fare-dispute-review"
          className="px-gutter py-4"
        >
          <CaseReviewControls
            key={item.id}
            item={item}
            isSuperAdmin={isSuperAdmin}
            actorId={user?.id}
            onGuardChange={updateReviewGuard}
          />
        </div>
        <div className="border-t border-border px-gutter py-4 xl:border-t-0">
          <FareDisputeDriverPayouts
            caseId={item.id}
            hasDriver={!!item.driverId}
            isSuperAdmin={isSuperAdmin}
          />
        </div>
      </div>

      {item.rideId ? (
        <section
          data-tour="fare-dispute-evidence"
          aria-label="Ride evidence"
        >
          <FareDisputeEvidence
            key={item.rideId}
            rideId={item.rideId}
            divider={false}
          />
        </section>
      ) : null}

      <section
        aria-labelledby="fare-dispute-audit-title"
        className="space-y-2 pt-2"
      >
        <h2
          id="fare-dispute-audit-title"
          className="text-sm font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2 max-sm:text-xs"
        >
          Audit timeline
        </h2>
        <ResponsiveDataSurface
          mobile={
            item.events.length === 0 ? (
              <p className="admin-text-caption py-4 text-center">
                No events recorded yet.
              </p>
            ) : (
              item.events.map((event) => (
                <div
                  key={event.id}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="admin-text-body min-w-0 font-medium capitalize">
                      {event.eventType.split('_').join(' ')}
                    </p>
                    <p className="admin-mobile-stat-value shrink-0 font-mono">
                      {formatDate(event.createdAt)}
                    </p>
                  </div>
                  <p className="admin-mobile-stat-label">
                    {event.actorName ??
                      (event.actorType === 'system' ? 'System' : '—')}
                  </p>
                  {event.note ? (
                    <p className="admin-mobile-stat-value mt-1 whitespace-pre-wrap break-words">
                      {event.note}
                    </p>
                  ) : null}
                </div>
              ))
            )
          }
          desktop={
            <TableSurface id="table-fare-dispute-audit">
              <StandardTable className="w-full min-w-[760px] table-fixed text-xs">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-44">When</StandardHeadCell>
                    <StandardHeadCell className="w-48">Event</StandardHeadCell>
                    <StandardHeadCell className="w-40">By</StandardHeadCell>
                    <StandardHeadCell sortable={false}>Note</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody>
                  {item.events.map((event) => (
                    <tr
                      key={event.id}
                      className="border-t border-border align-top"
                    >
                      <td
                        data-sort-type="date"
                        data-sort-value={event.createdAt}
                        className="px-4 py-2 font-mono"
                      >
                        {formatDate(event.createdAt)}
                      </td>
                      <td className="px-4 py-2 capitalize">
                        {event.eventType.split('_').join(' ')}
                      </td>
                      <td className="px-4 py-2">
                        {event.actorName ??
                          (event.actorType === 'system' ? 'System' : '—')}
                      </td>
                      <td className="whitespace-pre-wrap break-words px-4 py-2">
                        {event.note ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      </section>
    </div>
  );
}
