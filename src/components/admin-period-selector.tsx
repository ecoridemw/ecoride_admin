import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AdminCustomPeriodPicker } from './admin-custom-period-picker';
import { useScrollFade } from '../hooks/use-scroll-fade';
import {
  allAdminPeriods,
  getAdminPeriodBounds,
  type AdminPeriodPreset,
  type AdminPeriodSelection,
} from '../utils/admin-periods';

const periods: Array<{
  value: AdminPeriodPreset;
  label: string;
}> = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom' },
];

export function useAdminPeriod(
  initial: AdminPeriodSelection = allAdminPeriods,
) {
  const [period, setPeriod] = useState(initial);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === 'visible') setNow(new Date());
    };
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return {
    period,
    setPeriod,
    bounds: getAdminPeriodBounds(period, now),
  };
}

export function AdminPeriodSelector({
  label,
  value,
  onChange,
}: {
  label: string;
  value: AdminPeriodSelection;
  onChange: (value: AdminPeriodSelection) => void;
}) {
  const id = useId();
  const customTrigger = useRef<HTMLButtonElement>(null);
  const triggerGroup = useRef<HTMLDivElement>(null);
  const scroller = useScrollFade();
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const error = getAdminPeriodBounds(value).error;
  const closeCustom = useCallback((restoreFocus: boolean) => {
    setIsCustomOpen(false);
    if (restoreFocus) customTrigger.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      role="group"
      aria-label={label}
    >
      <span
        id={`${id}-keyboard-help`}
        className="sr-only"
      >
        Use the Left and Right arrow keys to change periods. Press Enter on
        Custom to open the calendar.
      </span>
      <div
        className="min-w-0"
        data-tour="page-tabs"
      >
        <div
          ref={scroller.ref}
          {...scroller.fadeProps}
          className="admin-hide-scrollbar admin-scroll-fade overflow-x-auto overscroll-x-contain"
        >
          <div
            ref={triggerGroup}
            role="group"
            aria-label={`${label} period`}
            className="mb-1 inline-flex items-center rounded-[16px] border border-border bg-muted p-1 max-sm:p-0.5"
            onKeyDown={(event) => {
              const key = event.key;
              if (
                key !== 'ArrowLeft' &&
                key !== 'ArrowRight' &&
                key !== 'Home' &&
                key !== 'End'
              )
                return;
              const buttons = Array.from(
                event.currentTarget.querySelectorAll('button'),
              );
              const index = buttons.findIndex(
                (button) => button === event.target,
              );
              if (index < 0) return;
              const nextIndex = {
                ArrowLeft: (index + buttons.length - 1) % buttons.length,
                ArrowRight: (index + 1) % buttons.length,
                Home: 0,
                End: buttons.length - 1,
              }[key];
              event.preventDefault();
              buttons[nextIndex]?.focus();
              const nextPreset = periods[nextIndex]?.value;
              if (
                nextPreset &&
                nextPreset !== 'custom' &&
                nextPreset !== value.preset
              ) {
                closeCustom(false);
                onChange({ ...value, preset: nextPreset });
              }
            }}
          >
            {periods.map(({ value: preset, label: periodLabel }) => {
              const isCustom = preset === 'custom';
              const isActive = value.preset === preset;
              return (
                <button
                  key={preset}
                  ref={isCustom ? customTrigger : undefined}
                  type="button"
                  tabIndex={isActive || (isCustom && isCustomOpen) ? 0 : -1}
                  aria-pressed={isActive}
                  aria-describedby={`${id}-keyboard-help`}
                  aria-haspopup={isCustom ? 'dialog' : undefined}
                  aria-expanded={isCustom ? isCustomOpen : undefined}
                  aria-controls={isCustom && isCustomOpen ? id : undefined}
                  className={`whitespace-nowrap rounded-[20px] px-2 py-0.5 text-xs font-medium focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--brand)] max-sm:min-h-11 max-sm:px-3 ${isActive ? 'bg-[hsl(var(--primary))] text-white' : 'text-foreground hover:bg-muted-fg-bg-color'} ${isCustom && isCustomOpen ? 'ring-1 ring-inset ring-[var(--brand)]' : ''}`}
                  onClick={() => {
                    if (isCustom) {
                      setIsCustomOpen((open) => !open);
                      return;
                    }
                    closeCustom(false);
                    onChange({ ...value, preset });
                  }}
                >
                  {periodLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {isCustomOpen && customTrigger.current && triggerGroup.current && (
        <AdminCustomPeriodPicker
          id={id}
          label={label}
          selection={value}
          trigger={customTrigger.current}
          anchor={triggerGroup.current}
          onClose={closeCustom}
          onApply={(selection) => {
            closeCustom(true);
            onChange(selection);
          }}
        />
      )}
      {error && (
        <p
          role="alert"
          className="mt-2 text-xs text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}
