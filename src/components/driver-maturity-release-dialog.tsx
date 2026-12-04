import { useId, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import axios from 'axios';
import {
  confirmDriverMaturityRelease,
  previewDriverMaturityRelease,
} from '../api';
import type { DriverFinancialPositionCandidate } from '../types';
import { formatMKDecimal, formatMoney } from '../utils/formatters';
import { createRequestId } from '../utils/request-id';
import {
  maturityReleaseRequest,
  canConfirmMaturityRelease,
  maturityReleaseCloseBlocked,
  type MaturityReleaseRequest,
} from '../utils/driver-maturity-release';
import { AdminSidePanel } from './admin-side-panel';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import { FORM_LABEL_CLASS, TextAreaControl } from './form-controls';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';

export function DriverMaturityReleaseDialog({
  driver,
  pendingRequest,
  onRequestChange,
  onClose,
  onApplied,
}: {
  driver: DriverFinancialPositionCandidate;
  pendingRequest: MaturityReleaseRequest | null;
  onRequestChange: (request: MaturityReleaseRequest | null) => void;
  onClose: () => void;
  onApplied: () => void | Promise<void>;
}) {
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState(pendingRequest?.reason ?? '');
  const [request, setRequest] = useState(pendingRequest);
  const inFlight = useRef(false);
  const previouslyUncertain = useRef(pendingRequest !== null);
  const preview = useQuery({
    queryKey: ['driverMaturityReleasePreview', driver.driverId],
    queryFn: ({ signal }) =>
      previewDriverMaturityRelease(driver.driverId, signal),
    staleTime: 0,
  });
  const rememberRequest = (value: MaturityReleaseRequest | null) => {
    onRequestChange(value);
    setRequest(value);
  };
  const confirm = useMutation({
    mutationFn: (value: MaturityReleaseRequest) =>
      confirmDriverMaturityRelease(driver.driverId, value),
    onSuccess: async () => {
      rememberRequest(null);
      await onApplied();
    },
    onError: (error) => {
      const status = axios.isAxiosError(error)
        ? error.response?.status
        : undefined;
      if (
        status === 400 ||
        ((status === 403 || status === 404) && !previouslyUncertain.current)
      ) {
        rememberRequest(null);
      } else if (status !== 403 && status !== 404 && status !== 409) {
        previouslyUncertain.current = true;
      }
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });
  const stale =
    axios.isAxiosError(confirm.error) && confirm.error.response?.status === 409;
  const rejected =
    axios.isAxiosError(confirm.error) && confirm.error.response?.status === 400;
  const unavailable = axios.isAxiosError(confirm.error)
    ? confirm.error.response?.status
    : undefined;
  const accessUnavailable = unavailable === 403 || unavailable === 404;
  const closeBlocked = maturityReleaseCloseBlocked(
    request,
    confirm.isPending,
    stale || accessUnavailable,
  );
  const submit = () => {
    if (
      inFlight.current ||
      !canConfirmMaturityRelease(
        request,
        reason,
        preview.data?.eligibleAmount,
        preview.isError || preview.isFetching,
      ) ||
      stale ||
      accessUnavailable
    )
      return;
    const operation = maturityReleaseRequest(
      request,
      preview.data?.eligibleAmount ?? 0,
      reason,
      createRequestId,
    );
    inFlight.current = true;
    rememberRequest(operation);
    confirm.mutate(operation);
  };
  const refresh = () => {
    rememberRequest(null);
    previouslyUncertain.current = false;
    confirm.reset();
    void preview.refetch();
  };

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="md"
      closeDisabled={closeBlocked}
    >
      <div className="flex min-h-full flex-col bg-card px-4">
        <div className="-mx-4 border-b border-border px-4 py-5">
          <h3
            id={titleId}
            className="text-base font-medium"
          >
            Release immature earnings
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {driver.driverName} · This changes availability, not the net
            balance. Existing payout controls still apply.
          </p>
        </div>
        <div className="flex-1 space-y-4 py-5">
          {preview.isLoading ? (
            <DataState
              kind="loading"
              label="Loading release preview…"
            />
          ) : preview.isError ? (
            <DataState
              kind="error"
              message="The release preview could not be loaded."
              onRetry={() => void preview.refetch()}
            />
          ) : preview.data ? (
            <>
              <dl className="divide-y divide-border border-y border-border text-sm">
                {[
                  [
                    'Owed balance',
                    formatMoney(
                      Math.max(0, preview.data.currentNetBalance),
                      preview.data.currency,
                    ),
                  ],
                  [
                    'Mature available',
                    formatMoney(
                      Math.max(0, preview.data.matureAvailableBalance),
                      preview.data.currency,
                    ),
                  ],
                  [
                    'Immature',
                    formatMoney(
                      preview.data.immatureBalance,
                      preview.data.currency,
                    ),
                  ],
                  [
                    'Reserved',
                    formatMoney(
                      preview.data.pendingReservedAmount,
                      preview.data.currency,
                    ),
                  ],
                  [
                    'Eligible to release',
                    formatMKDecimal(preview.data.eligibleAmount),
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 py-2"
                  >
                    <dt>{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              {preview.data.pendingReservedAmount > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Reserved funds are held across active payouts and cannot be
                  released here.
                  {driver.pendingDisbursementId
                    ? ` Latest payout: ${driver.pendingDisbursementId}.`
                    : ''}
                </p>
              ) : null}
              {!request && preview.data.eligibleAmount <= 0 ? (
                <InlineNotice tone="info">
                  No immature earnings are eligible for release.
                </InlineNotice>
              ) : null}
              <div>
                <label
                  htmlFor={reasonId}
                  className={`${FORM_LABEL_CLASS} mb-1`}
                >
                  Reason
                </label>
                <TextAreaControl
                  id={reasonId}
                  className="input-corporate min-h-28 py-2"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={request !== null}
                  aria-describedby={`${reasonId}-hint`}
                  required
                />
                <p
                  id={`${reasonId}-hint`}
                  className="mt-1 text-xs text-muted-foreground"
                >
                  Enter 3–500 characters.
                </p>
              </div>
            </>
          ) : null}
          {request && !stale && !accessUnavailable ? (
            <InlineNotice tone="info">
              Submitted amount: {formatMKDecimal(request.amountMwk)}. Retry this
              request until its result is confirmed.
            </InlineNotice>
          ) : null}
          {stale ? (
            <InlineNotice tone="error">
              Eligibility changed or the request conflicts with an existing
              release. Refresh the preview before continuing.
            </InlineNotice>
          ) : rejected ? (
            <InlineNotice tone="error">
              The release was rejected. Check the reason and preview before
              trying again.
            </InlineNotice>
          ) : accessUnavailable ? (
            <InlineNotice tone="error">
              {unavailable === 403
                ? 'You no longer have permission to release these earnings.'
                : 'This driver or the maturity release service is unavailable.'}
            </InlineNotice>
          ) : confirm.isError ? (
            <InlineNotice tone="error">
              The release could not be confirmed. Retry the same request to
              avoid a duplicate.
            </InlineNotice>
          ) : null}
        </div>
        <div className={PANEL_BOTTOM_STYLE}>
          <button
            type="button"
            className="btn-secondary"
            disabled={closeBlocked}
            onClick={onClose}
          >
            Cancel
          </button>
          {stale ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={preview.isFetching}
              onClick={refresh}
            >
              Refresh preview
            </button>
          ) : accessUnavailable ? null : (
            <button
              type="button"
              className="btn-primary"
              disabled={
                confirm.isPending ||
                !canConfirmMaturityRelease(
                  request,
                  reason,
                  preview.data?.eligibleAmount,
                  preview.isError || preview.isFetching,
                )
              }
              onClick={submit}
            >
              {confirm.isPending
                ? 'Releasing…'
                : request
                  ? 'Retry release'
                  : 'Confirm release'}
            </button>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
