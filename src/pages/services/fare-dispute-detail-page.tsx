import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { getCriticalityCase } from '../../api';
import { PageHeader } from '../../components';
import {
  CaseReviewControls,
  type CaseReviewGuard,
} from '../../components/case-review-controls';
import { DetailItem } from '../../components/detail-item';
import { FareDisputeDriverPayouts } from '../../components/fare-dispute-driver-payouts';
import { FareDisputeEvidence } from '../../components/fare-dispute-evidence';
import { FareDisputeGuide } from '../../components/fare-dispute-guide';
import { useAuth } from '../../context/auth-context';
import {
  hasAdminTier,
  hasAnyAdminTier,
} from '../../utils/admin-access';
import { adminPollingTiers } from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
  formatStatus,
} from '../../utils/formatters';

export default function FareDisputeDetailPage() {
  const { caseId = '' } = useParams();
  const { user } = useAuth();
  const allowed = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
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

  return (
    <div className="space-y-4">
      <Link
        to="/fare-disputes"
        className="text-xs font-semibold text-primary hover:underline"
      >
        ← Fare disputes
      </Link>
      {detail.isLoading ? (
        <p className="text-sm text-muted-foreground">
          Loading dispute…
        </p>
      ) : detail.isError || !item ? (
        <p role="alert" className="text-sm text-red-700">
          This dispute could not be loaded.{' '}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => void detail.refetch()}
          >
            Retry
          </button>
        </p>
      ) : item.category !== 'fare_dispute' ? (
        <p className="text-sm text-muted-foreground">
          CR-{item.caseNumber} is not a fare dispute.{' '}
          <Link
            className="text-primary hover:underline"
            to={`/criticality?case=${encodeURIComponent(item.id)}`}
          >
            Open it in the Criticality Centre
          </Link>
        </p>
      ) : (
        <>
          <PageHeader
            title={`Fare dispute CR-${item.caseNumber}`}
            subtitle={item.summary}
            right={
              <span className="badge badge-blue">
                {formatStatus(item.status)}
              </span>
            }
          />
          <FareDisputeGuide />

          <section
            data-tour="page-data"
            className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <DetailItem
              label="Complaint type"
              value={formatStatus(
                item.fareDispute?.complaintType ?? '',
              )}
            />
            <DetailItem
              label="Rider-reported amount"
              value={
                item.fareDispute?.reportedAmount == null
                  ? '—'
                  : formatMoney(
                      item.fareDispute.reportedAmount,
                      item.currency,
                    )
              }
            />
            <DetailItem
              label="Rider"
              value={item.userName || item.userEmail || '—'}
            />
            <DetailItem
              label="Resolution"
              value={
                item.resolutionSummary ?? 'Not yet recorded'
              }
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <section
              data-tour="fare-dispute-review"
              aria-label="Review and rider remedy"
              className="rounded-lg border border-border p-4"
            >
              <CaseReviewControls
                key={item.id}
                item={item}
                isSuperAdmin={isSuperAdmin}
                actorId={user?.id}
                onGuardChange={updateReviewGuard}
              />
            </section>
            <FareDisputeDriverPayouts
              caseId={item.id}
              hasDriver={!!item.driverId}
              isSuperAdmin={isSuperAdmin}
            />
          </div>

          {item.rideId ? (
            <section
              data-tour="fare-dispute-evidence"
              aria-label="Ride evidence"
            >
              <FareDisputeEvidence
                key={item.rideId}
                rideId={item.rideId}
              />
            </section>
          ) : null}

          <section
            aria-labelledby="fare-dispute-audit-title"
            className="rounded-lg border border-border p-4"
          >
            <h2
              id="fare-dispute-audit-title"
              className="text-sm font-semibold text-foreground"
            >
              Audit timeline
            </h2>
            <ol className="mt-2 space-y-2">
              <li className="rounded border border-border p-3 text-xs">
                <div className="font-medium">Opened</div>
                <div className="font-mono text-muted-foreground">
                  {formatDate(item.createdAt)}
                </div>
              </li>
              {item.events.map((event) => (
                <li
                  key={event.id}
                  className="rounded border border-border p-3 text-xs"
                >
                  <div className="font-medium capitalize">
                    {event.eventType.split('_').join(' ')}
                  </div>
                  <div className="font-mono text-muted-foreground">
                    {formatDate(event.createdAt)}
                  </div>
                  {event.note ? (
                    <p className="mt-1">{event.note}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
