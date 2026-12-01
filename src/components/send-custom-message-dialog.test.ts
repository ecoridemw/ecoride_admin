import { afterEach, describe, expect, it, vi } from 'vitest';
import api, {
  normalizeAdminMessageCampaignPreview,
  previewAdminMessageCampaign,
  type AdminMessageWidget,
} from '../api';
import {
  buildCampaignBatches,
  buildCampaignPreviewBatches,
  buildPushDestinationOptions,
  DEFAULT_RATE_APP_EXCLUSIONS,
  fetchCampaignExclusionPreview,
  formatCampaignPushOpens,
  formatCampaignQueuedMessage,
  formatConfirmQueueSummary,
  formatExclusionReason,
  isExclusionPreviewPending,
  mergeCampaignPreviews,
  resolveBatchQueuedRecipientCount,
  resolveEffectiveAction,
  shouldFetchExclusionPreview,
} from '../utils/admin-message-compose';
import { adminQueryKeys } from '../utils/admin-query';
import {
  emptyRecipientRule,
  parseMessageDraft,
  serializeMessageDraft,
  type MessageDraftState,
} from '../utils/message-draft';

afterEach(() => vi.restoreAllMocks());

const emptyWidget: AdminMessageWidget = {
  schemaVersion: 1,
  primaryAction: { kind: 'dismiss', label: 'Got it' },
  blocks: [{ type: 'text', style: 'heading', text: 'Hello' }],
};

describe('Rate app push destination (#345)', () => {
  it('offers Rate app for both rider and driver audiences with or without widget enabled', () => {
    for (const audience of ['rider', 'driver'] as const) {
      for (const widgetEnabled of [true, false]) {
        const options = buildPushDestinationOptions(audience, widgetEnabled);
        expect(options).toContainEqual({
          value: 'rate_app',
          label: 'Rate app',
        });
      }
    }
  });

  it('keeps rate_app active regardless of widget feature flags', () => {
    expect(resolveEffectiveAction('rate_app', false)).toBe('rate_app');
    expect(resolveEffectiveAction('rate_app', true)).toBe('rate_app');
  });

  it('defaults both exclusion toggles to on', () => {
    expect(DEFAULT_RATE_APP_EXCLUSIONS).toEqual({
      excludePositive: true,
      excludeFrictionCooldown: true,
    });
  });

  it('maps rate_app action and exclusion toggles for riders and drivers into campaign batches', () => {
    const batches = buildCampaignBatches({
      title: 'Enjoying EcoRide?',
      body: 'Leave a quick review in the store.',
      channels: ['push'],
      recipients: [
        { userId: 'r-1', audience: 'rider' },
        { userId: 'd-1', audience: 'driver' },
      ],
      acknowledgeInactiveRecipients: false,
      actions: { rider: 'rate_app', driver: 'rate_app' },
      routes: { rider: '/wallet', driver: '/dashboard' },
      externalUrls: {
        rider: 'https://ecoride.mw/ignored',
        driver: 'https://ecoride.mw/ignored',
      },
      widgets: { rider: emptyWidget, driver: emptyWidget },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: false,
      },
      createId: () => 'req-1',
    });

    expect(batches).toEqual([
      {
        clientRequestId: 'req-1',
        title: 'Enjoying EcoRide?',
        body: 'Leave a quick review in the store.',
        channels: ['push'],
        recipients: [
          { userId: 'r-1', audience: 'rider' },
          { userId: 'd-1', audience: 'driver' },
        ],
        acknowledgeInactiveRecipients: false,
        riderContextRoute: undefined,
        riderExternalUrl: undefined,
        riderActionType: 'rate_app',
        riderWidget: undefined,
        driverContextRoute: undefined,
        driverExternalUrl: undefined,
        driverActionType: 'rate_app',
        driverWidget: undefined,
        excludePositiveReviewUsers: true,
        excludeFrictionCooldownUsers: false,
      },
    ]);
  });

  it('omits rate-app exclusion flags for non-rate-app campaigns and non-push channels', () => {
    const routeBatch = buildCampaignBatches({
      title: 'Update',
      body: 'New feature',
      channels: ['push'],
      recipients: [{ userId: 'r-1', audience: 'rider' }],
      acknowledgeInactiveRecipients: false,
      actions: { rider: 'route', driver: 'route' },
      routes: { rider: '/wallet', driver: '' },
      externalUrls: { rider: '', driver: '' },
      widgets: { rider: emptyWidget, driver: emptyWidget },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
      createId: () => 'req-route',
    })[0];

    expect(routeBatch.excludePositiveReviewUsers).toBeUndefined();
    expect(routeBatch.excludeFrictionCooldownUsers).toBeUndefined();

    const smsOnlyBatch = buildCampaignBatches({
      title: 'Rate us',
      body: 'Thanks!',
      channels: ['sms'],
      recipients: [{ userId: 'd-1', audience: 'driver' }],
      acknowledgeInactiveRecipients: false,
      actions: { rider: 'rate_app', driver: 'rate_app' },
      routes: { rider: '', driver: '' },
      externalUrls: { rider: '', driver: '' },
      widgets: { rider: emptyWidget, driver: emptyWidget },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
      createId: () => 'req-sms',
    })[0];

    expect(smsOnlyBatch.driverActionType).toBeUndefined();
    expect(smsOnlyBatch.excludePositiveReviewUsers).toBeUndefined();
    expect(smsOnlyBatch.excludeFrictionCooldownUsers).toBeUndefined();
  });

  it('formats sent campaign push-opens summary for rate-app campaigns', () => {
    expect(
      formatCampaignPushOpens({
        riderActionType: 'rate_app',
        driverActionType: null,
      }),
    ).toBe('rider app store (rate app)');

    expect(
      formatCampaignPushOpens({
        riderActionType: null,
        driverActionType: 'rate_app',
      }),
    ).toBe('driver app store (rate app)');

    expect(
      formatCampaignPushOpens({
        riderActionType: 'rate_app',
        driverActionType: 'rate_app',
      }),
    ).toBe('rider app store (rate app) · driver app store (rate app)');
  });
});

describe('Rate app exclusion preview & API tolerance (#345)', () => {
  it('normalizes array reasons, dictionary reasons, flat counts, and PascalCase responses', () => {
    expect(
      normalizeAdminMessageCampaignPreview(
        {
          eligibleCount: 7,
          excludedCount: 3,
          reasons: [
            { reason: 'positive', count: 2 },
            { reason: 'friction_cooldown', count: 1 },
          ],
        },
        10,
      ),
    ).toEqual({
      eligibleCount: 7,
      excludedCount: 3,
      reasons: [
        { reason: 'positive', count: 2 },
        { reason: 'friction_cooldown', count: 1 },
      ],
    });

    expect(
      normalizeAdminMessageCampaignPreview(
        {
          ExcludedCount: 4,
          ExcludedByReason: {
            positive: 1,
            friction_cooldown: 2,
            recent_rate_app: 1,
            zero_entry: 0,
          },
        },
        10,
      ),
    ).toEqual({
      eligibleCount: 6,
      excludedCount: 4,
      reasons: [
        { reason: 'positive', count: 1 },
        { reason: 'friction_cooldown', count: 2 },
        { reason: 'recent_rate_app', count: 1 },
      ],
    });

    expect(
      normalizeAdminMessageCampaignPreview(
        {
          recipientCount: 5,
          excludedCount: 5,
          excludedPositiveCount: 3,
          excludedFrictionCount: 1,
          excludedRecentRateAppCount: 1,
        },
        10,
      ),
    ).toEqual({
      eligibleCount: 5,
      excludedCount: 5,
      reasons: [
        { reason: 'positive', count: 3 },
        { reason: 'friction_cooldown', count: 1 },
        { reason: 'recent_rate_app', count: 1 },
      ],
    });
  });

  it('returns null when the API omits exclusion counts or returns 404/405/501', async () => {
    expect(normalizeAdminMessageCampaignPreview(null)).toBeNull();
    expect(normalizeAdminMessageCampaignPreview({})).toBeNull();
    expect(
      normalizeAdminMessageCampaignPreview({ eligibleCount: 10 }),
    ).toBeNull();

    for (const status of [404, 405, 501]) {
      vi.spyOn(api, 'post').mockRejectedValueOnce({
        response: { status, data: {} },
      });
      const result = await previewAdminMessageCampaign({
        channels: ['push'],
        recipients: [{ userId: 'r-1', audience: 'rider' }],
        riderActionType: 'rate_app',
        excludePositiveReviewUsers: true,
        excludeFrictionCooldownUsers: true,
      });
      expect(result).toBeNull();
    }
  });

  it('batches preview requests at 500 recipients and aggregates counts and reasons', async () => {
    const recipients = Array.from({ length: 502 }, (_, index) => ({
      userId: `r-${index}`,
      audience: 'rider' as const,
    }));
    const batches = buildCampaignPreviewBatches({
      channels: ['push'],
      recipients,
      actions: { rider: 'rate_app', driver: 'route' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    });
    expect(batches).toHaveLength(2);
    expect(batches[0].recipients).toHaveLength(500);
    expect(batches[1].recipients).toHaveLength(2);
    expect(batches[0].riderActionType).toBe('rate_app');
    expect(batches[0].driverActionType).toBeUndefined();

    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          eligibleCount: 490,
          excludedCount: 10,
          reasons: [
            { reason: 'positive', count: 6 },
            { reason: 'friction_cooldown', count: 4 },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          eligibleCount: 1,
          excludedCount: 1,
          reasons: [{ reason: 'positive', count: 1 }],
        },
      });

    const combined = await fetchCampaignExclusionPreview({
      channels: ['push'],
      recipients,
      actions: { rider: 'rate_app', driver: 'route' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    });

    expect(post).toHaveBeenCalledTimes(2);
    expect(combined).toEqual({
      eligibleCount: 491,
      excludedCount: 11,
      reasons: [
        { reason: 'positive', count: 7 },
        { reason: 'friction_cooldown', count: 4 },
      ],
    });
  });

  it('returns null from mergeCampaignPreviews if any batch is unavailable', () => {
    expect(
      mergeCampaignPreviews([
        { eligibleCount: 5, excludedCount: 1, reasons: [] },
        null,
      ]),
    ).toBeNull();
    expect(mergeCampaignPreviews([])).toBeNull();
  });

  it('formats exclusion reason labels clearly', () => {
    expect(formatExclusionReason('positive')).toBe(
      'Already opened store review',
    );
    expect(formatExclusionReason('friction_cooldown')).toBe(
      'In friction cooldown',
    );
    expect(formatExclusionReason('recent_rate_app')).toBe(
      'Sent rate-app push in last 90 days',
    );
    expect(formatExclusionReason('rate_app_cooldown')).toBe(
      'Sent rate-app push in last 90 days',
    );
    expect(formatExclusionReason('custom_policy_block')).toBe(
      'Custom policy block',
    );
  });
});

describe('Rate app draft save and restore (#345)', () => {
  it('round-trips rate_app action for both audiences and exclusion toggle states', () => {
    const state: MessageDraftState = {
      audience: 'rider',
      channels: ['push'],
      routes: { driver: '', rider: '' },
      riderAction: { type: 'rate_app', externalUrl: '' },
      driverAction: { type: 'rate_app', externalUrl: '' },
      widget: {
        blocks: [],
        actionKind: 'dismiss',
        dismissLabel: 'Got it',
        routeLabel: 'Go there',
        route: '',
      },
      driverWidget: {
        blocks: [],
        actionKind: 'dismiss',
        dismissLabel: 'Got it',
        routeLabel: 'Go there',
        route: '',
      },
      rateAppExclusions: {
        excludePositive: false,
        excludeFrictionCooldown: true,
      },
      title: 'Rate EcoRide',
      body: 'Tell us how your recent rides went.',
      recipients: emptyRecipientRule(),
    };

    const serialized = serializeMessageDraft(state);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(serialized.payload.v).toBe(2);

    const restored = parseMessageDraft(JSON.parse(serialized.json));
    expect(restored).toEqual({ ok: true, state });
  });
});

describe('Rate app confirm preview gating, queued counts, and batch isolation', () => {
  it('blocks Send while the exclusion preview is pending or fetching before send starts', () => {
    expect(
      isExclusionPreviewPending({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: true,
        isFetching: true,
      }),
    ).toBe(true);
    expect(
      isExclusionPreviewPending({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: false,
        isFetching: true,
      }),
    ).toBe(true);
    expect(
      isExclusionPreviewPending({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: false,
        isFetching: false,
      }),
    ).toBe(false);
    expect(
      isExclusionPreviewPending({
        rateAppActive: false,
        hasStartedSending: false,
        isPending: true,
        isFetching: true,
      }),
    ).toBe(false);
    expect(
      isExclusionPreviewPending({
        rateAppActive: true,
        hasStartedSending: true,
        isPending: true,
        isFetching: true,
      }),
    ).toBe(false);
  });

  it('reports eligible vs selected counts on confirm and accumulates API-reported queued counts', () => {
    expect(
      formatConfirmQueueSummary({
        selectedCount: 100,
        rateAppActive: true,
        preview: {
          eligibleCount: 80,
          excludedCount: 20,
          reasons: [{ reason: 'positive', count: 20 }],
        },
      }),
    ).toBe(
      '80 eligible recipients (of 100 selected) will be queued in 1 batch of up to 500.',
    );

    expect(
      formatConfirmQueueSummary({
        selectedCount: 100,
        rateAppActive: true,
        preview: null,
      }),
    ).toBe('100 selected recipients in 1 batch of up to 500.');

    expect(
      formatConfirmQueueSummary({
        selectedCount: 100,
        rateAppActive: false,
        preview: null,
      }),
    ).toBe('100 recipients will be queued in 1 batch of up to 500.');

    const queuedAcrossBatches =
      resolveBatchQueuedRecipientCount({ recipientCount: 420 }, 500) +
      resolveBatchQueuedRecipientCount({ recipientCount: 0 }, 100) +
      resolveBatchQueuedRecipientCount({ recipientCount: 35 }, 50);
    expect(queuedAcrossBatches).toBe(455);
    expect(formatCampaignQueuedMessage(queuedAcrossBatches, 1)).toBe(
      'Message queued for 455 recipients across 1 channel.',
    );
  });

  it('keeps the exclusion preview out of messages.all invalidation and stops fetching once sending starts', () => {
    const previewKey = adminQueryKeys.messages.campaignPreview({ test: true });
    expect(previewKey[0]).not.toBe(adminQueryKeys.messages.all[0]);

    expect(
      shouldFetchExclusionPreview({
        confirming: true,
        rateAppActive: true,
        recipientCount: 100,
        hasStartedSending: false,
      }),
    ).toBe(true);
    expect(
      shouldFetchExclusionPreview({
        confirming: true,
        rateAppActive: true,
        recipientCount: 100,
        hasStartedSending: true,
      }),
    ).toBe(false);
  });
});
