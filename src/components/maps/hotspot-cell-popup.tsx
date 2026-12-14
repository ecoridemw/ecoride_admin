import type {
  HotspotDemandBand,
  HotspotDemandType,
  HotspotHexagon,
  HotspotTierThresholds,
  HotspotVisualizationRequest,
} from '../../api';
import { formatMK } from '../../utils/formatters';
import {
  formatHotspotCellLabel,
  formatHotspotDemandSourceLabel,
  formatHotspotMetricValue,
  getOptionBTierStyle,
  isHotspotSupplyGap,
  resolveHotspotDemandBand,
} from '../../utils/hotspot-tiers';

interface HotspotCellPopupProps {
  hex: Pick<
    HotspotHexagon,
    | 'h3Index'
    | 'label'
    | 'demandBand'
    | 'rawValue'
    | 'completedRideCount'
    | 'estimateIntentCount'
    | 'avgEarnings'
    | 'isSupplyGap'
  > & {
    normalizedValue?: number;
    onlineDriverCount?: number | null;
  };
  metric: HotspotVisualizationRequest['metric'] | string;
  metricLabel: string;
  demandType: HotspotDemandType;
  resolution: number;
  thresholds?: HotspotTierThresholds | null;
}

export default function HotspotCellPopup({
  hex,
  metric,
  metricLabel,
  demandType,
  resolution,
  thresholds,
}: HotspotCellPopupProps) {
  const tierInput = {
    ...hex,
    normalizedValue: hex.normalizedValue ?? 0,
    onlineDriverCount: hex.onlineDriverCount ?? undefined,
  };
  const band: HotspotDemandBand = resolveHotspotDemandBand(
    tierInput,
    thresholds,
  );
  const tier = getOptionBTierStyle(band);
  const supplyGap = isHotspotSupplyGap(tierInput, thresholds);
  const bandDetail =
    band === 'peak'
      ? '≥ p95'
      : hex.normalizedValue !== undefined
        ? `${Math.round(hex.normalizedValue * 100)}%`
        : null;
  const cellLabel = formatHotspotCellLabel(hex.label, hex.h3Index);
  const sourceLabel = formatHotspotDemandSourceLabel(demandType);
  const hasDriverCount = typeof hex.onlineDriverCount === 'number';
  const driverCount = hex.onlineDriverCount ?? 0;

  return (
    <div className="min-w-[224px] p-3 text-foreground">
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-border pb-2">
        <span className="text-xs font-semibold text-foreground">
          {cellLabel}
        </span>
        <span
          className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tier.pillClassName}`}
        >
          {tier.label}
        </span>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
        <span className="whitespace-nowrap text-muted-foreground">
          Demand Band
        </span>
        <span className="whitespace-nowrap text-right font-semibold text-foreground">
          {tier.label}
          {bandDetail ? ` (${bandDetail})` : ''}
        </span>

        <span className="whitespace-nowrap text-muted-foreground">
          {metricLabel}
        </span>
        <span className="whitespace-nowrap text-right font-semibold text-foreground">
          {formatHotspotMetricValue(hex.rawValue, metric)}
        </span>

        <span className="whitespace-nowrap text-muted-foreground">
          {sourceLabel} / Intents
        </span>
        <span className="whitespace-nowrap text-right font-semibold text-foreground">
          {hex.completedRideCount} rides · {hex.estimateIntentCount} intents
        </span>

        <span className="whitespace-nowrap text-muted-foreground">
          Avg Earnings
        </span>
        <span className="whitespace-nowrap text-right font-semibold text-foreground">
          {formatMK(hex.avgEarnings)}
        </span>

        {hasDriverCount && (
          <>
            <span className="whitespace-nowrap text-muted-foreground">
              Online Drivers
            </span>
            <span
              className={`whitespace-nowrap text-right font-semibold ${
                driverCount === 0
                  ? supplyGap
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-muted-foreground'
                  : 'text-green-700 dark:text-green-400'
              }`}
            >
              {driverCount === 0
                ? supplyGap
                  ? '0 nearby (Supply gap)'
                  : '0 nearby'
                : `${driverCount} online nearby`}
            </span>
          </>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-border pt-1.5 text-[10px] text-muted-foreground">
        <span>
          H3-{resolution} · {hex.h3Index}
        </span>
      </div>
    </div>
  );
}
