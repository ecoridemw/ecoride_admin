import { useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getFareDisputeDriverPayouts,
  reverseDriverDisbursement,
  type FareDisputeDriverPayout,
} from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { FieldHelpButton } from './field-help-button';
import { TextAreaField } from './form-controls';
import {
  formatDate,
  formatMoney,
  formatStatus,
} from '../utils/formatters';

function errorMessage(error: unknown): string {
  const value = error as {
    response?: { data?: { error?: string } };
    message?: string;
  };
  return (
    value.response?.data?.error ??
    value.message ??
    'The payout could not be reversed.'
  );
}

/** Driver payouts for a fare dispute, with a clawback reversal linked to the case. */
export function FareDisputeDriverPayouts({
  caseId,
  hasDriver,
  isSuperAdmin,
}: {
  caseId: string;
  hasDriver: boolean;
  isSuperAdmin: boolean;
}) {
  const client = useQueryClient();
  const [selected, setSelected] =
    useState<FareDisputeDriverPayout | null>(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const payouts = useQuery({
    queryKey: ['criticality', 'driverPayouts', caseId],
    queryFn: ({ signal }) =>
      getFareDisputeDriverPayouts(caseId, signal),
    enabled: hasDriver,
  });
  const reverse = useMutation({
    mutationFn: (payout: FareDisputeDriverPayout) =>
      reverseDriverDisbursement(
        payout.id,
        reason.trim(),
        caseId,
      ),
    onSuccess: async (_, payout) => {
      setNotice(
        `Payout reversed. The driver now owes ${formatMoney(payout.amountMwk, payout.currency)}.`,
      );
      setSelected(null);
      setReason('');
      await client.invalidateQueries({
        queryKey: ['criticality'],
      });
    },
  });

  return (
    <section
      aria-labelledby="fare-dispute-payouts-title"
      data-tour="fare-dispute-payouts"
      className="space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="fare-dispute-payouts-title"
          className="text-sm font-semibold text-foreground"
        >
          Driver payouts
        </h2>
        <FieldHelpButton
          title="Reverse a driver payout"
          description="Reverse a payout that included an inflated fare. The driver owes the payout amount, which is recovered from future earnings. The reversal and your reason are recorded on this case."
        />
      </div>
      {notice ? (
        <p
          role="status"
          className="text-xs text-blue-700"
        >
          {notice}
        </p>
      ) : null}
      {!hasDriver ? (
        <p className="mt-2 text-xs text-muted-foreground">
          This case has no assigned driver.
        </p>
      ) : payouts.isLoading ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Loading payouts…
        </p>
      ) : payouts.isError ? (
        <p
          role="alert"
          className="mt-2 text-xs text-red-700"
        >
          Payouts could not be loaded.{' '}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => void payouts.refetch()}
          >
            Retry
          </button>
        </p>
      ) : (payouts.data ?? []).length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          No successful payouts for this driver.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {(payouts.data ?? []).map((payout) => (
            <li
              key={payout.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground">
                  {formatMoney(
                    payout.amountMwk,
                    payout.currency,
                  )}
                </p>
                <p className="text-muted-foreground">
                  {formatDate(payout.succeededAt)} ·{' '}
                  {formatStatus(payout.methodType ?? '')}
                  {payout.accountLastFour
                    ? ` ···${payout.accountLastFour}`
                    : ''}
                </p>
              </div>
              {payout.reversed ? (
                <span className="badge badge-red">
                  Reversed
                </span>
              ) : isSuperAdmin ? (
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => {
                    reverse.reset();
                    setNotice('');
                    setSelected(payout);
                  }}
                >
                  Reverse payout (driver owes)
                </button>
              ) : (
                <span className="text-muted-foreground">
                  {formatStatus(payout.status)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {hasDriver && !isSuperAdmin ? (
        <p className="mt-2 text-xs text-blue-700">
          Reversing a payout requires a super administrator.
        </p>
      ) : null}

      {selected ? (
        <AdminSidePanel
          labelledBy="fare-dispute-reverse-title"
          onClose={() => {
            if (!reverse.isPending) setSelected(null);
          }}
          closeDisabled={reverse.isPending}
          size="sm"
        >
          <form
            className="space-y-4 p-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (reason.trim() && !reverse.isPending)
                reverse.mutate(selected);
            }}
          >
            <div>
              <h3
                id="fare-dispute-reverse-title"
                className="text-base font-semibold text-foreground"
              >
                Reverse payout
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                The driver will owe{' '}
                {formatMoney(
                  selected.amountMwk,
                  selected.currency,
                )}
                , recovered from future earnings. This
                cannot be undone and is recorded on this
                case.
              </p>
            </div>
            <TextAreaField
              label="Reason (required)"
              value={reason}
              onChange={setReason}
              rows={4}
              maxLength={1000}
              disabled={reverse.isPending}
              placeholder="e.g. Payout included a fare inflated by a ride the driver did not end"
            />
            {reverse.isError ? (
              <p
                role="alert"
                className="text-xs text-red-700"
              >
                {errorMessage(reverse.error)}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-secondary"
                disabled={reverse.isPending}
                onClick={() => setSelected(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-red"
                disabled={
                  !reason.trim() || reverse.isPending
                }
              >
                {reverse.isPending
                  ? 'Reversing…'
                  : 'Reverse payout'}
              </button>
            </div>
          </form>
        </AdminSidePanel>
      ) : null}
    </section>
  );
}
