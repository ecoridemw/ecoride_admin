import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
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

// These acceptance checks mount the real dialog in Chromium. The Axios adapter
// below is the only network boundary: no request reaches an API or a recipient.
describe('Bulk driver update channels', () => {
  it('disables SMS and excludes it from the campaign even if the draft contains it', async () => {
    await withRolloutDialog(false, 'bulk-driver-update', async (page) => {
      await waitForText(page, '1 selected');
      const channel = await page.evaluate(() => {
        const label = [...document.querySelectorAll('label')].find(
          (item) => item.textContent?.trim() === 'SMS',
        );
        const checkbox = label?.querySelector('input');
        return { disabled: checkbox?.disabled, checked: checkbox?.checked };
      });
      expect(channel).toEqual({ disabled: true, checked: false });
      await clickButton(page, 'Review Message');
      await clickButton(page, 'Send Message Now');
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).acceptanceRequests.some(
        (request) => request.url.endsWith('/campaigns'),
      ));
      const [send] = await capturedRequests(page, '/campaigns');
      expect(send.data).toMatchObject({ channels: ['push', 'email'] });
    });
  }, 120_000);
});

describe('Rate app rollout acceptance in the dialog (#353)', () => {
  it.each(['rider', 'driver'] as const)('blocks %s Rate app with the build gate off', async (audience) => {
    await withRolloutDialog(false, audience, async (page) => {
      await waitForText(page, '2 selected');
      expect(await buttonDisabled(page, 'Review Message')).toBe(true);
      expect(await page.evaluate(() => document.body.innerText)).toContain('This push destination is disabled');
      expect(await capturedRequests(page, '/rate-app/preview')).toHaveLength(0);
      expect(await capturedRequests(page, '/campaigns')).toHaveLength(0);
    });
  }, 120_000);

  it('shows mixed-audience preview, confirmation, and separate delivery counts', async () => {
    await withRolloutDialog(true, 'mixed', async (page) => {
      await waitForText(page, '3 selected');
      await clickButton(page, 'Review Message');
      await waitForText(page, '1 eligible for rate-app push');
      const text = await page.evaluate(() => document.body.innerText);
      expect(text).toContain('1 excluded (of 2 rate-app push selected)');
      expect(text).toContain('2 eligible for push');
      expect(text).toContain('2 push + 6 SMS/email');
      expect(text).toContain('1 selected recipient in non-rate-app push audiences');
      expect(text).toContain('Already opened store review');
      const previews = await capturedRequests(page, '/rate-app/preview');
      expect(previews).toHaveLength(1);
      expect(previews[0].data.recipients).toEqual([
        { userId: 'r-1', audience: 'rider' },
        { userId: 'r-2', audience: 'rider' },
      ]);
      expect(await buttonDisabled(page, 'Send Message Now')).toBe(false);
      await clickButton(page, 'Send Message Now');
      await waitForText(page, 'Message queued for 0 recipients across 3 channels.');
      const sends = await capturedRequests(page, '/campaigns');
      expect(sends).toHaveLength(1);
      expect(sends[0].data).toMatchObject({
        channels: ['push', 'sms', 'email'],
        riderActionType: 'rate_app',
      });
      expect(sends[0].data.driverActionType).toBeUndefined();
      expect(sends[0].data.recipients).toHaveLength(3);
    });
  }, 120_000);

  it('blocks confirmation if preview evidence is unavailable', async () => {
    await withRolloutDialog(true, 'unavailable', async (page) => {
      await waitForText(page, '2 selected');
      await clickButton(page, 'Review Message');
      await waitForText(page, 'Rate-app exclusion counts are unavailable');
      expect(await buttonDisabled(page, 'Send Message Now')).toBe(true);
      expect(await capturedRequests(page, '/campaigns')).toHaveLength(0);
    });
  }, 120_000);

  it('retries only the failed batch with the reviewed plan and counts frozen', async () => {
    await withRolloutDialog(true, 'retry', async (page) => {
      await waitForText(page, '501 selected');
      await clickButton(page, 'Review Message');
      await waitForText(page, '500 eligible for rate-app push');
      await clickButton(page, 'Send Message Now');
      await waitForText(page, 'Retry Remaining Batches');
      await waitForText(page, '1 of 2 batches queued');
      const beforeRetry = await capturedRequests(page, '/campaigns');
      expect(beforeRetry).toHaveLength(2);
      expect(beforeRetry.map((request) => request.data.recipients.length)).toEqual([500, 1]);
      const previewsBefore = await capturedRequests(page, '/rate-app/preview');
      await clickButton(page, 'Retry Remaining Batches');
      await waitForText(page, 'Message queued for 421 recipients across 3 channels.');
      const sends = await capturedRequests(page, '/campaigns');
      expect(sends).toHaveLength(3);
      expect(sends[2].data).toEqual(sends[1].data);
      expect(sends[2].data.clientRequestId).not.toBe(sends[0].data.clientRequestId);
      expect(await capturedRequests(page, '/rate-app/preview')).toEqual(previewsBefore);
    });
  }, 120_000);
});

type RolloutPage = import('puppeteer').Page;
type CapturedRequest = {
  url: string;
  method?: string;
  authorization?: string;
  data: {
    recipients: Array<{ userId: string; audience: 'rider' | 'driver' }>;
    clientRequestId: string;
    driverActionType?: string;
    attemptId?: string;
    configChanges: Array<{ key: string; value: string; dataType: string }>;
  };
};
type AcceptanceWindow = Window & {
  replaceLegacyReservation: () => Promise<void>;
  failNextLegacyRecovery: () => void;
  currentSettingsReservation: () => Promise<{ revision: number; attemptId?: string; legacy?: true }>;
  seedKeyedConfirmation: (attemptId: string) => Promise<void>;
  tryMixedLegacyConfirmation: (key: string) => Promise<boolean>;
  startFixtureRefresh: () => void;
  releaseFixtureRefresh: () => void;
  fixtureRefreshResult: Promise<string>;
  loseConfirmationResponse: () => void;
  acceptanceRequests: CapturedRequest[];
  releaseConfirmation: () => void;
  releasePricingRefresh: () => void;
  releaseOverlappingPricingRefresh: () => void;
  releaseToolbarSettings: () => void;
  toolbarSettingsReturned: boolean;
  isToolbarPricingPaused: () => boolean;
  cachedPairValue: () => string | undefined;
  releaseHeldResponse: () => void;
  isHeldResponseAborted: () => boolean;
  confirmationSettled: boolean;
  endConfigPage: () => void;
  remountConfigPage: () => void;
  changeFixtureSession: (action: 'sign-in' | 'otp' | 'rotate' | 'legacy-logout' | 'legacy-sign-in') => Promise<void>;
  fixtureSession: () => { id: string | null; token: string | null };
  tokenRemovals: number;
  releaseNextLoginConfigs: () => void;
  releaseNextLoginPricing: () => void;
  expireFixtureAccessToken: () => void;
  replaceLegacyRefreshCredential: () => void;
  replaceSessionAtDispatch: () => void;
  summaryInvalidated: () => boolean;
};

async function waitForText(page: RolloutPage, text: string) {
  await page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
}

async function stageEmptyAcceptancePairs(page: RolloutPage) {
  await page.waitForSelector('[title="Qa:DummyUserPairs"]');
  await clickRowActionsTrigger(page, 'Qa:DummyUserPairs');
  await clickMenuItem(page, 'Edit');
  await clearFieldWithKeyboard(page, 'textarea[aria-label="Acceptance rider and driver user pairs"]');
  await clickButton(page, 'Stage');
  await waitForText(page, 'Pending Changes: 1');
}

async function buttonDisabled(page: RolloutPage, text: string) {
  return page.evaluate((value) => {
    const button = [...document.querySelectorAll('button')].find((item) => {
      if (item.textContent?.trim() !== value) return false;
      const rect = item.getBoundingClientRect();
      const style = window.getComputedStyle(item);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    });
    if (!button) throw new Error(`Missing visible button: ${value}`);
    return button.disabled;
  }, text);
}

async function clickElementHandle(page: RolloutPage, element: import('puppeteer').ElementHandle<Element>) {
  await element.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await page.evaluate(
    (el) =>
      new Promise<void>((resolve, reject) => {
        let lastRect: DOMRect | null = null;
        let stableFrames = 0;
        let attempts = 0;
        const step = () => {
          attempts += 1;
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          const visible = rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
          const same =
            lastRect &&
            Math.abs(rect.left - lastRect.left) < 0.5 &&
            Math.abs(rect.top - lastRect.top) < 0.5 &&
            Math.abs(rect.width - lastRect.width) < 0.5 &&
            Math.abs(rect.height - lastRect.height) < 0.5;
          if (visible && same) {
            stableFrames += 1;
          } else {
            stableFrames = 0;
          }
          lastRect = rect;
          if (stableFrames >= 2) {
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            if (hit && (el === hit || el.contains(hit))) {
              resolve();
              return;
            }
          }
          if (attempts >= 120) {
            reject(new Error('Element was not stationary and hit-testable in viewport'));
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    element,
  );
  await element.click();
}

async function clickVisibleButton(page: RolloutPage, text: string, matchMode: 'exact' | 'includes') {
  const handle = await page.waitForFunction(
    (value, mode): HTMLButtonElement | null => {
      return [...document.querySelectorAll('button')].find((item) => {
        const label = item.textContent?.trim() ?? '';
        const matched = mode === 'exact' ? label === value : label.includes(value);
        if (!matched || item.disabled || item.getAttribute('aria-disabled') === 'true') return false;
        const rect = item.getBoundingClientRect();
        const style = window.getComputedStyle(item);
        return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none';
      }) ?? null;
    },
    {},
    text,
    matchMode,
  );
  const element = handle.asElement() as import('puppeteer').ElementHandle<HTMLButtonElement> | null;
  if (!element) throw new Error(`Missing clickable button: ${text}`);
  await clickElementHandle(page, element);
}

async function clickButton(page: RolloutPage, text: string) {
  await clickVisibleButton(page, text, 'exact');
}

async function clickButtonContaining(page: RolloutPage, text: string) {
  await clickVisibleButton(page, text, 'includes');
}

async function openPromotionActions(page: RolloutPage, title: string) {
  const trigger = `tr button[aria-label="Actions for ${title}"]`;
  await page.waitForSelector(trigger, { visible: true });
  await page.click(trigger);
}

/** A setting without a saved value stays in the list, with a dash as its value. */
const showsSavedPair = (isSaved: boolean) => {
  const value = document.querySelector('[title="Qa:DummyUserPairs"]')?.closest('tr')?.cells[1]?.textContent?.trim();
  return Boolean(value && value !== '—') === isSaved;
};

/** The list is built again when the catalogue arrives, so a button from before that is replaced by a new one. */
async function clickRowActionsTrigger(page: RolloutPage, configKey: string) {
  const element = await findRowActionsTrigger(page, configKey);
  try {
    await clickElementHandle(page, element);
  } catch (error) {
    if (await element.evaluate((button) => button.isConnected)) throw error;
    await clickElementHandle(page, await findRowActionsTrigger(page, configKey));
  }
}

async function findRowActionsTrigger(page: RolloutPage, configKey: string) {
  const handle = await page.waitForFunction(
    (key): HTMLButtonElement | null => {
      const row = document.querySelector(`[title="${key}"]`)?.closest('tr');
      const button = row?.querySelector<HTMLButtonElement>('button[aria-label="More actions"]');
      if (!button || button.disabled) return null;
      const rect = button.getBoundingClientRect();
      const style = window.getComputedStyle(button);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' ? button : null;
    },
    {},
    configKey,
  );
  const element = handle.asElement() as import('puppeteer').ElementHandle<HTMLButtonElement> | null;
  if (!element) throw new Error(`Missing row actions trigger for ${configKey}`);
  return element;
}

async function getVisibleMenuItems(page: RolloutPage): Promise<string[]> {
  await page.waitForFunction(() => {
    const menu = document.querySelector<HTMLElement>('[role="menu"]');
    if (!menu) return false;
    const style = window.getComputedStyle(menu);
    const rect = menu.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
  });
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')]
      .filter((item) => {
        const rect = item.getBoundingClientRect();
        const style = window.getComputedStyle(item);
        return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
      })
      .map((item) => item.textContent?.trim() ?? ''),
  );
}

async function clickMenuItem(page: RolloutPage, label: string) {
  const handle = await page.waitForFunction(
    (target): HTMLButtonElement | null => {
      return [...document.querySelectorAll<HTMLButtonElement>('[role="menu"] [role="menuitem"]')].find((item) => {
        if (item.textContent?.trim() !== target || item.disabled) return false;
        const rect = item.getBoundingClientRect();
        const style = window.getComputedStyle(item);
        return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
      }) ?? null;
    },
    {},
    label,
  );
  const element = handle.asElement() as import('puppeteer').ElementHandle<HTMLButtonElement> | null;
  if (!element) throw new Error(`Missing menu item: ${label}`);
  await clickElementHandle(page, element);
}

async function clearFieldWithKeyboard(page: RolloutPage, selector: string) {
  const field = await page.waitForSelector(selector);
  if (!field) throw new Error(`Missing field: ${selector}`);
  await clickElementHandle(page, field);
  await page.keyboard.press('KeyA', { commands: ['selectAll'] });
  await page.keyboard.press('Backspace');
  const remaining = await page.$eval(selector, (el) => (el as HTMLTextAreaElement | HTMLInputElement).value);
  if (remaining !== '') {
    throw new Error(`Expected field ${selector} to be cleared by keyboard, got ${JSON.stringify(remaining)}`);
  }
}

async function capturedRequests(page: RolloutPage, suffix: string): Promise<CapturedRequest[]> {
  return page.evaluate((value) => (window as unknown as AcceptanceWindow).acceptanceRequests.filter((request: CapturedRequest) => request.url.endsWith(value)), suffix);
}

type SharedAcceptanceServer = {
  server: import('vite').ViteDevServer;
  port: number;
};

let sharedBrowserPromise: Promise<import('puppeteer').Browser> | null = null;
const sharedServers = new Map<string, Promise<SharedAcceptanceServer>>();

async function getSharedBrowser() {
  if (!sharedBrowserPromise) {
    sharedBrowserPromise = (async () => {
      const { default: puppeteer } = await import('puppeteer');
      return puppeteer.launch({ headless: true });
    })();
  }
  return sharedBrowserPromise;
}

async function getSharedServer(enabled: boolean, settingsEnabled: boolean): Promise<SharedAcceptanceServer> {
  const key = `${enabled}:${settingsEnabled}`;
  const existing = sharedServers.get(key);
  if (existing) return existing;
  const created = (async () => {
    const [{ createServer }, { default: react }] = await Promise.all([
      import('vite'),
      import('@vitejs/plugin-react'),
    ]);
    const repoRoot = decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, '');
    const server = await createServer({
      configFile: false,
      root: repoRoot,
      cacheDir: repoRoot + '/.cache/acceptance-' + enabled + '-' + settingsEnabled,
      plugins: [react(), {
        name: 'acceptance-dialog-fixture',
        resolveId(id) { return id === 'virtual:acceptance-dialog' ? '\0acceptance-dialog' : undefined; },
        load(id) { return id === '\0acceptance-dialog' ? rolloutFixture : undefined; },
        configureServer(vite) {
          vite.middlewares.use('/acceptance', async (_request, response) => {
            response.setHeader('Content-Type', 'text/html');
            response.end(await vite.transformIndexHtml('/acceptance', '<html><head></head><body><div id="root"></div><script type="module" src="/@id/virtual:acceptance-dialog"></script></body></html>'));
          });
        },
      }],
      define: {
        'import.meta.env.VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED': JSON.stringify(String(enabled)),
        'import.meta.env.VITE_ADMIN_SETTINGS_CONFIRMATION_ENABLED': JSON.stringify(String(settingsEnabled)),
      },
      resolve: { alias: { '@': `${repoRoot}/src` } },
      server: { host: '127.0.0.1', port: 0 },
      optimizeDeps: { entries: ['src/components/send-custom-message-dialog.tsx', 'src/pages/settings/system-configs-page.tsx', 'src/pages/services/driver-promotions-page.tsx'] },
      logLevel: 'error',
    });
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('Vite did not expose a local port');
    return { server, port: address.port };
  })();
  sharedServers.set(key, created);
  return created;
}

afterAll(async () => {
  const browser = sharedBrowserPromise ? await sharedBrowserPromise.catch(() => null) : null;
  sharedBrowserPromise = null;
  await browser?.close();
  const servers = await Promise.all([...sharedServers.values()].map((entry) => entry.catch(() => null)));
  sharedServers.clear();
  await Promise.all(servers.map((entry) => entry?.server.close()));
}, 60_000);

async function withRolloutDialog(
  enabled: boolean,
  scenario:
    | 'rider'
    | 'driver'
    | 'mixed'
    | 'unavailable'
    | 'retry'
    | 'bulk-driver-update'
    | 'config'
    | 'config-admin'
    | 'config-admin-existing'
    | 'config-update'
    | 'config-delay'
    | 'config-toolbar-first'
    | 'config-logout'
    | 'config-remount'
    | 'config-remount-post'
    | 'config-session-read'
    | 'config-session-post'
    | 'config-session-post-no-lock'
    | 'config-promotions'
    | 'config-admin-promotions'
    | 'config-empty-promotions'
    | 'config-review-promotions'
    | 'config-hold-promotions'
    | 'config-audit-promotions'
    | 'config-legacy-audit-promotions'
    | 'config-draft-promotions'
    | 'config-inactive-promotions'
    | 'config-third-promotions'
    | 'config-dispatch-switch'
    | 'config-legacy'
    | 'config-preflight-failure'
    | 'config-conflict'
    | 'config-unsafe-conflict'
    | 'config-legacy-api'
    | 'config-legacy-interrupted'
    | 'config-legacy-stale-dispatch'
    | 'config-capability-lost'
    | 'config-lost-response-no-lock'
    | 'config-confirm-forbidden'
    | 'config-refresh-success'
    | 'config-refresh-failure',
  check: (page: RolloutPage) => Promise<void>,
  settingsEnabled = true,
) {
  const [browser, { port }] = await Promise.all([getSharedBrowser(), getSharedServer(enabled, settingsEnabled)]);
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', (error) => console.error('Acceptance fixture error:', error));
    page.on('console', (message) => { if (message.type() === 'error') console.error('Acceptance browser:', message.text()); });
    page.setDefaultTimeout(10_000);
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.hostname === '127.0.0.1' && url.port === String(port)) void request.continue();
      else void request.abort();
    });
    await page.goto(`http://127.0.0.1:${port}/acceptance?scenario=${scenario}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await check(page);
  } finally {
    await context.close();
  }
}

function fixtureAccessToken(credential = '') {
  return 'fixture.' + btoa(JSON.stringify({ jti: credential + 'access' })) + '.signature';
}

async function openSettingsPeer(page: RolloutPage, scenario: string) {
  const peer = await page.browserContext().newPage();
  const url = new URL('/acceptance?scenario=' + scenario, page.url());
  await peer.setRequestInterception(true);
  peer.on('request', (request) => {
    if (new URL(request.url()).origin === url.origin) void request.continue();
    else void request.abort();
  });
  await peer.goto(url.href, { waitUntil: 'domcontentloaded' });
  return peer;
}

async function readLegacyCredentials(page: RolloutPage) {
  return page.evaluate(() => ({
    token: localStorage.getItem('ecoride_admin_token'),
    refresh: localStorage.getItem('ecoride_admin_refresh_token'),
    user: JSON.parse(localStorage.getItem('ecoride_admin_user') ?? 'null'),
    expiry: localStorage.getItem('ecoride_admin_expires_at'),
  }));
}

const rolloutFixture = `
${fixtureAccessToken.toString()}

import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import '/src/index.css';
import api, {
  confirmSystemChanges, getStoredAdminLoginSessionId, getStoredAdminToken, persistAdminSession, refreshAdminSession,
} from '/src/api.ts';
import { SendCustomMessageDialog } from '/src/components/send-custom-message-dialog.tsx';
import { adminQueryKeys, shouldRetryAdminQuery } from '/src/utils/admin-query.ts';
import { claimSettingsConfirmation, finishSettingsConfirmation, readSettingsConfirmation } from '/src/utils/admin-browser-storage.ts';
import { AdminDialogProvider } from '/src/context/admin-dialog-context.tsx';
import { storagePrefix } from '/src/config/portal-scope.ts';

const scenario = new URLSearchParams(location.search).get('scenario');
const riderCount = scenario === 'retry' ? 500 : scenario === 'mixed' ? 2 : 1;
const riders = Array.from({ length: riderCount }, (_, i) => 'r-' + (i + 1));
const drivers = ['d-1'];
const requestLog = window.acceptanceRequests = [];
const configScenario = scenario.startsWith('config');
const recoveryPeer = scenario === 'config-recovery-peer-no-lock';
const legacyPeer = scenario.startsWith('config-legacy-peer');
const legacyFixture = legacyPeer || scenario === 'config-legacy-interrupted' || scenario === 'config-legacy-stale-dispatch';
const toolbarFirst = scenario === 'config-toolbar-first';
const leavingPage = scenario === 'config-logout' || scenario.startsWith('config-remount');
const sessionScenario = scenario.startsWith('config-session-');
const preflightFailure = scenario === 'config-preflight-failure';
const holdPost = scenario === 'config-remount-post' || scenario.startsWith('config-session-post');
if (scenario.endsWith('-no-lock')) Object.defineProperty(navigator, 'locks', { value: undefined });
const observeConfirmation = toolbarFirst || leavingPage || sessionScenario;
let capabilityReads = 0;
const adminUser = {
  id: recoveryPeer ? 'fixture-replacement-admin' : 'fixture-admin',
  role: 'admin',
  adminRole: recoveryPeer || scenario.startsWith('config-admin') ? 'admin' : 'super_admin',
};
const originalRevision = '2026-01-01T00:00:00Z';
const originalPair = { id: 'qa-pairs', key: 'Qa:DummyUserPairs', value: '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222', description: 'One pair per line.', dataType: 'string', isActive: true, createdAt: originalRevision, updatedAt: originalRevision };
const ordinarySetting = { ...originalPair, id: 'general-example', key: 'General:Example', value: 'before save' };
const subscriptionKey = 'DriverPromotions:ShowSubscriptionPreference';
const audienceKey = 'DriverPromotions:WinnerNotificationAudience';
const thirdKey = 'DistanceCampaign:StandaloneVeryLongConfigurationKeyForTestingResponsiveWrapping';
const promotionsScenario = scenario.endsWith('-promotions');
const holdCampaign = scenario === 'config-hold-promotions';
const legacyCampaignAudit = scenario === 'config-legacy-audit-promotions';
const campaignAudit = scenario === 'config-audit-promotions' || legacyCampaignAudit;
const campaignDraft = scenario === 'config-draft-promotions';
const dedicatedPromotions = scenario === 'config-review-promotions' || holdCampaign || campaignAudit || campaignDraft;
const sharedPromotionSettings = [
  ['DriverPromotions:Enabled', 'true', 'Driver Promotions Enabled'],
  ['DriverPromotions:PauseSettlement', 'false', 'Pause Award Settlement'],
  ['DriverPromotions:WinnerNotificationsEnabled', 'true', 'Winner Notifications Enabled'],
  ['DriverPromotions:ShowPreviousWinners', 'true', 'Show Previous Winners'],
  [audienceKey, 'all', 'Notification to Drivers of Campaign Winners'],
  [subscriptionKey, 'true', 'Show Subscribe to Driver Promotions'],
].map(([key, defaultValue, label]) => ({
  key, defaultValue, label, description: label, dataType: key === audienceKey ? 'string' : 'bool',
  category: 'Driver Promotions', layer: 'db',
}));
const campaignDefinition = {
  kind: 'mostRides', displayName: 'Most Rides', keyPrefix: 'MostRidesCampaign:',
  fields: [
    { name: 'enabled', key: 'MostRidesCampaign:Enabled', dataType: 'bool' },
    { name: 'pauseSettlement', key: 'MostRidesCampaign:PauseSettlement', dataType: 'bool' },
    { name: 'rewardAmount', key: 'MostRidesCampaign:DailyPrizeMwk', dataType: 'decimal' },
    { name: 'startsOn', key: 'MostRidesCampaign:StartDate', dataType: 'string' },
  ],
  setupStatus: 'invalid', managementAvailable: true, managementUnavailableReason: null,
  admissionStatus: 'disabled', settlementStatus: 'held', currentRevisionId: null,
  currentCampaignId: null, currentCampaignTitle: null, hasPastRevisions: false, actions: ['manage', 'stop', 'hold'],
};
const safetyChanges = [
  { operation: 'update', key: holdCampaign ? 'MostRidesCampaign:PauseSettlement' : 'MostRidesCampaign:Enabled',
    value: holdCampaign ? 'true' : 'false', dataType: 'bool', isActive: true, expectedUpdatedAt: originalRevision },
];
const listedCampaign = {
  campaignId: 'fixture-most-rides', kind: 'mostRides', title: 'Archived Most Rides',
  status: campaignAudit ? 'ended' : 'active', editable: !campaignAudit, enabled: !campaignAudit,
  revisionId: '2a5276d1-de6b-4900-b61c-06a3806d752f', pauseSettlement: false,
  description: 'Campaign fixture with the complete editable rules.', icon: 'route',
  startsOn: '2026-01-01', endsOn: '2026-01-05', cutoffLocalTime: '18:00', paymentLocalTime: '20:00',
  exclusiveDistanceLimitMeters: null, minimumCompletedRides: 5, rewardAmount: 1000, budgetAmount: 15000,
  postedAwards: 0, creditedAmount: 0, periodPostedAwards: 0, periodCreditedAmount: 0,
};
let confirmedPromotionChanges = [];
const nextLoginPair = { ...originalPair, value: '77777777-7777-7777-7777-777777777777:88888888-8888-8888-8888-888888888888', updatedAt: '2026-01-05T00:00:00Z' };
const authResponse = (credential) => ({
  user: adminUser,
  accessToken: fixtureAccessToken(credential),
  refreshToken: 'fixture-' + credential + 'refresh',
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
});
const savedConfigs = new Map([[originalPair.key, originalPair]]);
let confirmationsApplied = 0;
let previousConfigs = [];
let settingsReadsAfterSecondSave = 0;
let pricingReadsAfterSecondSave = 0;
let settingsReadsAfterSave = 0;
let pricingReadsAfterSave = 0;
let campaignAttempts = 0;
const holdResponse = (config) => new Promise((resolve) => {
  window.releaseHeldResponse = resolve;
  window.isHeldResponseAborted = () => config.signal?.aborted === true;
});
api.defaults.adapter = async (config) => {
  const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  requestLog.push({ url: config.url, data, authorization: config.headers.get('Authorization') });
  let result;
  let status = 200;
  if (config.url.endsWith('/confirm-changes/capability')) {
    capabilityReads++;
    if (scenario === 'config-legacy-api' || (scenario === 'config-capability-lost' && capabilityReads > 1)) {
      const missing = { data: {}, status: 404, statusText: 'Not Found', headers: {}, config };
      throw new axios.AxiosError('Capability unavailable', 'ERR_BAD_REQUEST', config, null, missing);
    }
    result = { attemptResolution: true };
  } else if (recoveryPeer && config.url === '/admin/system-configurations/confirm-changes/resolve') {
    if (config.method !== 'post' || typeof data?.attemptId !== 'string' || Object.keys(data).length !== 1) {
      throw new Error('Resolution requires POST with an attemptId JSON field');
    }
    requestLog[requestLog.length - 1].method = config.method;
    const { attemptId } = data;
    const serverState = localStorage.getItem('fixture-attempt-state') || 'pending';
    if (serverState === 'forbidden') {
      const denied = { data: {}, status: 403, statusText: 'Forbidden', headers: {}, config };
      throw new axios.AxiosError('Resolution denied', 'ERR_BAD_REQUEST', config, null, denied);
    }
    status = serverState === 'pending' ? 202 : 200;
    result = { attemptId, status: serverState };
  } else if ((recoveryPeer || scenario === 'config-lost-response-no-lock' || scenario === 'config-confirm-forbidden') && config.url.endsWith('/system-configurations')) {
    const row = recoveryPeer ? ordinarySetting : originalPair;
    result = localStorage.getItem('fixture-attempt-state') === 'committed'
      ? [{ ...row, value: 'after save', updatedAt: '2026-01-06T00:00:00Z' }]
      : [row];
  } else if (legacyFixture && config.url.endsWith('/system-configurations')) {
    result = localStorage.getItem('legacy-fixture-server') === 'reconciled'
      ? [{ ...ordinarySetting, value: 'reconciled setting', updatedAt: '2026-01-06T00:00:00Z' }]
      : [ordinarySetting];
  } else if (legacyFixture && config.url.endsWith('/pricing-rules')) {
    const reconciled = localStorage.getItem('legacy-fixture-server') === 'reconciled';
    if (reconciled && localStorage.getItem('legacy-fixture-fail-refresh') === 'true') {
      throw new axios.AxiosError('Fixture pricing unavailable', 'ERR_NETWORK', config);
    }
    result = [{ id: 'fast-pricing', rideType: 'ecoride_fast', baseFare: reconciled ? 1700 : 1500, perKmRate: 18, perMinuteRate: 15, minimumFare: 1500, surgeMultiplier: 1, luxuryMarkupPercent: 0, isActive: true, effectiveFrom: null, effectiveUntil: null, createdAt: originalRevision, updatedAt: reconciled ? '2026-01-06T00:00:00Z' : originalRevision }];
  } else if (scenario === 'config-legacy-api' && config.url.endsWith('/system-configurations')) {
    result = [ordinarySetting, originalPair, { ...originalPair, key: 'Qa:DummyUsersEnabled', value: 'false' }];
  } else if ((leavingPage || sessionScenario || scenario === 'config-peer') && config.url.endsWith('/admin/me')) {
    result = adminUser;
  } else if (scenario === 'config-peer' && config.url.endsWith('/auth/login')) {
    result = data.email === 'otp@example.test'
      ? { user: adminUser, requiresTwoFactorVerification: true, loginChallenge: { challengeToken: 'fixture-challenge' } }
      : authResponse('next-login-');
  } else if (scenario === 'config-peer' && config.url.endsWith('/auth/admin/verify-login-otp')) {
    result = authResponse('next-login-');
  } else if (dedicatedPromotions && config.url === '/admin/driver-promotions/definitions') {
    if (legacyCampaignAudit) {
      const missing = { data: {}, status: 404, statusText: 'Not Found', headers: {}, config };
      throw new axios.AxiosError('Fixture missing definitions', 'ERR_BAD_REQUEST', config, null, missing);
    }
    const actions = confirmedPromotionChanges.length ? ['manage', holdCampaign ? 'stop' : 'hold'] : campaignDefinition.actions;
    result = { sharedPreferences: [], definitions: [{ ...campaignDefinition,
      ...(campaignDraft ? { setupStatus: 'configured', currentRevisionId: listedCampaign.revisionId,
        currentCampaignId: listedCampaign.campaignId, currentCampaignTitle: listedCampaign.title } : {}),
      actions,
    }] };
  } else if (dedicatedPromotions && config.url === '/admin/driver-promotions') {
    result = campaignAudit || campaignDraft ? [listedCampaign] : [];
  } else if (dedicatedPromotions && config.url === '/admin/driver-promotions/safety-preview') {
    result = { validationError: null, revisionId: null, configChanges: safetyChanges };
  } else if (campaignDraft && config.url === '/admin/driver-promotions/preview') {
    result = { validationError: null, revisionId: listedCampaign.revisionId, configChanges: [
      { operation: 'update', key: 'MostRidesCampaign:Title', value: data.draft.title, dataType: 'string',
        isActive: true, expectedUpdatedAt: originalRevision },
    ] };
  } else if (campaignAudit && config.url.endsWith('/changelog')) {
    const key = decodeURIComponent(config.url.split('/').at(-2));
    if (key === 'MostRidesCampaign:PauseSettlement') {
      const missing = { data: {}, status: 404, statusText: 'Not Found', headers: {}, config };
      throw new axios.AxiosError('Fixture setting not created', 'ERR_BAD_REQUEST', config, null, missing);
    }
    const record = {
      'MostRidesCampaign:DailyPrizeMwk': { auditId: 'audit-prize', oldValue: '900', newValue: '1000', createdAt: '2026-01-03T00:00:00Z' },
      'MostRidesCampaign:StartDate': { auditId: 'audit-start', oldValue: '2026-01-01', newValue: '2026-01-02', createdAt: '2026-01-02T00:00:00Z' },
    }[key];
    result = record ? [{ ...record, entityId: key, entityType: 'system_configuration', action: 'updated', actorName: 'Audit Admin' }] : [];
  } else if (promotionsScenario && config.url.endsWith('/system-configurations')) {
    result = [
      { ...ordinarySetting, updatedAt: originalRevision },
      ...sharedPromotionSettings.slice(-2).map(({ key, label, defaultValue, dataType, category }, index) => ({
        ...ordinarySetting, key, id: key, label, value: defaultValue, dataType, category,
        isActive: key !== audienceKey || scenario !== 'config-inactive-promotions',
        updatedAt: '2026-01-0' + (index + 4) + 'T00:00:00Z',
      })),
      ...(scenario !== 'config-empty-promotions' ? [
        { ...ordinarySetting, key: 'MostRidesCampaign:Enabled', id: 'most-rides', value: 'true', dataType: 'bool' },
        { ...ordinarySetting, key: 'ShortRidesChampion:Enabled', id: 'short-rides', value: 'false', dataType: 'bool' },
      ] : []),
      ...(scenario === 'config-third-promotions' ? [
        { ...ordinarySetting, key: thirdKey, id: 'distance', campaignManaged: true },
      ] : []),
    ];
    for (const { operation, expectedUpdatedAt, ...change } of confirmedPromotionChanges) {
      const existing = result.find(({ key }) => key === change.key);
      result = result.filter(({ key }) => key !== change.key);
      result.push({ ...ordinarySetting, ...existing, ...change, id: existing?.id ?? change.key, updatedAt: '2026-01-10T00:00:00Z' });
    }
  } else if (configScenario && config.url.endsWith('/system-configurations/catalogue')) {
    result = [
      { key: 'Qa:DummyUserPairs', label: 'Acceptance pairs', description: 'One pair per line.', dataType: 'string', defaultValue: '', layer: 'db', category: 'Acceptance' },
      { key: 'Qa:DummyUsersEnabled', label: 'Acceptance enabled', description: 'Enable test users.', dataType: 'bool', defaultValue: 'false', layer: 'db', category: 'Acceptance' },
      { key: 'General:Example', label: 'Example', description: 'Ordinary setting.', dataType: 'string', defaultValue: 'example', layer: 'db', category: 'General' },
      { key: 'DriverAutomaticTripTransitions:AllowedDriverIds', label: 'Pilot driver IDs', description: 'Pilot drivers.', dataType: 'string', defaultValue: '', layer: 'db', category: 'Automatic Trips' },
      ...(promotionsScenario ? [
        ...sharedPromotionSettings,
        { key: 'DistanceCampaign:OtherKey', label: 'Distance campaign option', campaignManaged: true, description: 'Campaign option.', dataType: 'bool', defaultValue: 'false', layer: 'db', category: 'Distance' },
        ...(legacyCampaignAudit ? campaignDefinition.fields.map(({ key, dataType }, index) => ({
          key, dataType, label: ['Enabled', 'Pause Settlement', 'Daily Prize MWK', 'Start Date'][index],
          description: key, defaultValue: '', layer: 'db', category: 'Most Rides',
        })) : [
          { key: 'MostRidesCampaign:BudgetMwk', label: 'Campaign budget', description: 'Campaign budget.', dataType: 'decimal', defaultValue: '0', layer: 'db', category: 'Most Rides' },
        ]),
        ...(['Maps:StopDotUxStyle', 'Dispatch:ChainedRideEnabled', 'Dispatch:ChainedRideMinProgressPercent'].map((key) => ({
          key, label: key, description: key, dataType: 'string', defaultValue: '', layer: 'db', category: key.split(':')[0],
        }))),
      ] : [
        // One setting is always left to add, so "Add Configuration" is off only while a save is open.
        { key: 'General:NeverSaved', label: 'Never saved', description: 'Setting without a value.', dataType: 'string', defaultValue: '', layer: 'db', category: 'General' },
      ]),
    ];
  } else if ((sessionScenario || scenario === 'config-dispatch-switch') && config.headers.get('Authorization') === ('Bearer ' + fixtureAccessToken('next-login-')) && config.url.endsWith('/system-configurations')) {
    await new Promise((resolve) => { window.releaseNextLoginConfigs = resolve; });
    result = [nextLoginPair];
  } else if (sessionScenario && config.headers.get('Authorization') === ('Bearer ' + fixtureAccessToken('next-login-')) && config.url.endsWith('/pricing-rules')) {
    await new Promise((resolve) => { window.releaseNextLoginPricing = resolve; });
    result = [];
  } else if (scenario === 'config-delay' && config.url.endsWith('/pricing-rules')) {
    if (confirmationsApplied === 1 && !window.releasePricingRefresh) {
      await new Promise((resolve) => {
        window.releasePricingRefresh = () => {
          window.dispatchEvent(new Event('offline'));
          resolve();
        };
      });
      throw new axios.AxiosError('Synthetic pricing refresh failure', 'ERR_NETWORK', config);
    }
    if (confirmationsApplied === 2) {
      pricingReadsAfterSecondSave++;
      if (pricingReadsAfterSecondSave === 1) {
        await new Promise((resolve) => { window.releaseOverlappingPricingRefresh = resolve; });
      } else if (pricingReadsAfterSecondSave === 2) {
        window.dispatchEvent(new Event('offline'));
        throw new axios.AxiosError('Synthetic toolbar refresh failure', 'ERR_NETWORK', config);
      }
    }
    result = [{ id: 'fast-pricing', rideType: 'ecoride_fast', baseFare: 1500, perKmRate: 750, perMinuteRate: 150, minimumFare: 3500, surgeMultiplier: 1, luxuryMarkupPercent: 65, isActive: true, effectiveFrom: originalRevision, effectiveUntil: null, createdAt: originalRevision, updatedAt: originalRevision }];
  } else if (scenario === 'config-delay' && config.url.endsWith('/system-configurations')) {
    if (confirmationsApplied === 2 && ++settingsReadsAfterSecondSave === 2) {
      const staleRows = previousConfigs;
      await new Promise((resolve) => { window.releaseToolbarSettings = resolve; });
      result = staleRows;
      window.toolbarSettingsReturned = true;
    } else {
      result = [...savedConfigs.values()];
    }
  } else if (observeConfirmation && config.url.endsWith('/pricing-rules')) {
    if (confirmationsApplied) {
      pricingReadsAfterSave++;
      if (pricingReadsAfterSave === 1 && !holdPost && scenario !== 'config-logout') {
        await holdResponse(config);
      } else if (pricingReadsAfterSave === 2 && scenario === 'config-remount') {
        throw new axios.AxiosError('Synthetic remount refresh failure', 'ERR_NETWORK', config);
      }
    }
    result = [];
  } else if (observeConfirmation && config.url.endsWith('/system-configurations')) {
    if (confirmationsApplied) settingsReadsAfterSave++;
    if (toolbarFirst && settingsReadsAfterSave === 2) {
      savedConfigs.set(originalPair.key, { ...originalPair, value: '55555555-5555-5555-5555-555555555555:66666666-6666-6666-6666-666666666666', updatedAt: '2026-01-03T00:00:00Z' });
      result = [...savedConfigs.values()];
    } else {
      result = [...savedConfigs.values()];
    }
  } else if ((preflightFailure || scenario === 'config-update' || scenario === 'config-dispatch-switch' || scenario === 'config-legacy' || scenario === 'config-admin-existing') && config.url.endsWith('/system-configurations')) {
    result = [
      originalPair,
      ...(scenario === 'config-admin-existing'
        ? [
            { id: 'qa-enabled', key: 'Qa:DummyUsersEnabled', value: 'false', description: 'Enable test users.', dataType: 'bool', isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
            { id: 'general-example', key: 'General:Example', value: 'example', description: 'Ordinary setting.', dataType: 'string', isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
          ]
        : []),
    ];
  } else if (scenario === 'config-conflict' && config.url.endsWith('/confirm-changes')) {
    const response = {
      data: {
        appliedConfigChanges: 0,
        appliedPricingRuleChanges: 0,
        auditEntriesWritten: 0,
        conflictCount: 1,
        conflicts: ['Acceptance account pairs must contain unique rider user UUID:driver user UUID pairs, one per line.'],
        appliedSummaries: [],
        emailNotificationRequested: false,
        emailNotificationSent: false,
        adminHubNotificationSent: false,
        emailRecipients: [],
      },
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config,
    };
    throw new axios.AxiosError('Request failed with status code 409', 'ERR_BAD_REQUEST', config, null, response);
  } else if (scenario === 'config-unsafe-conflict' && config.url.endsWith('/confirm-changes')) {
    const response = {
      data: {
        conflictCount: 1,
        conflicts: ['database password=secret'],
      },
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config,
    };
    throw new axios.AxiosError('Request failed with status code 409', 'ERR_BAD_REQUEST', config, null, response);
  } else if (configScenario && config.url.endsWith('/confirm-changes')) {
    if (scenario === 'config-legacy-interrupted') {
      await new Promise((resolve) => { window.loseConfirmationResponse = resolve; });
      throw new axios.AxiosError('Synthetic lost legacy response', 'ERR_NETWORK', config);
    }
    if (scenario === 'config-confirm-forbidden') {
      const denied = { data: {}, status: 403, statusText: 'Forbidden', headers: {}, config };
      throw new axios.AxiosError('Confirmation denied', 'ERR_BAD_REQUEST', config, null, denied);
    }
    if (scenario === 'config-lost-response-no-lock') {
      await new Promise((resolve) => { window.loseConfirmationResponse = resolve; });
      throw new axios.AxiosError('Synthetic lost response', 'ERR_NETWORK', config);
    }
    if (scenario === 'config-delay') {
      if (!window.releaseConfirmation) {
        await new Promise((resolve) => { window.releaseConfirmation = resolve; });
      }
    }
    if (scenario === 'config-logout') await holdResponse(config);
    if (scenario === 'config-delay' || observeConfirmation) {
      for (const change of data.configChanges) {
        const saved = savedConfigs.get(change.key);
        const valid = change.operation === 'create'
          ? !saved
          : saved && change.expectedUpdatedAt === saved.updatedAt;
        if (!valid) throw new Error('Unexpected operation or stale fixture revision for ' + change.key);
      }
      previousConfigs = [...savedConfigs.values()];
      confirmationsApplied++;
      const revision = new Date(Date.UTC(2026, 0, 1 + confirmationsApplied)).toISOString();
      for (const { operation, expectedUpdatedAt, ...change } of data.configChanges) {
        const saved = savedConfigs.get(change.key);
        if (operation === 'delete') savedConfigs.delete(change.key);
        else savedConfigs.set(change.key, { id: saved?.id ?? change.key, createdAt: saved?.createdAt ?? revision, ...change, updatedAt: revision });
      }
    }
    if (holdPost) await holdResponse(config);
    if (promotionsScenario) confirmedPromotionChanges = data.configChanges;
    result = { appliedSummaries: data.configChanges.map(() => 'Saved'), adminHubNotificationSent: true, emailNotificationRequested: false, emailNotificationSent: false, emailRecipients: [], conflictCount: 0 };
  } else if (configScenario) {
    result = [];
  } else if (config.url.endsWith('/recipients')) {
    const ids = config.params.ids ?? (config.params.audience === 'rider' ? riders : drivers);
    const all = config.params.audience === 'rider' ? riders : drivers;
    const selected = ids.filter((id) => all.includes(id));
    result = { items: selected.map((id) => ({ userId: id, entityId: id, audience: config.params.audience, fullName: id, isActive: true, hasPushDevice: true, hasSmsDestination: true, hasEmailDestination: true })), total: selected.length, page: 1, pageSize: selected.length };
  } else if (config.url.endsWith('/routes')) {
    result = { rider: [], driver: [], riderWidgetEnabled: true, driverWidgetEnabled: true };
  } else if (config.url.endsWith('/rate-app/preview')) {
    result = scenario === 'unavailable' ? {} : { eligibleCount: data.recipients.length - (data.recipients.some((recipient) => recipient.userId === 'r-1') ? 1 : 0), excludedCount: data.recipients.some((recipient) => recipient.userId === 'r-1') ? 1 : 0, excludedByReason: data.recipients.some((recipient) => recipient.userId === 'r-1') ? { positive: 1 } : {} };
  } else if (config.url.endsWith('/campaigns')) {
    campaignAttempts++;
    if (scenario === 'retry' && campaignAttempts === 2) throw new Error('Synthetic network failure');
    let recipientCount = data.recipients.length;
    if (scenario === 'mixed') recipientCount = 0;
    if (scenario === 'retry' && campaignAttempts === 1) recipientCount = 420;
    result = { status: 'queued', recipientCount };
  } else { throw new Error('Unexpected synthetic API request: ' + config.url); }
  return { data: result, status, statusText: 'OK', headers: {}, config };
};
const widget = { blocks: [], actionKind: 'dismiss', dismissLabel: 'Got it', routeLabel: 'Open', route: '' };
const draft = {
  audience: 'driver', channels: ['push', 'sms', 'email'], routes: { rider: '', driver: '' },
  riderAction: { type: scenario === 'driver' ? 'route' : 'rate_app', externalUrl: '' },
  driverAction: { type: ['mixed', 'rider', 'bulk-driver-update'].includes(scenario) ? 'route' : 'rate_app', externalUrl: '' },
  widget, driverWidget: widget, title: 'Rate EcoRide', body: 'Tell us what you think.',
  rateAppExclusions: { excludePositive: true, excludeFrictionCooldown: true },
  recipients: { mode: 'rules', scopes: [], extraIds: { rider: scenario === 'bulk-driver-update' ? [] : riders, driver: drivers } },
};
const client = new QueryClient({ defaultOptions: { queries: {
  retry: scenario === 'config-delay' || sessionScenario || preflightFailure ? shouldRetryAdminQuery : false,
  staleTime: 30_000,
  gcTime: 10 * 60_000,
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: true,
} } });
window.fixtureSession = () => ({ id: getStoredAdminLoginSessionId(), token: getStoredAdminToken() });
window.tokenRemovals = 0;
window.addEventListener('storage', (event) => {
  if (event.key === storagePrefix + '_token' && event.newValue === null) window.tokenRemovals++;
});
const credentialKey = storagePrefix + '_token';
window.expireFixtureAccessToken = () => {
  localStorage.setItem(storagePrefix + '_expires_at', new Date(0).toISOString());
};
window.replaceLegacyRefreshCredential = () => {
  localStorage.setItem(storagePrefix + '_refresh_token', 'fixture-next-login-refresh');
  localStorage.setItem(storagePrefix + '_expires_at', new Date(0).toISOString());
};
window.replaceSessionAtDispatch = () => {
  const peer = document.body.appendChild(document.createElement('iframe'));
  api.defaults.transformRequest = [...api.defaults.transformRequest, function (data, headers) {
    if (this.url.endsWith('/confirm-changes') && peer.isConnected) {
      if (headers.get('Authorization') !== ('Bearer ' + fixtureAccessToken())) {
        throw new Error('Expected the old login to pass the earlier Axios interceptor');
      }
      const credentials = authResponse('next-login-');
      const storage = peer.contentWindow.localStorage;
      storage.setItem(storagePrefix + '_refresh_token', credentials.refreshToken);
      storage.setItem(storagePrefix + '_expires_at', credentials.expiresAt);
      storage.setItem(storagePrefix + '_user', JSON.stringify(credentials.user));
      storage.setItem(credentialKey, credentials.accessToken);
      peer.remove();
    }
    return data;
  }];
};
let refreshAttempts = 0;
axios.defaults.adapter = async (config) => {
  requestLog.push({ url: config.url, authorization: config.headers.get('Authorization') });
  if (!config.url.endsWith('/auth/refresh')) throw new Error('Unexpected auth request: ' + config.url);
  if (scenario.startsWith('config-refresh-')) {
    await new Promise((resolve) => { window.releaseFixtureRefresh = resolve; });
    if (scenario === 'config-refresh-failure') {
      const denied = { data: {}, status: 401, statusText: 'Unauthorized', headers: {}, config };
      throw new axios.AxiosError('Refresh rejected', 'ERR_BAD_REQUEST', config, null, denied);
    }
  }
  if (preflightFailure && ++refreshAttempts === 1) {
    throw new axios.AxiosError('Synthetic private rotation failure', 'ERR_NETWORK', config);
  }
  const refreshToken = JSON.parse(config.data).refreshToken;
  const credential = refreshToken === 'fixture-next-login-refresh' ? 'next-login-' : 'rotated-';
  return { data: authResponse(credential), status: 200, statusText: 'OK', headers: {}, config };
};
if (scenario === 'config-peer') {
  const { AuthProvider, useAuth } = await import('/src/context/auth-context.tsx');
  function Peer() {
    const { isLoading, login, verifyLoginOtp } = useAuth();
    if (!isLoading) {
      window.changeFixtureSession = async (action) => {
        if (action === 'legacy-logout') {
          localStorage.removeItem(storagePrefix + '_token');
        } else if (action === 'legacy-sign-in') {
          const credentials = authResponse('legacy-');
          localStorage.setItem(credentialKey, credentials.accessToken);
          localStorage.setItem(storagePrefix + '_refresh_token', credentials.refreshToken);
          localStorage.setItem(storagePrefix + '_expires_at', credentials.expiresAt);
          localStorage.setItem(storagePrefix + '_user', JSON.stringify(credentials.user));
        } else if (action === 'rotate') {
          await refreshAdminSession('fixture-refresh');
        } else {
          const result = await login(action + '@example.test', 'fixture-password');
          if (action === 'otp') {
            if (result.status !== 'otp_required') throw new Error('Expected an OTP challenge');
            await verifyLoginOtp(result.challenge.challengeToken, '123456');
          } else if (result.status !== 'authenticated') {
            throw new Error('Expected an authenticated login');
          }
        }
      };
    }
    return null;
  }
  createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(Peer))));
} else if (configScenario) {
  const [{ default: SystemConfigsPage }, { AuthContext }] = await Promise.all([import('/src/pages/settings/system-configs-page.tsx'), import('/src/context/auth-context-state.ts')]);
  if (scenario === 'config-legacy') {
    const credentials = authResponse('');
    localStorage.setItem(credentialKey, credentials.accessToken);
    localStorage.setItem(storagePrefix + '_refresh_token', credentials.refreshToken);
    localStorage.setItem(storagePrefix + '_expires_at', credentials.expiresAt);
    localStorage.setItem(storagePrefix + '_user', JSON.stringify(credentials.user));
  } else if (!legacyPeer) {
    await persistAdminSession(authResponse(recoveryPeer ? 'next-login-' : ''));
  }
  if (legacyFixture) {
    window.currentSettingsReservation = readSettingsConfirmation;
    window.replaceLegacyReservation = async () => {
      const original = await readSettingsConfirmation();
      const next = await finishSettingsConfirmation(original, true);
      if (!next || !await claimSettingsConfirmation(next.revision, original.attemptId, true)) {
        throw new Error('Could not replace the legacy fixture reservation');
      }
    };
    window.failNextLegacyRecovery = () => {
      const request = navigator.locks.request.bind(navigator.locks);
      navigator.locks.request = (...args) => {
        navigator.locks.request = request;
        return Promise.reject(new Error('Fixture browser lock failure'));
      };
    };
  }
  if (scenario === 'config-legacy-stale-dispatch') {
    api.interceptors.request.use(async (config) => {
      if (config.url.endsWith('/confirm-changes')) await window.replaceLegacyReservation();
      return config;
    });
  }
  if (scenario === 'config-legacy-api') {
    window.seedKeyedConfirmation = async (attemptId) => {
      if (!await claimSettingsConfirmation(0, attemptId)) throw new Error('Could not seed a keyed attempt');
    };
    window.tryMixedLegacyConfirmation = async (key) => {
      try {
        await confirmSystemChanges({
          configChanges: [{ operation: 'update', key: ordinarySetting.key }, { operation: 'update', key }],
          pricingRuleChanges: [],
          sendEmailNotification: false,
        }, getStoredAdminLoginSessionId(), { revision: 0, attemptId: "mixed-fixture", legacy: true }, () => true);
        return true;
      } catch {
        return false;
      }
    };
  }
  if (scenario.startsWith('config-refresh-')) {
    window.startFixtureRefresh = () => {
      window.fixtureRefreshResult = refreshAdminSession('fixture-refresh').then(
        () => 'published', () => 'discarded',
      );
    };
  }
  const rowKey = (key) => [...key, JSON.stringify([adminUser.id, getStoredAdminLoginSessionId()])];
  window.cachedPairValue = () => client.getQueryData(rowKey(adminQueryKeys.configs.system))?.find((row) => row.key === (recoveryPeer ? ordinarySetting.key : originalPair.key))?.value;
  let page = React.createElement(SystemConfigsPage);
  if (dedicatedPromotions) {
    const [{ default: DriverPromotionsPage }, { MemoryRouter, Routes, Route }] = await Promise.all([
      import('/src/pages/services/driver-promotions-page.tsx'), import('react-router-dom'),
    ]);
    page = React.createElement(MemoryRouter, { initialEntries: ['/driver-promotions'] },
      React.createElement(Routes, null,
        React.createElement(Route, { path: '/driver-promotions', element: React.createElement(DriverPromotionsPage) })));
  } else if (scenario === 'config-delay' || toolbarFirst) {
    const [{ default: Layout }, { MemoryRouter, Route, Routes }, { PageRefreshProvider }, { LiveChatProvider }] = await Promise.all([
      import('/src/components/layout.tsx'),
      import('react-router-dom'),
      import('/src/context/page-refresh-context.tsx'),
      import('/src/context/live-chat-context.tsx'),
    ]);
    window.isToolbarPricingPaused = () => client.getQueryState(rowKey(adminQueryKeys.configs.pricing))?.fetchStatus === 'paused';
    page = React.createElement(MemoryRouter, null,
      React.createElement(PageRefreshProvider, null,
        React.createElement(LiveChatProvider, null,
          React.createElement(Routes, null,
            React.createElement(Route, { element: React.createElement(Layout) },
              React.createElement(Route, { index: true, element: page }))))));
  } else {
    const { MemoryRouter } = await import('react-router-dom');
    page = React.createElement(MemoryRouter, null, page);
  }
  if (sessionScenario) {
    client.setQueryData(adminQueryKeys.shell.summary, {});
    window.summaryInvalidated = () => client.getQueryState(adminQueryKeys.shell.summary)?.isInvalidated;
  }
  if (leavingPage || sessionScenario) {
    const { AuthProvider, useAuth } = await import('/src/context/auth-context.tsx');
    const configPage = page;
    client.getMutationCache().subscribe(({ type, mutation }) => {
      if (type === 'updated' && (mutation.state.status === 'success' || mutation.state.status === 'error')) {
        window.confirmationSettled = true;
      }
    });
    function ConfigPageHost() {
      const { logout } = useAuth();
      const [mounted, setMounted] = React.useState(true);
      window.endConfigPage = scenario === 'config-logout' ? logout : () => setMounted(false);
      window.remountConfigPage = () => setMounted(true);
      return mounted ? configPage : null;
    }
    page = React.createElement(AuthProvider, null, React.createElement(AdminDialogProvider, null, React.createElement(ConfigPageHost)));
  } else {
    const auth = { user: adminUser, isAuthenticated: true };
    page = React.createElement(AuthContext.Provider, { value: auth }, React.createElement(AdminDialogProvider, null, page));
  }
  createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider, { client }, page));
} else {
  createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider, { client }, React.createElement(SendCustomMessageDialog, { initialState: draft, allowSms: scenario !== 'bulk-driver-update', onClose: () => {}, onSuccess: (message) => { const output = document.createElement('p'); output.textContent = message; document.body.append(output); } })));
}
`;

describe('Acceptance pair configuration', () => {
  it.each([
    ['multiple pairs', '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222\n33333333-3333-3333-3333-333333333333:44444444-4444-4444-4444-444444444444'],
    ['compact UUIDs', '11111111111111111111111111111111:22222222222222222222222222222222'],
    ['an empty registry', ''],
  ])('stages %s without changing the value', async (_description, value) => {
    await withRolloutDialog(false, 'config', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await clickButtonContaining(page, 'Qa:DummyUserPairs');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      if (value) {
        await page.click(selector);
        await page.type(selector, value);
      }
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).acceptanceRequests.some((request: CapturedRequest) => request.url.endsWith('/confirm-changes')));
      const requests = await capturedRequests(page, '/confirm-changes');
      expect(requests[0].data.configChanges).toEqual([
        expect.objectContaining({ key: 'Qa:DummyUserPairs', value, dataType: 'string' }),
      ]);
    });
  }, 120_000);

  it('sorts System Configs by newest change and stages shared Driver Promotions controls', async () => {
    await withRolloutDialog(false, 'config-promotions', async (page) => {
      const subscription = '[role="switch"][aria-label="Show Subscribe to Driver Promotions"]';
      await page.waitForSelector(subscription + ':enabled');
      const firstKey = () => page.$eval('#table-system-configs-keys tbody tr td [title]', (el) => el.textContent);
      expect(await firstKey()).toBe('Show Subscribe to Driver Promotions');
      await page.click('#table-system-configs-keys th:nth-child(5) button');
      expect(await firstKey()).toBe('Example');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      expect(await page.$eval('[role="listbox"]', (menu) => menu.textContent)).not.toMatch(/Campaign budget|Distance campaign option|Pause Award Settlement/);
      await page.keyboard.press('Escape');
      await clickButton(page, 'Cancel');
      await page.click(subscription);
      await waitForText(page, 'Pending Changes: 1');
      await page.click(subscription);
      await waitForText(page, 'Pending Changes: 0');
      await page.click('[role="switch"][aria-label="Pause Award Settlement"]');

      const audience = 'button[aria-label="Notification to Drivers of Campaign Winners"]';
      await page.focus(audience);
      await page.keyboard.press('Enter');
      expect(await page.$$eval('[role="listbox"] [role="option"]', (items) => items.map((option) => option.textContent?.trim())))
        .toEqual(['All drivers', 'Winner only', 'Top 5', 'Top 10', 'Top 20']);
      await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option');
      await page.keyboard.press('End');
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Top 20');
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Top 10');
      await page.keyboard.press('Enter');
      await waitForText(page, 'Pending Changes: 2');
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Applied 2 staged changes');
      await waitForText(page, 'Pending Changes: 0');
      await page.waitForSelector(audience + ':enabled');
      expect(await page.$eval(audience, (button) => button.textContent?.trim())).toBe('Top 10');
      expect(await page.$('[role="switch"][aria-label="Pause Award Settlement"][aria-checked="true"]')).toBeTruthy();
      const [request] = await capturedRequests(page, '/confirm-changes');
      expect(request.data.configChanges).toEqual([
        expect.objectContaining({ operation: 'create', key: 'DriverPromotions:PauseSettlement', value: 'true' }),
        expect.objectContaining({ key: 'DriverPromotions:WinnerNotificationAudience', value: 'top10', expectedUpdatedAt: '2026-01-04T00:00:00Z' }),
      ]);
    });
  }, 120_000);

  it('keeps the Driver Promotions inactive audience off until we stage a choice', async () => {
    await withRolloutDialog(false, 'config-inactive-promotions', async (page) => {
      const audience = 'button[aria-label="Notification to Drivers of Campaign Winners"]';
      await page.waitForSelector(audience + ':enabled');
      expect(await page.$eval(audience, (button) => button.textContent?.trim())).toBe('Off');
      await page.click(audience);
      await clickButton(page, 'All drivers');
      await waitForText(page, 'Pending Changes: 1');
      await clickButton(page, 'Undo audience change');
      await waitForText(page, 'Pending Changes: 0');
      expect(await page.$eval(audience, (button) => button.textContent?.trim())).toBe('Off');
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
    });
  }, 120_000);

  it('keeps promotion controls read only for ordinary admins', async () => {
    await withRolloutDialog(false, 'config-admin-promotions', async (page) => {
      await page.waitForSelector('.promotion-grid button[role="switch"]:disabled');
      expect(await page.$$('.promotion-grid button[role="switch"]:disabled')).toHaveLength(5);
      expect(await page.$('button[aria-label="Notification to Drivers of Campaign Winners"]:disabled')).toBeTruthy();
      expect(await capturedRequests(page, '/driver-promotions/definitions')).toHaveLength(0);
    });
  }, 120_000);

  it.each(['config-empty-promotions', 'config-third-promotions'] as const)('only shows six Driver Promotions preferences in %s', async (scenario) => {
    await withRolloutDialog(false, scenario, async (page) => {
      await page.waitForSelector('.promotion-grid button[role="switch"]:enabled');
      expect(await page.$$('.promotion-grid')).toHaveLength(1);
      expect(await page.$$('.promotion-grid button[role="switch"]')).toHaveLength(5);
      expect(await page.$eval('[role="tab"]', (tab) => tab.textContent?.replace(/\s+/g, ''))).toBe('GeneralSettings18');
      expect(await page.$$eval('.promotion-preference code', (keys) => keys.map((key) => key.textContent))).toEqual([
        'DriverPromotions:Enabled', 'DriverPromotions:PauseSettlement', 'DriverPromotions:WinnerNotificationsEnabled',
        'DriverPromotions:ShowPreviousWinners', 'DriverPromotions:ShowSubscriptionPreference',
        'DriverPromotions:WinnerNotificationAudience',
      ]);
      expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/Most Rides|Short Rides Champion|DistanceCampaign/);
      expect(await page.$('a[href^="/driver-promotions"]')).toBeNull();
      expect(await capturedRequests(page, '/driver-promotions/definitions')).toHaveLength(0);
      await page.type('[aria-label="Search configurations by key, name or description"]', 'DistanceCampaign:');
      await page.waitForSelector('.promotion-grid', { hidden: true });
      expect(await page.$('[title^="DistanceCampaign:"]')).toBeNull();
    });
  }, 120_000);

  it('keeps the Driver Promotions review and audited confirmation independent of System Configs UI', async () => {
    await withRolloutDialog(false, 'config-review-promotions', async (page) => {
      await openPromotionActions(page, 'Most Rides');
      await clickMenuItem(page, 'Stop admission');
      await waitForText(page, 'Stop Campaign Admission');
      await clickButton(page, 'Review Change');
      await waitForText(page, 'Stop campaign admission.');
      const content = await page.evaluate(() => document.body.innerText);
      expect(content).not.toMatch(/System Configurations|Add Configuration|scheduled|Winner Notifications Enabled/);
      expect(await page.$('.promotion-grid')).toBeNull();
      const [preview] = await capturedRequests(page, '/driver-promotions/safety-preview');
      expect(preview.data).toEqual({ kind: 'mostRides', expectedRevisionId: null, action: 'stop' });
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Applied 1 staged change');
      const [request] = await capturedRequests(page, '/confirm-changes');
      expect(request.data).toMatchObject({
        driverCampaignKind: 'mostRides', expectedDriverCampaignRevisionId: null,
        configChanges: [{ operation: 'update', key: 'MostRidesCampaign:Enabled', value: 'false', dataType: 'bool', isActive: true, expectedUpdatedAt: '2026-01-01T00:00:00Z' }],
        pricingRuleChanges: [], sendEmailNotification: false,
      });
      await clickButton(page, 'Back to Driver Promotions');
      await openPromotionActions(page, 'Most Rides');
      expect(await page.$('.promotion-grid')).toBeNull();
      await page.waitForFunction(() => {
        const items = [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((item) => item.textContent?.trim());
        return items.includes('Hold settlement') && !items.includes('Stop admission');
      });
    });
  }, 120_000);

  it('confirms a Driver Promotions settlement hold without modifying admission', async () => {
    await withRolloutDialog(false, 'config-hold-promotions', async (page) => {
      await openPromotionActions(page, 'Most Rides');
      await clickMenuItem(page, 'Hold settlement');
      await waitForText(page, 'Hold Campaign Settlement');
      await clickButton(page, 'Review Change');
      await waitForText(page, 'Hold campaign settlement.');
      const [preview] = await capturedRequests(page, '/driver-promotions/safety-preview');
      expect(preview.data).toEqual({ kind: 'mostRides', expectedRevisionId: null, action: 'hold' });
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);

      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Applied 1 staged change');
      const [request] = await capturedRequests(page, '/confirm-changes');
      expect(request.data.configChanges).toEqual([
        { operation: 'update', key: 'MostRidesCampaign:PauseSettlement', value: 'true', dataType: 'bool', isActive: true, expectedUpdatedAt: '2026-01-01T00:00:00Z' },
      ]);
    });
  }, 120_000);

  it.each(['config-audit-promotions', 'config-legacy-audit-promotions'] as const)('shows prize and schedule audit entries from an archived Driver Promotions campaign in %s', async (scenario) => {
    await withRolloutDialog(false, scenario, async (page) => {
      await waitForText(page, 'Archived Most Rides');
      const rowActions = 'tr button[aria-label="Actions for Archived Most Rides"]';
      await page.waitForSelector(rowActions, { visible: true });
      await page.click(rowActions);
      await clickMenuItem(page, 'Show Audit Log');
      await waitForText(page, 'Configuration history for this campaign type across revisions.');
      await page.waitForSelector('[data-audit-id="audit-prize"]');
      await page.waitForSelector('[data-audit-id="audit-start"]');
      expect(await page.$$eval('[data-audit-id]', (items) => items.map((entry) => entry.textContent))).toEqual([
        expect.stringContaining('Daily Prize MWK 900 to 1000'), expect.stringContaining('Start Date 2026-01-01 to 2026-01-02'),
      ]);
      const reads = await capturedRequests(page, '/changelog');
      expect(reads).toHaveLength(4);
      expect(await capturedRequests(page, '/system-configurations/catalogue')).toHaveLength(scenario === 'config-legacy-audit-promotions' ? 1 : 0);
      await page.click('button[aria-label="Filter audit by setting"]');
      await clickButton(page, 'Start Date');
      await page.waitForSelector('[data-audit-id="audit-prize"]', { hidden: true });
      expect(await page.$('[data-audit-id="audit-start"]')).toBeTruthy();
    });
  }, 120_000);

  it('restores a Driver Promotions draft after cancelling review', async () => {
    await withRolloutDialog(false, 'config-draft-promotions', async (page) => {
      await openPromotionActions(page, 'Archived Most Rides');
      await clickMenuItem(page, 'Manage');
      await waitForText(page, 'Edit Driver Promotion');
      const title = 'input[id$="-title"]';
      await clearFieldWithKeyboard(page, title);
      await page.type(title, 'Locally staged title');
      await clickButton(page, 'Save Changes');
      await waitForText(page, 'Review Driver Promotion · Locally staged title');
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
      await clickButton(page, 'Cancel');
      await openPromotionActions(page, 'Archived Most Rides');
      await clickMenuItem(page, 'Manage');
      await waitForText(page, 'Local draft restored');
      expect(await page.$eval(title, (input) => (input as HTMLInputElement).value)).toBe('Locally staged title');
    });
  }, 120_000);

  it('reflows Driver Promotions and policy settings across viewport and theme changes', async () => {
    await withRolloutDialog(false, 'config-promotions', async (page) => {
      await page.setViewport({ width: 1640, height: 920 });
      await page.waitForSelector('.promotion-preference:nth-child(6)');
      const measure = () => page.evaluate(() => {
        const preferences = [...document.querySelectorAll('.promotion-preference')];
        const rows = preferences.map((el) => Math.round(el.getBoundingClientRect().top));
        const policies = ['.config-maps', '.config-dispatch'].map((selector) =>
          Math.round(document.querySelector(selector)!.getBoundingClientRect().top));
        return { rows, policies, overflow: document.documentElement.scrollWidth > window.innerWidth };
      });
      const wide = await measure();
      expect(new Set(wide.rows).size).toBe(1);
      expect(new Set(wide.policies).size).toBe(1);
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.setViewport({ width: 390, height: 850 });
      const narrow = await measure();
      expect(new Set(narrow.rows).size).toBe(6);
      expect(new Set(narrow.policies).size).toBe(2);
      expect(narrow.overflow).toBe(false);
      await page.setViewport({ width: 1640, height: 920 });
      await page.type('[aria-label="Search configurations by key, name or description"]', 'Maps:StopDotUxStyle');
      await page.waitForSelector('.config-policy-grid', { hidden: true });
      expect(await page.$('.config-maps')).toBeTruthy();
      expect(await page.$('.config-dispatch')).toBeNull();
    });
  }, 120_000);

  it('clears an existing registry through an update', async () => {
    await withRolloutDialog(false, 'config-update', async (page) => {
      await page.waitForSelector('[title="Qa:DummyUserPairs"]');
      await clickRowActionsTrigger(page, 'Qa:DummyUserPairs');
      expect(await getVisibleMenuItems(page)).toEqual(['Changelog', 'Edit', 'Stage Delete']);
      await clickMenuItem(page, 'Edit');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      await clearFieldWithKeyboard(page, selector);
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).acceptanceRequests.some((request: CapturedRequest) => request.url.endsWith('/confirm-changes')));
      const requests = await capturedRequests(page, '/confirm-changes');
      expect(requests[0].data.configChanges).toEqual([
        expect.objectContaining({ operation: 'update', key: 'Qa:DummyUserPairs', value: '' }),
      ]);
    });
  }, 120_000);

  it('rejects malformed pairs and duplicate members beside the field', async () => {
    await withRolloutDialog(false, 'config', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await clickButtonContaining(page, 'Qa:DummyUserPairs');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);

      for (const invalidValue of [
        'not-a-uuid:22222222-2222-2222-2222-222222222222',
        '00000000-0000-0000-0000-000000000000:22222222-2222-2222-2222-222222222222',
        '11111111-1111-1111-1111-111111111111:11111111-1111-1111-1111-111111111111',
        '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222\n33333333-3333-3333-3333-333333333333:11111111-1111-1111-1111-111111111111',
        '11111111111111111111111111111111:11111111-1111-1111-1111-111111111111',
        '11111111-1111-1111-1111-111111111111:22222222222222222222222222222222\n33333333-3333-3333-3333-333333333333:22222222-2222-2222-2222-222222222222',
      ]) {
        await clearFieldWithKeyboard(page, selector);
        await page.type(selector, invalidValue);
        await clickButton(page, 'Stage');

        const fieldFeedback = await page.evaluate((fieldSelector) => {
          const field = document.querySelector<HTMLTextAreaElement>(fieldSelector);
          const descriptions = field?.getAttribute('aria-describedby')?.split(' ') ?? [];
          const alert = descriptions.map((id) => document.getElementById(id)).find((item) => item?.getAttribute('role') === 'alert');
          const container = field?.closest('.mb-4');
          return {
            invalid: field?.getAttribute('aria-invalid'),
            alertInFieldContainer: Boolean(alert && container?.contains(alert)),
            alertRole: alert?.getAttribute('role'),
            alertText: alert?.textContent?.trim() ?? '',
          };
        }, selector);

        expect(fieldFeedback.invalid).toBe('true');
        expect(fieldFeedback.alertInFieldContainer).toBe(true);
        expect(fieldFeedback.alertRole).toBe('alert');
        expect(fieldFeedback.alertText.length).toBeGreaterThan(0);
        expect(await page.evaluate(() => document.body.innerText)).toContain('Pending Changes: 0');
      }

      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);

      await clearFieldWithKeyboard(page, selector);
      await page.type(selector, '\n\nnot-a-uuid:22222222-2222-2222-2222-222222222222');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Line 3: enter a valid rider user UUID:driver user UUID pair.');

      await clearFieldWithKeyboard(page, selector);
      await page.type(selector, '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222');
      const clearedFeedback = await page.$eval(selector, (field) => ({
        invalid: field.getAttribute('aria-invalid'),
        descriptions: field.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)?.textContent) ?? [],
      }));
      expect(clearedFeedback.invalid).toBe('false');
      expect(clearedFeedback.descriptions).toHaveLength(1);
      expect(clearedFeedback.descriptions[0]).toContain('Leave blank to clear the registry.');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
    });
  }, 120_000);

  it('retains the existing form notice for ordinary configuration validation', async () => {
    await withRolloutDialog(false, 'config', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await clickButtonContaining(page, 'DriverAutomaticTripTransitions:AllowedDriverIds');
      const selector = 'input[aria-label="Automatic trip pilot driver IDs"]';
      await page.type(selector, 'invalid-id');
      await clickButton(page, 'Stage');
      await waitForText(page, "'invalid-id' is not a valid driver ID.");
      const feedback = await page.evaluate((fieldSelector) => {
        const field = document.querySelector(fieldSelector);
        const notice = document.querySelector('[data-inline-notice="error"]');
        return {
          noticeRole: notice?.getAttribute('role'),
          fieldHasInlineError: Boolean(field?.closest('.mb-4')?.querySelector('[role="alert"]')),
        };
      }, selector);
      expect(feedback.noticeRole).toBe('alert');
      expect(feedback.fieldHasInlineError).toBe(false);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
    });
  }, 120_000);

  it('surfaces safe server validation conflicts and suppresses unsafe server text', async () => {
    await withRolloutDialog(false, 'config-conflict', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await clickButtonContaining(page, 'Qa:DummyUserPairs');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      await page.click(selector);
      await page.type(selector, '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Acceptance account pairs must contain unique rider user UUID:driver user UUID pairs, one per line.');
      expect(await page.evaluate(() => document.body.innerText)).toContain('Pending Changes: 1');
    });

    await withRolloutDialog(false, 'config-unsafe-conflict', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await clickButtonContaining(page, 'Qa:DummyUserPairs');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      await page.click(selector);
      await page.type(selector, '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222');
      await clickButton(page, 'Stage');
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Failed to confirm pending changes.');
      const text = await page.evaluate(() => document.body.innerText);
      expect(text).not.toContain('database');
      expect(text).not.toContain('password=secret');
    });
  }, 120_000);

  it('locks staging until confirmation and refresh finish, then uses current revisions', async () => {
    await withRolloutDialog(false, 'config-delay', async (page) => {
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      const pairKey = 'Qa:DummyUserPairs';
      const penaltyKey = 'CancellationPenalty:ecoride_fast:Enabled';
      const pricingMenu = 'button[aria-label="More actions"]';
      const revised = '33333333-3333-3333-3333-333333333333:44444444-4444-4444-4444-444444444444';

      await clickButtonContaining(page, 'Pricing Rules');
      await page.waitForSelector(pricingMenu);
      await page.click(pricingMenu);
      await clickMenuItem(page, 'Edit Cancellation Penalty');
      await clickButton(page, 'Default values (all ride types)');
      await clickButton(page, 'Ecoride Fast values');
      await clickButton(page, 'False');
      await clickButton(page, 'True');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');

      await clickButtonContaining(page, 'General Settings');
      await page.waitForSelector('[title="Qa:DummyUserPairs"]');
      await clickRowActionsTrigger(page, pairKey);
      await clickMenuItem(page, 'Edit');
      await clearFieldWithKeyboard(page, selector);
      await page.type(selector, revised);
      expect(await buttonDisabled(page, 'Confirm Changes')).toBe(true);
      expect(await page.$eval(selector, (field: HTMLTextAreaElement) => field.value)).toBe(revised);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
      await clickButton(page, 'Stage');
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseConfirmation === 'function');
      await waitForText(page, 'Saving changes and refreshing settings and pricing rules');

      expect(await buttonDisabled(page, 'Saving...')).toBe(true);
      expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
      await clickRowActionsTrigger(page, pairKey);
      await getVisibleMenuItems(page);
      expect(await buttonDisabled(page, 'Edit')).toBe(true);
      expect(await buttonDisabled(page, 'Stage Delete')).toBe(true);
      await waitForText(page, 'Pending Changes: 2');

      await clickButtonContaining(page, 'Pricing Rules');
      await page.click(pricingMenu);
      await getVisibleMenuItems(page);
      expect(await buttonDisabled(page, 'Add Pricing Rule')).toBe(true);
      for (const label of ['Edit', 'Delete', 'Edit Cancellation Penalty', 'Edit Waiting Fee']) {
        expect(await buttonDisabled(page, label)).toBe(true);
      }
      const beforeRefresh = await capturedRequests(page, '/confirm-changes');
      expect(beforeRefresh).toHaveLength(1);
      expect(beforeRefresh[0].data.configChanges).toEqual([
        expect.objectContaining({ key: penaltyKey, operation: 'create', value: 'true' }),
        expect.objectContaining({ key: pairKey, operation: 'update', value: revised, expectedUpdatedAt: '2026-01-01T00:00:00Z' }),
      ]);

      await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseConfirmation());
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releasePricingRefresh === 'function');
      expect(await buttonDisabled(page, 'Saving...')).toBe(true);
      expect(await buttonDisabled(page, 'Edit Cancellation Penalty')).toBe(true);
      await page.evaluate(() => (window as unknown as AcceptanceWindow).releasePricingRefresh());
      await waitForText(page, 'Changes were saved, but settings and pricing rules could not be refreshed.');
      expect(await buttonDisabled(page, 'Add Pricing Rule')).toBe(true);
      expect(await buttonDisabled(page, 'Confirm Changes')).toBe(true);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(2);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(2);

      await clickButton(page, 'Retry Refresh');
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === 'Add Pricing Rule' && !button.disabled,
      ));
      await waitForText(page, 'Applied 2 staged changes.');
      await waitForText(page, 'Pending Changes: 0');
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(3);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(3);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(1);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));

      await page.click(pricingMenu);
      await clickMenuItem(page, 'Edit Cancellation Penalty');
      await clickButton(page, 'Ecoride Fast values');
      await clickButton(page, 'Default values (all ride types)');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
      await clickButtonContaining(page, 'General Settings');
      await clickRowActionsTrigger(page, pairKey);
      await clickMenuItem(page, 'Edit');
      expect(await page.$eval(selector, (field: HTMLTextAreaElement) => field.value)).toBe(revised);
      await clearFieldWithKeyboard(page, selector);
      await clickButton(page, 'Stage');
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseOverlappingPricingRefresh === 'function');
      await clickButton(page, 'Refresh Data');
      await page.waitForFunction(() => {
        const fixture = window as unknown as AcceptanceWindow;
        return fixture.isToolbarPricingPaused() && typeof fixture.releaseToolbarSettings === 'function';
      });
      expect(await buttonDisabled(page, 'Saving...')).toBe(true);
      expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
      await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseOverlappingPricingRefresh());
      await waitForText(page, 'Applied 2 staged changes.');
      await waitForText(page, 'Pending Changes: 0');
      await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseToolbarSettings());
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).toolbarSettingsReturned);
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBe('');
      await clickRowActionsTrigger(page, pairKey);
      await clickMenuItem(page, 'Edit');
      expect(await page.$eval(selector, (field: HTMLTextAreaElement) => field.value)).toBe('');
      const requests = await capturedRequests(page, '/confirm-changes');
      expect(requests).toHaveLength(2);
      expect(requests[1].data.configChanges).toEqual([
        expect.objectContaining({ key: penaltyKey, operation: 'delete', expectedUpdatedAt: '2026-01-02T00:00:00.000Z' }),
        expect.objectContaining({ key: pairKey, operation: 'update', value: '', expectedUpdatedAt: '2026-01-02T00:00:00.000Z' }),
      ]);
    });
  }, 120_000);

  it('keeps a completed toolbar refresh and retries both confirmation reads without reposting', async () => {
    await withRolloutDialog(false, 'config-toolbar-first', async (page) => {
      await stageEmptyAcceptancePairs(page);
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseHeldResponse === 'function');
      await clickButton(page, 'Refresh Data');
      const toolbarValue = '55555555-5555-5555-5555-555555555555:66666666-6666-6666-6666-666666666666';
      await page.waitForFunction((value) => (window as unknown as AcceptanceWindow).cachedPairValue() === value, {}, toolbarValue);
      expect(await buttonDisabled(page, 'Saving...')).toBe(true);
      expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);

      await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseHeldResponse());
      await waitForText(page, 'Changes were saved, but settings and pricing rules could not be refreshed.');
      await waitForText(page, 'Pending Changes: 0');
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBe(toolbarValue);
      expect(await buttonDisabled(page, 'Confirm Changes')).toBe(true);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(3);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(3);

      await clickButton(page, 'Retry Refresh');
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === 'Add Configuration' && !button.disabled,
      ));
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBe(toolbarValue);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(4);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(4);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(1);
    });
  }, 120_000);

  it('discards a late POST after logout', async () => {
    await withRolloutDialog(false, 'config-logout', async (page) => {
      await stageEmptyAcceptancePairs(page);
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseHeldResponse === 'function');
      await page.evaluate(() => (window as unknown as AcceptanceWindow).endConfigPage());
      await page.waitForFunction(() => !document.body.innerText.includes('System Configurations'));
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).isHeldResponseAborted())).toBe(false);
      await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseHeldResponse());
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).confirmationSettled);
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBeUndefined();
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(1);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(1);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(1);
    });
  }, 120_000);

  it.each(['config-remount-post', 'config-remount'] as const)(
    'requires authentic row reload on same-login %s with cached rows and refetchOnMount false',
    async (scenario) => {
      await withRolloutDialog(false, scenario, async (page) => {
        await stageEmptyAcceptancePairs(page);
        const initialPair = await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue());
        await clickButton(page, 'Confirm Changes');
        await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseHeldResponse === 'function');
        await page.evaluate(() => (window as unknown as AcceptanceWindow).endConfigPage());
        await page.waitForFunction(() => !document.body.innerText.includes('System Configurations'));
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).isHeldResponseAborted()))
          .toBe(scenario === 'config-remount');

        await page.evaluate(() => (window as unknown as AcceptanceWindow).remountConfigPage());
        await page.waitForSelector('[title="Qa:DummyUserPairs"]');
        expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBe(initialPair);
        if (scenario === 'config-remount') {
          await waitForText(page, 'Settings and pricing rules could not be refreshed.');
          expect(await capturedRequests(page, '/system-configurations')).toHaveLength(3);
          expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(3);
          expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
          await clickButton(page, 'Retry Refresh');
        } else {
          expect(await capturedRequests(page, '/system-configurations')).toHaveLength(1);
          expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(1);
          await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseHeldResponse());
        }

        await page.waitForFunction(() => (window as unknown as AcceptanceWindow).cachedPairValue() === '');
        if (scenario === 'config-remount') {
          await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseHeldResponse());
        }
        await page.waitForFunction(() => (window as unknown as AcceptanceWindow).confirmationSettled);
        await clickRowActionsTrigger(page, 'Qa:DummyUserPairs');
        await clickMenuItem(page, 'Edit');
        expect(await page.$eval('textarea[aria-label="Acceptance rider and driver user pairs"]',
          (field: HTMLTextAreaElement) => field.value)).toBe('');
        expect(await page.evaluate(() => document.body.innerText)).not.toContain('Applied 1 staged change');
        const readCount = scenario === 'config-remount' ? 4 : 2;
        expect(await capturedRequests(page, '/system-configurations')).toHaveLength(readCount);
        expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(readCount);
        expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(1);
      });
    }, 120_000,
  );

  it.each([
    ['config-session-post', 'sign-in'],
    ['config-session-post-no-lock', 'sign-in'],
    ['config-session-read', 'otp'],
    ['config-session-post', 'rotate'],
    ['config-session-post', 'legacy-logout'],
  ] as const)('scopes %s across a same-admin %s in another tab', async (scenario, action) => {
    await withRolloutDialog(false, scenario, async (page) => {
      await page.waitForFunction(showsSavedPair, {}, true);
      await stageEmptyAcceptancePairs(page);
      const originalSession = await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureSession());
      const initialPair = await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue());
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseHeldResponse === 'function');

      const peer = await page.browserContext().newPage();
      const peerUrl = new URL('/acceptance?scenario=config-peer', page.url());
      try {
        await peer.setRequestInterception(true);
        peer.on('request', (request) => {
          if (new URL(request.url()).origin === peerUrl.origin) void request.continue();
          else void request.abort();
        });
        await peer.goto(peerUrl.href, { waitUntil: 'domcontentloaded' });
        await peer.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).changeFixtureSession === 'function');
        await peer.evaluate((nextAction) => (window as unknown as AcceptanceWindow).changeFixtureSession(nextAction), action);
        expect(await capturedRequests(peer, '/auth/sessions')).toHaveLength(0);
        if (action === 'sign-in' || action === 'otp') {
          const profileReads = await capturedRequests(peer, '/admin/me');
          expect(profileReads[profileReads.length - 1]).toMatchObject({
            authorization: ('Bearer ' + fixtureAccessToken('next-login-')),
          });
        }
      } finally {
        await peer.close();
        await page.bringToFront();
      }
      const nextSession = await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureSession());
      expect(nextSession.token).not.toBe(originalSession.token);
      const signedInAgain = action === 'sign-in' || action === 'otp';
      if (signedInAgain) {
        expect(originalSession.id).toBeTruthy();
        expect(nextSession.id).toBeTruthy();
        expect(nextSession.id).not.toBe(originalSession.id);
        expect(nextSession.token).toBe(fixtureAccessToken('next-login-'));
        await page.waitForFunction(showsSavedPair, {}, false);
        if (scenario === 'config-session-read') {
          await page.waitForFunction(() => (window as unknown as AcceptanceWindow).isHeldResponseAborted());
        } else {
          await waitForText(page, 'A settings save is awaiting confirmation.');
          expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
          expect(await capturedRequests(page, '/system-configurations')).toHaveLength(1);
          expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(1);
          expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).isHeldResponseAborted())).toBe(false);
        }
        await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseHeldResponse());
        await page.waitForFunction(() => {
          const fixture = window as unknown as AcceptanceWindow;
          return typeof fixture.releaseNextLoginConfigs === 'function' &&
            typeof fixture.releaseNextLoginPricing === 'function';
        });
        expect(await page.evaluate(showsSavedPair, false)).toBe(true);
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBeUndefined();
        expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
        await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseNextLoginConfigs());
        const freshPair = '77777777-7777-7777-7777-777777777777:88888888-8888-8888-8888-888888888888';
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBeUndefined();
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).tokenRemovals)).toBe(0);
        expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
        await clickButtonContaining(page, 'Pricing Rules');
        expect(await buttonDisabled(page, 'Add Pricing Rule')).toBe(true);
        await waitForText(page, 'Pending Changes: 0');
        await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseNextLoginPricing());
        await page.waitForFunction((value) => (window as unknown as AcceptanceWindow).cachedPairValue() === value, {}, freshPair);
        await clickButtonContaining(page, 'General Settings');
        await stageEmptyAcceptancePairs(page);
      } else if (action === 'legacy-logout') {
        expect(nextSession).toEqual({ id: null, token: null });
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).isHeldResponseAborted())).toBe(false);
        await page.waitForFunction(() => !document.body.innerText.includes('System Configurations'));
      } else {
        expect(nextSession.id).toBe(originalSession.id);
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).tokenRemovals)).toBe(0);
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).isHeldResponseAborted())).toBe(false);
        expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
      }

      if (!signedInAgain) {
        await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseHeldResponse());
      }
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).confirmationSettled);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(1);
      if (signedInAgain) {
        await waitForText(page, 'Pending Changes: 1');
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).not.toBe(initialPair);
        expect(await page.evaluate(() => document.body.innerText)).not.toContain('Applied 1 staged change');
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).summaryInvalidated()))
          .toBe(scenario === 'config-session-read');
        for (const endpoint of ['/system-configurations', '/pricing-rules']) {
          const requests = await capturedRequests(page, endpoint);
          expect(requests).toHaveLength(scenario === 'config-session-read' ? 3 : 2);
          expect(requests[requests.length - 1]).toMatchObject({ authorization: ('Bearer ' + fixtureAccessToken('next-login-')) });
        }
      } else if (action === 'legacy-logout') {
        expect(await capturedRequests(page, '/system-configurations')).toHaveLength(1);
        expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(1);
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).summaryInvalidated())).toBe(false);
      } else {
        await waitForText(page, 'Applied 1 staged change');
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue())).toBe('');
        for (const endpoint of ['/system-configurations', '/pricing-rules']) {
          expect(await capturedRequests(page, endpoint)).toHaveLength(2);
          expect((await capturedRequests(page, endpoint))[1]).toMatchObject({
            authorization: ('Bearer ' + fixtureAccessToken('rotated-')),
          });
        }
      }
    });
  }, 120_000);

  it('blocks a confirmed draft when another document replaces the login between the interceptor and dispatch', async () => {
    await withRolloutDialog(false, 'config-dispatch-switch', async (page) => {
      await stageEmptyAcceptancePairs(page);
      await page.evaluate(() => (window as unknown as AcceptanceWindow).replaceSessionAtDispatch());
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseNextLoginConfigs === 'function');
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
      expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
      await waitForText(page, 'Pending Changes: 0');
      await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseNextLoginConfigs());
      await stageEmptyAcceptancePairs(page);
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => (window as unknown as AcceptanceWindow).acceptanceRequests.some(
        (request) => request.url.endsWith('/confirm-changes'),
      ));
      expect(await capturedRequests(page, '/confirm-changes')).toEqual([
        expect.objectContaining({ authorization: ('Bearer ' + fixtureAccessToken('next-login-')) }),
      ]);
    });
  }, 120_000);

  it('submits with the original bearer from fresh legacy split-key storage', async () => {
    await withRolloutDialog(false, 'config-legacy', async (page) => {
      await stageEmptyAcceptancePairs(page);
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Applied 1 staged change');
      expect(await capturedRequests(page, '/auth/refresh')).toHaveLength(0);
      expect(await capturedRequests(page, '/confirm-changes')).toEqual([
        expect.objectContaining({ authorization: ('Bearer ' + fixtureAccessToken()) }),
      ]);
    });
  }, 120_000);

  it('does not refresh or submit a legacy draft with an unverified split credential', async () => {
    await withRolloutDialog(false, 'config-legacy', async (page) => {
      await stageEmptyAcceptancePairs(page);
      const original = await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureSession());
      await page.evaluate(() => (window as unknown as AcceptanceWindow).replaceLegacyRefreshCredential());
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Could not verify your session. Changes were not submitted. Try again.');
      await waitForText(page, 'Pending Changes: 1');
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureSession())).toEqual(original);
      expect(await capturedRequests(page, '/auth/refresh')).toHaveLength(0);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
    });
  }, 120_000);

  it('keeps the draft after a pre-dispatch rotation failure and posts only on retry', async () => {
    await withRolloutDialog(false, 'config-preflight-failure', async (page) => {
      await stageEmptyAcceptancePairs(page);
      const originalSession = await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureSession());
      await page.evaluate(() => (window as unknown as AcceptanceWindow).expireFixtureAccessToken());
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Could not verify your session. Changes were not submitted. Try again.');
      await waitForText(page, 'Pending Changes: 1');
      expect(await page.evaluate(() => document.body.innerText)).not.toContain('Synthetic private rotation failure');
      expect(await page.evaluate(() => document.body.innerText)).not.toContain('Retry Refresh');
      expect(await capturedRequests(page, '/auth/refresh')).toHaveLength(1);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(1);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(1);

      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Applied 1 staged change');
      await waitForText(page, 'Pending Changes: 0');
      expect(await capturedRequests(page, '/auth/refresh')).toHaveLength(2);
      expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureSession())).toEqual({
        id: originalSession.id,
        token: fixtureAccessToken('rotated-'),
      });
      const posts = await capturedRequests(page, '/confirm-changes');
      expect(posts).toHaveLength(1);
      expect(posts[0]).toMatchObject({
        authorization: ('Bearer ' + fixtureAccessToken('rotated-')),
        data: { configChanges: [{
          key: 'Qa:DummyUserPairs', operation: 'update', value: '', expectedUpdatedAt: '2026-01-01T00:00:00Z',
        }] },
      });
    });
  }, 120_000);

  it('keeps staged settings read-only when the enabled capability is unavailable', async () => {
    await withRolloutDialog(false, 'config-legacy-api', async (page) => {
      await waitForText(page, 'Settings confirmation is unavailable.');
      await waitForText(page, 'System Configurations');
      expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
      expect(await capturedRequests(page, '/confirm-changes/capability')).toHaveLength(1);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
    });
  }, 120_000);

  it('saves ordinary settings and pricing with the gate off and blocks QA and mixed batches', async () => {
    await withRolloutDialog(false, 'config-legacy-api', async (page) => {
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === 'Add Configuration' && !button.disabled,
      ));
      for (const key of ['Qa:DummyUserPairs', 'Qa:DummyUsersEnabled']) {
        await clickRowActionsTrigger(page, key);
        await getVisibleMenuItems(page);
        expect(await buttonDisabled(page, 'Edit')).toBe(true);
        expect(await buttonDisabled(page, 'Stage Delete')).toBe(true);
        await page.keyboard.press('Escape');
        expect(await page.evaluate(
          (candidate) => (window as unknown as AcceptanceWindow).tryMixedLegacyConfirmation(candidate),
          ' ' + key.toLowerCase() + ' ',
        )).toBe(false);
      }
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);

      await clickRowActionsTrigger(page, 'General:Example');
      await clickMenuItem(page, 'Edit');
      await clickButton(page, 'Stage');

      await clickButtonContaining(page, 'Pricing Rules');
      await clickButton(page, 'Add Pricing Rule');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 2');
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Applied 1 staged change');
      await waitForText(page, 'Pending Changes: 0');

      const posts = await capturedRequests(page, '/confirm-changes');
      expect(posts).toHaveLength(1);
      expect(posts[0].data).not.toHaveProperty('attemptId');
      expect(posts[0].data).toMatchObject({
        configChanges: [{ key: 'General:Example', operation: 'update', expectedUpdatedAt: '2026-01-01T00:00:00Z' }],
        pricingRuleChanges: [{ operation: 'create', rideType: 'ecoride_fast' }],
      });
      expect(await capturedRequests(page, '/confirm-changes/capability')).toHaveLength(0);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(2);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(2);
    }, false);
  }, 120_000);

  it.each(['closed tab', 'lost response'] as const)(
    'recovers a legacy save after a %s with read-only rows and zero replay',
    async (interruption) => {
      await withRolloutDialog(false, 'config-legacy-interrupted', async (source) => {
        await clickRowActionsTrigger(source, 'General:Example');
        await clickMenuItem(source, 'Edit');
        await clickButton(source, 'Stage');
        await clickButton(source, 'Confirm Changes');
        await source.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).loseConfirmationResponse === 'function');
        const posts = await capturedRequests(source, '/confirm-changes');
        expect(posts).toHaveLength(1);
        expect(posts[0].data).not.toHaveProperty('attemptId');

        const peer = await openSettingsPeer(source, 'config-legacy-peer');
        await waitForText(peer, 'A legacy settings save is awaiting reconciliation.');
        await waitForText(peer, 'before save');
        expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
        await clickButtonContaining(peer, 'Pricing Rules');
        await waitForText(peer, '1,500');
        expect(await buttonDisabled(peer, 'Add Pricing Rule')).toBe(true);

        await clickButton(peer, 'Recover legacy save');
        await clickButton(peer, 'Cancel');
        await clickButton(peer, 'Recover legacy save');
        await clickButton(peer, 'I verified the server outcome');
        await waitForText(peer, 'The original browser save is still running.');
        const readReservation = (page: RolloutPage) =>
          page.evaluate(() => (window as unknown as AcceptanceWindow).currentSettingsReservation());
        const parked = await readReservation(peer);
        expect(parked).toMatchObject({ revision: 0, legacy: true, attemptId: expect.any(String) });

        const unsupported = await openSettingsPeer(source, 'config-legacy-peer-no-lock');
        await waitForText(unsupported, 'Legacy settings saves and recovery require a secure connection and a browser with Web Locks.');
        await waitForText(unsupported, 'before save');
        expect(await buttonDisabled(unsupported, 'Recover legacy save')).toBe(true);
        expect(await buttonDisabled(unsupported, 'Add Configuration')).toBe(true);
        await clickButtonContaining(unsupported, 'Pricing Rules');
        await waitForText(unsupported, '1,500');
        expect(await buttonDisabled(unsupported, 'Add Pricing Rule')).toBe(true);
        expect(await capturedRequests(unsupported, '/confirm-changes')).toHaveLength(0);
        await unsupported.close();

        if (interruption === 'lost response') {
          await source.evaluate(() => (window as unknown as AcceptanceWindow).loseConfirmationResponse());
          await waitForText(source, 'A legacy settings save is awaiting reconciliation.');
          expect(await readReservation(source)).toEqual(parked);
          await waitForText(source, 'Pending Changes: 0');
        }
        await source.close();
        await peer.evaluate(() => {
          localStorage.setItem('legacy-fixture-server', 'reconciled');
          localStorage.setItem('legacy-fixture-fail-refresh', 'true');
          (window as unknown as AcceptanceWindow).failNextLegacyRecovery();
        });
        await clickButton(peer, 'Recover legacy save');
        await clickButton(peer, 'I verified the server outcome');
        await waitForText(peer, 'The legacy save could not be recovered.');
        expect(await readReservation(peer)).toEqual(parked);
        expect(await buttonDisabled(peer, 'Add Pricing Rule')).toBe(true);

        await clickButton(peer, 'Recover legacy save');
        await clickButton(peer, 'I verified the server outcome');
        await waitForText(peer, 'Settings and pricing rules could not be refreshed.');
        expect(await readReservation(peer)).toEqual({ revision: 1 });
        expect(await buttonDisabled(peer, 'Add Pricing Rule')).toBe(true);
        await peer.evaluate(() => localStorage.removeItem('legacy-fixture-fail-refresh'));
        await clickButton(peer, 'Retry Refresh');
        await waitForText(peer, '1,700');
        expect(await buttonDisabled(peer, 'Add Pricing Rule')).toBe(false);
        await clickButtonContaining(peer, 'General Settings');
        await waitForText(peer, 'reconciled setting');
        expect(await buttonDisabled(peer, 'Add Configuration')).toBe(false);
        expect(await capturedRequests(peer, '/confirm-changes')).toHaveLength(0);
        expect(await capturedRequests(peer, '/confirm-changes/resolve')).toHaveLength(0);
      }, false);
    }, 120_000,
  );

  it('rejects stale legacy dispatch, cleanup and recovery after the reservation generation changes', async () => {
    await withRolloutDialog(false, 'config-legacy-stale-dispatch', async (source) => {
      await clickRowActionsTrigger(source, 'General:Example');
      await clickMenuItem(source, 'Edit');
      await clickButton(source, 'Stage');
      await clickButton(source, 'Confirm Changes');
      await waitForText(source, 'A legacy settings save is awaiting reconciliation.');
      expect(await capturedRequests(source, '/confirm-changes')).toHaveLength(0);
      const reservation = await source.evaluate(() => (window as unknown as AcceptanceWindow).currentSettingsReservation());
      expect(reservation).toMatchObject({ revision: 1, legacy: true, attemptId: expect.any(String) });

      const peer = await openSettingsPeer(source, 'config-legacy-peer');
      await waitForText(peer, 'A legacy settings save is awaiting reconciliation.');
      await clickButton(peer, 'Recover legacy save');
      await source.evaluate(() => (window as unknown as AcceptanceWindow).replaceLegacyReservation());
      await clickButton(peer, 'I verified the server outcome');
      await waitForText(peer, 'The pending reservation changed.');
      expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
      expect(await peer.evaluate(() => (window as unknown as AcceptanceWindow).currentSettingsReservation()))
        .toEqual({ ...reservation, revision: 2 });
      expect(await capturedRequests(peer, '/confirm-changes')).toHaveLength(0);
      expect(await capturedRequests(peer, '/confirm-changes/resolve')).toHaveLength(0);
    }, false);
  }, 120_000);

  it('keeps a persisted keyed attempt gated in a flag-off replacement tab', async () => {
    await withRolloutDialog(false, 'config-legacy-api', async (source) => {
      await source.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).seedKeyedConfirmation === 'function');
      const attemptId = 'e2611a14-efe7-4737-877c-99beaf1d193c';
      await source.evaluate((id) => (window as unknown as AcceptanceWindow).seedKeyedConfirmation(id), attemptId);
      const peer = await openSettingsPeer(source, 'config-recovery-peer-no-lock');
      await waitForText(peer, 'A settings save is awaiting confirmation.');
      expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
      await peer.evaluate(() => localStorage.setItem('fixture-attempt-state', 'forbidden'));
      await clickButton(peer, 'Check save outcome');
      await waitForText(peer, 'The save outcome could not be checked.');
      expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
      expect(await capturedRequests(peer, '/confirm-changes')).toHaveLength(0);
      expect(await capturedRequests(peer, '/system-configurations')).toHaveLength(0);
      await peer.evaluate(() => localStorage.setItem('fixture-attempt-state', 'closed'));
      await clickButton(peer, 'Check save outcome');
      await waitForText(peer, 'The changes were not applied.');
      await waitForText(peer, 'before save');
      await waitForText(peer, 'Legacy settings saves and recovery require a secure connection and a browser with Web Locks.');
      expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
      await clickButtonContaining(peer, 'Pricing Rules');
      expect(await buttonDisabled(peer, 'Add Pricing Rule')).toBe(true);
      const resolutions = await capturedRequests(peer, '/confirm-changes/resolve');
      expect(resolutions).toHaveLength(2);
      for (const request of resolutions) {
        expect(request.method).toBe('post');
        expect(request.data).toEqual({ attemptId });
      }
      expect(await capturedRequests(peer, '/confirm-changes')).toHaveLength(0);
      expect(await capturedRequests(peer, '/system-configurations')).toHaveLength(1);
      expect(await capturedRequests(peer, '/pricing-rules')).toHaveLength(1);
    }, false);
  }, 120_000);

  it('checks the capability again at submission and keeps the draft if it disappeared', async () => {
    await withRolloutDialog(false, 'config-capability-lost', async (page) => {
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await clickButtonContaining(page, 'Qa:DummyUserPairs');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      await page.type(selector, '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222');
      await clickButton(page, 'Stage');
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'Settings confirmation is unavailable.');
      await waitForText(page, 'Pending Changes: 1');
      expect(await capturedRequests(page, '/confirm-changes/capability')).toHaveLength(2);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(0);
    });
  }, 120_000);

  it.each(['committed', 'closed'] as const)(
    'recovers a lost save as %s from a replacement tab without Web Locks',
    async (outcome) => {
      await withRolloutDialog(false, 'config-lost-response-no-lock', async (source) => {
        await stageEmptyAcceptancePairs(source);
        await clickButton(source, 'Confirm Changes');
        await source.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).loseConfirmationResponse === 'function');
        const [post] = await capturedRequests(source, '/confirm-changes');
        const attemptId = post.data.attemptId;
        if (!attemptId) throw new Error('The confirmation POST did not include an attempt ID');
        expect(attemptId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        const peer = await openSettingsPeer(source, 'config-recovery-peer-no-lock');
        await waitForText(peer, 'A settings save is awaiting confirmation.');
        expect((await readLegacyCredentials(peer)).user.id).toBe('fixture-replacement-admin');
        expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
        await source.evaluate(() => (window as unknown as AcceptanceWindow).loseConfirmationResponse());
        await source.waitForFunction(() => ![...document.querySelectorAll('button')].some((button) => button.textContent === 'Saving...'));
        expect(await capturedRequests(source, '/confirm-changes')).toHaveLength(1);
        await source.close();

        await peer.evaluate(() => localStorage.setItem('fixture-attempt-state', 'forbidden'));
        await clickButton(peer, 'Check save outcome');
        await waitForText(peer, 'The save outcome could not be checked.');
        expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
        expect(await capturedRequests(peer, '/system-configurations')).toHaveLength(0);
        expect(await capturedRequests(peer, '/pricing-rules')).toHaveLength(0);
        await peer.evaluate(() => localStorage.setItem('fixture-attempt-state', 'pending'));
        await clickButton(peer, 'Check save outcome');
        await waitForText(peer, 'The save is still pending.');
        expect(await buttonDisabled(peer, 'Add Configuration')).toBe(true);
        expect(await capturedRequests(peer, '/system-configurations')).toHaveLength(0);
        expect(await capturedRequests(peer, '/pricing-rules')).toHaveLength(0);
        await peer.evaluate((status) => localStorage.setItem('fixture-attempt-state', status), outcome);
        await clickButton(peer, 'Check save outcome');
        await peer.waitForFunction(() => [...document.querySelectorAll('button')].some(
          (button) => button.textContent?.trim() === 'Add Configuration' && !button.disabled,
        ));
        const resolutions = await capturedRequests(peer, '/confirm-changes/resolve');
        expect(resolutions).toHaveLength(3);
        for (const request of resolutions) {
          expect(request.method).toBe('post');
          expect(request.data).toEqual({ attemptId });
          expect(request.authorization).toBe('Bearer ' + fixtureAccessToken('next-login-'));
        }
        expect(await capturedRequests(peer, '/confirm-changes')).toHaveLength(0);
        expect(await capturedRequests(peer, '/system-configurations')).toHaveLength(1);
        expect(await capturedRequests(peer, '/pricing-rules')).toHaveLength(1);
        const value = await peer.evaluate(() => (window as unknown as AcceptanceWindow).cachedPairValue());
        expect(value).toBe(outcome === 'committed' ? 'after save' : 'before save');
      });
    }, 120_000,
  );

  it('keeps the shared gate after a forbidden confirmation response', async () => {
    await withRolloutDialog(false, 'config-confirm-forbidden', async (page) => {
      await stageEmptyAcceptancePairs(page);
      await clickButton(page, 'Confirm Changes');
      await waitForText(page, 'A settings save is awaiting confirmation.');
      expect(await buttonDisabled(page, 'Add Configuration')).toBe(true);
      expect(await capturedRequests(page, '/confirm-changes')).toHaveLength(1);
      expect(await capturedRequests(page, '/system-configurations')).toHaveLength(1);
      expect(await capturedRequests(page, '/pricing-rules')).toHaveLength(1);
    });
  }, 120_000);

  it.each(['config-refresh-success', 'config-refresh-failure'] as const)(
    'keeps the replacement credentials after an older %s and preserves legacy readers',
    async (scenario) => {
      await withRolloutDialog(false, scenario, async (page) => {
        await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).startFixtureRefresh === 'function');
        const peer = await openSettingsPeer(page, 'config-peer');
        await peer.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).changeFixtureSession === 'function');
        const initial = await readLegacyCredentials(peer);
        expect(initial).toMatchObject({
          token: fixtureAccessToken(), refresh: 'fixture-refresh', user: { id: 'fixture-admin' },
        });
        expect(Date.parse(initial.expiry ?? '')).toBeGreaterThan(Date.now());

        await page.evaluate(() => (window as unknown as AcceptanceWindow).startFixtureRefresh());
        await page.waitForFunction(() => typeof (window as unknown as AcceptanceWindow).releaseFixtureRefresh === 'function');
        await peer.evaluate(() => (window as unknown as AcceptanceWindow).changeFixtureSession('sign-in'));
        const replacement = await readLegacyCredentials(peer);
        expect(replacement).toMatchObject({
          token: fixtureAccessToken('next-login-'), refresh: 'fixture-next-login-refresh',
          user: { id: 'fixture-admin' },
        });
        await page.evaluate(() => (window as unknown as AcceptanceWindow).releaseFixtureRefresh());
        expect(await page.evaluate(() => (window as unknown as AcceptanceWindow).fixtureRefreshResult)).toBe('discarded');
        expect(await readLegacyCredentials(peer)).toEqual(replacement);

        await peer.evaluate(() => (window as unknown as AcceptanceWindow).changeFixtureSession('legacy-sign-in'));
        await page.waitForFunction(() => (window as unknown as AcceptanceWindow).fixtureSession().token ===
          'fixture.' + btoa(JSON.stringify({ jti: 'legacy-access' })) + '.signature');
        expect(await readLegacyCredentials(page)).toMatchObject({
          token: fixtureAccessToken('legacy-'), refresh: 'fixture-legacy-refresh',
        });
      });
    }, 120_000,
  );

  it('only offers both QA settings to super admins after catalogue load and restricts edit/delete on existing QA rows', async () => {
    await withRolloutDialog(false, 'config-admin', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await waitForText(page, 'General:Example');
      const text = await page.evaluate(() => document.body.innerText);
      expect(text).toContain('General:Example');
      expect(text).not.toContain('Qa:DummyUserPairs');
      expect(text).not.toContain('Qa:DummyUsersEnabled');
    });

    await withRolloutDialog(false, 'config-admin-existing', async (page) => {
      await page.waitForSelector('[title="Qa:DummyUserPairs"]');
      await page.waitForSelector('[title="Qa:DummyUsersEnabled"]');
      await page.waitForSelector('[title="General:Example"]');

      for (const qaKey of ['Qa:DummyUserPairs', 'Qa:DummyUsersEnabled']) {
        await clickRowActionsTrigger(page, qaKey);
        const items = await getVisibleMenuItems(page);
        expect(items).toEqual(['Changelog']);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('[role="menu"]'));
      }

      await clickRowActionsTrigger(page, 'General:Example');
      expect(await getVisibleMenuItems(page)).toEqual(['Changelog', 'Edit', 'Stage Delete']);
    });

    await withRolloutDialog(false, 'config', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await waitForText(page, 'General:Example');
      const text = await page.evaluate(() => document.body.innerText);
      expect(text).toContain('Qa:DummyUserPairs');
      expect(text).toContain('Qa:DummyUsersEnabled');
      await clickButtonContaining(page, 'Qa:DummyUsersEnabled');
      expect(await page.$('[aria-label="Configuration value"][aria-haspopup="listbox"]')).not.toBeNull();
    });
  }, 120_000);
});
