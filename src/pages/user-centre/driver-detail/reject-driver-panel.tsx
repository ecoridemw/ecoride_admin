import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getUserFacingError, rejectDriver } from '../../../api';
import { DataSelector, InlineNotice } from '../../../components';
import { AdminSidePanel } from '../../../components/admin-side-panel';
import {
  FORM_LABEL_CLASS,
  TextAreaControl,
} from '../../../components/form-controls';
import { PANEL_BOTTOM_STYLE } from '../../../components/shared-classes-2';
import type { Driver, DriverRegistrationCorrectionCode } from '../../../types';
import { adminQueryKeys } from '../../../utils/admin-query';
import { formatMK } from '../../../utils/formatters';
import { RED_OUTLINE_BUTTON } from './driver-detail-ui';

const registrationCorrectionOptions = [
  { value: 'licence', label: "Driver's licence" },
  { value: 'profile', label: 'Driver profile' },
  { value: 'vehicle', label: 'Vehicle information' },
  { value: 'support', label: 'Support-assisted correction' },
];

function rejectedMessage(driver: Driver): string {
  if (driver.registrationFeeSettlementMode === 'ledger_deferred')
    return 'Driver rejected. The existing ledger owing remains and no refund was created.';
  if (
    driver.registrationFeeStatus !== 'paid' &&
    driver.registrationFeeRefundStatus === 'not_required'
  )
    return 'Driver rejected. No paid registration fee required a refund.';
  return `Driver rejected. Registration fee refund status: ${(driver.registrationFeeRefundStatus ?? 'action pending').replace(/_/g, ' ')}.`;
}

export function RejectDriverPanel({
  driver,
  onClose,
  onRejected,
}: {
  driver: Driver;
  onClose: () => void;
  onRejected: (message: string) => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [correctionCode, setCorrectionCode] =
    useState<DriverRegistrationCorrectionCode>('support');
  const reject = useMutation({
    mutationFn: () => rejectDriver(driver.id, reason, correctionCode),
    onSuccess: (updatedDriver) => {
      for (const queryKey of [
        ['driver', driver.id],
        adminQueryKeys.drivers.pending,
        adminQueryKeys.shell.all,
      ])
        void queryClient.invalidateQueries({ queryKey });
      onRejected(rejectedMessage(updatedDriver));
    },
  });

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={reject.isPending}
      size="md"
    >
      <div
        className="flex min-h-full w-full flex-col gap-4 bg-card px-4 pt-4 text-card-foreground"
        onClick={(event) => event.stopPropagation()}
      >
        <h2
          id={titleId}
          className="text-lg font-medium max-sm:text-base"
        >
          Reject Driver Registration
        </h2>
        <p className="text-xs text-muted-foreground">
          Choose the correction portal and explain what the driver must fix. The
          financial outcome below is applied immediately.
        </p>
        <div>
          <span className={`${FORM_LABEL_CLASS} mb-1`}>
            Correction required
          </span>
          <DataSelector
            ariaLabel="Registration correction required"
            className="w-full"
            value={correctionCode}
            onChange={(value) =>
              setCorrectionCode(value as DriverRegistrationCorrectionCode)
            }
            options={registrationCorrectionOptions}
          />
        </div>
        <div className="border-y border-border py-3 text-xs">
          <p className="font-medium text-foreground">
            Registration fee outcome
          </p>
          {driver.registrationFeeStatus !== 'paid' ? (
            <p className="mt-1 text-muted-foreground">
              No fee was paid, so no refund or ledger change will be created.
            </p>
          ) : driver.registrationFeeSettlementMode === 'ledger_deferred' ? (
            <p className="mt-1 text-muted-foreground">
              The fee remains a single owing ledger balance. No refund or
              replacement fee is required.
            </p>
          ) : (
            <p className="mt-1 text-red-700 dark:text-red-400">
              {formatMK(driver.registrationFeeAmountMwk ?? 0)} will be disbursed
              to the original payer phone, with the verified driver phone as
              fallback. The driver must pay again after correcting and
              resubmitting.
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor={reasonId}
            className={`${FORM_LABEL_CLASS} mb-1`}
          >
            Reason sent to driver
          </label>
          <TextAreaControl
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={reject.isPending}
            className="input !h-32 w-full resize-none py-2"
            placeholder="Enter rejection reason..."
          />
        </div>
        {reject.isError ? (
          <InlineNotice tone="error">
            {getUserFacingError(
              reject.error,
              'The driver could not be rejected. Try again.',
            )}
          </InlineNotice>
        ) : null}
        <div className={`${PANEL_BOTTOM_STYLE} mt-auto`}>
          <button
            type="button"
            onClick={onClose}
            disabled={reject.isPending}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => reject.mutate()}
            className={RED_OUTLINE_BUTTON}
            disabled={reject.isPending || !reason.trim()}
          >
            {reject.isPending ? 'Rejecting…' : 'Reject Driver'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
