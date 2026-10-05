import type { ReactNode } from 'react';

function joinClasses(
  ...classes: Array<string | false | null | undefined>
) {
  return classes.filter(Boolean).join(' ');
}

export interface ScrollableTabNavItem<
  Value extends string = string,
> {
  value: Value;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export function ScrollableTabNav<Value extends string>({
  items,
  activeValue,
  onChange,
  className,
  tabsClassName,
  buttonClassName,
  activeButtonClassName,
  inactiveButtonClassName,
  showZeroCount = false,
  ariaLabel = 'Page sections',
}: {
  items: Array<ScrollableTabNavItem<Value>>;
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
  return (
    <div
      data-tour="page-tabs"
      className={joinClasses('min-w-0', className)}
    >
      <div className="admin-hide-scrollbar overflow-x-auto overscroll-x-contain">
        <div
          className={joinClasses(
            'tab-list tab-list-standard min-w-max pb-0',
            tabsClassName,
          )}
          role="tablist"
          aria-label={ariaLabel}
        >
          {items.map((item) => {
            const isActive = item.value === activeValue;
            const showCount =
              item.count !== undefined &&
              (showZeroCount || item.count > 0);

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
                    ![
                      'ArrowLeft',
                      'ArrowRight',
                      'Home',
                      'End',
                    ].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  const enabled = items.filter(
                    (entry) => !entry.disabled,
                  );
                  const index = enabled.findIndex(
                    (entry) => entry.value === item.value,
                  );
                  const nextIndex =
                    event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? enabled.length - 1
                        : (index +
                            (event.key === 'ArrowRight'
                              ? 1
                              : -1) +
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
                className={joinClasses(
                  'tab-control inline-flex h-9 min-w-0 items-center justify-center whitespace-nowrap text-center transition-all',
                  isActive
                    ? (activeButtonClassName ??
                        'tab-control-active')
                    : (inactiveButtonClassName ??
                        'tab-control-inactive'),
                  item.disabled &&
                    'cursor-not-allowed opacity-60',
                  buttonClassName,
                )}
              >
                {item.icon ? (
                  <span className="mr-2 inline-flex items-center">
                    {item.icon}
                  </span>
                ) : null}
                <span>{item.label}</span>
                {showCount ? (
                  <span
                    className={joinClasses(
                      'ml-2 inline-flex items-center justify-center rounded-full bg-teal-600 text-[10px] font-medium leading-none text-white',
                      (item.count ?? 0) > 9
                        ? 'h-4 px-1.5'
                        : 'h-4 px-1.5',
                    )}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
