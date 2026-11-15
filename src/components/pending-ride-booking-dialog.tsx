import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminSidePanel } from './admin-side-panel';
import {
  AdminRideBookingDialog,
  BookingReviewDetails,
  formatRewardAmount,
  operationError,
  useBookingRouteImage,
} from './admin-ride-booking-dialog';
import { PageHeader } from './data-page-primitives';
import { TextAreaField } from './form-controls';
import { StatusPill } from './status-pill';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import {
  approvePendingBooking,
  getPendingBooking,
  getPendingBookingRouteImage,
  rejectPendingBooking,
  type BookingResult,
} from '../admin-bookings-api';
import {
  formatDate,
  formatMK,
  formatRideType,
  formatStatus,
} from '../utils/formatters';

/**
 * Approval dialog for a reward booking held for a super administrator. It shows the same review
 * content as the booking form, then approves (the booking is created and shown as the normal
 * booking result) or rejects with a reason.
 */
export function PendingRideBookingDialog({
  bookingId,
  onClose,
}: {
  bookingId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState<BookingResult>();
  const [showBooking, setShowBooking] = useState(false);
  // The id is also the booking id once approved.
  const item = useQuery({
    queryKey: ['adminPendingRideBooking', bookingId],
    queryFn: ({ signal }) => getPendingBooking(bookingId, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const routeImage = useBookingRouteImage(
    ['adminPendingRideBookingRouteImage', bookingId],
    (signal) => getPendingBookingRouteImage(bookingId, signal),
    item.isSuccess,
  );
  const refreshLists = () => {
    void queryClient.invalidateQueries({
      queryKey: ['adminPendingRideBookings'],
    });
    void queryClient.invalidateQueries({ queryKey: ['adminRidesActivity'] });
  };

  if (approved || showBooking)
    return (
      <AdminRideBookingDialog
        bookingId={approved?.bookingId ?? bookingId}
        onClose={onClose}
      />
    );

  const data = item.data;
  const canDecide = data?.status === 'pending' && !data.isStale;
  const reasonInvalid = reason.trim().length < 3;
  const decide = async (action: 'approve' | 'reject') => {
    if (busy || !data) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'approve') {
        setApproved(await approvePendingBooking(bookingId));
      } else {
        queryClient.setQueryData(
          ['adminPendingRideBooking', bookingId],
          await rejectPendingBooking(bookingId, reason.trim()),
        );
        setRejecting(false);
        setReason('');
      }
      refreshLists();
    } catch (failure) {
      setError(operationError(failure));
      // A 409 means it was already decided or went stale: show its current state.
      void item.refetch();
      refreshLists();
    } finally {
      setBusy(false);
    }
  };
  return (
    <AdminSidePanel
      labelledBy="pending-ride-booking-title"
      onClose={onClose}
      size="xl"
      closeDisabled={busy}
    >
      <div className="w-full space-y-4 overflow-y-auto border border-border bg-card p-4 text-card-foreground min-h-full">
        <div className="pb-2 border-b border-border px-4 -mx-4">
          <PageHeader
            title="Approve ride booking"
            subtitle="A ride booking with a special reward, held until a super administrator approves it."
          />
        </div>
        {item.isPending ? (
          <p role="status">Loading booking…</p>
        ) : item.isError || !data ? (
          <p
            className="text-sm text-red-700 max-sm:text-xs"
            role="alert"
          >
            This pending booking could not be loaded.{' '}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void item.refetch()}
            >
              Retry
            </button>
          </p>
        ) : (
          <BookingReviewDetails
            image={routeImage}
            places={{
              pickup: data.pickup,
              stops: data.stops,
              dropoff: data.dropoff,
            }}
            summary={
              <>
                <p className="flex flex-wrap items-center gap-2">
                  Requested by <strong>{data.requesterName}</strong> ·{' '}
                  {formatDate(data.createdAt)}
                  <StatusPill status={data.status} />
                  {data.isStale && data.status === 'pending' && (
                    <StatusPill tone="danger">Out of date</StatusPill>
                  )}
                </p>
                <p>
                  {data.kind} · {data.passengerCount} passenger(s) · Lead:{' '}
                  {data.leadName} · {data.leadMaskedPhone}
                </p>
                <p>
                  {formatRideType(data.rideType)} ·{' '}
                  {formatStatus(data.paymentType)} · Pickup time:{' '}
                  {data.scheduledAt ? formatDate(data.scheduledAt) : 'Now'}
                </p>
              </>
            }
            reward={{
              amountMwk: data.rewardAmountMwk,
              removeIfNotHonored: data.removeIfNotHonored,
              note: `Credited to the lead rider when you approve, if they have an account; otherwise when they open the booking link and confirm.${
                data.paymentType === 'cash'
                  ? ' It is then applied to this ride’s fare.'
                  : ' It is applied only to cash rides.'
              }`,
            }}
          >
            <p>
              {data.maximumFare != null
                ? `Fare limit set by the administrator: ${formatMK(data.maximumFare)}. `
                : ''}
              The fare is quoted again when this booking is approved.
            </p>
            {data.status === 'pending' && data.isStale && (
              <p
                className="text-xs text-red-700"
                role="alert"
              >
                This request is out of date and can no longer be approved. Ask
                the administrator to book it again. It expired on{' '}
                {formatDate(data.expiresAt)} or its scheduled pickup has passed.
              </p>
            )}
            {data.status === 'pending' && !data.isStale && (
              <p className="text-xs text-muted-foreground">
                Approve by {formatDate(data.expiresAt)}. Approving creates the
                ride, sends the SMS links and credits the reward of{' '}
                {formatRewardAmount(data.rewardAmountMwk)}.
              </p>
            )}
            {data.status === 'approved' && (
              <p
                className="text-xs text-muted-foreground"
                role="status"
              >
                Approved {formatDate(data.decidedAt)}. The ride is booked.
              </p>
            )}
            {data.status === 'rejected' && (
              <p
                className="text-xs text-muted-foreground"
                role="status"
              >
                Rejected {formatDate(data.decidedAt)}
                {data.rejectionReason ? `: ${data.rejectionReason}` : '.'} No
                ride was created.
              </p>
            )}
          </BookingReviewDetails>
        )}
        {rejecting && canDecide && (
          <div className="space-y-2 border-t border-border pt-4">
            <TextAreaField
              label="Reason for rejecting this booking (required)"
              value={reason}
              onChange={(value) => {
                setReason(value);
                setError('');
              }}
              rows={3}
              maxLength={500}
              required
              disabled={busy}
              placeholder="Explain why this booking is not approved"
            />
            {reasonInvalid && reason.length > 0 && (
              <p
                className="text-xs text-red-700"
                role="alert"
              >
                Give a reason of 3 to 500 characters.
              </p>
            )}
          </div>
        )}
        {error && (
          <p
            className="text-sm text-red-700 max-sm:text-xs"
            role="alert"
          >
            {error}
          </p>
        )}
        <div
          className={`${PANEL_BOTTOM_STYLE} max-sm:sticky max-sm:bottom-[-1rem] max-sm:z-10 max-sm:flex-wrap`}
        >
          {rejecting && canDecide ? (
            <>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => {
                  setRejecting(false);
                  setReason('');
                  setError('');
                }}
              >
                Back
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={busy || reasonInvalid}
                onClick={() => void decide('reject')}
              >
                {busy ? 'Please wait…' : 'Confirm rejection'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={onClose}
              >
                Close
              </button>
              {data?.status === 'approved' && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setShowBooking(true)}
                >
                  Open booking details
                </button>
              )}
              {canDecide && (
                <>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      setRejecting(true);
                      setError('');
                    }}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => void decide('approve')}
                  >
                    {busy ? 'Please wait…' : 'Approve booking'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
