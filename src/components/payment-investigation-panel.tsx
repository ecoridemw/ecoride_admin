import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import {
  getAdminPaymentInvestigation,
  getAdminRidePaymentInvestigation,
  getRidePaymentStatus,
} from '../api';
import { useAuth } from '../context/auth-context';
import { hasAnyAdminTier } from '../utils/admin-access';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { DetailItem } from './detail-item';
import { StatusPill } from './status-pill';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { WalletAuditDrawer } from './wallet-audit-drawer';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';

export type PaymentInvestigationSelection = {
  paymentId: string;
  rideId?: string | null;
  criticalityCaseId?: string | null;
};

function associatedRideId(value: string | null | undefined) {
  return value && value !== '00000000-0000-0000-0000-000000000000'
    ? value
    : undefined;
}

/** Read-only evidence. A completed charge is not proof that this attempt settled the ride. */
export function PaymentInvestigationPanel({
  paymentId: initialPaymentId,
  rideId,
  criticalityCaseId,
  onClose,
}: PaymentInvestigationSelection & {
  onClose: () => void;
}) {
  const titleId = useId();
  const [paymentId, setPaymentId] = useState(initialPaymentId);
  const [walletOpen, setWalletOpen] = useState(false);
  const [attemptsOpen, setAttemptsOpen] = useState(false);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const { user } = useAuth();
  const permitted = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const query = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'payment',
      rideId ?? undefined,
      paymentId,
    ],
    queryFn: ({ signal }) => getRidePaymentStatus(paymentId, signal),
    enabled: permitted && Boolean(paymentId),
    retry: shouldRetryAdminQuery,
    staleTime: adminPollingTiers.realtime,
    refetchInterval: adminPollingTiers.realtime,
  });
  const response = query.data;
  const linkedRideId = associatedRideId(response?.rideId);
  const expectedRideId = associatedRideId(rideId);
  const identityMatches =
    response?.paymentId.toLowerCase() === paymentId.toLowerCase() &&
    (!expectedRideId ||
      linkedRideId?.toLowerCase() === expectedRideId.toLowerCase());
  const payment = identityMatches ? response : undefined;
  const recovery = payment?.recovery;
  const differentAttempt = Boolean(
    recovery?.paymentId &&
    recovery.paymentId.toLowerCase() !== paymentId.toLowerCase(),
  );
  const evidenceQuery = useQuery({
    queryKey: ['adminPaymentInvestigation', paymentId],
    queryFn: ({ signal }) => getAdminPaymentInvestigation(paymentId, signal),
    enabled: permitted && Boolean(payment),
    retry: shouldRetryAdminQuery,
    refetchInterval: adminPollingTiers.frequent,
  });
  const evidence = evidenceQuery.data;
  const attempt = evidence?.attempts.find(
    (item) => item.paymentId.toLowerCase() === paymentId.toLowerCase(),
  );
  const evidenceMatches = Boolean(
    attempt && associatedRideId(evidence?.rideId) === linkedRideId,
  );
  const attemptsQuery = useQuery({
    queryKey: ['adminPaymentInvestigation', 'ride', linkedRideId, attemptsPage],
    queryFn: ({ signal }) =>
      getAdminRidePaymentInvestigation(linkedRideId!, attemptsPage, signal),
    enabled: permitted && Boolean(payment && linkedRideId) && attemptsOpen,
    retry: shouldRetryAdminQuery,
    refetchInterval: adminPollingTiers.frequent,
  });

  return (
    <>
      <AdminSidePanel
        size="xl"
        labelledBy={titleId}
        onClose={onClose}
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-medium text-foreground sm:text-lg"
            >
              Payment investigation
            </h2>
            <p className="mt-0 break-all font-mono text-xs text-muted-foreground">
              {paymentId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="admin-icon-button admin-touch-target max-sm:w-11"
            aria-label="Close payment investigation"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!permitted ? (
            <p
              role="alert"
              className="text-xs text-muted-foreground sm:text-sm"
            >
              Platform administrator access is required to investigate payments.
            </p>
          ) : query.isPending ? (
            <p
              role="status"
              className="text-xs text-muted-foreground sm:text-sm"
            >
              Loading payment evidence…
            </p>
          ) : response && !identityMatches ? (
            <p
              role="alert"
              className="text-xs text-destructive sm:text-sm"
            >
              The payment evidence does not match the selected record. Close
              this panel and refresh the list.
            </p>
          ) : (
            <>
              {query.isError && (
                <p
                  role="alert"
                  className="rounded-md border border-border p-3 text-sm text-destructive max-sm:border-0 max-sm:px-0 max-sm:text-xs"
                >
                  {payment
                    ? 'Payment evidence could not be refreshed. Displayed information may be out of date.'
                    : 'Payment evidence could not be loaded.'}{' '}
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => void query.refetch()}
                  >
                    Retry
                  </button>
                </p>
              )}
              {payment && (
                <>
                  <section
                    className="space-y-3"
                    aria-label="Selected payment attempt"
                  >
                    <h3 className="admin-text-section">
                      Selected payment attempt
                    </h3>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                      <DetailItem
                        label="Recorded charge status"
                        value={<StatusPill status={payment.status} />}
                      />
                      <DetailItem
                        label="Amount"
                        value={formatMoney(payment.amount, payment.currency)}
                      />
                      <DetailItem
                        label="Provider"
                        value={
                          payment.providerCode
                            ? formatStatus(payment.providerCode)
                            : '—'
                        }
                      />
                      <DetailItem
                        label="Payment method"
                        value={formatStatus(
                          payment.paymentMethod ?? payment.paymentType,
                        )}
                      />
                      <DetailItem
                        label="Initiated"
                        value={formatDate(payment.initiatedAt)}
                      />
                      <DetailItem
                        label="Recorded completion"
                        value={formatDate(payment.completedAt)}
                      />
                      <DetailItem
                        label="Confirmation deadline"
                        value={formatDate(payment.confirmationExpiresAtUtc)}
                      />
                      <DetailItem
                        label="Ride"
                        value={linkedRideId ?? 'No associated ride'}
                        mono
                      />
                    </div>
                  </section>
                  <section
                    className="space-y-3 border-t border-border pt-4"
                    aria-label="Settlement evidence"
                  >
                    <h3 className="admin-text-section">Settlement evidence</h3>
                    {evidenceQuery.isPending ? (
                      <p
                        role="status"
                        className="text-xs text-muted-foreground"
                      >
                        Loading linked settlement evidence…
                      </p>
                    ) : evidenceQuery.isError ? (
                      <p
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        Linked settlement evidence is unavailable. Recorded
                        charge information remains above.{' '}
                        <button
                          type="button"
                          className="btn-secondary text-xs"
                          onClick={() => void evidenceQuery.refetch()}
                        >
                          Retry settlement evidence
                        </button>
                      </p>
                    ) : !evidenceMatches || !attempt ? (
                      <p
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        Linked evidence does not match this payment and ride.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs text-muted-foreground">
                          Read at {formatDate(evidence?.generatedAt)}. Related
                          records refresh independently.
                        </p>
                        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                          <DetailItem
                            label="Recorded disposition"
                            value={<StatusPill status={attempt.disposition} />}
                          />
                          <DetailItem
                            label="Applied to fare"
                            value={
                              attempt.appliedToFare == null
                                ? 'Not established'
                                : formatMoney(
                                    attempt.appliedToFare,
                                    attempt.currency,
                                  )
                            }
                          />
                          <DetailItem
                            label="Wallet credited from charge"
                            value={formatMoney(
                              attempt.walletCredited,
                              attempt.currency,
                            )}
                          />
                          <DetailItem
                            label="Refunded to source"
                            value={formatMoney(
                              attempt.refundedToSource,
                              attempt.currency,
                            )}
                          />
                          <DetailItem
                            label="Refund awaiting outcome"
                            value={formatMoney(
                              attempt.pendingRefund,
                              attempt.currency,
                            )}
                          />
                          <DetailItem
                            label="Payment purpose"
                            value={formatStatus(attempt.purpose)}
                          />
                          <DetailItem
                            label="Last recorded verification"
                            value={formatDate(attempt.lastVerifiedAt)}
                          />
                          <DetailItem
                            label="Recorded verification attempts"
                            value={String(attempt.verifyAttempts)}
                          />
                          <DetailItem
                            label="Provider reference"
                            value={attempt.reference ?? '—'}
                            mono
                          />
                        </div>
                        {[
                          ...(evidence?.warnings ?? []),
                          ...attempt.warnings,
                        ].map((warning, index) => (
                          <p
                            key={`${index}-${warning}`}
                            className="text-xs text-muted-foreground"
                          >
                            {warning}
                          </p>
                        ))}
                        <ResponsiveDataSurface
                          className="border-0 bg-transparent shadow-none"
                          mobile={(evidence?.events ?? []).map((event) => (
                            <div
                              key={`${event.source}:${event.sourceId}:${event.action}`}
                              className="admin-mobile-data-card"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-foreground">
                                    {formatStatus(event.action)}
                                  </p>
                                  <p className="text-xs font-mono text-muted-foreground">
                                    {formatDate(event.occurredAt)}
                                  </p>
                                </div>
                                <StatusPill status={event.status} />
                              </div>
                              {event.isMirror && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  Linked refund posting; not an additional
                                  refund
                                </p>
                              )}
                              <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                                {event.source} · {event.sourceId}
                              </p>
                              <div className="mt-2">
                                <p className="admin-mobile-stat-label">
                                  Amount
                                </p>
                                <p className="admin-mobile-stat-value font-medium">
                                  {event.amount == null
                                    ? '—'
                                    : formatMoney(event.amount, event.currency)}
                                </p>
                              </div>
                            </div>
                          ))}
                          desktop={
                            <TableSurface>
                              <StandardTable className="w-full min-w-[640px] text-xs">
                                <StandardTableHead>
                                  <tr>
                                    <StandardHeadCell>
                                      Recorded time
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Evidence
                                    </StandardHeadCell>
                                    <StandardHeadCell>Amount</StandardHeadCell>
                                    <StandardHeadCell>Status</StandardHeadCell>
                                  </tr>
                                </StandardTableHead>
                                <tbody className="divide-y divide-border">
                                  {evidence?.events.map((event) => (
                                    <tr
                                      key={`${event.source}:${event.sourceId}:${event.action}`}
                                    >
                                      <td className="px-4 py-2 font-mono">
                                        {formatDate(event.occurredAt)}
                                      </td>
                                      <td className="px-4 py-2">
                                        {formatStatus(event.action)}
                                        {event.isMirror && (
                                          <p className="text-muted-foreground">
                                            Linked refund posting; not an
                                            additional refund
                                          </p>
                                        )}
                                        <p className="break-all font-mono text-muted-foreground">
                                          {event.source} · {event.sourceId}
                                        </p>
                                      </td>
                                      <td className="px-4 py-2">
                                        {event.amount == null
                                          ? '—'
                                          : formatMoney(
                                              event.amount,
                                              event.currency,
                                            )}
                                      </td>
                                      <td className="px-4 py-2">
                                        <StatusPill status={event.status} />
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </StandardTable>
                            </TableSurface>
                          }
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn-secondary text-xs"
                            onClick={() => setWalletOpen(true)}
                          >
                            View wallet ledger
                          </button>
                          <Link
                            className="btn-secondary text-xs"
                            onClick={onClose}
                            to={`/finances/transactions?paymentId=${encodeURIComponent(paymentId)}`}
                          >
                            View exact payment transactions
                          </Link>
                          {attempt.caseIds.map((id) => (
                            <Link
                              key={id}
                              className="btn-secondary text-xs"
                              onClick={onClose}
                              to={`/criticality?case=${encodeURIComponent(id)}`}
                            >
                              Open linked case
                            </Link>
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                  {linkedRideId && (
                    <section
                      className="space-y-3 border-t border-border pt-4"
                      aria-label="Ride payment attempts"
                    >
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        aria-expanded={attemptsOpen}
                        onClick={() => setAttemptsOpen((value) => !value)}
                      >
                        {attemptsOpen
                          ? 'Hide ride payment attempts'
                          : 'Show all ride payment attempts'}
                      </button>
                      {attemptsOpen &&
                        (attemptsQuery.isPending ? (
                          <p
                            role="status"
                            className="text-xs text-muted-foreground"
                          >
                            Loading payment attempts…
                          </p>
                        ) : attemptsQuery.isError ? (
                          <p
                            role="alert"
                            className="text-xs text-destructive"
                          >
                            Ride payment attempts could not be loaded.{' '}
                            <button
                              type="button"
                              className="btn-secondary text-xs"
                              onClick={() => void attemptsQuery.refetch()}
                            >
                              Retry payment attempts
                            </button>
                          </p>
                        ) : attemptsQuery.data?.rideId !== linkedRideId ? (
                          <p
                            role="alert"
                            className="text-xs text-destructive"
                          >
                            The attempts do not match this ride.
                          </p>
                        ) : (
                          <>
                            <ResponsiveDataSurface
                              className="border-0 bg-transparent shadow-none"
                              mobile={attemptsQuery.data.attempts.map(
                                (item) => (
                                  <div
                                    key={item.paymentId}
                                    className="admin-mobile-data-card"
                                  >
                                    <button
                                      type="button"
                                      className="break-all text-left font-mono text-xs text-primary underline"
                                      aria-current={
                                        paymentId === item.paymentId
                                          ? 'true'
                                          : undefined
                                      }
                                      onClick={() => {
                                        setWalletOpen(false);
                                        setPaymentId(item.paymentId);
                                      }}
                                    >
                                      {item.paymentId}
                                    </button>
                                    <div className="mt-2 flex items-center justify-between gap-2">
                                      <p className="text-xs text-foreground">
                                        {formatStatus(item.purpose)}
                                      </p>
                                      <StatusPill status={item.disposition} />
                                    </div>
                                  </div>
                                ),
                              )}
                              desktop={
                                <TableSurface>
                                  <StandardTable className="w-full min-w-[600px] text-xs">
                                    <StandardTableHead>
                                      <tr>
                                        <StandardHeadCell>
                                          Attempt
                                        </StandardHeadCell>
                                        <StandardHeadCell>
                                          Purpose
                                        </StandardHeadCell>
                                        <StandardHeadCell>
                                          Disposition
                                        </StandardHeadCell>
                                      </tr>
                                    </StandardTableHead>
                                    <tbody className="divide-y divide-border">
                                      {attemptsQuery.data.attempts.map(
                                        (item) => (
                                          <tr key={item.paymentId}>
                                            <td className="px-4 py-2">
                                              <button
                                                type="button"
                                                className="text-left font-mono text-primary underline"
                                                aria-current={
                                                  paymentId === item.paymentId
                                                    ? 'true'
                                                    : undefined
                                                }
                                                onClick={() => {
                                                  setWalletOpen(false);
                                                  setPaymentId(item.paymentId);
                                                }}
                                              >
                                                {item.paymentId}
                                              </button>
                                            </td>
                                            <td className="px-4 py-2">
                                              {formatStatus(item.purpose)}
                                            </td>
                                            <td className="px-4 py-2">
                                              <StatusPill
                                                status={item.disposition}
                                              />
                                            </td>
                                          </tr>
                                        ),
                                      )}
                                    </tbody>
                                  </StandardTable>
                                </TableSurface>
                              }
                            />
                            <DataPagination
                              page={attemptsPage}
                              pageSize={25}
                              totalCount={attemptsQuery.data.totalAttempts}
                              totalPages={Math.max(
                                1,
                                Math.ceil(
                                  attemptsQuery.data.totalAttempts / 25,
                                ),
                              )}
                              canPrev={
                                attemptsPage > 1 && !attemptsQuery.isFetching
                              }
                              canNext={
                                attemptsPage * 25 <
                                  attemptsQuery.data.totalAttempts &&
                                !attemptsQuery.isFetching
                              }
                              onPrev={() => setAttemptsPage((page) => page - 1)}
                              onNext={() => setAttemptsPage((page) => page + 1)}
                            />
                          </>
                        ))}
                    </section>
                  )}
                  <section
                    className="space-y-3 border-t border-border pt-4"
                    aria-label="Current ride payment recovery"
                  >
                    <h3 className="admin-text-section">
                      Current ride payment recovery
                    </h3>
                    {!recovery ? (
                      <p className="text-xs text-muted-foreground">
                        No recovery information was returned. This does not
                        establish whether the selected amount was applied or
                        refunded.
                      </p>
                    ) : (
                      <>
                        {differentAttempt && (
                          <p className="text-xs text-muted-foreground">
                            The current recovery refers to a different payment
                            attempt. Its outcome does not establish the
                            disposition of the selected charge.
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                          <DetailItem
                            label="Current recovery state"
                            value={<StatusPill status={recovery.state} />}
                          />
                          <DetailItem
                            label="Active recovery payment"
                            value={recovery.paymentId ?? '—'}
                            mono
                          />
                          <DetailItem
                            label="Recovery revision"
                            value={String(recovery.revision)}
                          />
                          <DetailItem
                            label="Payment deadline"
                            value={formatDate(recovery.paymentExpiresAtUtc)}
                          />
                          <DetailItem
                            label="Selection deadline"
                            value={formatDate(recovery.selectionExpiresAtUtc)}
                          />
                        </div>
                      </>
                    )}
                  </section>
                  <p className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground max-sm:border-0 max-sm:bg-transparent max-sm:px-0">
                    A recorded completed charge confirms collection, not fare
                    settlement. A late or replaced charge may instead be
                    credited to the wallet. Review linked settlement and refund
                    evidence before taking action.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {linkedRideId && (
                      <Link
                        className="btn-secondary text-xs"
                        onClick={onClose}
                        to={`/rides-activity?search=${encodeURIComponent(linkedRideId)}`}
                      >
                        View ride activity
                      </Link>
                    )}
                    {criticalityCaseId && paymentId === initialPaymentId && (
                      <Link
                        className="btn-secondary text-xs"
                        onClick={onClose}
                        to={`/criticality?case=${encodeURIComponent(criticalityCaseId)}`}
                      >
                        Open case
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn-secondary text-xs"
                      disabled={query.isFetching || evidenceQuery.isFetching}
                      onClick={() => {
                        void query.refetch();
                        void evidenceQuery.refetch();
                      }}
                    >
                      {query.isFetching || evidenceQuery.isFetching
                        ? 'Refreshing…'
                        : 'Refresh evidence'}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </AdminSidePanel>
      {walletOpen && evidenceMatches && evidence && (
        <WalletAuditDrawer
          key={`${evidence.userId}:${paymentId}`}
          wallet={{
            userId: evidence.userId,
            name: 'Payment owner',
          }}
          ledgerContext={{ paymentId }}
          onClose={() => setWalletOpen(false)}
        />
      )}
    </>
  );
}
