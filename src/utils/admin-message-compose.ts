import {
  getUserFacingError,
  previewAdminMessageCampaign,
  UserFacingError,
  type AdminMessageActionType,
  type AdminMessageAppRoute,
  type AdminMessageCampaign,
  type AdminMessageCampaignPreview,
  type AdminMessageExclusionReasonCount,
  type AdminMessageRouteCatalog,
  type AdminMessageWidget,
  type CreateAdminMessageCampaignRequest,
  type PreviewAdminMessageCampaignRequest,
} from '../api';
import { createRequestId } from './request-id';

export type AdminMessageAudience = 'driver' | 'rider';
export type AdminMessageChannel = 'push' | 'sms' | 'email';

export const ADMIN_MESSAGE_CAMPAIGN_BATCH_SIZE = 500;

export const DEFAULT_RATE_APP_EXCLUSIONS = {
  excludePositive: true,
  excludeFrictionCooldown: true,
} as const;

export const EXTERNAL_URL_ERROR =
  'Enter a complete HTTPS URL without credentials (up to 2048 characters).';

/** Validates an optional HTTPS URL push destination for either audience. */
export function validateExternalUrl(value: string | undefined): string {
  if (value === undefined) return '';
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' &&
      url.hostname &&
      !url.username &&
      !url.password &&
      trimmed.length <= 2048
      ? ''
      : EXTERNAL_URL_ERROR;
  } catch {
    return EXTERNAL_URL_ERROR;
  }
}

export type WidgetSupportStatus = 'enabled' | 'disabled' | 'unknown';
export type DriverUrlSupportStatus = 'supported' | 'unsupported' | 'unknown';

export const DRIVER_URL_UNSUPPORTED_ERROR =
  'Driver URL destinations are not supported by this API yet. Choose another push destination to continue.';

export const DRIVER_URL_LOOKUP_ERROR =
  'Unable to confirm whether driver URL destinations are supported on the API. Choose another push destination to continue.';

/**
 * Resolves widget availability for an audience from `GET /admin/messages/routes`
 * without inferring driver support from `riderWidgetEnabled`.
 */
export function resolveWidgetSupport(
  catalog: AdminMessageRouteCatalog | undefined,
  audience: AdminMessageAudience,
  options?: { isPending?: boolean; isError?: boolean },
): WidgetSupportStatus {
  if (options?.isPending || options?.isError || !catalog) {
    return 'unknown';
  }
  const flag =
    audience === 'driver'
      ? catalog.driverWidgetEnabled
      : catalog.riderWidgetEnabled;
  if (flag === true) return 'enabled';
  if (flag === false) return 'disabled';
  return 'unknown';
}

/**
 * Resolves driver HTTPS URL support from `GET /admin/messages/routes`.
 * The companion API added `driverWidgetEnabled` in the same rollout as driver URL
 * support, so any supplied boolean (`true` or `false`) confirms driver URL support,
 * while absence, loading, or lookup failure leaves support unavailable.
 */
export function resolveDriverUrlSupport(
  catalog: AdminMessageRouteCatalog | undefined,
  options?: { isPending?: boolean; isFetching?: boolean; isError?: boolean },
): DriverUrlSupportStatus {
  if (
    options?.isPending ||
    options?.isFetching ||
    options?.isError ||
    !catalog
  ) {
    return 'unknown';
  }
  return typeof catalog.driverWidgetEnabled === 'boolean'
    ? 'supported'
    : 'unsupported';
}

/**
 * Blocks review/send for a driver-URL campaign whenever support cannot be confirmed
 * from a non-loading, non-errored catalog with a boolean `driverWidgetEnabled` flag.
 */
export function isDriverUrlActionBlocked(input: {
  driverUrlActive: boolean;
  hasStartedSending?: boolean;
  catalog: AdminMessageRouteCatalog | undefined;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
}): boolean {
  if (!input.driverUrlActive || input.hasStartedSending) {
    return false;
  }
  return (
    resolveDriverUrlSupport(input.catalog, {
      isPending: input.isPending,
      isFetching: input.isFetching,
      isError: input.isError,
    }) !== 'supported'
  );
}

/**
 * Fetches and verifies the current route catalog before issuing a driver-URL campaign
 * so a stale or unavailable response cannot authorize silent fallback.
 */
export async function verifyDriverUrlCampaignSupport(
  loadCatalog: () => Promise<AdminMessageRouteCatalog>,
): Promise<AdminMessageRouteCatalog> {
  let catalog: AdminMessageRouteCatalog;
  try {
    catalog = await loadCatalog();
  } catch (error) {
    throw new UserFacingError(
      getUserFacingError(error, DRIVER_URL_LOOKUP_ERROR),
    );
  }
  if (resolveDriverUrlSupport(catalog) !== 'supported') {
    throw new UserFacingError(DRIVER_URL_UNSUPPORTED_ERROR);
  }
  return catalog;
}

/**
 * Whether widget messages are enabled for an audience.
 * Uses the audience-specific flag when present; falls back to `riderWidgetEnabled`
 * for drivers if the API exposes a single shared flag.
 */
export function resolveWidgetEnabled(
  catalog: AdminMessageRouteCatalog | undefined,
  audience: AdminMessageAudience,
): boolean {
  if (!catalog) return false;
  if (audience === 'driver' && catalog.driverWidgetEnabled !== undefined) {
    return catalog.driverWidgetEnabled === true;
  }
  return catalog.riderWidgetEnabled === true;
}

/** A widget tab chosen before its flag was turned off falls back to a route. */
export function resolveEffectiveAction(
  requested: AdminMessageActionType,
  widgetEnabled: boolean,
): AdminMessageActionType {
  return requested === 'widget' && !widgetEnabled ? 'route' : requested;
}

/** Push destination tabs for an audience, inside the compose panel. */
export function buildPushDestinationOptions(
  audience: AdminMessageAudience,
  widgetEnabled: boolean,
  urlEnabled = true,
): Array<{ value: AdminMessageActionType; label: string }> {
  return [
    {
      value: 'route',
      label: audience === 'rider' ? 'Rider app route' : 'Driver app route',
    },
    ...(urlEnabled ? [{ value: 'url' as const, label: 'HTTPS URL' }] : []),
    ...(widgetEnabled ? [{ value: 'widget' as const, label: 'Widget' }] : []),
    { value: 'rate_app', label: 'Rate app' },
  ];
}

/**
 * Widget buttons cannot open the store action or active-ride pages
 * (the dialog never shows mid-ride).
 */
export function filterWidgetButtonRoutes(
  routes: AdminMessageAppRoute[] | undefined,
): AdminMessageAppRoute[] {
  return (routes ?? []).filter(
    (route) => route.path !== '/update-app' && !route.requiresActiveRide,
  );
}

export interface BuildCampaignBatchesInput {
  title: string;
  body: string;
  channels: AdminMessageChannel[];
  recipients: Array<{ userId: string; audience: AdminMessageAudience }>;
  acknowledgeInactiveRecipients: boolean;
  actions: Record<AdminMessageAudience, AdminMessageActionType>;
  routes: Record<AdminMessageAudience, string>;
  externalUrls: Record<AdminMessageAudience, string>;
  widgets: Record<AdminMessageAudience, AdminMessageWidget>;
  rateAppExclusions: {
    excludePositive: boolean;
    excludeFrictionCooldown: boolean;
  };
  batchSize?: number;
  createId?: () => string;
}

/**
 * Builds the batched `POST /admin/messages/campaigns` request payloads.
 * Audience-specific push fields are scoped to batches containing that audience.
 */
export function buildCampaignBatches(
  input: BuildCampaignBatchesInput,
): CreateAdminMessageCampaignRequest[] {
  const batchSize = input.batchSize ?? ADMIN_MESSAGE_CAMPAIGN_BATCH_SIZE;
  const createId = input.createId ?? createRequestId;
  const pushSelected = input.channels.includes('push');
  const title = input.title.trim();
  const body = input.body.trim();

  const totalBatches = Math.ceil(input.recipients.length / batchSize);
  return Array.from({ length: totalBatches }, (_, index) => {
    const recipients = input.recipients.slice(
      index * batchSize,
      (index + 1) * batchSize,
    );
    const hasRider = recipients.some(
      (recipient) => recipient.audience === 'rider',
    );
    const hasDriver = recipients.some(
      (recipient) => recipient.audience === 'driver',
    );

    const riderAction = pushSelected && hasRider ? input.actions.rider : null;
    const driverAction =
      pushSelected && hasDriver ? input.actions.driver : null;
    const hasRateApp =
      riderAction === 'rate_app' || driverAction === 'rate_app';

    return {
      clientRequestId: createId(),
      title,
      body,
      channels: input.channels,
      recipients,
      acknowledgeInactiveRecipients: input.acknowledgeInactiveRecipients,
      riderContextRoute:
        riderAction === 'route' ? input.routes.rider || undefined : undefined,
      riderExternalUrl:
        riderAction === 'url' ? input.externalUrls.rider.trim() : undefined,
      riderActionType:
        riderAction && riderAction !== 'route' ? riderAction : undefined,
      riderWidget: riderAction === 'widget' ? input.widgets.rider : undefined,
      driverContextRoute:
        driverAction === 'route' ? input.routes.driver || undefined : undefined,
      driverExternalUrl:
        driverAction === 'url' ? input.externalUrls.driver.trim() : undefined,
      driverActionType:
        driverAction && driverAction !== 'route' ? driverAction : undefined,
      driverWidget:
        driverAction === 'widget' ? input.widgets.driver : undefined,
      ...(hasRateApp
        ? {
            excludePositiveReviewUsers: input.rateAppExclusions.excludePositive,
            excludeFrictionCooldownUsers:
              input.rateAppExclusions.excludeFrictionCooldown,
          }
        : {}),
    };
  });
}

export interface BuildCampaignPreviewInput {
  channels: AdminMessageChannel[];
  recipients: Array<{ userId: string; audience: AdminMessageAudience }>;
  actions: Record<AdminMessageAudience, AdminMessageActionType>;
  rateAppExclusions: {
    excludePositive: boolean;
    excludeFrictionCooldown: boolean;
  };
  batchSize?: number;
}

/**
 * Filters to recipients whose audience has `rate_app` selected when push is enabled,
 * then splits the rate-app preview lookup into batches of at most 500 recipients.
 */
export function buildCampaignPreviewBatches(
  input: BuildCampaignPreviewInput,
): PreviewAdminMessageCampaignRequest[] {
  if (!input.channels.includes('push')) return [];

  const batchSize = input.batchSize ?? ADMIN_MESSAGE_CAMPAIGN_BATCH_SIZE;
  const rateAppRecipients = input.recipients.filter(
    (recipient) => input.actions[recipient.audience] === 'rate_app',
  );
  const totalBatches = Math.ceil(rateAppRecipients.length / batchSize);

  return Array.from({ length: totalBatches }, (_, index) => {
    const recipients = rateAppRecipients.slice(
      index * batchSize,
      (index + 1) * batchSize,
    );
    const hasRider = recipients.some(
      (recipient) => recipient.audience === 'rider',
    );
    const hasDriver = recipients.some(
      (recipient) => recipient.audience === 'driver',
    );

    const riderActionType =
      hasRider && input.actions.rider === 'rate_app'
        ? ('rate_app' as const)
        : undefined;
    const driverActionType =
      hasDriver && input.actions.driver === 'rate_app'
        ? ('rate_app' as const)
        : undefined;

    return {
      recipients,
      riderActionType,
      driverActionType,
      excludePositiveReviewUsers: input.rateAppExclusions.excludePositive,
      excludeFrictionCooldownUsers:
        input.rateAppExclusions.excludeFrictionCooldown,
    };
  });
}

/**
 * Combines per-batch preview responses into one total.
 * Returns null if any batch returned null (API did not return exclusion counts).
 */
export function mergeCampaignPreviews(
  previews: Array<AdminMessageCampaignPreview | null>,
): AdminMessageCampaignPreview | null {
  if (previews.length === 0 || previews.some((preview) => preview === null)) {
    return null;
  }
  let eligibleCount = 0;
  let excludedCount = 0;
  const reasonTotals = new Map<string, number>();

  for (const preview of previews) {
    if (!preview) return null;
    eligibleCount += preview.eligibleCount;
    excludedCount += preview.excludedCount;
    for (const entry of preview.reasons) {
      reasonTotals.set(
        entry.reason,
        (reasonTotals.get(entry.reason) ?? 0) + entry.count,
      );
    }
  }

  const reasons: AdminMessageExclusionReasonCount[] = [
    ...reasonTotals.entries(),
  ].map(([reason, count]) => ({ reason, count }));

  return { eligibleCount, excludedCount, reasons };
}

/** Queries the API preview endpoint across all recipient batches. */
export async function fetchCampaignExclusionPreview(
  input: BuildCampaignPreviewInput,
  signal?: AbortSignal,
): Promise<AdminMessageCampaignPreview | null> {
  const batches = buildCampaignPreviewBatches(input);
  const results: Array<AdminMessageCampaignPreview | null> = [];
  for (const batch of batches) {
    const result = await previewAdminMessageCampaign(batch, signal);
    if (result === null) return null;
    results.push(result);
  }
  return mergeCampaignPreviews(results);
}

/**
 * Whether the rate-app exclusion preview query should run.
 * Stops once queuing begins so batch completions and retries keep the reviewed counts.
 */
export function shouldFetchExclusionPreview(input: {
  confirming: boolean;
  rateAppActive: boolean;
  recipientCount: number;
  hasStartedSending: boolean;
}): boolean {
  return (
    input.confirming &&
    input.rateAppActive &&
    input.recipientCount > 0 &&
    !input.hasStartedSending
  );
}

/**
 * True while a rate-app campaign is waiting on its exclusion preview before sending starts.
 * Keeps Send disabled until counts or an unavailable state is shown.
 */
export function isExclusionPreviewPending(input: {
  rateAppActive: boolean;
  hasStartedSending: boolean;
  isPending: boolean;
  isFetching: boolean;
}): boolean {
  if (!input.rateAppActive || input.hasStartedSending) {
    return false;
  }
  return input.isPending || input.isFetching;
}

/**
 * Blocks sending a rate-app campaign whenever rate-app eligibility is pending,
 * errored, or missing from the API (e.g. older API without preview support).
 */
export function isRateAppEligibilityBlocked(input: {
  rateAppActive: boolean;
  hasStartedSending: boolean;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  preview: AdminMessageCampaignPreview | null | undefined;
}): boolean {
  if (!input.rateAppActive) {
    return false;
  }
  if (isExclusionPreviewPending(input)) {
    return true;
  }
  return input.isError || !input.preview;
}

export interface ConfirmAttemptSummary {
  selectedRecipients: number;
  rateAppRecipients: number;
  confirmedPushRecipients: number;
  nonPushChannelCount: number;
  totalAttempts: number;
}

/**
 * Computes confirmed delivery attempts per channel: rate-app exclusions affect
 * only push recipients, while SMS and email still target every selected recipient.
 */
export function computeConfirmAttemptSummary(input: {
  recipients: Array<{ audience: AdminMessageAudience }>;
  channels: AdminMessageChannel[];
  actions: Record<AdminMessageAudience, AdminMessageActionType>;
  preview: AdminMessageCampaignPreview | null | undefined;
}): ConfirmAttemptSummary {
  const pushSelected = input.channels.includes('push');
  const nonPushChannelCount = input.channels.filter(
    (channel) => channel !== 'push',
  ).length;
  const selectedRecipients = input.recipients.length;
  const rateAppRecipients = pushSelected
    ? input.recipients.filter(
        (recipient) => input.actions[recipient.audience] === 'rate_app',
      ).length
    : 0;
  const previewExcludedPushRecipients =
    rateAppRecipients > 0 && input.preview ? input.preview.excludedCount : 0;
  const confirmedPushRecipients = pushSelected
    ? Math.max(0, selectedRecipients - previewExcludedPushRecipients)
    : 0;
  const totalAttempts =
    selectedRecipients * nonPushChannelCount + confirmedPushRecipients;

  return {
    selectedRecipients,
    rateAppRecipients,
    confirmedPushRecipients,
    nonPushChannelCount,
    totalAttempts,
  };
}

/** Formats the confirmation banner before batch queuing starts. */
export function formatConfirmQueueSummary(input: {
  selectedCount: number;
  batchSize?: number;
  rateAppActive: boolean;
  preview: AdminMessageCampaignPreview | null | undefined;
  rateAppRecipientCount?: number;
  nonPushChannelCount?: number;
}): string {
  const batchSize = input.batchSize ?? ADMIN_MESSAGE_CAMPAIGN_BATCH_SIZE;
  const batchCount = Math.ceil(input.selectedCount / batchSize);
  const batchText = `${batchCount} batch${batchCount === 1 ? '' : 'es'} of up to ${batchSize}`;

  if (input.rateAppActive && input.preview) {
    const hasChannelBreakdown =
      input.nonPushChannelCount !== undefined ||
      input.rateAppRecipientCount !== undefined;
    if (hasChannelBreakdown) {
      const pushEligibleCount = Math.max(
        0,
        input.selectedCount - input.preview.excludedCount,
      );
      if ((input.nonPushChannelCount ?? 0) > 0) {
        return `${input.selectedCount} selected recipient${input.selectedCount === 1 ? '' : 's'} in ${batchText}. ${pushEligibleCount} eligible for push; rate-app filters do not exclude SMS or email.`;
      }
      if (
        input.rateAppRecipientCount !== undefined &&
        input.rateAppRecipientCount < input.selectedCount
      ) {
        return `${input.selectedCount} selected recipient${input.selectedCount === 1 ? '' : 's'} (${pushEligibleCount} eligible for push; ${input.preview.excludedCount} excluded from ${input.rateAppRecipientCount} rate-app push recipient${input.rateAppRecipientCount === 1 ? '' : 's'}) will be queued in ${batchText}.`;
      }
      return `${pushEligibleCount} eligible recipient${pushEligibleCount === 1 ? '' : 's'} (of ${input.selectedCount} selected) will be queued in ${batchText}.`;
    }

    const { eligibleCount } = input.preview;
    return `${eligibleCount} eligible recipient${eligibleCount === 1 ? '' : 's'} (of ${input.selectedCount} selected) will be queued in ${batchText}.`;
  }

  if (input.rateAppActive) {
    return `${input.selectedCount} selected recipient${input.selectedCount === 1 ? '' : 's'} in ${batchText}.`;
  }

  return `${input.selectedCount} recipient${input.selectedCount === 1 ? '' : 's'} will be queued in ${batchText}.`;
}

/**
 * Resolves how many recipients the API queued for one batch, falling back to
 * the submitted batch size only when the response omits a valid count.
 */
export function resolveBatchQueuedRecipientCount(
  campaign: Pick<AdminMessageCampaign, 'recipientCount'>,
  submittedBatchSize: number,
): number {
  return typeof campaign.recipientCount === 'number' &&
    Number.isFinite(campaign.recipientCount) &&
    campaign.recipientCount >= 0
    ? campaign.recipientCount
    : submittedBatchSize;
}

/** Formats the post-send confirmation toast from API-reported queued totals. */
export function formatCampaignQueuedMessage(
  recipientCount: number,
  channelCount: number,
): string {
  return `Message queued for ${recipientCount} recipient${recipientCount === 1 ? '' : 's'} across ${channelCount} channel${channelCount === 1 ? '' : 's'}.`;
}

const EXCLUSION_REASON_LABELS: Record<string, string> = {
  positive: 'Already opened store review',
  already_positive: 'Already opened store review',
  positive_review: 'Already opened store review',
  store_review_opened: 'Already opened store review',
  friction_cooldown: 'In friction cooldown',
  friction: 'In friction cooldown',
  recent_rate_app: 'Sent rate-app push in last 90 days',
  rate_app_cooldown: 'Sent rate-app push in last 90 days',
  rate_app_90d: 'Sent rate-app push in last 90 days',
  recent_rate_app_push: 'Sent rate-app push in last 90 days',
  cooldown_90d: 'Sent rate-app push in last 90 days',
};

/** Human-readable label for a server exclusion reason code. */
export function formatExclusionReason(reason: string): string {
  const normalized = reason.trim().toLowerCase();
  if (EXCLUSION_REASON_LABELS[normalized]) {
    return EXCLUSION_REASON_LABELS[normalized];
  }
  const readable = reason.trim().replace(/_/g, ' ');
  return readable ? readable[0].toUpperCase() + readable.slice(1) : 'Excluded';
}

function formatAudiencePushOpen(
  audience: AdminMessageAudience,
  actionType: AdminMessageActionType | null | undefined,
  widget: AdminMessageWidget | null | undefined,
  externalUrl: string | null | undefined,
  contextRoute: string | null | undefined,
): string | null {
  if (actionType === 'rate_app') {
    return `${audience} app store (rate app)`;
  }
  if (widget) {
    return `${audience} widget (${widget.blocks.length} block${widget.blocks.length === 1 ? '' : 's'}${widget.primaryAction?.kind === 'route' ? `, button opens ${widget.primaryAction.route}` : ''})`;
  }
  if (externalUrl) {
    return `${audience} URL ${externalUrl}`;
  }
  if (contextRoute === '/update-app') {
    return `${audience} app store (update app)`;
  }
  if (contextRoute) {
    return `${audience} app ${contextRoute}`;
  }
  return null;
}

/** Summarizes a sent campaign's push destination across rider and driver audiences. */
export function formatCampaignPushOpens(
  campaign: Pick<
    AdminMessageCampaign,
    | 'riderActionType'
    | 'riderWidget'
    | 'riderExternalUrl'
    | 'riderContextRoute'
    | 'driverActionType'
    | 'driverWidget'
    | 'driverExternalUrl'
    | 'driverContextRoute'
  >,
): string | null {
  const parts = [
    formatAudiencePushOpen(
      'rider',
      campaign.riderActionType,
      campaign.riderWidget,
      campaign.riderExternalUrl,
      campaign.riderContextRoute,
    ),
    formatAudiencePushOpen(
      'driver',
      campaign.driverActionType,
      campaign.driverWidget,
      campaign.driverExternalUrl,
      campaign.driverContextRoute,
    ),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}
