import type { ReactNode } from 'react';

export type StepSelectorItem = {
  key: string;
  /** Short heading, e.g. "Step 2". */
  title: ReactNode;
  /** One-line description under the heading. */
  description: ReactNode;
  /** Optional status pill shown beside the heading. */
  badge?: { label: string; className: string };
  /** Optional muted line, e.g. who recorded the step and when. */
  meta?: ReactNode;
};

/**
 * One row of selectable steps separated by dividers. The active step has a
 * translucent teal surface with a square 1px teal-600 frame, raised so the
 * frame sits over the neighbouring dividers. Shared by the guided case review
 * and the fare dispute guide.
 */
export function StepSelector({
  items,
  selectedKey,
  onSelect,
  ariaLabel,
  disabled = false,
  dataTour,
}: {
  items: StepSelectorItem[];
  selectedKey: string | undefined;
  onSelect: (key: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  dataTour?: string;
}) {
  return (
    <ol
      aria-label={ariaLabel}
      data-tour={dataTour}
      className="-mx-5 grid divide-y divide-border border-y border-border xl:auto-cols-fr xl:grid-flow-col xl:divide-x xl:divide-y-0"
    >
      {items.map((item) => {
        const isSelected = item.key === selectedKey;
        return (
          <li key={item.key}>
            <button
              type="button"
              aria-current={isSelected ? 'step' : undefined}
              disabled={disabled}
              onClick={() => onSelect(item.key)}
              className={`flex h-full w-full flex-col gap-1 !rounded-none px-5 py-3 text-left text-xs text-foreground transition-colors ${
                isSelected
                  ? 'relative z-10 bg-teal-600/20 outline outline-1 outline-teal-600'
                  : 'hover:bg-muted/30'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {item.title}
                </span>
                {item.badge ? (
                  <span className={item.badge.className}>
                    {item.badge.label}
                  </span>
                ) : null}
              </span>
              <span>{item.description}</span>
              {item.meta ? (
                <span className="text-muted-foreground">
                  {item.meta}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
