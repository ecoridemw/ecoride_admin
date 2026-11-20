import { useEffect, useMemo, useState } from 'react';
import { DayPicker, type DateRange } from 'react-day-picker';
import 'react-day-picker/dist/style.css';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { useScrollFade } from '../hooks/use-scroll-fade';
import { formatDate } from '../utils/formatters';

export type DateRangeTab<Value extends string = string> = {
  value: Value;
  label: string;
};

function toDate(value: string | undefined) {
  return value ? new Date(`${value}T12:00:00`) : undefined;
}

function toIsoDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DateRangeTabs<Value extends string>({
  tabs,
  activeValue,
  from,
  to,
  onTabChange,
  onRangeChange,
  customValue,
  label = 'Reporting period',
}: {
  tabs: Array<DateRangeTab<Value>>;
  activeValue: Value;
  from?: string;
  to?: string;
  onTabChange: (value: Value) => void;
  onRangeChange: (range: { from: string; to: string }) => void;
  customValue: Value;
  label?: string;
}) {
  const calendar = useDropdownMenu();
  const { ref: scrollerRef, fadeProps } = useScrollFade();
  const selectedRange = useMemo<DateRange | undefined>(
    () => ({ from: toDate(from), to: toDate(to) }),
    [from, to],
  );
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(
    selectedRange,
  );

  useEffect(() => setDraftRange(selectedRange), [selectedRange]);

  const selectTab = (value: Value) => {
    onTabChange(value);
    if (value === customValue) calendar.openMenu();
    else calendar.closeMenu();
  };

  return (
    <div
      className="date-range-tabs flex min-w-0 max-w-full items-center gap-2 max-sm:flex-col max-sm:!flex-nowrap max-sm:items-stretch"
      aria-label={label}
    >
      <div
        ref={scrollerRef}
        {...fadeProps}
        className="date-range-tabs-scroll admin-scroll-fade min-w-0 flex-1"
      >
        <div
          className="date-range-tabs-list"
          role="tablist"
          aria-label={label}
        >
          {tabs.map((tab) => {
            const active = activeValue === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                className={`date-range-tab ${active ? 'date-range-tab-active' : ''}`}
                onClick={() => selectTab(tab.value)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* {activeValue === customValue ? ( */}
      <div
        ref={calendar.menuRef}
        className="relative w-[180px] shrink-0 max-sm:w-full"
      >
        <button
          type="button"
          className="date-range-summary selector-trigger w-full"
          onClick={calendar.toggleMenu}
          aria-expanded={calendar.isOpen}
          aria-haspopup="dialog"
        >
          <span className="truncate">
            {from && to
              ? `${formatDate(`${from}T12:00:00`, { mode: 'date' })} – ${formatDate(`${to}T12:00:00`, { mode: 'date' })}`
              : 'Choose a date range'}
          </span>
        </button>

        {calendar.isOpen ? (
          <div
            className="date-range-calendar"
            role="dialog"
            aria-label="Choose a custom date range"
          >
            <DayPicker
              mode="range"
              selected={draftRange}
              onSelect={(range) => {
                setDraftRange(range);

                if (range?.from && range.to) {
                  onRangeChange({
                    from: toIsoDate(range.from),
                    to: toIsoDate(range.to),
                  });

                  calendar.closeMenu();
                }
              }}
              numberOfMonths={1}
              showOutsideDays
            />
          </div>
        ) : null}
      </div>
      {/* ) : null} */}
    </div>
  );
}
