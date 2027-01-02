import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import {
  adminCompleteRide,
  getAdminCompletionPreview,
  getUserFacingError,
  type AdminCompleteRideRequest,
  type AdminCompleteRideResponse,
  type AdminCompletionPreview,
  type AdminLiveRide,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDistance, formatMK, formatMKDecimal } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  TABLE_NUMERIC_CELL,
} from './data-page-primitives';
import { FieldHelpButton } from './field-help-button';
import {
  CheckboxField,
  FORM_LABEL_CLASS,
  InputControl,
  NumberInputField,
  TextAreaField,
} from './form-controls';
import { InlineNotice } from './inline-notice';
import { ResponsiveDataSurface } from './responsive-data-surface';
import {
  additionalAttemptLabels,
  completionQuote,
  reviewCompletionEvidence,
  sameCompletionEvidence,
  validKilometres,
} from './ride-completion-evidence';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { StatusPill } from './status-pill';
import { StepSelector } from './step-selector';

const sectionStyle = 'border-b border-border py-[13px]';

function CompletionSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={sectionStyle}>
      <h3 className="mb-1.5 text-xs font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px] text-xs">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right tabular-nums [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

function formatFare(amount: number | undefined) {
  return amount !== undefined && !Number.isInteger(amount)
    ? formatMKDecimal(amount)
    : formatMK(amount);
}

function BookingRows({
  fare,
}: {
  fare: AdminCompletionPreview['originalFare'];
}) {
  return (
    <>
      <Detail label="Booked fare">{formatFare(fare?.bookedTotal)}</Detail>
      <Detail label="Wallet funding applied to booking">
        {formatFare(fare?.walletApplied)}
      </Detail>
      <BookingCollectionRows fare={fare} />
      <Detail label="Booked balance due">
        <strong>{formatFare(fare?.balanceDue)}</strong>
      </Detail>
    </>
  );
}

function BookingCollectionRows({
  fare,
}: {
  fare: AdminCompletionPreview['originalFare'];
}) {
  if (!fare || fare.balanceDue >= fare.netPayable) return null;

  return (
    <>
      <Detail label="Booked fare after wallet">
        {formatFare(fare.netPayable)}
      </Detail>
      <Detail label="Booked fare collected outside wallet">
        {formatFare(fare.netPayable - fare.balanceDue)}
      </Detail>
    </>
  );
}

function AdditionalFundingRows({
  fare,
}: {
  fare: AdminCompletionPreview['additionalFare'];
}) {
  return (
    <>
      {fare && fare.externalApplied > 0 ? (
        <Detail label="Additional fare paid externally">
          {formatFare(fare.externalApplied)}
        </Detail>
      ) : null}
      {fare && fare.cashApplied > 0 ? (
        <Detail label="Additional fare paid in cash">
          {formatFare(fare.cashApplied)}
        </Detail>
      ) : null}
    </>
  );
}

function FareSummary({
  booking,
  settlement,
}: {
  booking: AdminCompletionPreview['originalFare'];
  settlement: AdminCompletionPreview['additionalFare'];
}) {
  const rows = [
    [
      'Booked fare',
      booking?.bookedTotal,
      booking?.walletApplied,
      booking?.balanceDue,
    ],
    [
      'Additional fare',
      settlement?.assessedAmount,
      settlement?.walletApplied,
      settlement?.balanceDue,
    ],
  ] as const;

  return (
    <ResponsiveDataSurface
      desktop={
        <TableSurface>
          <StandardTable
            className="w-full text-xs"
            resizable={false}
          >
            <StandardTableHead>
              <tr>
                <StandardHeadCell sortable={false}>
                  Fare component
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  numeric
                >
                  Assessed
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  numeric
                >
                  Wallet applied
                </StandardHeadCell>
                <StandardHeadCell
                  sortable={false}
                  numeric
                >
                  Balance due
                </StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">
              {rows.map(([label, assessed, wallet, due]) => (
                <tr key={label}>
                  <th
                    scope="row"
                    className="px-4 py-2 text-left font-medium"
                  >
                    {label}
                  </th>
                  {[assessed, wallet, due].map((amount, index) => (
                    <td
                      key={index}
                      className={`px-4 py-2 [overflow-wrap:anywhere] ${TABLE_NUMERIC_CELL} ${index === 2 ? 'font-semibold' : ''}`}
                    >
                      {formatFare(amount)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      }
      mobile={rows.map(([label, assessed, wallet, due]) => (
        <div
          key={label}
          className="admin-mobile-data-card"
        >
          <p className="admin-text-body font-medium">{label}</p>
          <dl>
            <Detail label="Assessed">{formatFare(assessed)}</Detail>
            <Detail label="Wallet applied">{formatFare(wallet)}</Detail>
            <Detail label="Balance due">
              <strong>{formatFare(due)}</strong>
            </Detail>
          </dl>
        </div>
      ))}
    />
  );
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
  const queryClient = useQueryClient();
  const [chosenStep, setChosenStep] = useState<string>();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [removeWalletCredit, setRemoveWalletCredit] = useState(false);
  const [recordAsCash, setRecordAsCash] = useState(false);
  const [addOverdrive, setAddOverdrive] = useState(false);
  const [overdrivenKilometres, setOverdrivenKilometres] = useState<number>();
  const submitting = useRef(false);
  const kilometresValid = validKilometres(overdrivenKilometres);
  const previewKilometres =
    addOverdrive && kilometresValid ? overdrivenKilometres : undefined;
  const preview = useQuery({
    queryKey: ['adminCompletionPreview', ride.id, previewKilometres ?? null],
    queryFn: ({ signal }) =>
      getAdminCompletionPreview(ride.id, previewKilometres, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: 'always',
    // Completing the ride waits for this answer, so without a network it has to fail and not wait for the network.
    networkMode: 'always',
    retry: false,
  });
  const review = reviewCompletionEvidence(preview.data, ride.id);
  const { originalFare, additionalFare, paymentType } = review;
  const needsDispute = review.applied || review.processing;
  const step = chosenStep ?? (needsDispute ? 'settlement' : 'booking');
  const canRecordAsCash = paymentType !== 'cash' && paymentType !== 'corporate';
  const collectsCash =
    paymentType === 'cash' || (canRecordAsCash && recordAsCash);
  const paymentLabel =
    paymentType === 'mobile_money' || paymentType === 'mobilemoney'
      ? 'Mobile money'
      : paymentType.charAt(0).toUpperCase() +
        paymentType.slice(1).replace(/_/g, ' ');
  const additionalPaymentLabel =
    review.additionalPaymentMethod === 'cash'
      ? 'Cash'
      : review.additionalPaymentMethod === 'mobile_money'
        ? 'Mobile money'
        : undefined;
  const attemptLabel = review.attemptStatus
    ? additionalAttemptLabels[review.attemptStatus]
    : 'Unavailable';
  const disposition = review.data?.additionalPaymentAttemptDisposition;
  const dispositionLabel =
    disposition === 'credited'
      ? 'Credited to the rider wallet'
      : disposition === 'partially_credited'
        ? 'Partially credited to the rider wallet'
        : disposition === 'applied'
          ? 'Applied to the additional fare'
          : undefined;
  const quote = completionQuote(review.data, previewKilometres);
  const quoteReady =
    preview.isSuccess &&
    !preview.isFetching &&
    !preview.isPlaceholderData &&
    preview.isFetchedAfterMount &&
    quote !== undefined;

  const mutation = useMutation({
    mutationFn: async ({
      request,
      reviewed,
    }: {
      request: AdminCompleteRideRequest;
      reviewed: AdminCompletionPreview;
    }) => {
      const refreshed = await preview.refetch();
      const current = reviewCompletionEvidence(refreshed.data, ride.id);
      if (
        !refreshed.isSuccess ||
        !current.allowed ||
        !current.data ||
        completionQuote(current.data, request.overdrivenKilometres) ===
          undefined ||
        !sameCompletionEvidence(reviewed, current.data)
      ) {
        return undefined;
      }
      return adminCompleteRide(ride.id, request);
    },
    retry: false,
    onSuccess: (response) => {
      if (response) {
        onCompleted(response);
      } else {
        setChosenStep(undefined);
        setError(
          'Review the updated fare and payment evidence before confirming.',
        );
      }
    },
    onError: async (mutationError) => {
      setChosenStep(undefined);
      const refreshed = await preview.refetch();
      if (refreshed.isSuccess && refreshed.data?.status === 'completed') {
        setError('The latest preview shows that the ride is completed.');
        void queryClient.invalidateQueries({
          queryKey: adminQueryKeys.rideActivity.all,
        });
        return;
      }
      setError(
        getUserFacingError(
          mutationError,
          'We could not confirm the completion result. Review the latest ride and payment status before trying again.',
        ),
      );
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  const busy = mutation.isPending;
  const canSubmit =
    !busy &&
    review.allowed &&
    quoteReady &&
    reason.trim().length >= 3 &&
    (!addOverdrive || kilometresValid);
  const previewUnavailable =
    preview.isError ||
    (!preview.isFetching &&
      (review.unavailable || (review.allowed && !quoteReady)));
  const bookingSection = (
    <CompletionSection title="Booked fare">
      <dl>
        <BookingRows fare={originalFare} />
      </dl>
    </CompletionSection>
  );
  const paymentEvidence = (
    <>
      <Detail
        label={
          additionalPaymentLabel
            ? 'Selected payment method'
            : 'Ride payment method'
        }
      >
        {additionalPaymentLabel ?? (paymentLabel || 'Unavailable')}
      </Detail>
      <Detail label="Additional payment attempt">{attemptLabel}</Detail>
      {dispositionLabel ? (
        <Detail label="Payment disposition">{dispositionLabel}</Detail>
      ) : null}
    </>
  );

  return (
    <AdminSidePanel
      labelledBy="complete-ride-title"
      onClose={onClose}
      closeDisabled={busy}
      size="md"
    >
      <form
        className="flex min-h-full flex-col px-4 pt-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit || submitting.current || !review.data) return;
          submitting.current = true;
          setError('');
          mutation.mutate({
            reviewed: review.data,
            request: {
              reason: reason.trim(),
              ...(canRecordAsCash && recordAsCash
                ? { recordAsCash: true }
                : {}),
              ...(collectsCash && removeWalletCredit
                ? { removeWalletCredit: true }
                : {}),
              ...(previewKilometres !== undefined
                ? { overdrivenKilometres: previewKilometres }
                : {}),
            },
          });
        }}
      >
        <header className="mb-4 flex items-start gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--status-success-bg)] text-[color:var(--status-success-fg)]">
            <TaskAltOutlinedIcon sx={{ fontSize: 16 }} />
          </span>
          <div>
            <h2
              id="complete-ride-title"
              className="text-base font-medium"
            >
              Complete ride
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Review the fare and payment evidence before closing the ride.
            </p>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-y border-border py-2.5 text-xs text-muted-foreground">
          <span className="min-w-0">
            Ride{' '}
            <strong className="ml-1 break-all font-mono font-medium text-foreground">
              {ride.id}
            </strong>
          </span>
          <span className="min-w-0">
            Driver{' '}
            <strong className="ml-1 break-words font-medium text-foreground">
              {ride.driverName || 'Unassigned'}
            </strong>
          </span>
          {(review.data?.status ?? ride.status) ===
          'awaiting_additional_payment' ? (
            <StatusPill tone="danger">Awaiting additional payment</StatusPill>
          ) : (
            <StatusPill status={review.data?.status ?? ride.status} />
          )}
        </div>

        {review.data ? (
          <>
            <div className="pt-3.5 [&>ol]:-mx-4 [&>ol>li>button]:px-4">
              <StepSelector
                ariaLabel="Completion review steps"
                selectedKey={step}
                onSelect={setChosenStep}
                disabled={busy}
                items={[
                  {
                    key: 'booking',
                    title: 'Booked fare',
                    description:
                      originalFare?.walletApplied &&
                      originalFare.netPayable === 0
                        ? 'Wallet-funded'
                        : originalFare &&
                            originalFare.balanceDue < originalFare.netPayable
                          ? 'Payment collected'
                          : originalFare?.walletApplied
                            ? 'Wallet funding applied'
                            : 'Review booking',
                    meta:
                      originalFare &&
                      `${formatFare(originalFare.balanceDue)} due`,
                  },
                  {
                    key: 'settlement',
                    title: 'Additional fare',
                    description: review.processing
                      ? 'Payment processing'
                      : review.applied
                        ? 'Payment applied'
                        : 'Review settlement',
                    meta:
                      additionalFare &&
                      `${formatFare(additionalFare.balanceDue)} due`,
                  },
                  {
                    key: 'decision',
                    title: 'Decision',
                    description: needsDispute
                      ? 'Fare dispute required'
                      : 'Complete ride',
                    meta:
                      review.allowed && !previewUnavailable
                        ? 'Ready for review'
                        : 'Blocked',
                  },
                ]}
              />
            </div>

            {step === 'booking' ? bookingSection : null}
            {step === 'settlement' ? (
              <>
                <CompletionSection title="Additional-fare settlement">
                  <dl>
                    <Detail label="Additional fare assessed">
                      {formatFare(additionalFare?.assessedAmount)}
                    </Detail>
                    <Detail label="Additional fare paid from wallet">
                      {formatFare(additionalFare?.walletApplied)}
                    </Detail>
                    <AdditionalFundingRows fare={additionalFare} />
                    <Detail label="Additional balance due">
                      <strong>{formatFare(additionalFare?.balanceDue)}</strong>
                    </Detail>
                    {paymentEvidence}
                  </dl>
                </CompletionSection>
                {bookingSection}
              </>
            ) : null}
            {step === 'decision' ? (
              <CompletionSection title="Fare summary">
                <FareSummary
                  booking={originalFare}
                  settlement={additionalFare}
                />
                <dl className="mt-2">
                  <BookingCollectionRows fare={originalFare} />
                  <AdditionalFundingRows fare={additionalFare} />
                  {paymentEvidence}
                </dl>
              </CompletionSection>
            ) : null}
            <CompletionSection title="Route evidence">
              <dl>
                <Detail label="Booked route">
                  {formatDistance(review.data.estimatedDistanceMeters, 3)}
                </Detail>
                <Detail label="Measured route · audit only">
                  {formatDistance(review.data.measuredDistanceMeters, 3)}
                </Detail>
              </dl>
            </CompletionSection>
          </>
        ) : null}

        {needsDispute ? (
          <div className={sectionStyle}>
            <InlineNotice
              tone="error"
              title="Completion blocked"
              icon
            >
              {review.processing && review.applied
                ? 'Part of the additional fare has already been paid and another payment is processing. Review the settlement through a fare dispute.'
                : review.processing
                  ? 'An additional-fare payment is processing. Review the settlement through a fare dispute.'
                  : 'Part of the additional fare has already been paid. Resolve the settlement through a fare dispute.'}
            </InlineNotice>
            {!busy ? (
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link
                  className="btn-primary"
                  to={`/fare-disputes/new?rideId=${encodeURIComponent(ride.id)}`}
                  onClick={onClose}
                >
                  Open fare dispute
                </Link>
                <Link
                  className="btn-secondary"
                  to="/fare-disputes/guide"
                  onClick={onClose}
                >
                  Fare dispute guide
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        {previewUnavailable ? (
          <InlineNotice
            className="py-3"
            tone="error"
            title="Completion preview unavailable"
            action={{
              label: 'Retry preview',
              onClick: () => void preview.refetch(),
              disabled: busy || preview.isFetching,
            }}
          >
            We could not verify the current fare and payment evidence.
          </InlineNotice>
        ) : null}
        {review.rideNotCompletable ? (
          <InlineNotice
            className="py-3"
            tone="error"
            title="Completion blocked"
            icon
          >
            The ride’s current status does not allow manual completion.
          </InlineNotice>
        ) : null}
        {preview.isFetching ? (
          <InlineNotice
            className="py-3"
            tone="info"
          >
            {review.data
              ? 'Refreshing fare and payment evidence…'
              : 'Loading fare and payment evidence…'}
          </InlineNotice>
        ) : null}

        {review.allowed ? (
          <CompletionSection title="Completion details">
            <div className="space-y-3">
              <TextAreaField
                label="Completion reason (required)"
                rows={2}
                value={reason}
                maxLength={1000}
                onChange={(value) => {
                  setReason(value);
                  setError('');
                }}
                disabled={busy}
                placeholder="Describe the operational fault requiring this override"
              />

              {canRecordAsCash ? (
                <fieldset
                  className="space-y-2"
                  disabled={busy}
                >
                  <legend className={`mb-1 ${FORM_LABEL_CLASS}`}>
                    Payment method
                  </legend>
                  {[
                    {
                      value: false,
                      label: `Keep original payment method (${paymentLabel.toLowerCase()})`,
                    },
                    { value: true, label: 'Record as cash' },
                  ].map((option) => (
                    <label
                      key={String(option.value)}
                      className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                    >
                      <InputControl
                        type="radio"
                        name="completion-payment-method"
                        checked={recordAsCash === option.value}
                        onChange={() => {
                          setRecordAsCash(option.value);
                          setError('');
                        }}
                        className="h-4 w-4 border-border text-primary focus:ring-primary/30"
                      />
                      {option.label}
                    </label>
                  ))}
                  {recordAsCash ? (
                    <p className="text-[11px] text-muted-foreground">
                      Cash removes the mobile-money markup. Any completed
                      mobile-money payment is refunded to the rider wallet.
                    </p>
                  ) : null}
                </fieldset>
              ) : null}

              {collectsCash ? (
                <div className="space-y-1">
                  <CheckboxField
                    label="Remove applied wallet credit and collect cash"
                    checked={removeWalletCredit}
                    onChange={(checked) => {
                      setRemoveWalletCredit(checked);
                      setError('');
                    }}
                    disabled={busy}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {removeWalletCredit
                      ? 'Wallet credit returns to the rider. The driver’s recorded cash rises by the credit removed.'
                      : `Applied wallet credit: ${formatFare(originalFare?.walletApplied)}.`}
                  </p>
                </div>
              ) : null}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <CheckboxField
                    label="Add overdriven kilometres"
                    checked={addOverdrive}
                    onChange={(checked) => {
                      setAddOverdrive(checked);
                      setError('');
                    }}
                    disabled={busy}
                  />
                  <FieldHelpButton
                    title="Overdriven kilometres"
                    description="Enter the extra kilometres you verified beyond the booked route. Only the extra distance changes the fare."
                  />
                </div>
                {addOverdrive ? (
                  <>
                    <NumberInputField
                      label="Verified extra kilometres driven"
                      value={overdrivenKilometres}
                      onChange={(value) => {
                        setOverdrivenKilometres(value);
                        setError('');
                      }}
                      min={0.1}
                      step="0.1"
                      max={500}
                      disabled={busy}
                      aria-invalid={
                        overdrivenKilometres !== undefined && !kilometresValid
                      }
                      aria-describedby="completion-kilometres-hint"
                    />
                    <div id="completion-kilometres-hint">
                      {overdrivenKilometres !== undefined &&
                      !kilometresValid ? (
                        <InlineNotice tone="error">
                          Enter 0.1 to 500 km with at most one decimal place.
                        </InlineNotice>
                      ) : quoteReady && previewKilometres !== undefined ? (
                        <dl>
                          <Detail
                            label={
                              (canRecordAsCash && recordAsCash) ||
                              (collectsCash && removeWalletCredit)
                                ? 'Fare with extra distance before cash and wallet adjustments'
                                : 'Fare with verified extra distance'
                            }
                          >
                            {formatFare(quote)}
                          </Detail>
                        </dl>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </CompletionSection>
        ) : null}

        {error ? (
          <InlineNotice
            className="py-3"
            tone="error"
          >
            {error}
          </InlineNotice>
        ) : null}

        <div className={`${PANEL_BOTTOM_STYLE} items-center max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={!canSubmit}
          >
            {busy ? 'Completing ride…' : 'Confirm completion'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
