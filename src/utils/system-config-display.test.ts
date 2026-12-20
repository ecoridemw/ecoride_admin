import { describe, expect, it } from 'vitest';
import {
  CHAINED_RIDE_MIN_PROGRESS_DEFAULT,
  CHAINED_RIDE_MIN_PROGRESS_MAX,
  CHAINED_RIDE_MIN_PROGRESS_MIN,
  DISPATCH_CHAINED_RIDE_ENABLED_KEY,
  DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
  MAPS_STOP_DOT_UX_STYLE_KEY,
  DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_DEFAULT,
  DRIVER_PROMOTIONS_SETTINGS,
  validateDriverPromotionsConfig,
  STOP_DOT_UX_STYLE_DEFAULT,
  STOP_DOT_UX_STYLE_OPTIONS,
  configCategory,
  configOptionLabel,
  formatConfigDisplayValue,
  formatConfigName,
  getConfigDisplayDescription,
  getConfigDisplayLabel,
  getDriverPromotionsConfigEdit,
  isCatalogueConfig,
  isDriverPromotionCampaignConfig,
  isStagedConfigCreate,
  normalizeStopDotUxStyle,
  validateChainedRideEnabled,
  validateChainedRideMinProgressPercent,
  validateStopDotUxStyle,
} from './system-config-display';

describe('system-config-display', () => {
  it('qualifies campaign fields once, including legacy catalogue rows', () => {
    for (const [prefix, category] of [['ShortRidesChampion', 'Short Rides Champion'], ['MostRidesCampaign', 'Most Rides']]) {
      const key = prefix + ':Enabled';
      expect(configCategory(key, 'Other')).toBe('Other');
      expect(getConfigDisplayLabel(key, 'Enabled')).toBe(category + ' · Enabled');
      expect(getConfigDisplayLabel(prefix + ':PauseSettlement')).toBe(category + ' · Pause Settlement');
      const label = category + ' · Daily Prize (MWK)';
      expect(configOptionLabel({ key: prefix + ':DailyPrizeMwk', category, label })).toBe(label);
    }
    expect(configCategory(DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY)).toBe('Driver Promotions');
  });

  it('recognises campaign metadata and legacy namespaces without loading campaign definitions', () => {
    expect(isDriverPromotionCampaignConfig('DistanceCampaign:Enabled', true)).toBe(true);
    expect(isDriverPromotionCampaignConfig('MostRidesCampaign:Enabled')).toBe(true);
    expect(isDriverPromotionCampaignConfig(' shortrideschampion:Enabled', false)).toBe(true);
    expect(isDriverPromotionCampaignConfig('Dispatch:Example', false)).toBe(false);
    expect(isDriverPromotionCampaignConfig(DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY)).toBe(false);
  });

  it('uses the six feature-wide Driver Promotions defaults and validates bool settings', () => {
    expect(DRIVER_PROMOTIONS_SETTINGS.map(({ key, defaultValue }) => [key, defaultValue])).toEqual([
      ['DriverPromotions:Enabled', 'true'],
      ['DriverPromotions:PauseSettlement', 'false'],
      ['DriverPromotions:WinnerNotificationsEnabled', 'true'],
      ['DriverPromotions:ShowPreviousWinners', 'true'],
      [DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY, 'true'],
      [DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY, 'all'],
    ]);
    for (const { key } of DRIVER_PROMOTIONS_SETTINGS.filter(({ dataType }) => dataType === 'bool')) {
      expect(validateDriverPromotionsConfig(key, 'false')).toBeNull();
      expect(validateDriverPromotionsConfig(key, 'yes')).toBe('Choose true or false.');
    }
  });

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
      expect(
        getConfigDisplayDescription(MAPS_STOP_DOT_UX_STYLE_KEY, ''),
      ).toContain('PulsingDot');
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
      expect(formatConfigDisplayValue('Dispatch:MaxRedispatches', '2')).toBe(
        '2',
      );
    });
  });
});

describe('Driver Promotions settings', () => {
  it('shows exact labels and presents all five audience choices', () => {
    expect(
      getConfigDisplayLabel(DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY),
    ).toBe('Show Subscribe to Driver Promotions');
    expect(getConfigDisplayLabel(DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY)).toBe(
      'Notification to Drivers of Campaign Winners',
    );
    expect(DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS).toEqual([
      { value: 'all', label: 'All drivers' },
      { value: 'winner', label: 'Winner only' },
      { value: 'top5', label: 'Top 5' },
      { value: 'top10', label: 'Top 10' },
      { value: 'top20', label: 'Top 20' },
    ]);
    expect(DRIVER_PROMOTIONS_WINNER_AUDIENCE_DEFAULT).toBe('all');
    expect(
      formatConfigDisplayValue(DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY, 'all'),
    ).toBe('All drivers');
    expect(
      formatConfigDisplayValue(DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY, 'top10'),
    ).toBe('Top 10');
  });

  it('validates staged values and preserves an unrecognized saved value for diagnosis', () => {
    for (const { value } of DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS) {
      expect(
        validateDriverPromotionsConfig(
          DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
          value,
        ),
      ).toBeNull();
    }
    expect(
      validateDriverPromotionsConfig(
        DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
        'top15',
      ),
    ).toBeTruthy();
    expect(
      formatConfigDisplayValue(DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY, 'top15'),
    ).toBe('top15');
    expect(
      validateDriverPromotionsConfig(
        DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
        'true',
      ),
    ).toBeNull();
    expect(
      validateDriverPromotionsConfig(
        DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
        'false',
      ),
    ).toBeNull();
    expect(
      validateDriverPromotionsConfig(
        DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
        'yes',
      ),
    ).toBeTruthy();
  });
});

describe('Driver Promotions settings revisions', () => {
  const catalogue = {
    id: 'catalogue:DriverPromotions:ShowSubscriptionPreference',
    updatedAt: '',
  };
  const pending = {
    id: 'pending:DriverPromotions:ShowSubscriptionPreference',
    updatedAt: 'staged',
  };
  const stored = { id: 'persisted', updatedAt: 'reviewed' };

  it('distinguishes catalogue defaults and staged creates from persisted rows', () => {
    expect(isCatalogueConfig(catalogue)).toBe(true);
    expect(isCatalogueConfig(stored)).toBe(false);
    expect(isStagedConfigCreate(pending)).toBe(true);
    expect(isStagedConfigCreate(catalogue)).toBe(false);
    expect(getDriverPromotionsConfigEdit(catalogue, undefined)).toEqual({
      operation: 'create',
    });
    expect(getDriverPromotionsConfigEdit(pending, undefined)).toEqual({
      operation: 'create',
    });
  });

  it('requires a fresh review if an absent or persisted row changed', () => {
    expect(getDriverPromotionsConfigEdit(catalogue, stored)).toBeNull();
    expect(getDriverPromotionsConfigEdit(pending, stored)).toBeNull();
    expect(
      getDriverPromotionsConfigEdit(stored, { ...stored, updatedAt: 'new' }),
    ).toBeNull();
    expect(getDriverPromotionsConfigEdit(stored, undefined)).toBeNull();
    expect(getDriverPromotionsConfigEdit(stored, { ...stored })).toEqual({
      operation: 'update',
      expectedUpdatedAt: 'reviewed',
    });
  });
});
