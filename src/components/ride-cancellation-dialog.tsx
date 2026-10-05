import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import {
  adminCancelRide,
  type AdminLiveRide,
} from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { TextAreaField } from './form-controls';
import { ActionSnackbar } from './action-snackbar';

export function canCancelRide(status: string): boolean {
  return (
    !!status &&
    !['completed', 'cancelled'].includes(
      status.toLowerCase(),
    )
  );
}

export function RideCancellationDialog({
  ride,
  onClose,
  onCancelled,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [reason, setReason] = useState('');
  const [showError, setShowError] = useState(false);
  const dismissError = useCallback(
    () => setShowError(false),
    [],
  );
  const mutation = useMutation({
    mutationFn: () =>
      adminCancelRide(ride.id, { reason: reason.trim() }),
    onSuccess: onCancelled,
    onError: () => setShowError(true),
  });
  return (
    <>
      <AdminSidePanel
        labelledBy="cancel-ride-title"
        onClose={onClose}
        closeDisabled={mutation.isPending}
        size="md"
      >
        <form
          className="space-y-4 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              !mutation.isPending &&
              reason.trim().length >= 3 &&
              canCancelRide(ride.status)
            )
              mutation.mutate();
          }}
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/40">
              <CancelOutlinedIcon sx={{ fontSize: 22 }} />
            </span>
            <div>
              <h2
                id="cancel-ride-title"
                className="text-base font-semibold"
              >
                Cancel ride?
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                The ride will be marked Cancelled and kept
                in ride history. The assigned driver will be
                released, applicable wallet reservations and
                refunds handled, and your reason recorded.
                No cancellation fee is applied.
              </p>
            </div>
          </div>
          <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-4 text-xs sm:grid-cols-2">
            <p>
              <span className="font-semibold">Ride:</span>{' '}
              <span className="font-mono">{ride.id}</span>
            </p>
            <p>
              <span className="font-semibold">Rider:</span>{' '}
              {ride.riderName || '—'}
            </p>
            <p>
              <span className="font-semibold">Driver:</span>{' '}
              {ride.driverName || 'Unassigned'}
            </p>
            <p>
              <span className="font-semibold">Status:</span>{' '}
              {ride.status.replace(/_/g, ' ')}
            </p>
          </div>
          <TextAreaField
            label="Cancellation reason (required)"
            value={reason}
            onChange={(value) => {
              setReason(value);
              mutation.reset();
              dismissError();
            }}
            rows={4}
            maxLength={1000}
            required
            disabled={mutation.isPending}
            placeholder="Describe why this ride needs to be cancelled"
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn-secondary"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Keep ride
            </button>
            <button
              type="submit"
              className="btn-danger"
              disabled={
                mutation.isPending ||
                reason.trim().length < 3 ||
                !canCancelRide(ride.status)
              }
            >
              {mutation.isPending
                ? 'Cancelling ride…'
                : 'Confirm cancellation'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
      {showError && (
        <ActionSnackbar
          tone="error"
          title="Ride cancellation failed"
          description="Could not cancel this ride. Refresh its status and try again."
          onDismiss={dismissError}
        />
      )}
    </>
  );
}
