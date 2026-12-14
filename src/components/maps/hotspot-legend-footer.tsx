import type {
  HotspotHexagon,
  HotspotTierThresholds,
  HotspotVisualizationRequest,
} from '../../api';
import type {
  AdminDriverMapLocation,
  AdminDriverOperationalState,
} from '../../types';
import { formatMK, formatStatus } from '../../utils/formatters';
import {
  HOTSPOT_DEMAND_BAND_ORDER,
  OPTION_B_TIER_STYLES,
  computeHotspotAverageEarningsMwk,
  formatHotspotMetricValue,
  formatTierThresholdRange,
} from '../../utils/hotspot-tiers';

interface HotspotLegendFooterProps {
  metric: HotspotVisualizationRequest['metric'] | string;
  hexagons: readonly HotspotHexagon[];
  p50?: number;
  p95?: number;
  maxValue?: number;
  tierThresholds?: HotspotTierThresholds | null;
  drivers?: readonly AdminDriverMapLocation[];
}

const DRIVER_LEGEND_STATES: readonly AdminDriverOperationalState[] = [
  'available',
  'engaged',
  'busy',
  'offline',
  'unknown',
];

export default function HotspotLegendFooter({
  metric,
  hexagons,
  p50,
  p95,
  maxValue,
  tierThresholds,
  drivers,
}: HotspotLegendFooterProps) {
  const computedMax =
    maxValue ??
    (hexagons.length > 0
      ? Math.max(...hexagons.map((hex) => hex.rawValue))
      : undefined);
  const avgEarningsMwk = computeHotspotAverageEarningsMwk(hexagons);
  const driverCounts = new Map<AdminDriverOperationalState, number>();
  for (const { operationalState } of drivers ?? []) {
    driverCounts.set(
      operationalState,
      (driverCounts.get(operationalState) ?? 0) + 1,
    );
  }

  return (
    <div className="-mx-gutter border-t border-border bg-muted/40 px-gutter pb-4 pt-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        {/* Option B 4-tier swatches + supply-gap dashed swatch */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="font-semibold text-foreground">Demand Tiers:</span>
          {HOTSPOT_DEMAND_BAND_ORDER.map((band) => {
            const style = OPTION_B_TIER_STYLES[band];
            const range = formatTierThresholdRange(
              band,
              tierThresholds,
              metric,
            );
            return (
              <span
                key={band}
                className="inline-flex items-center gap-1.5 font-medium text-foreground"
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3.5 rounded-[3px]"
                  style={{
                    backgroundColor: style.legendFill,
                    border: `${band === 'peak' ? '1.5px' : '1px'} solid ${style.legendBorder}`,
                  }}
                />
                <span>
                  {style.label}
                  {range ? ` (${range})` : ''}
                </span>
              </span>
            );
          })}
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3.5 rounded-[3px]"
              style={{
                backgroundColor: 'rgba(220, 38, 38, 0.78)',
                border: '2px dashed #FEF08A',
                boxShadow: '0 0 0 1px #450A0A',
              }}
            />
            <span>Supply gap (0 drivers)</span>
          </span>
        </div>

        {/* p50 / p95 / Max + MWK avg */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {p50 !== undefined && (
            <span>
              p50:{' '}
              <strong className="font-semibold text-foreground">
                {formatHotspotMetricValue(p50, metric)}
              </strong>
            </span>
          )}
          {p50 !== undefined && p95 !== undefined && <span>·</span>}
          {p95 !== undefined && (
            <span>
              p95:{' '}
              <strong className="font-semibold text-foreground">
                {formatHotspotMetricValue(p95, metric)}
              </strong>
            </span>
          )}
          {(p50 !== undefined || p95 !== undefined) &&
            computedMax !== undefined && <span>·</span>}
          {computedMax !== undefined && (
            <span>
              Max:{' '}
              <strong className="font-semibold text-foreground">
                {formatHotspotMetricValue(computedMax, metric)}
              </strong>
            </span>
          )}
          {avgEarningsMwk !== null && (
            <>
              <span>•</span>
              <span>
                Avg:{' '}
                <strong className="font-semibold text-foreground">
                  {formatMK(avgEarningsMwk)}
                </strong>
              </span>
            </>
          )}
        </div>

        {/* Live driver marker key */}
        {driverCounts.size > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {DRIVER_LEGEND_STATES.map((state) => {
              const count = driverCounts.get(state);
              if (count === undefined) return null;
              return (
                <span
                  key={state}
                  className="inline-flex items-center gap-1.5"
                >
                  <span
                    aria-hidden="true"
                    className={`admin-driver-marker--${state} inline-block h-2.5 w-2.5 rounded-full border border-card shadow-[0_0_0_1px_hsl(var(--foreground)/0.32)]`}
                    style={{ backgroundColor: 'var(--driver-marker-color)' }}
                  />
                  <span>
                    {formatStatus(state)} ({count})
                  </span>
                </span>
              );
            })}
            <span>· Click driver to audit live tracking</span>
          </div>
        )}
      </div>
    </div>
  );
}
