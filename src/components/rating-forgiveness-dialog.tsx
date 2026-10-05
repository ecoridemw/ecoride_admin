import { useCallback, useState } from 'react';
import {
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { forgiveRiderRating } from '../api';
import type { AdminRideRating } from '../types';
import { AdminSidePanel } from './admin-side-panel';
import { TextAreaField } from './form-controls';
import { ActionSnackbar } from './action-snackbar';

export function RatingForgivenessDialog({
  rating,
  onClose,
}: {
  rating: AdminRideRating;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [showError, setShowError] = useState(false);
  const dismissError = useCallback(
    () => setShowError(false),
    [],
  );
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      forgiveRiderRating(rating.eventId, reason.trim()),
    onSuccess: () => {
      void client.invalidateQueries();
      onClose();
    },
    onError: () => setShowError(true),
  });
  return (
    <>
      <AdminSidePanel
        labelledBy="forgive-rating-title"
        onClose={onClose}
        closeDisabled={mutation.isPending}
        size="md"
      >
        <form
          className="space-y-4 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              reason.trim().length >= 3 &&
              !mutation.isPending
            )
              mutation.mutate();
          }}
        >
          <h2
            id="forgive-rating-title"
            className="text-base font-semibold"
          >
            Forgive rider rating?
          </h2>
          <p className="text-sm text-muted-foreground">
            Remove this {rating.rating}/5 rating from the
            rider’s score. The original feedback and your
            reason remain in the audit history. Other rating
            deductions are preserved.
          </p>
          <TextAreaField
            label="Forgiveness reason (required)"
            value={reason}
            onChange={setReason}
            rows={4}
            maxLength={1000}
            required
            disabled={mutation.isPending}
          />
          <div className="flex justify-end gap-2">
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
              className="btn-green"
              disabled={
                mutation.isPending ||
                reason.trim().length < 3
              }
            >
              {mutation.isPending
                ? 'Forgiving…'
                : 'Confirm forgiveness'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
      {showError && (
        <ActionSnackbar
          tone="error"
          title="Rating forgiveness failed"
          description="The rating could not be forgiven. Refresh and try again, or review its historical records."
          onDismiss={dismissError}
        />
      )}
    </>
  );
}
