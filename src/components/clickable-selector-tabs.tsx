import type { ReactNode } from 'react';
import { useScrollFade } from '../hooks/use-scroll-fade';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export interface ClickableSelectorTabItem<Value extends string = string> {
  value: Value;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export function ClickableSelectorTab<Value extends string>({
  items,
  activeValue,
  onChange,
  className,
  tabsClassName,
  ariaLabel = 'Page sections',
}: {
  items: Array<ClickableSelectorTabItem<Value>>;
  activeValue: Value;
  onChange: (value: Value) => void;
  className?: string;
  tabsClassName?: string;
  buttonClassName?: string;
  activeButtonClassName?: string;
  inactiveButtonClassName?: string;
  showZeroCount?: boolean;
  ariaLabel?: string;
}) {
  const { ref: scrollerRef, fadeProps } = useScrollFade();
  return (
    <div
      data-tour="page-tabs"
      className={joinClasses('min-w-0', className)}
    >
      <div
        ref={scrollerRef}
        {...fadeProps}
        className="admin-hide-scrollbar admin-scroll-fade overflow-x-auto overscroll-x-contain"
      >
        <div
          className={joinClasses(
            'inline-flex items-center border border-border bg-muted rounded-[16px] p-1 max-sm:p-0.5 mb-1',
            tabsClassName,
          )}
          role="tablist"
          aria-label={ariaLabel}
        >
          {items.map((item) => {
            const isActive = item.value === activeValue;
            // const showCount = item.count !== undefined && (showZeroCount || item.count > 0);

            return (
              <button
                key={item.value}
                type="button"
                disabled={item.disabled}
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onChange(item.value)}
                onKeyDown={(event) => {
                  if (
                    !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
                      event.key,
                    )
                  )
                    return;
                  event.preventDefault();
                  const enabled = items.filter((entry) => !entry.disabled);
                  const index = enabled.findIndex(
                    (entry) => entry.value === item.value,
                  );
                  const nextIndex =
                    event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? enabled.length - 1
                        : (index +
                            (event.key === 'ArrowRight' ? 1 : -1) +
                            enabled.length) %
                          enabled.length;
                  const next = enabled[nextIndex];
                  if (!next) return;
                  onChange(next.value);
                  const buttons =
                    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                      'button:not(:disabled)',
                    );
                  buttons?.[nextIndex]?.focus();
                }}
                className={
                  isActive
                    ? 'justify-between gap-2 rounded-[20px] px-2 py-0.5 max-sm:min-h-11 max-sm:whitespace-nowrap max-sm:px-3 text-left text-xs font-medium bg-[#FF0000] text-white'
                    : 'justify-between gap-2 rounded-[20px] px-2 py-0.5 max-sm:min-h-11 max-sm:whitespace-nowrap max-sm:px-3 text-left text-xs font-medium text-gray-700 hover:var(--status-danger-bg) bg-muted transition-colors'
                }
              >
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
