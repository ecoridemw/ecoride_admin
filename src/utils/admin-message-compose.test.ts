import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import api, {
  getAdminMessageRoutes,
  normalizeAdminMessageCampaignPreview,
  normalizeAdminMessageRouteCatalog,
  previewAdminMessageCampaign,
  type AdminMessageCampaignPreview,
  type AdminMessageWidget,
} from '../api';
import {
  buildCampaignBatches,
  buildCampaignPreviewBatches,
  buildPushDestinationOptions,
  computeConfirmAttemptSummary,
  DRIVER_URL_LOOKUP_ERROR,
  DRIVER_URL_UNSUPPORTED_ERROR,
  fetchCampaignExclusionPreview,
  formatConfirmQueueSummary,
  isDriverUrlActionBlocked,
  isRateAppEligibilityBlocked,
  resolveDriverUrlSupport,
  resolveWidgetSupport,
  shouldFetchExclusionPreview,
  verifyDriverUrlCampaignSupport,
} from './admin-message-compose';
import { adminQueryKeys } from './admin-query';
import {
  emptyRecipientRule,
  parseMessageDraft,
  serializeMessageDraft,
  type MessageDraftState,
} from './message-draft';

afterEach(() => vi.restoreAllMocks());

describe('Rate-app preview API contract and audience filtering', () => {
  it('posts only the API contract fields to /admin/messages/rate-app/preview', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        totalRecipients: 2,
        eligibleCount: 1,
        excludedCount: 1,
        excludedPositiveCount: 1,
        excludedFrictionCooldownCount: 0,
        excludedRecentRateAppCount: 0,
        excludedByReason: { positive: 1 },
      },
    });

    const preview = await previewAdminMessageCampaign({
      channels: ['push', 'sms'],
      riderActionType: 'rate_app',
      recipients: [
        { userId: 'r-1', audience: 'rider' },
        { userId: 'r-2', audience: 'rider' },
      ],
      excludePositiveReviewUsers: true,
      excludeFrictionCooldownUsers: false,
      excludeRecentRateAppDays: 90,
    });

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      '/admin/messages/rate-app/preview',
      {
        recipients: [
          { userId: 'r-1', audience: 'rider' },
          { userId: 'r-2', audience: 'rider' },
        ],
        excludePositiveReviewUsers: true,
        excludeFrictionCooldownUsers: false,
        excludeRecentRateAppDays: 90,
      },
      { signal: undefined },
    );
    expect(preview).toEqual({
      eligibleCount: 1,
      excludedCount: 1,
      reasons: [{ reason: 'positive', count: 1 }],
    });
  });

  it('normalizes excludedFrictionCooldownCount and totalRecipients from the API contract', () => {
    expect(
      normalizeAdminMessageCampaignPreview({
        totalRecipients: 10,
        excludedCount: 4,
        excludedPositiveCount: 1,
        excludedFrictionCooldownCount: 2,
        excludedRecentRateAppCount: 1,
      }),
    ).toEqual({
      eligibleCount: 6,
      excludedCount: 4,
      reasons: [
        { reason: 'positive', count: 1 },
        { reason: 'friction_cooldown', count: 2 },
        { reason: 'recent_rate_app', count: 1 },
      ],
    });
  });

  it('previews only audiences receiving rate_app and skips when push is unselected', async () => {
    const mixedRecipients = [
      { userId: 'r-1', audience: 'rider' as const },
      { userId: 'd-1', audience: 'driver' as const },
      { userId: 'r-2', audience: 'rider' as const },
    ];

    const riderOnlyBatches = buildCampaignPreviewBatches({
      channels: ['push', 'sms'],
      recipients: mixedRecipients,
      actions: { rider: 'rate_app', driver: 'route' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    });
    expect(riderOnlyBatches).toHaveLength(1);
    expect(riderOnlyBatches[0].recipients).toEqual([
      { userId: 'r-1', audience: 'rider' },
      { userId: 'r-2', audience: 'rider' },
    ]);

    const driverOnlyBatches = buildCampaignPreviewBatches({
      channels: ['push'],
      recipients: mixedRecipients,
      actions: { rider: 'url', driver: 'rate_app' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: false,
      },
    });
    expect(driverOnlyBatches).toHaveLength(1);
    expect(driverOnlyBatches[0].recipients).toEqual([
      { userId: 'd-1', audience: 'driver' },
    ]);

    const bothBatches = buildCampaignPreviewBatches({
      channels: ['push'],
      recipients: mixedRecipients,
      actions: { rider: 'rate_app', driver: 'rate_app' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    });
    expect(bothBatches).toHaveLength(1);
    expect(bothBatches[0].recipients).toEqual(mixedRecipients);

    const smsOnlyBatches = buildCampaignPreviewBatches({
      channels: ['sms', 'email'],
      recipients: mixedRecipients,
      actions: { rider: 'rate_app', driver: 'rate_app' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    });
    expect(smsOnlyBatches).toEqual([]);

    const post = vi.spyOn(api, 'post');
    expect(
      await fetchCampaignExclusionPreview({
        channels: ['sms'],
        recipients: mixedRecipients,
        actions: { rider: 'rate_app', driver: 'rate_app' },
        rateAppExclusions: {
          excludePositive: true,
          excludeFrictionCooldown: true,
        },
      }),
    ).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('batches over 500 filtered rate-app recipients after excluding ordinary audiences', () => {
    const recipients = [
      ...Array.from({ length: 300 }, (_, index) => ({
        userId: `r-${index}`,
        audience: 'rider' as const,
      })),
      ...Array.from({ length: 502 }, (_, index) => ({
        userId: `d-${index}`,
        audience: 'driver' as const,
      })),
    ];

    const batches = buildCampaignPreviewBatches({
      channels: ['push'],
      recipients,
      actions: { rider: 'route', driver: 'rate_app' },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    });

    expect(batches).toHaveLength(2);
    expect(batches[0].recipients).toHaveLength(500);
    expect(batches[1].recipients).toHaveLength(2);
    expect(
      batches.every((batch) =>
        batch.recipients.every((recipient) => recipient.audience === 'driver'),
      ),
    ).toBe(true);
  });
});

describe('Confirmed delivery attempt counts across push, SMS, email, and mixed audiences', () => {
  const hundredRiders = Array.from({ length: 100 }, (_, index) => ({
    audience: 'rider' as const,
    userId: `r-${index}`,
  }));
  const twentyExcluded: AdminMessageCampaignPreview = {
    eligibleCount: 80,
    excludedCount: 20,
    reasons: [{ reason: 'positive', count: 20 }],
  };

  it('keeps SMS and email at full selection when push has rate-app exclusions', () => {
    expect(
      computeConfirmAttemptSummary({
        recipients: hundredRiders,
        channels: ['push'],
        actions: { rider: 'rate_app', driver: 'route' },
        preview: twentyExcluded,
      }),
    ).toEqual({
      selectedRecipients: 100,
      rateAppRecipients: 100,
      confirmedPushRecipients: 80,
      nonPushChannelCount: 0,
      totalAttempts: 80,
    });

    expect(
      computeConfirmAttemptSummary({
        recipients: hundredRiders,
        channels: ['push', 'sms'],
        actions: { rider: 'rate_app', driver: 'route' },
        preview: twentyExcluded,
      }).totalAttempts,
    ).toBe(180);

    expect(
      computeConfirmAttemptSummary({
        recipients: hundredRiders,
        channels: ['push', 'sms', 'email'],
        actions: { rider: 'rate_app', driver: 'route' },
        preview: twentyExcluded,
      }).totalAttempts,
    ).toBe(280);
  });

  it('keeps ordinary audience push recipients in push totals when only one audience uses rate_app', () => {
    const mixed = [
      ...Array.from({ length: 60 }, () => ({ audience: 'rider' as const })),
      ...Array.from({ length: 40 }, () => ({ audience: 'driver' as const })),
    ];
    const summary = computeConfirmAttemptSummary({
      recipients: mixed,
      channels: ['push', 'sms'],
      actions: { rider: 'rate_app', driver: 'route' },
      preview: {
        eligibleCount: 45,
        excludedCount: 15,
        reasons: [{ reason: 'positive', count: 15 }],
      },
    });

    expect(summary).toEqual({
      selectedRecipients: 100,
      rateAppRecipients: 60,
      confirmedPushRecipients: 85,
      nonPushChannelCount: 1,
      totalAttempts: 185,
    });

    expect(
      formatConfirmQueueSummary({
        selectedCount: 100,
        rateAppActive: true,
        preview: {
          eligibleCount: 80,
          excludedCount: 20,
          reasons: [{ reason: 'positive', count: 20 }],
        },
        rateAppRecipientCount: 100,
        nonPushChannelCount: 1,
      }),
    ).toBe(
      '100 selected recipients in 1 batch of up to 500. 80 eligible for push; rate-app filters do not exclude SMS or email.',
    );
  });
});

describe('Widget support and rate-app eligibility gating', () => {
  it('never infers driver widget support from riderWidgetEnabled and preserves explicit false', () => {
    expect(
      resolveWidgetSupport(
        { rider: [], driver: [], riderWidgetEnabled: true },
        'driver',
      ),
    ).toBe('unknown');
    expect(
      resolveWidgetSupport(
        { rider: [], driver: [], riderWidgetEnabled: true },
        'rider',
      ),
    ).toBe('enabled');

    expect(
      resolveWidgetSupport(
        {
          rider: [],
          driver: [],
          riderWidgetEnabled: true,
          driverWidgetEnabled: false,
        },
        'driver',
      ),
    ).toBe('disabled');
    expect(
      resolveWidgetSupport(
        {
          rider: [],
          driver: [],
          riderWidgetEnabled: false,
          driverWidgetEnabled: true,
        },
        'driver',
      ),
    ).toBe('enabled');
    expect(
      resolveWidgetSupport(
        {
          rider: [],
          driver: [],
          riderWidgetEnabled: true,
          driverWidgetEnabled: true,
        },
        'driver',
        { isPending: true },
      ),
    ).toBe('unknown');
    expect(
      resolveWidgetSupport(
        {
          rider: [],
          driver: [],
          riderWidgetEnabled: true,
          driverWidgetEnabled: true,
        },
        'driver',
        { isError: true },
      ),
    ).toBe('unknown');
  });

  it('blocks sending when rate-app eligibility is pending, errored, or unavailable (null)', () => {
    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: false,
        isFetching: false,
        isError: false,
        preview: null,
      }),
    ).toBe(true);

    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: false,
        isFetching: false,
        isError: true,
        preview: undefined,
      }),
    ).toBe(true);

    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: false,
        isFetching: true,
        isError: false,
        preview: { eligibleCount: 10, excludedCount: 0, reasons: [] },
      }),
    ).toBe(true);

    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: true,
        hasStartedSending: false,
        isPending: false,
        isFetching: false,
        isError: false,
        preview: { eligibleCount: 0, excludedCount: 10, reasons: [] },
      }),
    ).toBe(false);

    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: true,
        hasStartedSending: true,
        isPending: false,
        isFetching: false,
        isError: false,
        preview: { eligibleCount: 8, excludedCount: 2, reasons: [] },
      }),
    ).toBe(false);

    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: false,
        hasStartedSending: false,
        isPending: true,
        isFetching: true,
        isError: true,
        preview: null,
      }),
    ).toBe(false);
  });

  it('refreshes exclusion preview on every new confirmation within 30s and freezes once sending starts', async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          gcTime: 10 * 60_000,
          refetchOnMount: false,
          refetchOnWindowFocus: false,
          retry: false,
        },
      },
    });

    const previewInput = {
      channels: ['push' as const],
      recipients: [{ userId: 'r-1', audience: 'rider' as const }],
      actions: { rider: 'rate_app' as const, driver: 'route' as const },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
    };
    const queryKey = adminQueryKeys.messages.campaignPreview(previewInput);

    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          eligibleCount: 1,
          excludedCount: 0,
          excludedByReason: {},
        },
      })
      .mockResolvedValueOnce({
        data: {
          eligibleCount: 0,
          excludedCount: 1,
          excludedByReason: { recent_rate_app: 1 },
        },
      });

    const observer = new QueryObserver<AdminMessageCampaignPreview | null>(
      queryClient,
      {
        queryKey,
        queryFn: ({ signal }) =>
          fetchCampaignExclusionPreview(previewInput, signal),
        enabled: shouldFetchExclusionPreview({
          confirming: true,
          rateAppActive: true,
          recipientCount: 1,
          hasStartedSending: false,
        }),
        staleTime: 0,
        gcTime: 0,
        refetchOnMount: 'always',
        retry: false,
      },
    );

    const unsubscribe = observer.subscribe(() => {});
    const firstResult = await observer.refetch();
    expect(firstResult.data).toEqual({
      eligibleCount: 1,
      excludedCount: 0,
      reasons: [],
    });
    expect(post).toHaveBeenCalledTimes(1);

    // Close confirmation and reopen within the 30s global cache window.
    observer.setOptions({
      queryKey,
      queryFn: ({ signal }) =>
        fetchCampaignExclusionPreview(previewInput, signal),
      enabled: shouldFetchExclusionPreview({
        confirming: false,
        rateAppActive: true,
        recipientCount: 1,
        hasStartedSending: false,
      }),
      staleTime: 0,
      gcTime: 0,
      refetchOnMount: 'always',
      retry: false,
    });
    queryClient.removeQueries({ queryKey, exact: true });

    observer.setOptions({
      queryKey,
      queryFn: ({ signal }) =>
        fetchCampaignExclusionPreview(previewInput, signal),
      enabled: shouldFetchExclusionPreview({
        confirming: true,
        rateAppActive: true,
        recipientCount: 1,
        hasStartedSending: false,
      }),
      staleTime: 0,
      gcTime: 0,
      refetchOnMount: 'always',
      retry: false,
    });

    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(2);
      expect(observer.getCurrentResult().data).toEqual({
        eligibleCount: 0,
        excludedCount: 1,
        reasons: [{ reason: 'recent_rate_app', count: 1 }],
      });
    });

    // Freeze once sending starts (including partial-batch retry).
    observer.setOptions({
      queryKey,
      queryFn: ({ signal }) =>
        fetchCampaignExclusionPreview(previewInput, signal),
      enabled: shouldFetchExclusionPreview({
        confirming: true,
        rateAppActive: true,
        recipientCount: 1,
        hasStartedSending: true,
      }),
      staleTime: 0,
      gcTime: 0,
      refetchOnMount: 'always',
      retry: false,
    });

    expect(post).toHaveBeenCalledTimes(2);
    expect(
      isRateAppEligibilityBlocked({
        rateAppActive: true,
        hasStartedSending: true,
        isPending: observer.getCurrentResult().isPending,
        isFetching: observer.getCurrentResult().isFetching,
        isError: observer.getCurrentResult().isError,
        preview: observer.getCurrentResult().data,
      }),
    ).toBe(false);

    unsubscribe();
    queryClient.clear();
  });
});

describe('Driver URL rollout gating and intent preservation', () => {
  it('preserves absence and non-boolean driverWidgetEnabled during route catalog normalization', async () => {
    const absent = normalizeAdminMessageRouteCatalog({
      rider: [{ path: '/wallet', label: 'Wallet', group: 'Account', backRoute: null, isTab: true, requiresActiveRide: false }],
      driver: [],
      riderWidgetEnabled: true,
    });
    expect(absent.riderWidgetEnabled).toBe(true);
    expect(absent.driverWidgetEnabled).toBeUndefined();
    expect('driverWidgetEnabled' in absent).toBe(false);

    const nonBoolean = normalizeAdminMessageRouteCatalog({
      rider: [],
      driver: [],
      riderWidgetEnabled: true,
      driverWidgetEnabled: null,
    });
    expect(nonBoolean.driverWidgetEnabled).toBeUndefined();

    const explicitFalse = normalizeAdminMessageRouteCatalog({
      rider: [],
      driver: [],
      riderWidgetEnabled: true,
      driverWidgetEnabled: false,
    });
    expect(explicitFalse.driverWidgetEnabled).toBe(false);

    const explicitTrue = normalizeAdminMessageRouteCatalog({
      rider: [],
      driver: [],
      riderWidgetEnabled: false,
      driverWidgetEnabled: true,
    });
    expect(explicitTrue.driverWidgetEnabled).toBe(true);

    const get = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        rider: [],
        driver: [],
        riderWidgetEnabled: true,
        driverWidgetEnabled: 'true',
      },
    });
    const fetched = await getAdminMessageRoutes();
    expect(get).toHaveBeenCalledWith('/admin/messages/routes');
    expect(fetched.driverWidgetEnabled).toBeUndefined();
  });

  it('handles absent, false, and true driverWidgetEnabled and unavailable catalogs without inferring from riderWidgetEnabled', () => {
    const olderCatalog = { rider: [], driver: [], riderWidgetEnabled: true };
    expect(resolveDriverUrlSupport(olderCatalog)).toBe('unsupported');
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: true,
        catalog: olderCatalog,
        isPending: false,
        isFetching: false,
        isError: false,
      }),
    ).toBe(true);

    const falseFlagCatalog = {
      rider: [],
      driver: [],
      riderWidgetEnabled: true,
      driverWidgetEnabled: false,
    };
    expect(resolveWidgetSupport(falseFlagCatalog, 'driver')).toBe('disabled');
    expect(resolveDriverUrlSupport(falseFlagCatalog)).toBe('supported');
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: true,
        catalog: falseFlagCatalog,
        isPending: false,
        isFetching: false,
        isError: false,
      }),
    ).toBe(false);

    const trueFlagCatalog = {
      rider: [],
      driver: [],
      riderWidgetEnabled: false,
      driverWidgetEnabled: true,
    };
    expect(resolveDriverUrlSupport(trueFlagCatalog)).toBe('supported');
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: true,
        catalog: trueFlagCatalog,
        isPending: false,
        isFetching: false,
        isError: false,
      }),
    ).toBe(false);

    expect(resolveDriverUrlSupport(undefined)).toBe('unknown');
    expect(
      resolveDriverUrlSupport(trueFlagCatalog, { isPending: true }),
    ).toBe('unknown');
    expect(
      resolveDriverUrlSupport(trueFlagCatalog, { isFetching: true }),
    ).toBe('unknown');
    expect(resolveDriverUrlSupport(trueFlagCatalog, { isError: true })).toBe(
      'unknown',
    );
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: true,
        catalog: trueFlagCatalog,
        isPending: false,
        isFetching: true,
        isError: false,
      }),
    ).toBe(true);
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: true,
        catalog: trueFlagCatalog,
        isPending: false,
        isFetching: false,
        isError: true,
      }),
    ).toBe(true);

    // Normal, rider-only, and already-started campaigns remain unblocked.
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: false,
        catalog: olderCatalog,
        isPending: true,
        isFetching: true,
        isError: true,
      }),
    ).toBe(false);
    expect(
      isDriverUrlActionBlocked({
        driverUrlActive: true,
        hasStartedSending: true,
        catalog: trueFlagCatalog,
        isPending: false,
        isFetching: true,
        isError: false,
      }),
    ).toBe(false);
  });

  it('verifies support using the current catalog before issuing a driver-URL campaign', async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { staleTime: 30_000, retry: false },
      },
    });
    queryClient.setQueryData(adminQueryKeys.messages.routes, {
      rider: [],
      driver: [],
      riderWidgetEnabled: true,
      driverWidgetEnabled: true,
    });

    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce({
        data: { rider: [], driver: [], riderWidgetEnabled: true },
      })
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({
        data: {
          rider: [],
          driver: [],
          riderWidgetEnabled: true,
          driverWidgetEnabled: false,
        },
      })
      .mockResolvedValueOnce({
        data: {
          rider: [],
          driver: [],
          riderWidgetEnabled: false,
          driverWidgetEnabled: true,
        },
      });

    const loadCurrentCatalog = () =>
      queryClient.fetchQuery({
        queryKey: adminQueryKeys.messages.routes,
        queryFn: getAdminMessageRoutes,
        staleTime: 0,
        retry: false,
      });

    await expect(
      verifyDriverUrlCampaignSupport(loadCurrentCatalog),
    ).rejects.toThrow(DRIVER_URL_UNSUPPORTED_ERROR);

    await expect(
      verifyDriverUrlCampaignSupport(loadCurrentCatalog),
    ).rejects.toThrow(DRIVER_URL_LOOKUP_ERROR);

    const falseCatalog =
      await verifyDriverUrlCampaignSupport(loadCurrentCatalog);
    expect(falseCatalog.driverWidgetEnabled).toBe(false);

    const trueCatalog =
      await verifyDriverUrlCampaignSupport(loadCurrentCatalog);
    expect(trueCatalog.driverWidgetEnabled).toBe(true);

    expect(get).toHaveBeenCalledTimes(4);
    queryClient.clear();
  });

  it('preserves intended driver URL selection and leaves normal and rider-only routing intact', () => {
    expect(
      buildPushDestinationOptions('driver', false, false).map(
        (item) => item.value,
      ),
    ).toEqual(['route', 'rate_app']);
    expect(
      buildPushDestinationOptions('driver', false, true).map(
        (item) => item.value,
      ),
    ).toEqual(['route', 'url', 'rate_app']);

    const state: MessageDraftState = {
      audience: 'driver',
      channels: ['push'],
      routes: { driver: '/dashboard', rider: '' },
      riderAction: { type: 'route', externalUrl: '' },
      driverAction: {
        type: 'url',
        externalUrl: 'https://ecoride.mw/driver-bonus',
      },
      widget: {
        blocks: [],
        actionKind: 'dismiss',
        dismissLabel: 'Got it',
        routeLabel: 'Go there',
        route: '',
      },
      title: 'Driver bonus',
      body: 'Open the guide.',
      recipients: emptyRecipientRule(),
    };
    const serialized = serializeMessageDraft(state);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(parseMessageDraft(JSON.parse(serialized.json))).toEqual({
      ok: true,
      state,
    });

    const emptyWidget: AdminMessageWidget = {
      schemaVersion: 1,
      primaryAction: { kind: 'dismiss', label: 'Got it' },
      blocks: [{ type: 'text', style: 'body', text: 'Note' }],
    };
    const riderOnlyUrlAndDriverRoute = buildCampaignBatches({
      title: 'Mixed update',
      body: 'Details inside.',
      channels: ['push'],
      recipients: [
        { userId: 'r-1', audience: 'rider' },
        { userId: 'd-1', audience: 'driver' },
      ],
      acknowledgeInactiveRecipients: false,
      actions: { rider: 'url', driver: 'route' },
      routes: { rider: '', driver: '/dashboard' },
      externalUrls: {
        rider: 'https://ecoride.mw/rider-offer',
        driver: 'https://ecoride.mw/driver-bonus',
      },
      widgets: { rider: emptyWidget, driver: emptyWidget },
      rateAppExclusions: {
        excludePositive: true,
        excludeFrictionCooldown: true,
      },
      createId: () => 'req-mixed',
    });
    expect(riderOnlyUrlAndDriverRoute[0]).toMatchObject({
      riderActionType: 'url',
      riderExternalUrl: 'https://ecoride.mw/rider-offer',
      driverActionType: undefined,
      driverExternalUrl: undefined,
      driverContextRoute: '/dashboard',
    });
  });
});
