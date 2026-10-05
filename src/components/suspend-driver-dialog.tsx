import { useId, useState } from 'react';
import {
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { suspendDriver } from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { DataSelector } from './data-selector';
import { TextAreaControl } from './form-controls';
import { formatDate } from '../utils/formatters';

export function SuspendDriverDialog({
  driverId,
  driverName,
  onClose,
}: {
  driverId: string;
  driverName: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const queryClient = useQueryClient();
  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const mutation = useMutation({
    mutationFn: () =>
      suspendDriver(driverId, Number(days), reason.trim()),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['driver', driverId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['drivers'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['stats'],
      });
      onClose();
    },
  });
  const validReason =
    reason.trim().length > 0 && reason.trim().length <= 500;
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={mutation.isPending}
      size="md"
    >
      <form
        className="min-h-full bg-card text-card-foreground"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (validReason && !mutation.isPending)
            mutation.mutate();
        }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-border p-5">
          <div>
            <h2
              id={titleId}
              className="text-lg font-semibold"
            >
              Temporarily Suspend Driver
            </h2>
            <p className="text-xs text-muted-foreground">
              {driverName}
            </p>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            onClick={onClose}
            disabled={mutation.isPending}
            aria-label="Close suspension"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <p className="text-xs text-muted-foreground">
            The driver will not receive or accept new ride
            requests during this period. An existing ride
            can finish. Access resumes when the suspension
            expires, subject to normal eligibility.
          </p>
          <DataSelector
            label="Suspension period"
            disabled={mutation.isPending}
            value={days}
            onChange={setDays}
            options={[1, 3, 7, 14, 28].map((value) => ({
              value: String(value),
              label: `${value} ${value === 1 ? 'day' : 'days'}`,
            }))}
          />
          <p className="text-xs text-muted-foreground">
            Expected end:{' '}
            {formatDate(
              new Date(
                Date.now() + Number(days) * 86400000,
              ).toISOString(),
            )}
          </p>
          <div>
            <label
              htmlFor={reasonId}
              className="mb-1 block text-xs font-semibold text-foreground"
            >
              Reason
            </label>
            <TextAreaControl
              id={reasonId}
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              disabled={mutation.isPending}
              maxLength={500}
              className="input w-full"
              rows={3}
              aria-invalid={submitted && !validReason}
              aria-describedby={
                submitted && !validReason
                  ? `${reasonId}-error`
                  : undefined
              }
            />
            {submitted && !validReason && (
              <p
                id={`${reasonId}-error`}
                className="mt-1 text-xs text-destructive"
              >
                Enter a reason of up to 500 characters.
              </p>
            )}
          </div>
          {mutation.isError && (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              Unable to suspend this driver. Refresh their
              details to check for an existing suspension,
              then try again.
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-5">
          <button
            type="button"
            className="btn-secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-danger"
            disabled={mutation.isPending}
          >
            {mutation.isPending
              ? 'Suspending…'
              : `Suspend for ${days} ${days === '1' ? 'day' : 'days'}`}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
