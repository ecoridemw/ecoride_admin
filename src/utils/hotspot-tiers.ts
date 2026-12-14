import type {
  HotspotDemandBand,
  HotspotDemandType,
  HotspotHexagon,
  HotspotTierThresholds,
  HotspotVisualizationRequest,
} from '../api';
import { formatMK } from './formatters';

export interface OptionBTierVisualToken {
  band: HotspotDemandBand;
  label: string;
  fill: string;
  fillOpacity: number;
  stroke: string;
  weight: number;
  legendFill: string;
  legendBorder: string;
  pillClassName: string;
}

export const HOTSPOT_DEMAND_BAND_ORDER: readonly HotspotDemandBand[] = [
  'low',
  'moderate',
  'high',
  'peak',
] as const;

export const HOTSPOT_DEMAND_SOURCE_OPTIONS: ReadonlyArray<{
  value: HotspotDemandType;
  label: string;
}> = [
  { value: 'pickup', label: 'Pickups' },
  { value: 'dropoff', label: 'Dropoffs' },
  { value: 'combined', label: 'Combined' },
] as const;

export const OPTION_B_TIER_STYLES: Readonly<
  Record<HotspotDemandBand, OptionBTierVisualToken>
> = {
  low: {
    band: 'low',
    label: 'Low',
    fill: '#FEF08A',
    fillOpacity: 0.28,
    stroke: 'rgba(180, 83, 9, 0.24)',
    weight: 0.75,
    legendFill: 'rgba(254, 240, 138, 0.68)',
    legendBorder: 'rgba(180, 83, 9, 0.3)',
    pillClassName:
      'bg-yellow-100 text-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-200',
  },
  moderate: {
    band: 'moderate',
    label: 'Moderate',
    fill: '#FDBA74',
    fillOpacity: 0.42,
    stroke: 'rgba(194, 65, 12, 0.34)',
    weight: 0.85,
    legendFill: 'rgba(253, 186, 116, 0.75)',
    legendBorder: 'rgba(194, 65, 12, 0.35)',
    pillClassName:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  },
  high: {
    band: 'high',
    label: 'High',
    fill: '#F97316',
    fillOpacity: 0.54,
    stroke: 'rgba(154, 52, 18, 0.48)',
    weight: 1.0,
    legendFill: 'rgba(249, 115, 22, 0.78)',
    legendBorder: 'rgba(154, 52, 18, 0.5)',
    pillClassName:
      'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200',
  },
  peak: {
    band: 'peak',
    label: 'Peak',
    fill: '#DC2626',
    fillOpacity: 0.64,
    stroke: '#991B1B',
    weight: 1.25,
    legendFill: 'rgba(220, 38, 38, 0.82)',
    legendBorder: '#991B1B',
    pillClassName:
      'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-200',
  },
} as const;

export const SUPPLY_GAP_INSET_SCALE = 0.89;

export const SUPPLY_GAP_OUTER_STROKE = {
  color: '#450A0A',
  weight: 3.4,
  dashArray: '6, 4',
  opacity: 0.92,
} as const;

export const SUPPLY_GAP_INNER_STROKE = {
  color: '#FEF08A',
  weight: 1.7,
  dashArray: '6, 4',
  opacity: 1.0,
} as const;

export const SUPPLY_GAP_BASE_BORDER = {
  color: '#7C2D12',
  weight: 1.0,
} as const;

export const PEAK_CLUSTER_OUTLINE_STROKE = {
  color: '#991B1B',
  weight: 2.6,
  opacity: 0.92,
  lineCap: 'round',
} as const;

function isValidDemandBand(value: unknown): value is HotspotDemandBand {
  return (
    value === 'low' ||
    value === 'moderate' ||
    value === 'high' ||
    value === 'peak'
  );
}

export function resolveHotspotDemandBand(
  hex: Pick<HotspotHexagon, 'demandBand' | 'normalizedValue' | 'rawValue'>,
  thresholds?: HotspotTierThresholds | null,
): HotspotDemandBand {
  if (isValidDemandBand(hex.demandBand)) {
    return hex.demandBand;
  }

  if (thresholds && Number.isFinite(hex.rawValue)) {
    if (hex.rawValue >= thresholds.peakMin) return 'peak';
    if (hex.rawValue >= thresholds.highMin) return 'high';
    if (hex.rawValue >= thresholds.moderateMin) return 'moderate';
    return 'low';
  }

  const norm = Number.isFinite(hex.normalizedValue) ? hex.normalizedValue : 0;
  if (norm >= 0.92) return 'peak';
  if (norm >= 0.55) return 'high';
  if (norm >= 0.25) return 'moderate';
  return 'low';
}

export function getOptionBTierStyle(
  band: HotspotDemandBand,
): OptionBTierVisualToken {
  return OPTION_B_TIER_STYLES[band];
}

type HotspotPoint = [number, number];
type HotspotEdge = [HotspotPoint, HotspotPoint];

export function computePeakPerimeterEdges(
  hexagons: readonly Pick<
    HotspotHexagon,
    'boundary' | 'demandBand' | 'normalizedValue' | 'rawValue'
  >[],
  thresholds?: HotspotTierThresholds | null,
): HotspotEdge[] {
  const exposedEdges = new Map<string, HotspotEdge>();

  for (const hex of hexagons) {
    if (resolveHotspotDemandBand(hex, thresholds) !== 'peak') continue;
    const boundary = hex.boundary;
    if (!boundary || boundary.length < 3) continue;

    for (let index = 0; index < boundary.length; index += 1) {
      const [startLat, startLng] = boundary[index];
      const [endLat, endLng] = boundary[(index + 1) % boundary.length];
      const start = `${startLat},${startLng}`;
      const end = `${endLat},${endLng}`;
      if (start === end) continue; // Closed rings repeat the first point.

      // Two canonical Peak cells sharing a segment cancel that interior edge.
      const key = start < end ? `${start}|${end}` : `${end}|${start}`;
      if (!exposedEdges.delete(key)) {
        exposedEdges.set(key, [[startLat, startLng], [endLat, endLng]]);
      }
    }
  }

  return [...exposedEdges.values()];
}

export function isHotspotSupplyGap(
  hex: Pick<
    HotspotHexagon,
    | 'isSupplyGap'
    | 'demandBand'
    | 'normalizedValue'
    | 'rawValue'
    | 'onlineDriverCount'
  >,
  thresholds?: HotspotTierThresholds | null,
): boolean {
  if (typeof hex.isSupplyGap === 'boolean') {
    return hex.isSupplyGap;
  }
  if (typeof hex.onlineDriverCount === 'number') {
    const band = resolveHotspotDemandBand(hex, thresholds);
    return (band === 'high' || band === 'peak') && hex.onlineDriverCount === 0;
  }
  return false;
}

export function computeInsetPolygon(
  boundary: readonly number[][],
  center?: readonly number[] | null,
  scale: number = SUPPLY_GAP_INSET_SCALE,
): [number, number][] {
  const validPoints = boundary.filter(
    (point) =>
      Array.isArray(point) &&
      point.length >= 2 &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1]),
  );
  if (validPoints.length < 3) {
    return [];
  }

  let centerLat: number;
  let centerLng: number;

  if (
    center &&
    center.length >= 2 &&
    Number.isFinite(center[0]) &&
    Number.isFinite(center[1])
  ) {
    centerLat = center[0];
    centerLng = center[1];
  } else {
    const first = validPoints[0];
    const last = validPoints[validPoints.length - 1];
    const isClosed =
      validPoints.length > 3 &&
      first[0] === last[0] &&
      first[1] === last[1];
    const uniquePoints = isClosed ? validPoints.slice(0, -1) : validPoints;
    const latSum = uniquePoints.reduce((acc, point) => acc + point[0], 0);
    const lngSum = uniquePoints.reduce((acc, point) => acc + point[1], 0);
    centerLat = latSum / uniquePoints.length;
    centerLng = lngSum / uniquePoints.length;
  }

  return validPoints.map(([lat, lng]) => [
    Number((centerLat + (lat - centerLat) * scale).toFixed(6)),
    Number((centerLng + (lng - centerLng) * scale).toFixed(6)),
  ]);
}

export function formatHotspotMetricValue(
  value: number | null | undefined,
  metric?: HotspotVisualizationRequest['metric'] | string,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }

  switch (metric) {
    case 'total_earnings':
    case 'avg_earnings':
      return formatMK(value);
    case 'total_km':
    case 'avg_km':
      return `${value.toFixed(1)} km`;
    case 'weighted_demand':
    case 'completed_ride_count':
    case 'estimate_intent_count':
      return Math.round(value).toLocaleString('en-US');
    default:
      return Number.isInteger(value)
        ? value.toLocaleString('en-US')
        : value.toFixed(1);
  }
}

export function formatTierThresholdRange(
  band: HotspotDemandBand,
  thresholds?: HotspotTierThresholds | null,
  metric?: HotspotVisualizationRequest['metric'] | string,
): string {
  if (!thresholds) {
    return band === 'peak' ? '≥ p95' : '';
  }

  const fmt = (value: number) => formatHotspotMetricValue(value, metric);

  switch (band) {
    case 'low':
      return thresholds.lowMax <= 1
        ? fmt(thresholds.lowMax)
        : `≤ ${fmt(thresholds.lowMax)}`;
    case 'moderate':
      return thresholds.moderateMin === thresholds.moderateMax
        ? fmt(thresholds.moderateMin)
        : `${fmt(thresholds.moderateMin)}–${fmt(thresholds.moderateMax)}`;
    case 'high':
      return thresholds.highMin === thresholds.highMax
        ? fmt(thresholds.highMin)
        : `${fmt(thresholds.highMin)}–${fmt(thresholds.highMax)}`;
    case 'peak':
      return `≥${fmt(thresholds.peakMin)} p95`;
  }
}

export function computeHotspotAverageEarningsMwk(
  hexagons: readonly HotspotHexagon[],
): number | null {
  let totalEarnings = 0;
  let totalCompletedRides = 0;
  let fallbackSum = 0;
  let fallbackCount = 0;

  for (const hex of hexagons) {
    if (
      Number.isFinite(hex.totalEarnings) &&
      Number.isFinite(hex.completedRideCount) &&
      hex.completedRideCount > 0
    ) {
      totalEarnings += hex.totalEarnings;
      totalCompletedRides += hex.completedRideCount;
    }
    if (Number.isFinite(hex.avgEarnings) && hex.avgEarnings > 0) {
      fallbackSum += hex.avgEarnings;
      fallbackCount += 1;
    }
  }

  if (totalCompletedRides > 0) {
    return Math.round(totalEarnings / totalCompletedRides);
  }
  if (fallbackCount > 0) {
    return Math.round(fallbackSum / fallbackCount);
  }
  return null;
}

export function formatHotspotDemandSourceLabel(
  demandType?: HotspotDemandType | string | null,
): string {
  switch (demandType?.trim().toLowerCase()) {
    case 'dropoff':
    case 'dropoffs':
      return 'Dropoffs';
    case 'combined':
      return 'Combined';
    case 'pickup':
    case 'pickups':
    default:
      return 'Pickups';
  }
}

export function formatHotspotCellLabel(
  label: string | null | undefined,
  h3Index: string,
): string {
  const trimmed = label?.trim();
  if (trimmed) {
    return trimmed;
  }
  return `Zone ${h3Index.slice(0, 8)}`;
}
