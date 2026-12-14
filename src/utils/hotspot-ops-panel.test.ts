import { describe, expect, it } from 'vitest';
import type { HotspotHexagon, HotspotTopCell } from '../api';
import {
  buildTopHotspotOpsItems,
  countUnderservedHotspots,
  formatOnlineDriversBadge,
  resolveFocusedHotspotTarget,
  shouldOpenOpsPanelByDefault,
} from './hotspot-ops-panel';

function makeHex(overrides: Partial<HotspotHexagon> = {}): HotspotHexagon {
  return {
    h3Index: '8896818625fffff',
    label: 'Victoria Ave (CBD)',
    boundary: [
      [-15.78, 35.0],
      [-15.785, 35.01],
      [-15.79, 35.0],
      [-15.78, 35.0],
    ],
    center: [-15.786, 35.005],
    normalizedValue: 0.96,
    rawValue: 72,
    color: '#DC2626',
    demandBand: 'peak',
    rideCount: 10,
    completedRideCount: 10,
    estimateIntentCount: 42,
    weightedScore: 62,
    totalEarnings: 68000,
    totalKm: 54,
    avgEarnings: 6800,
    avgKm: 5.4,
    onlineDriverCount: 2,
    isSupplyGap: false,
    ...overrides,
  };
}

describe('hotspot-ops-panel', () => {
  describe('buildTopHotspotOpsItems', () => {
    it('uses server-provided topHotspots capped to 5 items with sequential 1-5 ranks', () => {
      const topHotspots: HotspotTopCell[] = Array.from({ length: 6 }, (_, i) => ({
        h3Index: `88968186250000${i}`,
        label: i === 0 ? 'Victoria Ave (CBD)' : `Zone ${i + 1}`,
        center: [-15.786 - i * 0.002, 35.005],
        demandBand: i < 4 ? 'peak' : 'high',
        rawValue: 70 - i * 10,
        completedRideCount: 10 - i,
        estimateIntentCount: 40 - i * 5,
        avgEarnings: 6800 - i * 400,
        onlineDriverCount: i === 1 || i === 2 ? 0 : 1,
        isSupplyGap: i === 1 || i === 2,
      }));

      const items = buildTopHotspotOpsItems({
        topHotspots,
        hexagons: [],
        tierThresholds: null,
      });

      expect(items).toHaveLength(5);
      expect(items.map((item) => item.rank)).toEqual([1, 2, 3, 4, 5]);
      expect(items[0].label).toBe('Victoria Ave (CBD)');
      expect(items[1].isSupplyGap).toBe(true);
      expect(countUnderservedHotspots(items)).toBe(2);
    });

    it('derives deterministic Top 5 ranking from hexagons when topHotspots is absent', () => {
      const hexagons: HotspotHexagon[] = [
        makeHex({
          h3Index: '8896818625aaaab',
          label: 'Limbe Market',
          rawValue: 40,
          onlineDriverCount: 0,
          isSupplyGap: true,
        }),
        makeHex({
          h3Index: '8896818625aaaaa',
          label: 'Ginnery Corner',
          rawValue: 55,
          onlineDriverCount: 0,
          isSupplyGap: true,
        }),
        makeHex({
          h3Index: '8896818625aaaac',
          label: ' ',
          rawValue: 18,
          demandBand: 'high',
          onlineDriverCount: 1,
          isSupplyGap: false,
        }),
      ];

      const items = buildTopHotspotOpsItems({
        hexagons,
        topHotspots: undefined,
        tierThresholds: null,
      });

      expect(items.map((item) => item.h3Index)).toEqual([
        '8896818625aaaaa',
        '8896818625aaaab',
        '8896818625aaaac',
      ]);
      expect(items.map((item) => item.rank)).toEqual([1, 2, 3]);
      expect(items[2].label).toBe('Zone 88968186');
      expect(countUnderservedHotspots(items)).toBe(2);
    });

    it('returns an empty list when response is missing or empty', () => {
      expect(buildTopHotspotOpsItems(null)).toEqual([]);
      expect(buildTopHotspotOpsItems({ hexagons: [], topHotspots: [] })).toEqual(
        [],
      );
    });

    it('distinguishes unknown supply from confirmed zero for ranked and fallback cells', () => {
      const unknown = makeHex({
        onlineDriverCount: undefined,
        isSupplyGap: undefined,
      });
      const zero = makeHex({
        h3Index: '8896818625aaaab',
        onlineDriverCount: 0,
        isSupplyGap: undefined,
      });

      const fallback = buildTopHotspotOpsItems({ hexagons: [unknown, zero] });
      expect(
        fallback.find((item) => item.h3Index === unknown.h3Index),
      ).toMatchObject({ onlineDriverCount: null, isSupplyGap: false });
      expect(
        fallback.find((item) => item.h3Index === zero.h3Index),
      ).toMatchObject({ onlineDriverCount: 0, isSupplyGap: true });

      // A legacy visualization can supply a ranked row without supply fields.
      const topHotspots = [unknown, zero].map((hex) => {
        const row: HotspotTopCell = {
          h3Index: hex.h3Index,
          center: hex.center,
          demandBand: 'peak',
          rawValue: hex.rawValue,
          completedRideCount: hex.completedRideCount,
          estimateIntentCount: hex.estimateIntentCount,
          avgEarnings: hex.avgEarnings,
          onlineDriverCount: 0,
          isSupplyGap: false,
        };
        Reflect.deleteProperty(row, 'onlineDriverCount');
        Reflect.deleteProperty(row, 'isSupplyGap');
        return row;
      });
      const ranked = buildTopHotspotOpsItems({
        hexagons: [unknown, zero],
        topHotspots,
      });
      expect(
        ranked.map(({ onlineDriverCount, isSupplyGap }) => [
          onlineDriverCount,
          isSupplyGap,
        ]),
      ).toEqual([[null, false], [0, true]]);
      expect(countUnderservedHotspots(ranked)).toBe(1);
    });
  });

  describe('resolveFocusedHotspotTarget', () => {
    it('resolves canonical center from ranked item or falls back to hexagons', () => {
      const hex = makeHex({
        h3Index: '8896818625fffff',
        center: [-15.801, 35.042],
      });
      const items = buildTopHotspotOpsItems({
        hexagons: [hex],
        topHotspots: [
          {
            h3Index: hex.h3Index,
            label: 'Ginnery Corner',
            center: [],
            demandBand: 'peak',
            rawValue: 64,
            completedRideCount: 8,
            estimateIntentCount: 36,
            avgEarnings: 6450,
            onlineDriverCount: 0,
            isSupplyGap: true,
          },
        ],
      });

      expect(resolveFocusedHotspotTarget(hex.h3Index, items, [hex])).toEqual({
        h3Index: hex.h3Index,
        center: [-15.801, 35.042],
      });
      expect(resolveFocusedHotspotTarget('unknown', items, [hex])).toBeNull();
      expect(resolveFocusedHotspotTarget(null, items, [hex])).toBeNull();
    });

    it('keeps the canonical center when a ranked zone has no polygon', () => {
      const hex = makeHex({ boundary: [] });
      const items = buildTopHotspotOpsItems({ hexagons: [hex] });
      expect(resolveFocusedHotspotTarget(hex.h3Index, items, [])).toEqual({
        h3Index: hex.h3Index,
        center: hex.center,
      });
    });
  });

  describe('viewport defaults and supply-gap badge copy', () => {
    it('opens panel by default on desktop (>=1024px) and collapses below desktop', () => {
      expect(shouldOpenOpsPanelByDefault(1440)).toBe(true);
      expect(shouldOpenOpsPanelByDefault(1024)).toBe(true);
      expect(shouldOpenOpsPanelByDefault(1023)).toBe(false);
      expect(shouldOpenOpsPanelByDefault(390)).toBe(false);
    });

    it('formats supply gap and online driver badges accurately', () => {
      expect(formatOnlineDriversBadge(0, true)).toEqual({
        text: 'Supply gap · 0 drivers',
        tone: 'gap',
      });
      expect(formatOnlineDriversBadge(1, false)).toEqual({
        text: '1 driver online',
        tone: 'covered',
      });
      expect(formatOnlineDriversBadge(3, false)).toEqual({
        text: '3 drivers online',
        tone: 'covered',
      });
      expect(formatOnlineDriversBadge(0, false)).toEqual({
        text: '0 drivers online',
        tone: 'neutral',
      });
      expect(formatOnlineDriversBadge(null, true)).toEqual({
        text: 'Supply unknown',
        tone: 'neutral',
      });
    });
  });
});
