import { useId } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { executeTargetedDriverDisbursementRun } from '../api';
import type { DriverFinancialPositionCandidate } from '../types';
import { formatMoney } from '../utils/formatters';
import { createRequestId } from '../utils/request-id';

export function TargetedDisbursementDialog({
  drivers,
  onClose,
  onCompleted,
}: {
  drivers: DriverFinancialPositionCandidate[];
  onClose: () => void;
  onCompleted?: (message: string) => void;
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const [requestId] = useState(createRequestId);
  const total = drivers.reduce(
    (sum, driver) => sum + Math.max(0, driver.matureAvailableBalance),
    0,
  );
  const ineligible = drivers.filter(
    (driver) => !driver.eligibleForDisbursement,
  );
  const mutation = useMutation({
    mutationFn: () =>
      executeTargetedDriverDisbursementRun(
        drivers.map((driver) => driver.driverId),
        requestId,
      ),
    onSuccess: async (batch) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['driverFinancialPositions'],
        }),
        queryClient.invalidateQueries({ queryKey: ['driverDisbursements'] }),
        queryClient.invalidateQueries({
          queryKey: ['driverDisbursementBatches'],
        }),
        queryClient.invalidateQueries({ queryKey: ['drivers'] }),
        queryClient.invalidateQueries({ queryKey: ['driver'] }),
      ]);
      onCompleted?.(
        batch.status.includes('dry_run')
          ? `Dry run created for ${batch.eligibleDriverCount} driver${batch.eligibleDriverCount === 1 ? '' : 's'}.`
          : `Payout run created for ${batch.eligibleDriverCount} driver${batch.eligibleDriverCount === 1 ? '' : 's'}.`,
      );
      onClose();
    },
  });

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      size="md"
      closeDisabled={mutation.isPending}
    >
      <div
        className="w-full overflow-y-auto bg-white dark:bg-slate-950 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="border-b border-border p-5">
          <h3
            id={panelTitleId + '-1'}
            className="text-base font-semibold text-foreground"
          >
            Trigger selected driver disbursement
            {drivers.length === 1 ? '' : 's'}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            The system will recalculate each driver’s full mature available
            balance before reserving funds. Provider initiation does not reduce
            the ledger until authoritative verification succeeds.
          </p>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="admin-panel-muted p-3">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                Selected drivers
              </div>
              <div className="mt-1 text-xl font-semibold text-foreground">
                {drivers.length}
              </div>
            </div>
            <div className="admin-panel-muted p-3">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                Current mature total
              </div>
              <div className="mt-1 text-xl font-semibold text-foreground">
                {formatMoney(total)}
              </div>
            </div>
          </div>

          <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {drivers.map((driver) => (
              <div
                key={driver.driverId}
                className="flex items-start justify-between gap-4 px-3 py-3"
              >
                <div className="min-w-0">
                  <Link
                    to={`/drivers/${driver.driverId}`}
                    className="block truncate text-sm font-semibold text-foreground hover:text-blue-700 hover:underline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {driver.driverName}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {driver.payoutMethodType?.replace(/_/g, ' ') ??
                      (driver.eligibleForDisbursement
                        ? 'Verified payout method'
                        : 'No payout method')}{' '}
                    {driver.payoutMethodMasked ?? ''}
                  </div>
                  {!driver.eligibleForDisbursement ? (
                    <div className="mt-1 text-xs text-red-700">
                      {driver.ineligibilityReason}
                    </div>
                  ) : null}
                </div>
                <div className="shrink-0 text-right text-sm font-semibold text-foreground">
                  {formatMoney(driver.matureAvailableBalance)}
                </div>
              </div>
            ))}
          </div>

          {mutation.isError ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {(mutation.error as Error).message}
            </div>
          ) : null}
          {ineligible.length > 0 ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Resolve all eligibility issues before triggering this payout run.
            </div>
          ) : null}
        </div>

        <div className="flex flex-row-reverse gap-2 border-t border-border bg-gray-50 p-4 dark:bg-slate-900">
          <button
            type="button"
            className="btn-red"
            disabled={
              drivers.length === 0 ||
              ineligible.length > 0 ||
              mutation.isPending
            }
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending
              ? 'Creating payout run…'
              : 'Trigger disbursement'}
          </button>
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
