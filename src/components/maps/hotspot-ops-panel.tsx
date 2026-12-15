import { useRef, type RefObject } from 'react';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import type { HotspotDemandType } from '../../api';
import { formatDate, formatMK } from '../../utils/formatters';
import { formatHotspotPeriodChange } from '../../utils/hotspot-period-comparison';
import {
  countUnderservedHotspots,
  formatOnlineDriversBadge,
  type RankedHotspotOpsItem,
} from '../../utils/hotspot-ops-panel';
import {
  formatHotspotDemandSourceLabel,
  getOptionBTierStyle,
} from '../../utils/hotspot-tiers';

interface HotspotOpsPanelProps {
  panelRef: RefObject<HTMLElement>;
  cityLabel: string;
  demandType: HotspotDemandType;
  items: readonly RankedHotspotOpsItem[];
  avgFareMwk: number | null;
  comparison: {
    currentStart: string;
    currentEnd: string;
    previousStart: string;
    previousEnd: string;
    values?: ReadonlyMap<string, number>;
    isLoading: boolean;
  } | null;
  focusedH3Index: string | null;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onSelectHotspot: (item: RankedHotspotOpsItem) => void;
}

const formatComparisonDate = (value: string) =>
  formatDate(`${value}T12:00:00`, { mode: 'date' });

export default function HotspotOpsPanel({
  panelRef,
  cityLabel,
  demandType,
  items,
  avgFareMwk,
  comparison,
  focusedH3Index,
  isExpanded,
  onToggleExpanded,
  onSelectHotspot,
}: HotspotOpsPanelProps) {
  const disclosureRef = useRef<HTMLButtonElement>(null);
  if (items.length === 0) {
    return null;
  }

  const underservedCount = countUnderservedHotspots(items);
  const sourceLabel = formatHotspotDemandSourceLabel(demandType).toLowerCase();

  return (
    <aside
      ref={panelRef}
      aria-label={`Top ${cityLabel} Hotspots`}
      className="pointer-events-auto absolute right-3 top-3 z-[650] w-[304px] max-w-[calc(100%-1.5rem)] overflow-hidden rounded-[var(--admin-radius)] border border-border bg-card/95 text-card-foreground shadow-lg backdrop-blur-sm max-sm:left-16 max-sm:right-2 max-sm:top-2 max-sm:w-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-xs font-bold text-foreground">
            Top Hotspots · {cityLabel}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
            Ranked by {sourceLabel} demand &amp; supply gap
          </div>
        </div>
        <button
          ref={disclosureRef}
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={isExpanded}
          aria-label={
            isExpanded
              ? 'Collapse top hotspots panel'
              : 'Expand top hotspots panel'
          }
          title={isExpanded ? 'Collapse panel' : 'Expand panel'}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-border bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)]"
        >
          {isExpanded ? (
            <KeyboardArrowUpIcon sx={{ fontSize: 18 }} />
          ) : (
            <KeyboardArrowDownIcon sx={{ fontSize: 18 }} />
          )}
        </button>
      </div>

      {isExpanded && (
        <div>
          {comparison && (
            <div className="border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
              <div>Selected {formatComparisonDate(comparison.currentStart)} – {formatComparisonDate(comparison.currentEnd)}</div>
              <div>Previous {formatComparisonDate(comparison.previousStart)} – {formatComparisonDate(comparison.previousEnd)}</div>
              {!comparison.values && (
                <div role="status">
                  {comparison.isLoading ? 'Loading comparison…' : 'Comparison unavailable'}
                </div>
              )}
            </div>
          )}
          {/* Underserved supply-gap summary bar */}
          {underservedCount > 0 && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 border-b border-orange-200 bg-orange-50 px-3 py-1.5 text-[11px] font-semibold text-orange-900 dark:border-orange-900/60 dark:bg-orange-950/50 dark:text-orange-200"
            >
              <span className="inline-flex items-center gap-1">
                <WarningAmberRoundedIcon sx={{ fontSize: 14 }} />
                <span>
                  {underservedCount} top{' '}
                  {underservedCount === 1 ? 'zone' : 'zones'} underserved
                </span>
              </span>
              <span className="font-medium opacity-85">0 online drivers</span>
            </div>
          )}

          {/* Ranked Top 5 list */}
          <ul className="flex max-h-[340px] flex-col gap-1 overflow-y-auto p-1.5 max-sm:max-h-[220px]">
            {items.map((item) => {
              const tier = getOptionBTierStyle(item.demandBand);
              const driverBadge = formatOnlineDriversBadge(
                item.onlineDriverCount,
                item.isSupplyGap,
              );
              const isFocused = focusedH3Index === item.h3Index;
              const change = comparison?.values
                ? formatHotspotPeriodChange(item.rawValue, comparison.values.get(item.h3Index))
                : null;

              return (
                <li key={item.h3Index}>
                  <button
                    type="button"
                    disabled={!item.center}
                    onClick={() => {
                      onSelectHotspot(item);
                      if (window.innerWidth < 640) {
                        disclosureRef.current?.focus({ preventScroll: true });
                        onToggleExpanded();
                      }
                    }}
                    aria-pressed={isFocused}
                    className={`w-full rounded-[6px] border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)] ${
                      isFocused
                        ? 'border-foreground/35 bg-muted/80'
                        : item.isSupplyGap
                          ? 'border-red-600/25 bg-red-50/60 hover:border-red-600/45 hover:bg-red-50 dark:border-red-500/30 dark:bg-red-950/30 dark:hover:bg-red-950/50'
                          : 'border-transparent hover:border-border hover:bg-muted/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                        <span
                          className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                            item.demandBand === 'peak'
                              ? 'bg-red-600 text-white'
                              : 'bg-muted text-foreground'
                          }`}
                        >
                          {item.rank}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tier.pillClassName}`}
                      >
                        {tier.label}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-1 pl-6 text-[11px] text-muted-foreground">
                      <span>
                        {item.completedRideCount} rides ·{' '}
                        {item.estimateIntentCount} intents
                      </span>
                      {!item.center && <span>Location unavailable</span>}
                      {change && (
                        <span className={
                          change.tone === 'positive'
                            ? 'font-semibold text-green-700 dark:text-green-400'
                            : change.tone === 'negative'
                              ? 'font-semibold text-destructive'
                              : 'text-muted-foreground'
                        }>
                          <span className="sr-only">Change from previous period </span>
                          {change.text}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2 pl-6 text-[11px]">
                      <span className="font-semibold text-foreground">
                        {formatMK(item.avgEarnings)} avg
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          driverBadge.tone === 'gap'
                            ? 'border border-dashed border-red-600/50 bg-red-100 text-red-700 dark:border-red-400/50 dark:bg-red-950/60 dark:text-red-300'
                            : driverBadge.tone === 'covered'
                              ? 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300'
                              : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {driverBadge.text}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
            <span>
              Avg fare:{' '}
              <strong className="font-semibold text-foreground">
                {avgFareMwk !== null ? formatMK(avgFareMwk) : '—'}
              </strong>
            </span>
            <span>Click zone to focus</span>
          </div>
        </div>
      )}
    </aside>
  );
}
