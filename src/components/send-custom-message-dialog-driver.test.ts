import { describe, expect, it } from 'vitest';
import type { AdminMessageAppRoute, AdminMessageWidget } from '../api';
import {
  createWidgetDraft,
  validateWidgetDraft,
  widgetDraftFromSnapshot,
  selectWidgetRoute,
  widgetDraftToRequest,
  widgetDraftToSnapshot,
  type WidgetDraft,
} from './admin-message-widget-editor';
import {
  personalizeWidgetText,
  widgetButtonText,
} from './rider-widget-dialog-preview';
import {
  buildCampaignBatches,
  buildPushDestinationOptions,
  EXTERNAL_URL_ERROR,
  filterWidgetButtonRoutes,
  formatCampaignPushOpens,
  resolveEffectiveAction,
  resolveWidgetEnabled,
  validateExternalUrl,
} from '../utils/admin-message-compose';
import {
  emptyRecipientRule,
  parseMessageDraft,
  serializeMessageDraft,
  type MessageDraftState,
} from '../utils/message-draft';

const sampleDriverWidgetDraft = (): WidgetDraft => ({
  blocks: [
    { id: 'w-1', type: 'text', style: 'heading', text: 'Bonus weekend' },
    {
      id: 'w-2',
      type: 'image',
      url: 'https://cdn.ecoride.mw/driver-bonus.webp',
      alt: 'Weekend bonus banner',
      details: { width: 1200, height: 800, bytes: 42_000 },
    },
    {
      id: 'w-3',
      type: 'list',
      items: [{ id: 'i-1', text: 'Complete 10 trips', detail: 'MWK 15,000' }],
    },
  ],
  actionKind: 'route',
  dismissLabel: 'Got it',
  routeLabel: 'View earnings',
  route: '/dashboard',
});

const sampleDriverWidgetRequest = (): AdminMessageWidget =>
  widgetDraftToRequest(sampleDriverWidgetDraft());

describe('Driver URL and widget actions (#346)', () => {
  it('enables URL and widget options for drivers using the same flag resolution rules', () => {
    expect(
      buildPushDestinationOptions('driver', true).map((item) => item.value),
    ).toEqual(['route', 'url', 'widget', 'rate_app']);
    expect(
      buildPushDestinationOptions('driver', false).map((item) => item.value),
    ).toEqual(['route', 'url', 'rate_app']);

    expect(
      resolveWidgetEnabled(
        { rider: [], driver: [], riderWidgetEnabled: true },
        'driver',
      ),
    ).toBe(true);
    expect(
      resolveWidgetEnabled(
        {
          rider: [],
          driver: [],
          riderWidgetEnabled: true,
          driverWidgetEnabled: false,
        },
        'driver',
      ),
    ).toBe(false);
    expect(
      resolveWidgetEnabled(
        {
          rider: [],
          driver: [],
          riderWidgetEnabled: false,
          driverWidgetEnabled: true,
        },
        'driver',
      ),
    ).toBe(true);

    expect(resolveEffectiveAction('widget', false)).toBe('route');
    expect(resolveEffectiveAction('widget', true)).toBe('widget');
  });

  it('applies identical HTTPS URL validation for drivers and riders', () => {
    expect(validateExternalUrl(undefined)).toBe('');
    expect(validateExternalUrl('https://ecoride.mw/driver-guide')).toBe('');
    expect(validateExternalUrl('  https://ecoride.mw/driver-guide  ')).toBe('');

    expect(validateExternalUrl('')).toBe(EXTERNAL_URL_ERROR);
    expect(validateExternalUrl('http://ecoride.mw/driver-guide')).toBe(
      EXTERNAL_URL_ERROR,
    );
    expect(validateExternalUrl('https://user:pass@ecoride.mw/guide')).toBe(
      EXTERNAL_URL_ERROR,
    );
    expect(validateExternalUrl('not-a-url')).toBe(EXTERNAL_URL_ERROR);
    expect(validateExternalUrl(`https://ecoride.mw/${'a'.repeat(2040)}`)).toBe(
      EXTERNAL_URL_ERROR,
    );
  });

  it('filters driver widget button routes identically to rider routes', () => {
    const driverRoutes: AdminMessageAppRoute[] = [
      {
        path: '/dashboard',
        label: 'Earnings dashboard',
        group: 'Main tabs',
        backRoute: null,
        isTab: true,
        requiresActiveRide: false,
      },
      {
        path: '/update-app',
        label: 'Update app (open store listing)',
        group: 'Account and security',
        backRoute: '/home',
        isTab: false,
        requiresActiveRide: false,
      },
      {
        path: '/ride-view',
        label: 'Current ride',
        group: 'Current ride',
        backRoute: null,
        isTab: false,
        requiresActiveRide: true,
      },
    ];

    expect(
      filterWidgetButtonRoutes(driverRoutes, 'driver').map((route) => route.path),
    ).toEqual(['/dashboard']);
    expect(
      filterWidgetButtonRoutes(driverRoutes, 'rider').map((route) => route.path),
    ).toEqual(['/dashboard', '/update-app']);
    const draft = selectWidgetRoute(
      { ...sampleDriverWidgetDraft(), actionKind: 'route', routeLabel: 'Go there' },
      '/update-app',
    );
    expect(widgetDraftToRequest(draft).primaryAction).toEqual({
      kind: 'route',
      label: 'Update app',
      route: '/update-app',
    });
  });

  it('reuses the shared widget validation, request builder, and preview formatters for drivers', () => {
    const empty = createWidgetDraft();
    expect(validateWidgetDraft(empty).valid).toBe(false);

    const draft = sampleDriverWidgetDraft();
    expect(validateWidgetDraft(draft).valid).toBe(true);

    const request = widgetDraftToRequest(draft);
    expect(request.schemaVersion).toBe(1);
    expect(request.primaryAction).toEqual({
      kind: 'route',
      label: 'View earnings',
      route: '/dashboard',
    });
    expect(widgetButtonText(request.primaryAction)).toBe('View earnings →');
    expect(personalizeWidgetText('Hi {FirstName}')).toBe('Hi Paul');
  });

  it('maps driver URL payload to driverActionType and driverExternalUrl', () => {
    const batches = buildCampaignBatches({
      title: 'Driver handbook',
      body: 'Read the latest updates.',
      channels: ['push'],
      recipients: [{ userId: 'd-1', audience: 'driver' }],
      acknowledgeInactiveRecipients: false,
      actions: { rider: 'route', driver: 'url' },
      routes: { rider: '', driver: '/dashboard' },
      externalUrls: {
        rider: '',
        driver: '  https://ecoride.mw/drivers/handbook  ',
      },
      widgets: {
        rider: sampleDriverWidgetRequest(),
        driver: sampleDriverWidgetRequest(),
      },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
      createId: () => 'req-driver-url',
    });

    expect(batches).toEqual([
      {
        clientRequestId: 'req-driver-url',
        title: 'Driver handbook',
        body: 'Read the latest updates.',
        channels: ['push'],
        recipients: [{ userId: 'd-1', audience: 'driver' }],
        acknowledgeInactiveRecipients: false,
        riderContextRoute: undefined,
        riderExternalUrl: undefined,
        riderActionType: undefined,
        riderWidget: undefined,
        driverContextRoute: undefined,
        driverExternalUrl: 'https://ecoride.mw/drivers/handbook',
        driverActionType: 'url',
        driverWidget: undefined,
      },
    ]);
  });

  it('maps driver widget payload to driverActionType and driverWidget and scopes mixed batches', () => {
    const driverWidget = sampleDriverWidgetRequest();
    const riderWidget: AdminMessageWidget = {
      schemaVersion: 1,
      primaryAction: { kind: 'dismiss', label: 'Close' },
      blocks: [{ type: 'text', style: 'body', text: 'Rider note' }],
    };

    const batches = buildCampaignBatches({
      title: 'Mixed campaign',
      body: 'Check your app.',
      channels: ['push'],
      recipients: [
        { userId: 'r-1', audience: 'rider' },
        { userId: 'd-1', audience: 'driver' },
      ],
      acknowledgeInactiveRecipients: false,
      actions: { rider: 'url', driver: 'widget' },
      routes: { rider: '/wallet', driver: '/dashboard' },
      externalUrls: { rider: 'https://ecoride.mw/rider', driver: '' },
      widgets: { rider: riderWidget, driver: driverWidget },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
      batchSize: 1,
      createId: (() => {
        let i = 0;
        return () => `req-${++i}`;
      })(),
    });

    expect(batches).toHaveLength(2);
    // Batch 1 has rider only: driver fields must be omitted.
    expect(batches[0]).toMatchObject({
      clientRequestId: 'req-1',
      riderActionType: 'url',
      riderExternalUrl: 'https://ecoride.mw/rider',
      riderWidget: undefined,
      driverActionType: undefined,
      driverExternalUrl: undefined,
      driverWidget: undefined,
    });
    // Batch 2 has driver only: rider fields must be omitted, driver widget mapped.
    expect(batches[1]).toMatchObject({
      clientRequestId: 'req-2',
      riderActionType: undefined,
      riderExternalUrl: undefined,
      riderWidget: undefined,
      driverActionType: 'widget',
      driverExternalUrl: undefined,
      driverContextRoute: undefined,
      driverWidget,
    });
  });

  it('formats sent campaign push-opens summary for driver URL, driver widget, and driver /update-app', () => {
    expect(
      formatCampaignPushOpens({
        driverExternalUrl: 'https://ecoride.mw/drivers',
        driverActionType: 'url',
      }),
    ).toBe('driver URL https://ecoride.mw/drivers');

    expect(
      formatCampaignPushOpens({
        driverActionType: 'widget',
        driverWidget: sampleDriverWidgetRequest(),
      }),
    ).toBe('driver widget (3 blocks, button opens /dashboard)');

    expect(
      formatCampaignPushOpens({
        driverContextRoute: '/update-app',
      }),
    ).toBe('driver app store (update app)');
  });
});

describe('Driver URL and widget draft persistence (#346)', () => {
  it('saves and restores driver URL and driver widget content through JSON', () => {
    const driverWidgetSnapshot = widgetDraftToSnapshot(
      sampleDriverWidgetDraft(),
    );
    const state: MessageDraftState = {
      audience: 'driver',
      channels: ['push'],
      routes: { driver: '/dashboard', rider: '' },
      riderAction: { type: 'route', externalUrl: '' },
      driverAction: {
        type: 'widget',
        externalUrl: 'https://ecoride.mw/driver-offer',
      },
      widget: {
        blocks: [],
        actionKind: 'dismiss',
        dismissLabel: 'Got it',
        routeLabel: 'Go there',
        route: '',
      },
      driverWidget: driverWidgetSnapshot,
      title: 'Bonus weekend',
      body: 'Earn more on every trip.',
      recipients: emptyRecipientRule(),
    };

    const serialized = serializeMessageDraft(state);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(serialized.payload.v).toBe(2);

    const restored = parseMessageDraft(JSON.parse(serialized.json));
    expect(restored).toEqual({ ok: true, state });

    if (!restored.ok || !restored.state.driverWidget) return;
    const rebuiltDraft = widgetDraftFromSnapshot(restored.state.driverWidget);
    expect(validateWidgetDraft(rebuiltDraft).valid).toBe(true);
    expect(widgetDraftToRequest(rebuiltDraft)).toEqual(
      sampleDriverWidgetRequest(),
    );
  });
});
