import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { adminCompleteRideStop, type AdminLiveRide } from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { TextAreaField } from './form-controls';
import { ActionSnackbar } from './action-snackbar';
import { StatusPill } from './status-pill';
import {
  getNextRecordableRideStop,
  type NextRecordableRideStop,
} from '../utils/ride-stop-record';
import {
  UserFacingError,
  getUserFacingError,
} from '../utils/user-facing-error';

const STOP_PROGRESS_CHANGED =
  'Stop progress changed. Refresh the ride and try again.';

export function RideStopRecordDialog({
  ride,
  stop,
  loadCurrentRide,
  onClose,
  onRecorded,
}: {
  ride: AdminLiveRide;
  stop: NextRecordableRideStop;
  /** Refetches the ride; null when it is no longer available. */
  loadCurrentRide: () => Promise<AdminLiveRide | null>;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const [reason, setReason] = useState('');
  const [showError, setShowError] = useState(false);
  const dismissError = useCallback(() => setShowError(false), []);
  const mutation = useMutation({
    mutationFn: async () => {
      // The driver may have recorded the stop since the menu was opened.
      const current = await loadCurrentRide();
      if (!current || getNextRecordableRideStop(current)?.index !== stop.index)
        throw new UserFacingError(STOP_PROGRESS_CHANGED);
      return adminCompleteRideStop(ride.id, stop.index, {
        reason: reason.trim(),
      });
    },
    onSuccess: onRecorded,
    onError: () => setShowError(true),
  });
  const stopStillPending =
    getNextRecordableRideStop(ride)?.index === stop.index;
  return (
    <>
      <AdminSidePanel
        labelledBy="record-stop-title"
        onClose={onClose}
        closeDisabled={mutation.isPending}
        size="md"
      >
        <form
          className="space-y-4 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              !mutation.isPending &&
              reason.trim().length >= 3 &&
              stopStillPending
            )
              mutation.mutate();
          }}
        >
          <div className="flex items-start gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--status-info-bg)] text-[color:var(--status-info-fg)]">
              <PlaceOutlinedIcon sx={{ fontSize: 16 }} />
            </span>
            <div>
              <h2
                id="record-stop-title"
                className="text-base font-medium"
              >
                Record stop {stop.order}
              </h2>
              <p className="mt-1 text-sm max-sm:text-xs text-muted-foreground">
                Stop {stop.order} will be marked Completed as if the driver
                tapped it. The stop is recorded at the booked stop location for
                the driver, and your reason is recorded. The driver continues
                the trip as usual.
              </p>
            </div>
          </div>
          <div className="grid items-center gap-2 border-y border-border py-4 text-xs sm:grid-cols-2">
            <p>
              <span className="font-medium">Ride:</span>{' '}
              <span className="font-mono">{ride.id}</span>
            </p>
            <p>
              <span className="font-medium">Rider:</span>{' '}
              {ride.riderName || '—'}
            </p>
            <p>
              <span className="font-medium">Driver:</span>{' '}
              {ride.driverName || 'Unassigned'}
            </p>
            <p>
              <span className="font-medium">Status:</span>{' '}
              <StatusPill status={ride.status} />
            </p>
            <p>
              <span className="font-medium">Stop {stop.order}:</span>{' '}
              {stop.label}
            </p>
            <p>
              <span className="font-medium">Address:</span> {stop.address}
            </p>
          </div>
          <TextAreaField
            label="Record reason (required)"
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
            placeholder="Describe why this stop is being recorded by an administrator"
          />
          <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
            <button
              type="button"
              className="btn-secondary"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Keep status
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={
                mutation.isPending ||
                reason.trim().length < 3 ||
                !stopStillPending
              }
            >
              {mutation.isPending ? 'Recording stop…' : 'Record stop'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
      {showError && (
        <ActionSnackbar
          tone="error"
          title="Stop recording failed"
          description={getUserFacingError(
            mutation.error,
            'Could not record this stop. Refresh the ride and try again.',
          )}
          onDismiss={dismissError}
        />
      )}
    </>
  );
}
