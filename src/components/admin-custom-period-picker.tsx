import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DayPicker, TZDate } from 'react-day-picker';
import 'react-day-picker/style.css';
import {
  adminCustomPeriodDays,
  getAdminCustomPresetRange,
  getAdminPeriodBounds,
  type AdminPeriodSelection,
} from '../utils/admin-periods';
import {
  BUSINESS_TIMEZONE,
  dateInBusinessTimezone,
} from '../utils/corporate-reporting';
import { formatDate } from '../utils/formatters';
import './admin-custom-period-picker.css';

function calendarDay(value: string): Date | undefined {
  return value
    ? new TZDate(`${value}T12:00:00+02:00`, BUSINESS_TIMEZONE)
    : undefined;
}

function formatDay(value: string): string {
  return formatDate(`${value}T12:00:00`, { mode: 'date' });
}

function formatRange(from: string, to: string): string {
  return `${formatDay(from)} – ${formatDay(to)}`;
}

export function AdminCustomPeriodPicker({
  id,
  label,
  selection,
  trigger,
  anchor,
  onClose,
  onApply,
}: {
  id: string;
  label: string;
  selection: AdminPeriodSelection;
  trigger: HTMLButtonElement;
  anchor: HTMLElement;
  onClose: (restoreFocus: boolean) => void;
  onApply: (value: AdminPeriodSelection) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [today] = useState(() => dateInBusinessTimezone(new Date()));
  const [draft, setDraft] = useState<AdminPeriodSelection>(() =>
    selection.preset === 'custom' && !getAdminPeriodBounds(selection).error
      ? selection
      : { preset: 'custom', from: '', to: '' },
  );
  const [month, setMonth] = useState(() =>
    calendarDay(draft.to || draft.from || today),
  );
  const { from, to } = draft;
  const canApply = Boolean(from && to && !getAdminPeriodBounds(draft).error);
  const supportsPopover =
    typeof HTMLElement.prototype.showPopover === 'function';

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const scrollArea = scrollRef.current;
    if (!panel || !scrollArea) return;

    if (supportsPopover) panel.showPopover();

    const positionPanel = () => {
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportWidth =
        viewport?.width ?? document.documentElement.clientWidth;
      const viewportHeight =
        viewport?.height ?? document.documentElement.clientHeight;
      const gutter = 12;
      const gap = 8;
      panel.style.maxWidth = `${viewportWidth - 2 * gutter}px`;
      const minTop = viewportTop + gutter;
      const bottom = viewportTop + viewportHeight - gutter;
      const anchorRect = anchor.getBoundingClientRect();
      const below = anchorRect.bottom + gap;
      const above = anchorRect.top - gap;
      const roomBelow = bottom - below;
      const roomAbove = above - minTop;
      const contentHeight =
        panel.offsetHeight + scrollArea.scrollHeight - scrollArea.clientHeight;
      const placeAbove = roomBelow < contentHeight && roomAbove > roomBelow;
      const available = placeAbove ? roomAbove : roomBelow;
      // Keep Custom reachable when there is room for the footer and a scrollable body.
      panel.style.maxHeight = `${Math.min(bottom - minTop, Math.max(available, 150))}px`;

      const { width, height } = panel.getBoundingClientRect();
      const maxTop = Math.max(minTop, bottom - height);
      const minLeft = viewportLeft + gutter;
      const maxLeft = Math.max(
        minLeft,
        viewportLeft + viewportWidth - gutter - width,
      );
      const top = placeAbove ? above - height : below;
      panel.style.top = `${Math.max(minTop, Math.min(top, maxTop))}px`;
      panel.style.left = `${Math.max(minLeft, Math.min(anchorRect.left, maxLeft))}px`;
    };

    const dismissOutside = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !panel.contains(target) &&
        !trigger.contains(target)
      ) {
        onClose(false);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !(event.target instanceof Node)) return;
      if (!panel.contains(event.target) && !trigger.contains(event.target))
        return;
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    };

    positionPanel();
    const firstControl =
      panel.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ??
      panel.querySelector('button');
    firstControl?.focus({ preventScroll: true });
    const resizeObserver = new ResizeObserver(positionPanel);
    resizeObserver.observe(panel);
    resizeObserver.observe(anchor);
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    window.visualViewport?.addEventListener('resize', positionPanel);
    window.visualViewport?.addEventListener('scroll', positionPanel);
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside);
    // Handle Escape before a containing AdminSidePanel sees it.
    document.addEventListener('keydown', dismissOnEscape, true);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
      window.visualViewport?.removeEventListener('resize', positionPanel);
      window.visualViewport?.removeEventListener('scroll', positionPanel);
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape, true);
      if (supportsPopover) panel.hidePopover();
    };
  }, [anchor, onClose, supportsPopover, trigger]);

  const picker = (
    <div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-label={`${label} custom date range`}
      {...(supportsPopover ? { popover: 'manual' } : {})}
      className="admin-custom-period-picker border border-border bg-card text-card-foreground"
    >
      <div
        ref={scrollRef}
        className="admin-custom-period-picker-body"
      >
        <div
          role="group"
          aria-labelledby={`${id}-presets`}
          className="admin-custom-period-presets border-border bg-muted"
        >
          <p
            id={`${id}-presets`}
            className="border-b border-border px-4 py-3 font-semibold"
          >
            Presets
          </p>
          <div className="divide-y divide-border">
            {adminCustomPeriodDays.map((days) => {
              const range = getAdminCustomPresetRange(days, today);
              return (
                <button
                  key={days}
                  type="button"
                  className="admin-custom-period-preset w-full px-4 text-left"
                  aria-pressed={range.from === from && range.to === to}
                  onClick={() => {
                    setDraft(range);
                    setMonth(calendarDay(range.to));
                  }}
                >
                  <span className="font-semibold">Last {days} days</span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatRange(range.from, range.to)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="admin-custom-period-calendar">
          <DayPicker
            mode="range"
            required
            resetOnSelect
            selected={
              from || to
                ? { from: calendarDay(from), to: calendarDay(to) }
                : undefined
            }
            onSelect={(range) => {
              setDraft({
                preset: 'custom',
                from: range.from ? dateInBusinessTimezone(range.from) : '',
                to: range.to ? dateInBusinessTimezone(range.to) : '',
              });
            }}
            month={month}
            onMonthChange={setMonth}
            timeZone={BUSINESS_TIMEZONE}
            today={calendarDay(today)}
            weekStartsOn={1}
            showOutsideDays
            fixedWeeks
            formatters={{
              formatWeekdayName: (day) =>
                day
                  .toLocaleDateString('en-GB', {
                    weekday: 'short',
                    timeZone: BUSINESS_TIMEZONE,
                  })
                  .slice(0, 2),
            }}
          />
        </div>
      </div>
      <div className="admin-custom-period-footer border-t border-border">
        <div
          role="status"
          className="min-w-0 text-xs tabular-nums"
        >
          {from && to ? (
            <span className="font-semibold">{formatRange(from, to)}</span>
          ) : (
            <>
              <p>{from ? 'Select an end date' : 'Select a start date'}</p>
              {from || to ? (
                <p className="text-muted-foreground">
                  {from ? 'From ' : 'Through '}
                  {formatDay(from || to)}
                </p>
              ) : null}
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onClose(true)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!canApply}
            onClick={() => onApply(draft)}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );

  // Native popovers escape overflow while keeping their DOM order and side-panel ancestry.
  return supportsPopover
    ? picker
    : createPortal(
        picker,
        trigger.closest('.admin-side-panel') ?? document.body,
      );
}
