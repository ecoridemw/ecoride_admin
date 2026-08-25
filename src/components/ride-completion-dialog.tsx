import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import { adminCompleteRide, type AdminCompleteRideResponse, type AdminLiveRide } from '../api';
import { NumberInputField, TextAreaField } from './form-controls';

type ApiError = {
  response?: { data?: { error?: string } };
  message?: string;
};

function getErrorMessage(error: unknown): string {
  const apiError = error as ApiError;
  return apiError.response?.data?.error ?? apiError.message ?? 'Could not complete this ride.';
}

function formatMoney(value: number | null | undefined): string {
  return value === null || value === undefined
    ? '—'
    : `MWK ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export function RideCompletionDialog({
  ride,
  onClose,
  onCompleted,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onCompleted: (response: AdminCompleteRideResponse) => void;
}) {
  const [reason, setReason] = useState('');
  const [cashReceived, setCashReceived] = useState<number>();
  const [error, setError] = useState('');
  const isCash = !ride.paymentType || ride.paymentType.toLowerCase() === 'cash';

  const mutation = useMutation({
    mutationFn: () =>
      adminCompleteRide(ride.id, {
        reason: reason.trim(),
        ...(isCash && cashReceived !== undefined ? { cashReceived } : {}),
      }),
    onSuccess: onCompleted,
    onError: (mutationError) => setError(getErrorMessage(mutationError)),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !mutation.isPending) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mutation.isPending, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-ride-title"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target && !mutation.isPending) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <TaskAltOutlinedIcon sx={{ fontSize: 22 }} />
          </span>
          <div>
            <h2 id="complete-ride-title" className="text-base font-semibold">
              Complete ride
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              This emergency action finalizes the normal ride ledger, waives pending additional fare, releases the
              driver, and records your identity and reason in the audit trail.
            </p>
          </div>
        </div>

        <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-4 text-xs sm:grid-cols-2">
          <p>
            <span className="font-semibold">Ride:</span> <span className="font-mono">{ride.id}</span>
          </p>
          <p>
            <span className="font-semibold">Driver:</span> {ride.driverName || 'Unassigned'}
          </p>
          <p>
            <span className="font-semibold">Status:</span> {ride.status.replace(/_/g, ' ')}
          </p>
          <p>
            <span className="font-semibold">Payment:</span> {ride.paymentType.replace(/_/g, ' ')}
          </p>
          <p>
            <span className="font-semibold">Current fare:</span> {formatMoney(ride.actualFare ?? ride.fare)}
          </p>
          <p>
            <span className="font-semibold">Pending additional:</span> {formatMoney(ride.pendingAdditionalFare)}
          </p>
        </div>

        <TextAreaField
          label="Completion reason (required)"
          value={reason}
          onChange={(value) => {
            setReason(value);
            setError('');
          }}
          rows={4}
          maxLength={1000}
          disabled={mutation.isPending}
          placeholder="Describe the driver-app or operational fault requiring this override"
        />

        {isCash ? (
          <div>
            <NumberInputField
              label="Cash received (MWK, optional)"
              value={cashReceived}
              onChange={(value) => {
                setCashReceived(value);
                setError('');
              }}
              min={0}
              step="0.01"
              disabled={mutation.isPending}
              placeholder="Blank means exact recalculated fare"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              A shortfall becomes RideHub debt; an excess is recorded as change returned.
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={mutation.isPending || reason.trim().length < 3}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? 'Completing ride…' : 'Confirm completion'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
