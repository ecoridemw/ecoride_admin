import type { ReactNode } from 'react';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export interface ScrollableTabNavItem<Value extends string = string> {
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
}) {
  return (
    <div className={joinClasses('min-w-0', className)}>
      <div className="admin-hide-scrollbar overflow-x-auto overscroll-x-contain">
        <div className={joinClasses('flex min-w-max gap-3 pb-0', tabsClassName)}>
          {items.map((item) => {
            const isActive = item.value === activeValue;
            const showCount = item.count !== undefined && (showZeroCount || item.count > 0);

            return (
              <button
                key={item.value}
                type="button"
                disabled={item.disabled}
                aria-pressed={isActive}
                onClick={() => onChange(item.value)}
                className={joinClasses(
                  'inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-xs font-medium whitespace-nowrap transition-colors',
                  isActive
                    ? activeButtonClassName ?? 'border-primary-600 bg-primary-50 text-primary-700 dark:border-primary-500/20 dark:bg-primary-500/20 dark:text-primary-200'
                    : inactiveButtonClassName ?? 'border-transparent text-gray-600 hover:border-gray-200 hover:bg-white hover:text-gray-900 dark:text-white/60 dark:hover:border-[var(--admin-dark-border)] dark:hover:bg-white/5 dark:hover:text-white',
                  item.disabled && 'cursor-not-allowed opacity-60',
                  buttonClassName,
                )}
              >
                {item.icon ? <span className="mr-2 inline-flex items-center">{item.icon}</span> : null}
                <span>{item.label}</span>
                {showCount ? (
                  <span
                    className={joinClasses(
                      'ml-2 inline-flex items-center justify-center rounded-full bg-green-500 text-sm font-bold leading-none text-white',
                      (item.count ?? 0) > 9 ? 'h-5 px-2' : 'h-5 w-5',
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