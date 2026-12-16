import type {
  DriverPromotionCampaign,
  DriverPromotionDraft,
  DriverPromotionPreview,
  DriverPromotionKind,
  DriverPromotionStatus,
} from '../api';
import type { AdminPeriodBounds } from './admin-periods';
import { addDays, dateInBusinessTimezone } from './corporate-reporting';
import {
  championSchedule,
  validateChampionValue,
} from './short-rides-champion';

export const driverPromotionKinds: Record<DriverPromotionKind, string> = {
  shortRidesChampion: 'Short Rides Champion',
  mostRides: 'Most rides',
};

export const driverPromotionStatuses: Record<DriverPromotionStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  active: 'Active',
  ended: 'Ended',
  paused: 'Paused',
};

export function driverPromotionIcon(
  campaign: Pick<DriverPromotionCampaign, 'icon' | 'kind'>,
): string {
  if (campaign.icon === 'trophy' || campaign.icon === '🏆') return '🏆';
  if (campaign.icon === 'route' || campaign.icon === '🚕') return '🚕';
  return campaign.kind === 'shortRidesChampion' ? '🏆' : '🚕';
}

export function driverPromotionListState(
  bounds: AdminPeriodBounds,
  queryStatus: 'pending' | 'error' | 'success',
): 'invalidPeriod' | 'pending' | 'error' | 'success' {
  return bounds.error ? 'invalidPeriod' : queryStatus;
}

export function driverPromotionDateLabel(value: string | null): string {
  return value ? value.split('-').reverse().join('-') : '—';
}

export interface DriverPromotionFilters {
  search: string;
  status: string;
  from: string;
  through: string;
}

export function filterDriverPromotions(
  campaigns: DriverPromotionCampaign[],
  { search, status, from, through }: DriverPromotionFilters,
): DriverPromotionCampaign[] {
  const term = search.trim().toLowerCase();
  return campaigns.filter((campaign) => {
    if (status !== 'all' && campaign.status !== status) return false;
    const start = campaign.startsOn;
    if (from && (!start || start < from)) return false;
    if (through && (!start || start > through)) return false;
    return (
      !term ||
      [campaign.campaignId, campaign.title, campaign.description].some(
        (value) => value.toLowerCase().includes(term),
      )
    );
  });
}

export function driverPromotionSettlementDates({
  fromUtc,
  toUtc,
}: AdminPeriodBounds) {
  return {
    settledFrom: fromUtc
      ? dateInBusinessTimezone(new Date(fromUtc))
      : undefined,
    settledThrough: toUtc
      ? addDays(dateInBusinessTimezone(new Date(toUtc)), -1)
      : undefined,
  };
}

export function driverPromotionMetrics(campaigns: DriverPromotionCampaign[]) {
  return campaigns.reduce(
    (metrics, campaign) => {
      metrics.active += Number(campaign.status === 'active');
      metrics.ended += Number(campaign.status === 'ended');
      metrics.scheduled += Number(campaign.status === 'scheduled');
      metrics.posted += campaign.periodPostedAwards;
      metrics.credited += campaign.periodCreditedAmount;
      metrics.budget += campaign.budgetAmount ?? 0;
      metrics.unspent += Math.max(
        0,
        (campaign.budgetAmount ?? 0) - campaign.creditedAmount,
      );
      return metrics;
    },
    {
      active: 0,
      ended: 0,
      scheduled: 0,
      posted: 0,
      credited: 0,
      budget: 0,
      unspent: 0,
    },
  );
}

export interface DriverPromotionForm {
  campaignId: string;
  title: string;
  description: string;
  icon: string;
  kind: DriverPromotionKind;
  enabled: boolean;
  pauseSettlement: boolean;
  startsOn: string;
  endsOn: string;
  cutoffLocalTime: string;
  paymentLocalTime: string;
  minimumCompletedRides: string;
  rewardAmount: string;
  budgetAmount: string;
  distanceKm: string;
}

export function driverPromotionForm(
  campaign?: DriverPromotionCampaign,
): DriverPromotionForm {
  return {
    campaignId: campaign?.campaignId ?? '',
    title: campaign?.title ?? '',
    description: campaign?.description ?? '',
    icon:
      campaign?.icon === 'route'
        ? '🚕'
        : campaign?.icon === 'trophy' || !campaign?.icon
          ? '🏆'
          : campaign.icon,
    kind: campaign?.kind ?? 'shortRidesChampion',
    enabled: campaign?.enabled ?? false,
    pauseSettlement: campaign?.pauseSettlement ?? false,
    startsOn: campaign?.startsOn ?? '',
    endsOn: campaign?.endsOn ?? '',
    cutoffLocalTime: campaign?.cutoffLocalTime ?? '',
    paymentLocalTime: campaign?.paymentLocalTime ?? '',
    minimumCompletedRides: String(campaign?.minimumCompletedRides ?? ''),
    rewardAmount: String(campaign?.rewardAmount ?? ''),
    budgetAmount: String(campaign?.budgetAmount ?? ''),
    distanceKm:
      campaign?.exclusiveDistanceLimitMeters == null
        ? ''
        : String(campaign.exclusiveDistanceLimitMeters / 1000),
  };
}

export function changeDriverPromotionKind(
  form: DriverPromotionForm,
  kind: DriverPromotionKind,
): DriverPromotionForm {
  if (form.kind === kind) return form;
  return {
    ...form,
    kind,
    icon: ['🏆', '🚕', 'trophy', 'route'].includes(form.icon)
      ? kind === 'shortRidesChampion'
        ? '🏆'
        : '🚕'
      : form.icon,
    distanceKm: '',
  };
}

export type DriverPromotionFieldErrors = Partial<
  Record<keyof DriverPromotionForm, string>
>;

export function validateDriverPromotion(form: DriverPromotionForm): {
  errors: DriverPromotionFieldErrors;
  draft?: DriverPromotionDraft;
} {
  const errors: DriverPromotionFieldErrors = {};
  const validate = (
    field: keyof DriverPromotionForm,
    legacyName: string,
    dataType: string,
    value: string,
  ) => {
    const error = validateChampionValue(
      `ShortRidesChampion:${legacyName}`,
      dataType,
      value,
    );
    if (error) errors[field] = error;
  };
  const campaignId = form.campaignId.trim();
  const title = form.title.trim();
  const description = form.description.trim();
  const iconText = form.icon.trim();
  const icon =
    iconText === '🏆' ? 'trophy' : iconText === '🚕' ? 'route' : iconText;
  const distanceKm = form.distanceKm.trim();
  const [kilometres, fraction = ''] = distanceKm.split('.');
  const distanceMeters = /^\d+(?:\.\d{1,3})?$/.test(distanceKm)
    ? Number(kilometres) * 1000 + Number(fraction.padEnd(3, '0'))
    : Number.NaN;

  validate('campaignId', 'CampaignId', 'string', campaignId);
  if (!title || title.length > 100)
    errors.title = 'Enter a campaign title up to 100 characters.';
  if (!description || description.length > 500)
    errors.description = 'Enter a campaign description up to 500 characters.';
  if (icon && !/^[a-zA-Z0-9_-]{1,40}$/.test(icon)) {
    errors.icon = 'Enter an icon identifier such as trophy or route.';
  }
  validate('startsOn', 'StartDate', 'string', form.startsOn);
  validate('endsOn', 'EndDate', 'string', form.endsOn);
  validate(
    'cutoffLocalTime',
    'CountingCutoffLocalTime',
    'string',
    form.cutoffLocalTime,
  );
  validate(
    'paymentLocalTime',
    'PaymentLocalTime',
    'string',
    form.paymentLocalTime,
  );
  validate(
    'minimumCompletedRides',
    'MinCompletedRides',
    'int',
    form.minimumCompletedRides,
  );
  validate('rewardAmount', 'DailyPrizeMwk', 'decimal', form.rewardAmount);
  validate('budgetAmount', 'BudgetMwk', 'decimal', form.budgetAmount);
  if (!errors.budgetAmount && !Number.isSafeInteger(Number(form.budgetAmount)))
    errors.budgetAmount =
      'Enter a whole amount in MWK up to 9,007,199,254,740,991.';
  if (
    form.kind === 'shortRidesChampion' &&
    (!Number.isInteger(distanceMeters) ||
      distanceMeters <= 0 ||
      distanceMeters > 2147483647)
  ) {
    errors.distanceKm =
      'Enter a distance from 0.001 to 2,147,483.647 km, in whole metres.';
  }
  if (!errors.startsOn && !errors.endsOn) {
    if (form.endsOn < form.startsOn) {
      errors.endsOn = 'End date must be on or after the start date.';
    } else if (
      !errors.cutoffLocalTime &&
      !errors.paymentLocalTime &&
      !championSchedule(
        form.startsOn,
        form.endsOn,
        form.cutoffLocalTime,
        form.paymentLocalTime,
      )
    ) {
      errors.endsOn = 'Enter dates within the supported settlement calendar.';
    } else if (!errors.rewardAmount && !errors.budgetAmount) {
      const days =
        (Date.parse(form.endsOn) - Date.parse(form.startsOn)) / 86400000 + 1;
      if (
        BigInt(days) * BigInt(Number(form.rewardAmount)) >
        BigInt(Number(form.budgetAmount))
      ) {
        errors.budgetAmount = 'Cover the daily prize for every campaign day.';
      }
    }
  }

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    draft: {
      campaignId,
      title,
      description,
      icon: icon || null,
      kind: form.kind,
      enabled: form.enabled,
      pauseSettlement: form.pauseSettlement,
      startsOn: form.startsOn,
      endsOn: form.endsOn,
      cutoffLocalTime: form.cutoffLocalTime,
      paymentLocalTime: form.paymentLocalTime,
      minimumCompletedRides: Number(form.minimumCompletedRides),
      rewardAmount: Number(form.rewardAmount),
      budgetAmount: Number(form.budgetAmount),
      ...(form.kind === 'shortRidesChampion'
        ? { exclusiveDistanceLimitMeters: distanceMeters }
        : {}),
    },
  };
}

export interface DriverPromotionReview {
  loginSessionId: string | null;
  draft: DriverPromotionDraft;
  expectedRevisionId: string | null;
  preview: DriverPromotionPreview;
  recovery: DriverPromotionRecovery;
}

export interface SavedDriverPromotionForm {
  form: DriverPromotionForm;
  expectedRevisionId: string | null;
  token?: string;
}

export function readDriverPromotionDraft(
  key: string,
): SavedDriverPromotionForm | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      typeof value !== 'object' ||
      value === null ||
      !('form' in value) ||
      !('expectedRevisionId' in value) ||
      !(
        value.expectedRevisionId === null ||
        typeof value.expectedRevisionId === 'string'
      )
    )
      return undefined;
    const { form, expectedRevisionId } = value;
    if (
      typeof form !== 'object' ||
      form === null ||
      !('kind' in form) ||
      (form.kind !== 'shortRidesChampion' && form.kind !== 'mostRides')
    )
      return undefined;
    const template = driverPromotionForm();
    for (const [field, defaultValue] of Object.entries(template)) {
      const read = Object.getOwnPropertyDescriptor(form, field);
      if (!read || typeof read.value !== typeof defaultValue) return undefined;
    }
    const token =
      'token' in value && typeof value.token === 'string'
        ? value.token
        : undefined;
    return { form: form as DriverPromotionForm, expectedRevisionId, token };
  } catch {
    return undefined;
  }
}

export function writeDriverPromotionDraft(
  key: string,
  draft: SavedDriverPromotionForm | null,
) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function isDriverPromotionRevisionStale(
  expectedRevisionId: string | null,
  currentRevisionId: string | null,
): boolean {
  return expectedRevisionId !== currentRevisionId;
}

export interface DriverPromotionRecovery {
  key: string;
  token: string;
}

function campaignAttemptKey(adminId: string, attemptId: string): string {
  return `ecoride_driver_promotion_attempt:${adminId}:${attemptId}`;
}

export function hasDriverPromotionAttempt(
  adminId: string,
  attemptId: string,
): boolean {
  try {
    return (
      localStorage.getItem(campaignAttemptKey(adminId, attemptId)) !== null
    );
  } catch {
    return false;
  }
}

export function rememberDriverPromotionAttempt(
  adminId: string,
  attemptId: string,
  recovery: DriverPromotionRecovery,
): boolean {
  try {
    localStorage.setItem(
      campaignAttemptKey(adminId, attemptId),
      JSON.stringify(recovery),
    );
    return true;
  } catch {
    return false;
  }
}

export function finishDriverPromotionAttempt(
  adminId: string,
  attemptId: string,
  committed: boolean,
): string | undefined {
  const attemptKey = campaignAttemptKey(adminId, attemptId);
  try {
    const attempt: unknown = JSON.parse(
      localStorage.getItem(attemptKey) ?? 'null',
    );
    if (
      !attempt ||
      typeof attempt !== 'object' ||
      !('key' in attempt) ||
      typeof attempt.key !== 'string' ||
      !attempt.key.startsWith(`ecoride_driver_promotion_draft:${adminId}:`) ||
      !('token' in attempt) ||
      typeof attempt.token !== 'string'
    )
      return;
    if (
      committed &&
      readDriverPromotionDraft(attempt.key)?.token === attempt.token
    ) {
      localStorage.removeItem(attempt.key);
    }
    localStorage.removeItem(attemptKey);
    return attempt.token;
  } catch {
    return undefined;
  }
}
