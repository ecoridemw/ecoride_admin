import { useEffect, useId, useState } from 'react';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { DateInputField } from './date-controls';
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
      if (document.visibilityState === 'visible')
        setNow(new Date());
    };
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener(
        'visibilitychange',
        update,
      );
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
  const error = getAdminPeriodBounds(value).error;
  return (
    <div
      className="space-y-2"
      role="group"
      aria-label={label}
    >
      {/* <p className="text-xs font-medium text-muted-foreground">{label} · Malawi time</p> */}
      <ClickableSelectorTab
        items={periods}
        activeValue={value.preset}
        onChange={(preset) =>
          onChange({ ...value, preset })
        }
        ariaLabel={`${label} period`}
      />
      {value.preset === 'custom' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DateInputField
            id={`${id}-from`}
            label="From"
            value={value.from}
            max={value.to || undefined}
            onChange={(from) =>
              onChange({ ...value, from })
            }
          />
          <DateInputField
            id={`${id}-to`}
            label="Through"
            value={value.to}
            min={value.from || undefined}
            onChange={(to) => onChange({ ...value, to })}
          />
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="text-xs text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}
