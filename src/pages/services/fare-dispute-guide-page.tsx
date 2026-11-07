import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { FARE_DISPUTE_STEPS } from '../../components/fare-dispute-guide';
import { StepSelector } from '../../components/step-selector';
import { useDarkMode } from '../../hooks/use-dark-mode';

/** Step-by-step fare dispute guide: screenshot on the left, explanation on the right. */
export default function FareDisputeGuidePage() {
  const [params, setParams] = useSearchParams();
  const isDarkMode = useDarkMode();
  const [enlarged, setEnlarged] = useState(false);
  const [missing, setMissing] = useState<
    Record<string, boolean>
  >({});
  const requested = params.get('step');
  const index = Math.max(
    0,
    FARE_DISPUTE_STEPS.findIndex(
      (step) => step.key === requested,
    ),
  );
  const step = FARE_DISPUTE_STEPS[index];
  const screenshot = `/help/fare-disputes/${step.key}-${isDarkMode ? 'dark' : 'light'}.png`;
  const select = (key: string) => {
    const next = new URLSearchParams(params);
    next.set('step', key);
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="How to handle a fare dispute"
        subtitle="Five steps from complaint to closure. Select a step to see where it happens and what to check."
      />
      <StepSelector
        ariaLabel="Guide steps"
        dataTour="fare-dispute-guide-steps"
        selectedKey={step.key}
        onSelect={select}
        items={FARE_DISPUTE_STEPS.map((item, position) => ({
          key: item.key,
          title: `Step ${position + 1}`,
          description: item.title,
          meta: item.summary,
        }))}
      />

      <section
        aria-labelledby="fare-dispute-guide-step-title"
        className="-mx-5 !mt-0 grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      >
        <div
          data-tour="fare-dispute-guide-screenshot"
          className="space-y-2 px-5 py-4"
        >
          {missing[screenshot] ? (
            <p className="py-16 text-center text-xs text-muted-foreground">
              Screenshot unavailable for this step.
            </p>
          ) : (
            <button
              type="button"
              className="block w-full !rounded-none"
              aria-label={`Enlarge screenshot: ${step.screenshotAlt}`}
              onClick={() => setEnlarged(true)}
            >
              <img
                key={screenshot}
                src={screenshot}
                alt={step.screenshotAlt}
                loading="lazy"
                onError={() =>
                  setMissing((current) => ({
                    ...current,
                    [screenshot]: true,
                  }))
                }
                className="w-full cursor-zoom-in border border-border"
              />
            </button>
          )}
          <p className="text-xs text-muted-foreground">
            Select the screenshot to enlarge it.
          </p>
        </div>

        <div
          data-tour="fare-dispute-guide-text"
          className="space-y-4 px-5 py-4"
        >
          <div>
            <p className="text-xs text-muted-foreground">
              Step {index + 1} of{' '}
              {FARE_DISPUTE_STEPS.length}
            </p>
            <h2
              id="fare-dispute-guide-step-title"
              className="text-sm font-semibold text-foreground"
            >
              {step.title}
            </h2>
            <p className="mt-1 text-xs text-foreground">
              {step.summary}
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">
              Where:{' '}
            </span>
            {step.where}
          </p>
          {step.body.map((paragraph) => (
            <p
              key={paragraph}
              className="text-xs text-foreground"
            >
              {paragraph}
            </p>
          ))}
          <div>
            <h3 className="text-xs font-semibold text-foreground">
              What to check
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-foreground">
              {step.checklist.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
          {step.note ? (
            <p
              role="note"
              className="text-xs text-amber-600"
            >
              {step.note}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary text-xs"
              disabled={index === 0}
              onClick={() =>
                select(FARE_DISPUTE_STEPS[index - 1].key)
              }
            >
              ← Previous step
            </button>
            <button
              type="button"
              className="btn-secondary text-xs"
              disabled={
                index === FARE_DISPUTE_STEPS.length - 1
              }
              onClick={() =>
                select(FARE_DISPUTE_STEPS[index + 1].key)
              }
            >
              Next step →
            </button>
          </div>
        </div>
      </section>

      {enlarged ? (
        <AdminSidePanel
          labelledBy="fare-dispute-guide-enlarged-title"
          onClose={() => setEnlarged(false)}
          size="full"
        >
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="fare-dispute-guide-enlarged-title"
                className="text-sm font-semibold text-foreground"
              >
                Step {index + 1}: {step.title}
              </h2>
              <button
                type="button"
                className="btn-secondary text-xs"
                onClick={() => setEnlarged(false)}
              >
                Close
              </button>
            </div>
            <img
              src={screenshot}
              alt={step.screenshotAlt}
              className="w-full border border-border"
            />
          </div>
        </AdminSidePanel>
      ) : null}
    </div>
  );
}
