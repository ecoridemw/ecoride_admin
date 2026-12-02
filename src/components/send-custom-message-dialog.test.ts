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

// These acceptance checks mount the real dialog in Chromium. The Axios adapter
// below is the only network boundary: no request reaches an API or a recipient.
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
      await waitForText(page, 'Message queued for 3 recipients across 3 channels.');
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
      await waitForText(page, 'Message queued for 501 recipients across 3 channels.');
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
  data: {
    recipients: Array<{ userId: string; audience: 'rider' | 'driver' }>;
    clientRequestId: string;
    driverActionType?: string;
    configChanges: Array<{ key: string; value: string; dataType: string }>;
  };
};
type AcceptanceWindow = Window & { acceptanceRequests: CapturedRequest[] };

async function waitForText(page: RolloutPage, text: string) {
  await page.waitForFunction((value) => document.body.innerText.includes(value), {}, text);
}

async function buttonDisabled(page: RolloutPage, text: string) {
  return page.evaluate((value) => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === value);
    if (!button) throw new Error(`Missing button: ${value}`);
    return button.disabled;
  }, text);
}

async function clickButton(page: RolloutPage, text: string) {
  await page.waitForFunction((value) => [...document.querySelectorAll('button')].some((item) => item.textContent?.trim() === value && !item.disabled), {}, text);
  await page.evaluate((value) => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === value);
    if (!button) throw new Error(`Missing button: ${value}`);
    button.click();
  }, text);
}

async function capturedRequests(page: RolloutPage, suffix: string): Promise<CapturedRequest[]> {
  return page.evaluate((value) => (window as AcceptanceWindow).acceptanceRequests.filter((request: CapturedRequest) => request.url.endsWith(value)), suffix);
}

async function withRolloutDialog(
  enabled: boolean,
  scenario: 'rider' | 'driver' | 'mixed' | 'unavailable' | 'retry' | 'config' | 'config-admin' | 'config-update',
  check: (page: RolloutPage) => Promise<void>,
) {
  const [{ createServer }, { default: react }, { default: puppeteer }] = await Promise.all([
    import('vite'), import('@vitejs/plugin-react'), import('puppeteer'),
  ]);
  const server = await createServer({
    configFile: false,
    root: process.cwd(),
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
    define: { 'import.meta.env.VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED': JSON.stringify(String(enabled)) },
    resolve: { alias: { '@': `${process.cwd()}/src` } },
    server: { host: '127.0.0.1', port: 0 },
    optimizeDeps: { entries: [scenario.startsWith('config') ? 'src/pages/settings/system-configs-page.tsx' : 'src/components/send-custom-message-dialog.tsx'] },
    logLevel: 'error',
  });
  let browser: import('puppeteer').Browser | undefined;
  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('Vite did not expose a local port');
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    page.on('pageerror', (error) => console.error('Acceptance fixture error:', error));
    page.on('console', (message) => { if (message.type() === 'error') console.error('Acceptance browser:', message.text()); });
    page.setDefaultTimeout(10_000);
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.hostname === '127.0.0.1' && url.port === String(address.port)) void request.continue();
      else void request.abort();
    });
    await page.goto(`http://127.0.0.1:${address.port}/acceptance?scenario=${scenario}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await check(page);
  } finally {
    await browser?.close();
    await server.close();
  }
}

const rolloutFixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import api from '/src/api.ts';
import { SendCustomMessageDialog } from '/src/components/send-custom-message-dialog.tsx';

const scenario = new URLSearchParams(location.search).get('scenario');
const riderCount = scenario === 'retry' ? 500 : scenario === 'mixed' ? 2 : 1;
const riders = Array.from({ length: riderCount }, (_, i) => 'r-' + (i + 1));
const drivers = ['d-1'];
const requestLog = window.acceptanceRequests = [];
const configScenario = scenario.startsWith('config');
let campaignAttempts = 0;
api.defaults.adapter = async (config) => {
  const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  requestLog.push({ url: config.url, data });
  let result;
  if (configScenario && config.url.endsWith('/system-configurations/catalogue')) {
    result = [
      { key: 'Qa:DummyUserPairs', label: 'Acceptance pairs', description: 'One pair per line.', dataType: 'string', defaultValue: '', layer: 'db', category: 'Acceptance' },
      { key: 'Qa:DummyUsersEnabled', label: 'Acceptance enabled', description: 'Enable test users.', dataType: 'bool', defaultValue: 'false', layer: 'db', category: 'Acceptance' },
      { key: 'General:Example', label: 'Example', description: 'Ordinary setting.', dataType: 'string', defaultValue: 'example', layer: 'db', category: 'General' },
    ];
  } else if (scenario === 'config-update' && config.url.endsWith('/system-configurations')) {
    result = [{ id: 'qa-pairs', key: 'Qa:DummyUserPairs', value: '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222', description: 'One pair per line.', dataType: 'string', isActive: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }];
  } else if (configScenario && config.url.endsWith('/confirm-changes')) {
    result = { appliedSummaries: ['Saved'], adminHubNotificationSent: true, emailNotificationRequested: false, emailNotificationSent: false, emailRecipients: [], conflictCount: 0 };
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
    result = { status: 'queued', recipientCount: data.recipients.length };
  } else { throw new Error('Unexpected synthetic API request: ' + config.url); }
  return { data: result, status: 200, statusText: 'OK', headers: {}, config };
};
const widget = { blocks: [], actionKind: 'dismiss', dismissLabel: 'Got it', routeLabel: 'Open', route: '' };
const draft = {
  audience: 'driver', channels: ['push', 'sms', 'email'], routes: { rider: '', driver: '' },
  riderAction: { type: scenario === 'driver' ? 'route' : 'rate_app', externalUrl: '' },
  driverAction: { type: scenario === 'mixed' || scenario === 'rider' ? 'route' : 'rate_app', externalUrl: '' },
  widget, driverWidget: widget, title: 'Rate EcoRide', body: 'Tell us what you think.',
  rateAppExclusions: { excludePositive: true, excludeFrictionCooldown: true },
  recipients: { mode: 'rules', scopes: [], extraIds: { rider: riders, driver: drivers } },
};
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
if (configScenario) {
  const [{ default: SystemConfigsPage }, { AuthContext }] = await Promise.all([import('/src/pages/settings/system-configs-page.tsx'), import('/src/context/auth-context-state.ts')]);
  const auth = { user: { role: 'admin', adminRole: scenario === 'config-admin' ? 'admin' : 'super_admin' } };
  createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider, { client }, React.createElement(AuthContext.Provider, { value: auth }, React.createElement(SystemConfigsPage))));
} else {
  createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider, { client }, React.createElement(SendCustomMessageDialog, { initialState: draft, onClose: () => {}, onSuccess: (message) => { const output = document.createElement('p'); output.textContent = message; document.body.append(output); } })));
}
`;

describe('Acceptance pair configuration', () => {
  it.each([
    ['multiple pairs', '11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222\n33333333-3333-3333-3333-333333333333:44444444-4444-4444-4444-444444444444'],
    ['an empty registry', ''],
  ])('stages %s without changing the value', async (_description, value) => {
    await withRolloutDialog(false, 'config', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some((button) => button.textContent?.includes('Qa:DummyUserPairs')));
      await page.evaluate(() => {
        const option = [...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Qa:DummyUserPairs'));
        if (!option) throw new Error('Missing acceptance pairs option');
        option.click();
      });
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      if (value) await page.type(selector, value);
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => (window as AcceptanceWindow).acceptanceRequests.some((request: CapturedRequest) => request.url.endsWith('/confirm-changes')));
      const requests = await capturedRequests(page, '/confirm-changes');
      expect(requests[0].data.configChanges).toEqual([
        expect.objectContaining({ key: 'Qa:DummyUserPairs', value, dataType: 'string' }),
      ]);
    });
  }, 120_000);

  it('clears an existing registry through an update', async () => {
    await withRolloutDialog(false, 'config-update', async (page) => {
      await page.waitForSelector('[title="Qa:DummyUserPairs"]');
      await page.evaluate(() => {
        const row = document.querySelector('[title="Qa:DummyUserPairs"]')?.closest('tr');
        const menu = row?.querySelector<HTMLButtonElement>('button[aria-label="More actions"]');
        if (!menu) throw new Error('Missing registry actions');
        menu.click();
      });
      await clickButton(page, 'Edit');
      const selector = 'textarea[aria-label="Acceptance rider and driver user pairs"]';
      await page.waitForSelector(selector);
      await page.$eval(selector, (textarea) => {
        textarea.focus();
        textarea.setSelectionRange(0, textarea.value.length);
      });
      await page.keyboard.press('Backspace');
      await clickButton(page, 'Stage');
      await waitForText(page, 'Pending Changes: 1');
      await clickButton(page, 'Confirm Changes');
      await page.waitForFunction(() => (window as AcceptanceWindow).acceptanceRequests.some((request: CapturedRequest) => request.url.endsWith('/confirm-changes')));
      const requests = await capturedRequests(page, '/confirm-changes');
      expect(requests[0].data.configChanges).toEqual([
        expect.objectContaining({ operation: 'update', key: 'Qa:DummyUserPairs', value: '' }),
      ]);
    });
  }, 120_000);

  it('only offers both QA settings to super admins', async () => {
    await withRolloutDialog(false, 'config-admin', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      const text = await page.evaluate(() => document.body.innerText);
      expect(text).not.toContain('Qa:DummyUserPairs');
      expect(text).not.toContain('Qa:DummyUsersEnabled');
    });
    await withRolloutDialog(false, 'config', async (page) => {
      await waitForText(page, 'System Configurations');
      await clickButton(page, 'Add Configuration');
      await clickButton(page, 'Select a configuration key');
      const text = await page.evaluate(() => document.body.innerText);
      expect(text).toContain('Qa:DummyUserPairs');
      expect(text).toContain('Qa:DummyUsersEnabled');
      await page.evaluate(() => {
        const option = [...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Qa:DummyUsersEnabled'));
        if (!option) throw new Error('Missing acceptance enabled option');
        option.click();
      });
      expect(await page.$('[aria-label="Configuration value"][aria-haspopup="listbox"]')).not.toBeNull();
    });
  }, 120_000);
});
