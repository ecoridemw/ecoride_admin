import { describe, expect, it } from 'vitest';
import type { HotspotHexagon, HotspotTierThresholds } from '../api';
import {
  HOTSPOT_DEMAND_BAND_ORDER,
  OPTION_B_TIER_STYLES,
  PEAK_CLUSTER_OUTLINE_STROKE,
  SUPPLY_GAP_INNER_STROKE,
  SUPPLY_GAP_INSET_SCALE,
  SUPPLY_GAP_OUTER_STROKE,
  computeHotspotAverageEarningsMwk,
  computeInsetPolygon,
  computePeakPerimeterEdges,
  formatHotspotCellLabel,
  formatHotspotDemandSourceLabel,
  formatHotspotMetricValue,
  formatTierThresholdRange,
  getOptionBTierStyle,
  isHotspotSupplyGap,
  resolveHotspotDemandBand,
} from './hotspot-tiers';

const sampleThresholds: HotspotTierThresholds = {
  lowMax: 1,
  moderateMin: 2,
  moderateMax: 7,
  highMin: 8,
  highMax: 33,
  peakMin: 34,
};

function makeHex(overrides: Partial<HotspotHexagon> = {}): HotspotHexagon {
  return {
    h3Index: '8896818625fffff',
    boundary: [
      [-15.78, 35.0],
      [-15.785, 35.01],
      [-15.79, 35.0],
      [-15.78, 35.0],
    ],
    center: [-15.785, 35.003333],
    normalizedValue: 0.5,
    rawValue: 10,
    color: '#F97316',
    rideCount: 4,
    completedRideCount: 4,
    estimateIntentCount: 6,
    weightedScore: 14,
    totalEarnings: 24000,
    totalKm: 20,
    avgEarnings: 6000,
    avgKm: 5,
    ...overrides,
  };
}

describe('hotspot-tiers', () => {
  describe('Option B palette and stroke tokens', () => {
    it('defines exact Option B 4-tier hex colors and supply-gap dash strokes', () => {
      expect(HOTSPOT_DEMAND_BAND_ORDER).toEqual([
        'low',
        'moderate',
        'high',
        'peak',
      ]);
      expect(OPTION_B_TIER_STYLES.low.fill).toBe('#FEF08A');
      expect(OPTION_B_TIER_STYLES.moderate.fill).toBe('#FDBA74');
      expect(OPTION_B_TIER_STYLES.high.fill).toBe('#F97316');
      expect(OPTION_B_TIER_STYLES.peak.fill).toBe('#DC2626');
      expect(getOptionBTierStyle('peak').stroke).toBe('#991B1B');
      expect(PEAK_CLUSTER_OUTLINE_STROKE).toEqual({
        color: '#991B1B',
        weight: 2.6,
        opacity: 0.92,
        lineCap: 'round',
      });

      expect(SUPPLY_GAP_INSET_SCALE).toBe(0.89);
      expect(SUPPLY_GAP_OUTER_STROKE).toEqual({
        color: '#450A0A',
        weight: 3.4,
        dashArray: '6, 4',
        opacity: 0.92,
      });
      expect(SUPPLY_GAP_INNER_STROKE).toEqual({
        color: '#FEF08A',
        weight: 1.7,
        dashArray: '6, 4',
        opacity: 1.0,
      });
    });
  });

  describe('resolveHotspotDemandBand and isHotspotSupplyGap', () => {
    it('prefers server-provided demandBand over fallback thresholds', () => {
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: 'peak', rawValue: 2, normalizedValue: 0.1 }),
          sampleThresholds,
        ),
      ).toBe('peak');
    });

    it('derives tier from thresholds when demandBand is absent', () => {
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, rawValue: 1 }),
          sampleThresholds,
        ),
      ).toBe('low');
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, rawValue: 5 }),
          sampleThresholds,
        ),
      ).toBe('moderate');
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, rawValue: 18 }),
          sampleThresholds,
        ),
      ).toBe('high');
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, rawValue: 34 }),
          sampleThresholds,
        ),
      ).toBe('peak');
    });

    it('falls back to normalizedValue when thresholds are absent', () => {
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, normalizedValue: 0.15 }),
        ),
      ).toBe('low');
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, normalizedValue: 0.35 }),
        ),
      ).toBe('moderate');
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, normalizedValue: 0.7 }),
        ),
      ).toBe('high');
      expect(
        resolveHotspotDemandBand(
          makeHex({ demandBand: undefined, normalizedValue: 0.95 }),
        ),
      ).toBe('peak');
    });

    it('identifies supply gaps only for High/Peak cells with zero nearby online drivers', () => {
      expect(
        isHotspotSupplyGap(
          makeHex({
            isSupplyGap: true,
            demandBand: 'low',
            onlineDriverCount: 3,
          }),
        ),
      ).toBe(true);
      expect(
        isHotspotSupplyGap(
          makeHex({
            isSupplyGap: undefined,
            demandBand: 'peak',
            onlineDriverCount: 0,
          }),
        ),
      ).toBe(true);
      expect(
        isHotspotSupplyGap(
          makeHex({
            isSupplyGap: undefined,
            demandBand: 'high',
            onlineDriverCount: 0,
          }),
        ),
      ).toBe(true);
      expect(
        isHotspotSupplyGap(
          makeHex({
            isSupplyGap: undefined,
            demandBand: 'moderate',
            onlineDriverCount: 0,
          }),
        ),
      ).toBe(false);
      expect(
        isHotspotSupplyGap(
          makeHex({
            isSupplyGap: undefined,
            demandBand: 'peak',
            onlineDriverCount: 2,
          }),
        ),
      ).toBe(false);
    });
  });

  describe('computePeakPerimeterEdges', () => {
    it('accents the exposed edges of a Peak cluster, including its border with a High cell', () => {
      const firstPeak = makeHex({
        demandBand: 'peak',
        boundary: [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
          [0, 0],
        ],
      });
      const nextPeak = makeHex({
        rawValue: 36,
        boundary: [
          [0, 1],
          [0, 2],
          [1, 2],
          [1, 1],
        ],
      });
      const adjacentHigh = makeHex({
        demandBand: 'high',
        boundary: [
          [0, 2],
          [0, 3],
          [1, 3],
          [1, 2],
        ],
      });

      expect(
        computePeakPerimeterEdges(
          [firstPeak, nextPeak, adjacentHigh],
          sampleThresholds,
        ),
      ).toEqual([
        [[0, 0], [0, 1]],
        [[1, 1], [1, 0]],
        [[1, 0], [0, 0]],
        [[0, 1], [0, 2]],
        [[0, 2], [1, 2]],
        [[1, 2], [1, 1]],
      ]);
    });

    it('includes disconnected Peak rings and skips missing boundaries', () => {
      const isolatedPeak = makeHex({ demandBand: 'peak' });
      const edges = computePeakPerimeterEdges([
        isolatedPeak,
        makeHex({ demandBand: 'peak', boundary: [] }),
        makeHex({ demandBand: 'peak', boundary: [[0, 0], [1, 1]] }),
      ]);

      expect(edges).toHaveLength(3);
      expect(edges[2]).toEqual([
        isolatedPeak.boundary[2],
        isolatedPeak.boundary[0],
      ]);
    });
  });

  describe('computeInsetPolygon', () => {
    it('shrinks boundary points toward center by 89%', () => {
      const square = [
        [0, 0],
        [0, 10],
        [10, 10],
        [10, 0],
        [0, 0],
      ];
      const inset = computeInsetPolygon(square, [5, 5], 0.89);
      expect(inset).toHaveLength(5);
      expect(inset[0]).toEqual([0.55, 0.55]);
      expect(inset[1]).toEqual([0.55, 9.45]);
      expect(inset[2]).toEqual([9.45, 9.45]);
      expect(inset[3]).toEqual([9.45, 0.55]);
      expect(inset[4]).toEqual(inset[0]);
    });

    it('computes centroid automatically when center is omitted and guards empty boundaries', () => {
      const triangle = [
        [0, 0],
        [0, 6],
        [6, 0],
        [0, 0],
      ];
      const inset = computeInsetPolygon(triangle, null, 0.5);
      // Centroid of (0,0), (0,6), (6,0) is (2,2)
      expect(inset[0]).toEqual([1, 1]);
      expect(inset[1]).toEqual([1, 4]);
      expect(inset[2]).toEqual([4, 1]);
      expect(computeInsetPolygon([[1, 2]])).toEqual([]);
    });
  });

  describe('MWK metric, threshold, and label formatting', () => {
    it('formats earnings strictly in MWK with zero ZMW references', () => {
      const avgText = formatHotspotMetricValue(5820, 'avg_earnings');
      const totalText = formatHotspotMetricValue(145000, 'total_earnings');
      expect(avgText).toBe('MWK\u00a05,820');
      expect(totalText).toBe('MWK\u00a0145,000');
      expect(avgText).not.toContain('ZMW');
      expect(totalText).not.toContain('ZMW');
      expect(formatHotspotMetricValue(12.34, 'avg_km')).toBe('12.3 km');
      expect(formatHotspotMetricValue(72, 'weighted_demand')).toBe('72');
      expect(formatHotspotMetricValue(null, 'avg_earnings')).toBe('—');
    });

    it('formats p95 tier threshold ranges cleanly for the legend', () => {
      expect(
        formatTierThresholdRange('low', sampleThresholds, 'weighted_demand'),
      ).toBe('1');
      expect(
        formatTierThresholdRange(
          'moderate',
          sampleThresholds,
          'weighted_demand',
        ),
      ).toBe('2–7');
      expect(
        formatTierThresholdRange('high', sampleThresholds, 'weighted_demand'),
      ).toBe('8–33');
      expect(
        formatTierThresholdRange('peak', sampleThresholds, 'weighted_demand'),
      ).toBe('≥34 p95');
      expect(formatTierThresholdRange('peak', null)).toBe('≥ p95');
    });

    it('computes ride-weighted MWK average earnings across cells', () => {
      const avg = computeHotspotAverageEarningsMwk([
        makeHex({ totalEarnings: 12000, completedRideCount: 2 }),
        makeHex({ totalEarnings: 24000, completedRideCount: 4 }),
      ]);
      expect(avg).toBe(6000);
      expect(computeHotspotAverageEarningsMwk([])).toBeNull();
    });

    it('formats demand source and fallback cell labels', () => {
      expect(formatHotspotDemandSourceLabel('pickup')).toBe('Pickups');
      expect(formatHotspotDemandSourceLabel('dropoff')).toBe('Dropoffs');
      expect(formatHotspotDemandSourceLabel('combined')).toBe('Combined');
      expect(formatHotspotDemandSourceLabel(undefined)).toBe('Pickups');
      expect(
        formatHotspotCellLabel('Victoria Ave (CBD)', '8896818625fffff'),
      ).toBe('Victoria Ave (CBD)');
      expect(formatHotspotCellLabel('  ', '8896818625fffff')).toBe(
        'Zone 88968186',
      );
    });
  });
});
