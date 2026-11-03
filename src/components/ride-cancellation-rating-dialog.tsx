import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  chargeDriverCancellationRating,
  type AdminLiveRide,
} from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { ActionSnackbar } from './action-snackbar';

/** A driver's own cancellation before pickup that has not been charged yet. */
export function canChargeCancellationRating(
  ride: AdminLiveRide,
): boolean {
  return (
    ride.status.toLowerCase() === 'cancelled' &&
    (ride.cancelledBy ?? '').toLowerCase() === 'driver' &&
    !ride.pickupTime &&
    !ride.driverCancellationPenaltyApplied
  );
}

// Same side-panel confirmation as RideCancellationDialog.
export function RideCancellationRatingDialog({
  ride,
  onClose,
  onCharged,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onCharged: () => void;
}) {
  const [showError, setShowError] = useState(false);
  const dismissError = useCallback(
    () => setShowError(false),
    [],
  );
  const mutation = useMutation({
    mutationFn: () =>
      chargeDriverCancellationRating(ride.id),
    onSuccess: onCharged,
    onError: () => setShowError(true),
  });
  return (
    <>
      <AdminSidePanel
        labelledBy="charge-cancellation-rating-title"
        onClose={onClose}
        closeDisabled={mutation.isPending}
        size="md"
      >
        <form
          className="space-y-4 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!mutation.isPending) mutation.mutate();
          }}
        >
          <div>
            <h2
              id="charge-cancellation-rating-title"
              className="text-base font-semibold"
            >
              Charge cancellation rating?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The driver chose a reason that carries no
              penalty. Charging applies the usual 2.5%
              rating deduction for a driver cancellation. It
              can only be charged once.
            </p>
          </div>
          <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-4 text-xs sm:grid-cols-2">
            <p>
              <span className="font-semibold">Ride:</span>{' '}
              <span className="font-mono">{ride.id}</span>
            </p>
            <p>
              <span className="font-semibold">Driver:</span>{' '}
              {ride.driverName ||
                ride.lastAssignedDriverName ||
                '—'}
            </p>
            <p>
              <span className="font-semibold">Reason:</span>{' '}
              {(ride.cancellationReasonCode ?? '—').replace(
                /_/g,
                ' ',
              )}
            </p>
            <p className="sm:col-span-2">
              <span className="font-semibold">
                Driver&apos;s explanation:
              </span>{' '}
              {ride.cancellationReason || '—'}
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn-secondary"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Keep as is
            </button>
            <button
              type="submit"
              className="btn-danger"
              disabled={mutation.isPending}
            >
              {mutation.isPending
                ? 'Charging…'
                : 'Charge rating'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
      {showError && (
        <ActionSnackbar
          tone="error"
          title="Rating not charged"
          description="This cancellation may already be charged. Refresh the ride and try again."
          onDismiss={dismissError}
        />
      )}
    </>
  );
}
