import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { getCriticalityCase } from '../../api';
import {
  BorderedPageSection,
  DataState,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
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
      <DataState
        kind="loading"
        label="Loading dispute…"
      />
    );
  }
  if (detail.isError || !item) {
    return (
      <DataState
        kind="error"
        message="This dispute could not be loaded."
        onRetry={() => void detail.refetch()}
      />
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
          <StatusPill status={item.status}>
            {formatStatus(item.status)}
          </StatusPill>
        }
      />

      <section
        data-tour="page-data"
        aria-label="Dispute summary"
      >
        <BorderedPageSection
          dividers="both"
          padding="y"
          className="grid grid-cols-2 gap-2 xl:grid-cols-4"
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
        </BorderedPageSection>
      </section>

      <section
        data-tour="fare-dispute-actors"
        aria-label="People on this dispute"
        className="!mt-0"
      >
        <BorderedPageSection
          title="People on this dispute"
          dividers="bottom"
          padding="top"
          className="pb-4"
          contentClassName="mt-1"
        >
          <FareDisputeActors actors={item.actors} />
        </BorderedPageSection>
      </section>

      <BorderedPageSection
        dividers="bottom"
        padding="none"
        className="!mt-0"
      >
        <div className="-mx-gutter grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:divide-x xl:divide-border">
          <div
            data-tour="fare-dispute-review"
            className="px-gutter py-4"
          >
            <CaseReviewControls
              key={item.id}
              item={item}
              loadedAt={detail.dataUpdatedAt}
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
      </BorderedPageSection>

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

      <section aria-label="Audit timeline">
        <BorderedPageSection
          title="Audit timeline"
          contentClassName="mt-2"
        >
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
                      <StandardHeadCell className="w-48">
                        Event
                      </StandardHeadCell>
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
        </BorderedPageSection>
      </section>
    </div>
  );
}
