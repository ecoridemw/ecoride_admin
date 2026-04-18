import type { RefObject } from 'react';

export interface SelectorMenuOption {
  value: string;
  label: string;
  description?: string;
}

type SelectorMenuVariant = 'form' | 'compact';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function SelectorMenu({
  menuRef,
  isOpen,
  selectedLabel,
  options,
  onToggle,
  onSelect,
  variant = 'form',
  showDescriptions = false,
  disabled = false,
  wrapperClassName,
  buttonClassName,
  menuClassName,
  optionClassName,
}: {
  menuRef: RefObject<HTMLDivElement>;
  isOpen: boolean;
  selectedLabel: string;
  options: Array<SelectorMenuOption>;
  onToggle: () => void;
  onSelect: (value: string) => void;
  variant?: SelectorMenuVariant;
  showDescriptions?: boolean;
  disabled?: boolean;
  wrapperClassName?: string;
  buttonClassName?: string;
  menuClassName?: string;
  optionClassName?: string;
}) {
  const buttonStyles =
    variant === 'compact'
      ? 'inline-flex min-w-0 max-w-full items-center gap-2 border border-gray-200 bg-white px-4 py-2 text-xs font-medium text-gray-700 shadow-sm hover:border-gray-300 hover:text-gray-900 dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white dark:hover:border-[var(--admin-dark-border)] dark:hover:text-white'
      : 'inline-flex w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-sm hover:border-gray-300 hover:text-gray-900 dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white dark:hover:border-[var(--admin-dark-border)] dark:hover:text-white';

  const menuStyles =
    variant === 'compact'
      ? 'absolute right-0 z-20 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)] dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]'
      : 'absolute right-0 z-20 mt-2 w-full max-w-full rounded-lg border border-gray-300 bg-white p-2 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)] dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]';

  const optionStyles =
    variant === 'compact'
      ? 'flex w-full flex-col items-start gap-1 border-b border-gray-100 px-4 py-3 text-left last:border-b-0 hover:bg-gray-50 dark:border-[var(--admin-dark-border)] dark:hover:bg-white/5'
      : 'flex w-full flex-col items-start gap-2 rounded-lg px-3 py-2 text-left hover:bg-gray-200 dark:hover:bg-white/5';

  return (
    <div ref={menuRef} className={joinClasses('relative', wrapperClassName)}>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={joinClasses(buttonStyles, 'disabled:cursor-not-allowed disabled:opacity-60', buttonClassName)}
      >
        <span className="min-w-0 flex-1 truncate text-left">{selectedLabel}</span>
        <svg className={`h-4 w-4 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen ? (
        <div className={joinClasses(menuStyles, menuClassName)} role="menu">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onSelect(option.value)}
              className={joinClasses(optionStyles, optionClassName)}
              role="menuitem"
            >
              <span className="text-xs font-semibold text-gray-900 dark:text-white">{option.label}</span>
              {showDescriptions && option.description ? (
                <span className="text-xs text-gray-500 dark:text-white/60">{option.description}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}