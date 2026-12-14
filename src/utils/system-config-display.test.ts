import { describe, expect, it } from 'vitest';
import {
  CHAINED_RIDE_MIN_PROGRESS_DEFAULT,
  CHAINED_RIDE_MIN_PROGRESS_MAX,
  CHAINED_RIDE_MIN_PROGRESS_MIN,
  DISPATCH_CHAINED_RIDE_ENABLED_KEY,
  DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
  MAPS_STOP_DOT_UX_STYLE_KEY,
  STOP_DOT_UX_STYLE_DEFAULT,
  STOP_DOT_UX_STYLE_OPTIONS,
  formatConfigDisplayValue,
  formatConfigName,
  getConfigDisplayDescription,
  getConfigDisplayLabel,
  normalizeStopDotUxStyle,
  validateChainedRideEnabled,
  validateChainedRideMinProgressPercent,
  validateStopDotUxStyle,
} from './system-config-display';

describe('system-config-display', () => {
  describe('formatConfigName and getConfigDisplayLabel', () => {
    it('returns curated display labels for StopDotUxStyle and chained dispatch keys', () => {
      expect(formatConfigName(MAPS_STOP_DOT_UX_STYLE_KEY)).toBe(
        'Stop-Dot & Marker UX Style',
      );
      expect(formatConfigName(DISPATCH_CHAINED_RIDE_ENABLED_KEY)).toBe(
        'Chained Ride Dispatch Enabled',
      );
      expect(
        formatConfigName(DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY),
      ).toBe('Chained Ride Min Progress (%)');

      expect(
        getConfigDisplayLabel(MAPS_STOP_DOT_UX_STYLE_KEY, 'Raw Server Label'),
      ).toBe('Stop-Dot & Marker UX Style');
    });

    it('preserves standard formatting for other configuration keys', () => {
      expect(formatConfigName('DriverPresence:OnlinePresenceType')).toBe(
        'Online Presence Type',
      );
      expect(
        getConfigDisplayLabel('Dispatch:MaxRedispatches', 'MaxRedispatches'),
      ).toBe('Max Redispatches');
    });

    it('provides fallback descriptions when server descriptions are blank', () => {
      expect(getConfigDisplayDescription(MAPS_STOP_DOT_UX_STYLE_KEY, '')).toContain(
        'PulsingDot',
      );
      expect(
        getConfigDisplayDescription(DISPATCH_CHAINED_RIDE_ENABLED_KEY, null),
      ).toContain('in-progress');
      expect(
        getConfigDisplayDescription(
          DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
          undefined,
        ),
      ).toContain('30–95%');
      expect(
        getConfigDisplayDescription(
          MAPS_STOP_DOT_UX_STYLE_KEY,
          'Custom server description',
        ),
      ).toBe('Custom server description');
    });
  });

  describe('Maps:StopDotUxStyle options and validation', () => {
    it('exposes PulsingDot as the default option alongside PinBall', () => {
      expect(STOP_DOT_UX_STYLE_DEFAULT).toBe('PulsingDot');
      expect(STOP_DOT_UX_STYLE_OPTIONS.map((option) => option.value)).toEqual([
        'PulsingDot',
        'PinBall',
      ]);
      expect(
        STOP_DOT_UX_STYLE_OPTIONS.find((option) => option.isDefault)?.value,
      ).toBe('PulsingDot');
    });

    it('normalizes known values case-insensitively and falls back to PulsingDot', () => {
      expect(normalizeStopDotUxStyle('PinBall')).toBe('PinBall');
      expect(normalizeStopDotUxStyle('pinball')).toBe('PinBall');
      expect(normalizeStopDotUxStyle('  pulsingdot ')).toBe('PulsingDot');
      expect(normalizeStopDotUxStyle('')).toBe('PulsingDot');
      expect(normalizeStopDotUxStyle('UnknownStyle')).toBe('PulsingDot');
      expect(normalizeStopDotUxStyle(undefined)).toBe('PulsingDot');
    });

    it('validates allowed StopDotUxStyle values strictly', () => {
      expect(validateStopDotUxStyle('PulsingDot')).toBeNull();
      expect(validateStopDotUxStyle('PinBall')).toBeNull();
      expect(validateStopDotUxStyle('  PinBall  ')).toBeNull();
      expect(validateStopDotUxStyle('')).toBe(
        'Choose PulsingDot or PinBall for Maps:StopDotUxStyle.',
      );
      expect(validateStopDotUxStyle('pinball')).toBe(
        'Choose PulsingDot or PinBall for Maps:StopDotUxStyle.',
      );
      expect(validateStopDotUxStyle('CustomFreeText')).toBe(
        'Choose PulsingDot or PinBall for Maps:StopDotUxStyle.',
      );
    });

    it('formats StopDotUxStyle display values cleanly', () => {
      expect(
        formatConfigDisplayValue(MAPS_STOP_DOT_UX_STYLE_KEY, 'PulsingDot'),
      ).toBe('PulsingDot (Default)');
      expect(
        formatConfigDisplayValue(MAPS_STOP_DOT_UX_STYLE_KEY, 'PinBall'),
      ).toBe('PinBall');
    });
  });

  describe('Dispatch chained ride validation and formatting', () => {
    it('validates Dispatch:ChainedRideEnabled boolean strings', () => {
      expect(validateChainedRideEnabled('true')).toBeNull();
      expect(validateChainedRideEnabled('false')).toBeNull();
      expect(validateChainedRideEnabled(' true ')).toBeNull();
      expect(validateChainedRideEnabled('yes')).toBe(
        'Use true or false for Dispatch:ChainedRideEnabled.',
      );
      expect(validateChainedRideEnabled('')).toBe(
        'Use true or false for Dispatch:ChainedRideEnabled.',
      );
    });

    it('enforces 30-95 whole-percent bounds on Dispatch:ChainedRideMinProgressPercent', () => {
      expect(CHAINED_RIDE_MIN_PROGRESS_DEFAULT).toBe(50);
      expect(CHAINED_RIDE_MIN_PROGRESS_MIN).toBe(30);
      expect(CHAINED_RIDE_MIN_PROGRESS_MAX).toBe(95);

      expect(validateChainedRideMinProgressPercent('30')).toBeNull();
      expect(validateChainedRideMinProgressPercent('50')).toBeNull();
      expect(validateChainedRideMinProgressPercent('95')).toBeNull();
      expect(validateChainedRideMinProgressPercent(' 75 ')).toBeNull();

      const expectedError = 'Enter a whole percentage from 30 to 95.';
      expect(validateChainedRideMinProgressPercent('29')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('96')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('0')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('50.5')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('-50')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('1e2')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('abc')).toBe(expectedError);
      expect(validateChainedRideMinProgressPercent('')).toBe(expectedError);
    });

    it('formats ChainedRideMinProgressPercent with a percent suffix', () => {
      expect(
        formatConfigDisplayValue(
          DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
          '50',
        ),
      ).toBe('50%');
      expect(
        formatConfigDisplayValue(
          DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
          '75',
        ),
      ).toBe('75%');
      expect(
        formatConfigDisplayValue('Dispatch:MaxRedispatches', '2'),
      ).toBe('2');
    });
  });
});
