import type {
  HotspotDemandBand,
  HotspotHexagon,
  HotspotTopCell,
  HotspotVisualizationResponse,
} from '../api';
import {
  formatHotspotCellLabel,
  resolveHotspotDemandBand,
} from './hotspot-tiers';

export const DESKTOP_OPS_PANEL_MIN_WIDTH = 1024;
export const DEFAULT_TOP_HOTSPOTS_LIMIT = 5;

export interface RankedHotspotOpsItem {
  rank: number;
  h3Index: string;
  label: string;
  center: [number, number] | null;
  demandBand: HotspotDemandBand;
  rawValue: number;
  normalizedValue?: number;
  completedRideCount: number;
  estimateIntentCount: number;
  avgEarnings: number;
  onlineDriverCount: number | null;
  isSupplyGap: boolean;
}

export interface FocusedHotspotTarget {
  h3Index: string;
  center: [number, number];
}

function toCenterTuple(
  center: readonly number[] | null | undefined,
): [number, number] | null {
  if (
    !center ||
    center.length < 2 ||
    !Number.isFinite(center[0]) ||
    !Number.isFinite(center[1])
  ) {
    return null;
  }
  return [center[0], center[1]];
}

function normalizeTopCell(
  cell: HotspotTopCell,
  index: number,
  hexById: Map<string, HotspotHexagon>,
): RankedHotspotOpsItem {
  const matchedHex = hexById.get(cell.h3Index);
  const demandBand = resolveHotspotDemandBand({
    demandBand: cell.demandBand ?? matchedHex?.demandBand,
    normalizedValue: cell.normalizedValue ?? matchedHex?.normalizedValue ?? 0,
    rawValue: cell.rawValue ?? matchedHex?.rawValue ?? 0,
  });
  const onlineDriverCount =
    cell.onlineDriverCount ?? matchedHex?.onlineDriverCount ?? null;
  const supplyGap =
    onlineDriverCount === 0 &&
    (cell.isSupplyGap ??
      matchedHex?.isSupplyGap ??
      (demandBand === 'high' || demandBand === 'peak'));

  return {
    rank: index + 1,
    h3Index: cell.h3Index,
    label: formatHotspotCellLabel(
      cell.label ?? matchedHex?.label,
      cell.h3Index,
    ),
    center: toCenterTuple(cell.center) ?? toCenterTuple(matchedHex?.center),
    demandBand,
    rawValue: cell.rawValue,
    normalizedValue: cell.normalizedValue ?? matchedHex?.normalizedValue,
    completedRideCount: cell.completedRideCount,
    estimateIntentCount: cell.estimateIntentCount,
    avgEarnings: cell.avgEarnings,
    onlineDriverCount,
    isSupplyGap: supplyGap,
  };
}

export function buildTopHotspotOpsItems(
  response:
    | Pick<
        HotspotVisualizationResponse,
        'topHotspots' | 'hexagons' | 'tierThresholds'
      >
    | null
    | undefined,
  limit: number = DEFAULT_TOP_HOTSPOTS_LIMIT,
): RankedHotspotOpsItem[] {
  if (!response || limit <= 0) {
    return [];
  }

  const hexagons = response.hexagons ?? [];
  const hexById = new Map<string, HotspotHexagon>(
    hexagons.map((hex) => [hex.h3Index, hex]),
  );

  if (Array.isArray(response.topHotspots) && response.topHotspots.length > 0) {
    return response.topHotspots
      .slice(0, limit)
      .map((cell, index) => normalizeTopCell(cell, index, hexById));
  }

  if (hexagons.length === 0) {
    return [];
  }

  const sorted = [...hexagons].sort((left, right) => {
    if (right.rawValue !== left.rawValue) {
      return right.rawValue - left.rawValue;
    }
    if (right.weightedScore !== left.weightedScore) {
      return right.weightedScore - left.weightedScore;
    }
    if (right.completedRideCount !== left.completedRideCount) {
      return right.completedRideCount - left.completedRideCount;
    }
    return left.h3Index.localeCompare(right.h3Index);
  });

  return sorted.slice(0, limit).map((hex, index) => {
    const demandBand = resolveHotspotDemandBand(hex, response.tierThresholds);
    const onlineDriverCount = hex.onlineDriverCount ?? null;
    const supplyGap =
      onlineDriverCount === 0 &&
      (hex.isSupplyGap ?? (demandBand === 'high' || demandBand === 'peak'));

    return {
      rank: index + 1,
      h3Index: hex.h3Index,
      label: formatHotspotCellLabel(hex.label, hex.h3Index),
      center: toCenterTuple(hex.center),
      demandBand,
      rawValue: hex.rawValue,
      normalizedValue: hex.normalizedValue,
      completedRideCount: hex.completedRideCount,
      estimateIntentCount: hex.estimateIntentCount,
      avgEarnings: hex.avgEarnings,
      onlineDriverCount,
      isSupplyGap: supplyGap,
    };
  });
}

export function countUnderservedHotspots(
  items: readonly RankedHotspotOpsItem[],
): number {
  return items.filter((item) => item.isSupplyGap).length;
}

export function resolveFocusedHotspotTarget(
  h3Index: string | null | undefined,
  items: readonly RankedHotspotOpsItem[],
  hexagons: readonly HotspotHexagon[],
): FocusedHotspotTarget | null {
  if (!h3Index) {
    return null;
  }

  const item = items.find((candidate) => candidate.h3Index === h3Index);
  if (item?.center) {
    return { h3Index: item.h3Index, center: item.center };
  }

  const hex = hexagons.find((candidate) => candidate.h3Index === h3Index);
  const hexCenter = toCenterTuple(hex?.center);
  if (hex && hexCenter) {
    return { h3Index: hex.h3Index, center: hexCenter };
  }

  return null;
}

export function shouldOpenOpsPanelByDefault(viewportWidth: number): boolean {
  return Number.isFinite(viewportWidth) && viewportWidth >= DESKTOP_OPS_PANEL_MIN_WIDTH;
}

export function formatOnlineDriversBadge(
  onlineDriverCount: number | null,
  isSupplyGap: boolean,
): { text: string; tone: 'gap' | 'covered' | 'neutral' } {
  if (onlineDriverCount === null) {
    return { text: 'Supply unknown', tone: 'neutral' };
  }
  if (onlineDriverCount === 0 && isSupplyGap) {
    return { text: 'Supply gap · 0 drivers', tone: 'gap' };
  }
  if (onlineDriverCount > 0) {
    return {
      text: `${onlineDriverCount} ${onlineDriverCount === 1 ? 'driver' : 'drivers'} online`,
      tone: 'covered',
    };
  }
  return { text: '0 drivers online', tone: 'neutral' };
}
