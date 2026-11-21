import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import { adminStartRide, type AdminLiveRide } from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { TextAreaField } from './form-controls';
import { ActionSnackbar } from './action-snackbar';
import { StatusPill } from './status-pill';

const ADMIN_STARTABLE_STATUSES = [
  'accepted',
  'driver_arriving',
  'driver_en_route',
  'driver_arrived',
];

/** Assigned rides the driver has not started yet; mirrors the API's admin start rule. */
export function canAdminStartRide(ride: AdminLiveRide): boolean {
  return (
    Boolean(ride.driverId) &&
    ADMIN_STARTABLE_STATUSES.includes(ride.status.toLowerCase())
  );
}

export function RideStartDialog({
  ride,
  onClose,
  onStarted,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onStarted: () => void;
}) {
  const [reason, setReason] = useState('');
  const [showError, setShowError] = useState(false);
  const dismissError = useCallback(() => setShowError(false), []);
  const mutation = useMutation({
    mutationFn: () => adminStartRide(ride.id, { reason: reason.trim() }),
    onSuccess: onStarted,
    onError: () => setShowError(true),
  });
  return (
    <>
      <AdminSidePanel
        labelledBy="start-ride-title"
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
              canAdminStartRide(ride)
            )
              mutation.mutate();
          }}
        >
          <div className="flex items-start gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--status-info-bg)] text-[color:var(--status-info-fg)]">
              <PlayArrowOutlinedIcon sx={{ fontSize: 16 }} />
            </span>
            <div>
              <h2
                id="start-ride-title"
                className="text-base font-medium"
              >
                Start ride?
              </h2>
              <p className="mt-1 text-sm max-sm:text-xs text-muted-foreground">
                The ride will be marked In Progress as if the driver tapped
                Start. The pickup is recorded at the booked pickup location, the
                rider PIN is not required, and your reason is recorded. The
                driver still ends the trip as usual.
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
          </div>
          <TextAreaField
            label="Start reason (required)"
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
            placeholder="Describe why this ride is being started by an administrator"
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
                !canAdminStartRide(ride)
              }
            >
              {mutation.isPending ? 'Starting ride…' : 'Start ride'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
      {showError && (
        <ActionSnackbar
          tone="error"
          title="Ride start failed"
          description="Could not start this ride. Refresh its status and try again."
          onDismiss={dismissError}
        />
      )}
    </>
  );
}
