import { FieldHelpButton } from './field-help-button';

/** The fare dispute workflow, in order, with a short explanation behind each info button. */
export const FARE_DISPUTE_STEPS = [
  {
    key: 'evidence',
    title: 'Check the evidence',
    summary: 'Compare the booked fare with what was charged and collected.',
    help: 'Open the ride evidence below. Check the booked fare, the final fare, any overdriven distance, the payment method and the cash or mobile money actually collected. The reported amount is the rider’s claim, not a decision.',
  },
  {
    key: 'record',
    title: 'Record your review',
    summary: 'Log what you checked and what you found.',
    help: 'Record a review step with an outcome and a short note. Steps are an audit trail only: they do not move money or notify anyone.',
  },
  {
    key: 'rider',
    title: 'Remedy the rider',
    summary: 'Refund an overcharge to the wallet or the original source.',
    help: 'If the rider was overcharged, refund the difference. Wallet refunds are instant. Source refunds go back through the payment provider and must complete before you resolve the case.',
  },
  {
    key: 'driver',
    title: 'Recover from the driver',
    summary: 'Reverse a payout that included the overcharge.',
    help: 'If the driver was paid out for an inflated fare, reverse that payout here. The driver then owes the payout amount and it is recovered from future earnings. Super administrators only; the reversal is linked to this case.',
  },
  {
    key: 'resolve',
    title: 'Resolve the case',
    summary: 'Close with the outcome once money has settled.',
    help: 'Choose the resolution that matches what happened and add a closing note. Resolve only after every refund or reversal has completed.',
  },
] as const;

export function FareDisputeGuide() {
  return (
    <section
      aria-labelledby="fare-dispute-guide-title"
      data-tour="fare-dispute-guide"
      className="rounded-lg border border-border p-4"
    >
      <h2
        id="fare-dispute-guide-title"
        className="text-sm font-semibold text-foreground"
      >
        How to handle a fare dispute
      </h2>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {FARE_DISPUTE_STEPS.map((step, index) => (
          <li
            key={step.key}
            className="rounded-md border border-border bg-muted/40 p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                {index + 1}. {step.title}
              </p>
              <FieldHelpButton
                title={step.title}
                description={step.help}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {step.summary}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
