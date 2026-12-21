import type {
  DriverPromotionAwardCadence,
  DriverPromotionCampaign,
  DriverPromotionDefinition,
  DriverPromotionDraft,
  DriverPromotionPreview,
  DriverPromotionKind,
  DriverPromotionSafetyAction,
  DriverPromotionStatus,
} from '../api';
import type { AdminPeriodBounds } from './admin-periods';
import { addDays, dateInBusinessTimezone } from './corporate-reporting';
import { validateChampionValue } from './short-rides-champion';
import {
  awardScheduleErrors,
  driverPromotionSchedule,
  type AwardScheduleForm,
} from './driver-promotion-schedule';

export const driverPromotionKinds: Record<DriverPromotionKind, string> = {
  shortRidesChampion: 'Short Rides Champion',
  mostRides: 'Most rides',
};

export const DRIVER_PROMOTION_AUDIT_QUERY_KEY = [
  'driverPromotionAudit',
] as const;

export function supportsDriverPromotionEditor(
  kind: string,
): kind is DriverPromotionKind {
  return Object.prototype.hasOwnProperty.call(driverPromotionKinds, kind);
}

type EditableDriverPromotionDefinition = DriverPromotionDefinition & {
  kind: DriverPromotionKind;
};

export function isEditableDriverPromotionDefinition(
  definition: DriverPromotionDefinition,
): definition is EditableDriverPromotionDefinition {
  return (
    definition.managementAvailable &&
    supportsDriverPromotionEditor(definition.kind)
  );
}

export function matchesDriverPromotionDefinition(
  definition: DriverPromotionDefinition,
  campaign: DriverPromotionCampaign,
): boolean {
  return (
    campaign.editable &&
    campaign.kind === definition.kind &&
    campaign.campaignId === definition.currentCampaignId &&
    campaign.revisionId !== null &&
    campaign.revisionId === definition.currentRevisionId
  );
}

export function canSetUpDriverPromotion(
  definition: DriverPromotionDefinition,
): boolean {
  return (
    definition.actions.includes('setup') &&
    definition.setupStatus === 'unconfigured' &&
    definition.currentRevisionId === null &&
    definition.currentCampaignId === null
  );
}

export function canCreateDriverPromotion(
  definition: DriverPromotionDefinition,
  campaigns: DriverPromotionCampaign[],
): boolean {
  return (
    canSetUpDriverPromotion(definition) ||
    (definition.actions.includes('manage') &&
      campaigns.some(
        (campaign) =>
          matchesDriverPromotionDefinition(definition, campaign) &&
          (!campaign.enabled || campaign.status === 'ended'),
      ))
  );
}

export function resolveDriverPromotionEditorLink(
  kind: string | null,
  action: string | null,
  definitions: EditableDriverPromotionDefinition[],
  campaigns: DriverPromotionCampaign[],
) {
  const definition = definitions.find((candidate) => candidate.kind === kind);
  if (!definition) return;
  if (action === 'setup' && canSetUpDriverPromotion(definition)) {
    return { mode: 'create', kind: definition.kind } as const;
  }
  if (action === 'manage' && definition.actions.includes(action)) {
    const campaign = campaigns.find((row) =>
      matchesDriverPromotionDefinition(definition, row),
    );
    if (campaign) return { mode: 'edit', campaign } as const;
  }
  if (
    (action === 'stop' || action === 'hold') &&
    definition.actions.includes(action)
  ) {
    return {
      mode: 'safety',
      kind: definition.kind,
      action,
      expectedRevisionId: definition.currentRevisionId,
    } as const;
  }
}

export function restoreDriverPromotionDraft(
  stored: SavedDriverPromotionForm | undefined,
  campaign: DriverPromotionCampaign | undefined,
  allowedKinds: readonly DriverPromotionKind[],
): SavedDriverPromotionForm | undefined {
  if (!stored || !allowedKinds.includes(stored.form.kind)) return;
  if (
    campaign &&
    (stored.form.kind !== campaign.kind ||
      stored.form.campaignId !== campaign.campaignId)
  )
    return;
  return stored;
}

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
  status: string | readonly string[];
  from: string;
  through: string;
}

export function filterDriverPromotions(
  campaigns: DriverPromotionCampaign[],
  { search, status, from, through }: DriverPromotionFilters,
): DriverPromotionCampaign[] {
  const term = search.trim().toLowerCase();
  const statuses = typeof status === 'string' ? (status === 'all' ? [] : [status]) : status;
  return campaigns.filter((campaign) => {
    if (statuses.length && !statuses.includes(campaign.status)) return false;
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

export interface DriverPromotionForm extends AwardScheduleForm {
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
  winnerCount: string;
  rewardAmount: string;
  budgetAmount: string;
  distanceKm: string;
  announceEnabled?: boolean;
  notifyWinnerEnabled?: boolean;
  reportFareThresholdMwk?: string;
  reportAcceptanceMinutes?: string;
}

const optionalEditorFields = {
  announceEnabled: { key: 'AnnounceEnabled', dataType: 'bool' },
  notifyWinnerEnabled: { key: 'NotifyWinnerEnabled', dataType: 'bool' },
  reportFareThresholdMwk: {
    key: 'ReportFareThresholdMwk',
    dataType: 'decimal',
  },
  reportAcceptanceMinutes: { key: 'ReportAcceptanceMinutes', dataType: 'int' },
} as const;

type OptionalEditorField = keyof typeof optionalEditorFields | 'awardCadence';

export function supportsAwardCadence(definition?: DriverPromotionDefinition): boolean {
  return definition?.awardCadenceEnabled === true &&
    ['awardCadence', 'awardDay', 'awardMonth'].every((name) =>
      definition.fields.some((field) => field.name === name &&
        field.dataType === (name === 'awardCadence' ? 'string' : 'int')),
    );
}

export function driverPromotionEditorFields(
  definition: DriverPromotionDefinition | undefined,
): Set<OptionalEditorField> {
  const fields = new Set<OptionalEditorField>();
  if (supportsAwardCadence(definition)) fields.add('awardCadence');
  for (const name of Object.keys(
    optionalEditorFields,
  ) as (keyof typeof optionalEditorFields)[]) {
    if (
      definition?.fields.some(
        (field) =>
          field.name === name &&
          field.dataType === optionalEditorFields[name].dataType,
      )
    )
      fields.add(name);
  }
  return fields;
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
    awardCadence: campaign?.awardCadence ?? 'daily',
    awardDay: String(campaign?.awardDay ?? ''),
    awardMonth: String(campaign?.awardMonth ?? ''),
    startsOn: campaign?.startsOn ?? '',
    endsOn: campaign?.endsOn ?? '',
    cutoffLocalTime: campaign?.cutoffLocalTime ?? '',
    paymentLocalTime: campaign?.paymentLocalTime ?? '',
    minimumCompletedRides: String(campaign?.minimumCompletedRides ?? ''),
    winnerCount: String(campaign?.winnerCount ?? 1),
    rewardAmount: String(campaign?.rewardAmount ?? ''),
    budgetAmount: String(campaign?.budgetAmount ?? ''),
    distanceKm:
      campaign?.exclusiveDistanceLimitMeters == null
        ? ''
        : String(campaign.exclusiveDistanceLimitMeters / 1000),
    ...(campaign?.announceEnabled != null && {
      announceEnabled: campaign.announceEnabled,
    }),
    ...(campaign?.notifyWinnerEnabled != null && {
      notifyWinnerEnabled: campaign.notifyWinnerEnabled,
    }),
    ...(campaign?.reportFareThresholdMwk != null && {
      reportFareThresholdMwk: String(campaign.reportFareThresholdMwk),
    }),
    ...(campaign?.reportAcceptanceMinutes != null && {
      reportAcceptanceMinutes: String(campaign.reportAcceptanceMinutes),
    }),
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
    announceEnabled: undefined,
    notifyWinnerEnabled: undefined,
    reportFareThresholdMwk: undefined,
    reportAcceptanceMinutes: undefined,
  };
}

export type DriverPromotionFieldErrors = Partial<
  Record<keyof DriverPromotionForm, string>
>;

export function driverPromotionFormSafetyAction(
  approved: DriverPromotionForm,
  form: DriverPromotionForm,
): DriverPromotionSafetyAction | undefined {
  const changed = (
    Object.keys({ ...approved, ...form }) as (keyof DriverPromotionForm)[]
  ).filter((key) => approved[key] !== form[key]);
  if (changed.length !== 1) return;
  if (changed[0] === 'enabled' && !form.enabled) return 'stop';
  if (changed[0] === 'pauseSettlement' && form.pauseSettlement) return 'hold';
}

export function validateDriverPromotion(
  form: DriverPromotionForm,
  fields: ReadonlySet<OptionalEditorField> = new Set(),
  winners?: { multipleEnabled: boolean },
): {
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
  const winnerCount = winners ? Number(form.winnerCount) : 1;
  if (!Number.isInteger(winnerCount) || winnerCount < 1 || winnerCount > 2147483647) {
    errors.winnerCount = 'Enter a whole number from 1 to 2,147,483,647.';
  } else if (winners && !winners.multipleEnabled && form.enabled && winnerCount > 1) {
    errors.winnerCount = 'Only one winner can be published until ranked results are available in the Driver app.';
  }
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
  const cadenceAvailable = fields.has('awardCadence');
  const scheduleErrors = awardScheduleErrors(form);
  if (!cadenceAvailable && form.awardCadence !== 'daily')
    scheduleErrors.awardCadence = 'This campaign cannot use a non-daily schedule until award cadence is enabled.';
  if (errors.paymentLocalTime || errors.cutoffLocalTime) delete scheduleErrors.paymentLocalTime;
  Object.assign(errors, scheduleErrors);
  if (!errors.startsOn && !errors.endsOn && form.endsOn < form.startsOn)
    errors.endsOn = 'End date must be on or after the start date.';
  if (!errors.startsOn && !errors.endsOn && !errors.cutoffLocalTime &&
      !errors.paymentLocalTime && !Object.keys(scheduleErrors).length) {
    const schedule = driverPromotionSchedule(form);
    if (!schedule) {
      errors.endsOn = 'Enter dates within the supported settlement calendar.';
    } else if (!errors.rewardAmount && !errors.budgetAmount && !errors.winnerCount) {
      const liability = BigInt(schedule.awardCount) * BigInt(winnerCount) * BigInt(Number(form.rewardAmount));
      if (liability > BigInt(Number(form.budgetAmount))) {
        errors.budgetAmount = form.awardCadence === 'daily'
          ? winnerCount === 1
            ? 'Cover the daily prize for every campaign day.'
            : 'Cover the daily prize for every winner on every campaign day.'
          : `Cover all ${schedule.awardCount} award periods with at least MWK ${liability.toLocaleString('en-GB')}.`;
      }
    }
  }

  const reportValues = {
    reportFareThresholdMwk: form.reportFareThresholdMwk?.trim(),
    reportAcceptanceMinutes: form.reportAcceptanceMinutes?.trim(),
  };
  for (const name of [
    'reportFareThresholdMwk',
    'reportAcceptanceMinutes',
  ] as const) {
    const value = reportValues[name];
    if (fields.has(name) && value !== undefined) {
      const { key, dataType } = optionalEditorFields[name];
      validate(name, key, dataType, value);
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
      ...(cadenceAvailable && {
        awardCadence: form.awardCadence,
        ...(form.awardCadence !== 'daily' && { awardDay: Number(form.awardDay) }),
        ...(form.awardCadence === 'yearly' && { awardMonth: Number(form.awardMonth) }),
      }),
      startsOn: form.startsOn,
      endsOn: form.endsOn,
      cutoffLocalTime: form.cutoffLocalTime,
      paymentLocalTime: form.paymentLocalTime,
      minimumCompletedRides: Number(form.minimumCompletedRides),
      ...(winners ? { winnerCount } : {}),
      rewardAmount: Number(form.rewardAmount),
      budgetAmount: Number(form.budgetAmount),
      ...(form.kind === 'shortRidesChampion'
        ? { exclusiveDistanceLimitMeters: distanceMeters }
        : {}),
      ...(fields.has('announceEnabled') &&
        form.announceEnabled !== undefined && {
          announceEnabled: form.announceEnabled,
        }),
      ...(fields.has('notifyWinnerEnabled') &&
        form.notifyWinnerEnabled !== undefined && {
          notifyWinnerEnabled: form.notifyWinnerEnabled,
        }),
      ...(fields.has('reportFareThresholdMwk') &&
        reportValues.reportFareThresholdMwk && {
          reportFareThresholdMwk: Number(reportValues.reportFareThresholdMwk),
        }),
      ...(fields.has('reportAcceptanceMinutes') &&
        reportValues.reportAcceptanceMinutes && {
          reportAcceptanceMinutes: Number(reportValues.reportAcceptanceMinutes),
        }),
    },
  };
}

export const awardCadenceOptions: { value: DriverPromotionAwardCadence; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export function awardScheduleLabel(terms: Pick<DriverPromotionCampaign, 'awardCadence' | 'awardDay' | 'awardMonth'>) {
  const { awardCadence, awardDay, awardMonth } = terms;
  if (awardCadence == null || awardCadence === 'daily') return 'Daily';
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  if (awardCadence === 'weekly' && awardDay && weekdays[awardDay - 1])
    return `Weekly · ${weekdays[awardDay - 1]}`;
  if (awardCadence === 'monthly' && awardDay)
    return `Monthly · Day ${awardDay}`;
  if (awardCadence === 'yearly' && awardDay && awardMonth && months[awardMonth - 1])
    return `Yearly · ${awardDay} ${months[awardMonth - 1]}`;
  return 'Schedule unavailable';
}

export function awardSettlementLabel(local: string) {
  // Keep the server's Blantyre wall time regardless of the browser timezone.
  return local.replace(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2}).*$/, '$3-$2-$1, $4');
}

export function driverPromotionPublicationCopy(
  form: DriverPromotionForm,
  now = new Date(),
) {
  const title = form.title.trim();
  const prize = Number(form.rewardAmount);
  const rides = Number(form.minimumCompletedRides);
  const distance = Number(form.distanceKm);
  if (
    !title || !Number.isFinite(prize) || prize <= 0 ||
    !Number.isInteger(rides) || rides < 1 ||
    (form.kind === 'shortRidesChampion' &&
      (!Number.isFinite(distance) || distance <= 0))
  ) return;
  const amount = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(prize);
  const distanceText = form.kind === 'shortRidesChampion' ? ` under ${distance} km` : '';
  const period = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[form.awardCadence];
  if (!period) return;
  let body = `Compete for MWK ${amount} each ${period}. Complete at least ${rides} ${rides === 1 ? 'ride' : 'rides'}${distanceText} to qualify.`;
  const start = new Date(`${form.startsOn}T12:00:00Z`);
  if (form.startsOn > dateInBusinessTimezone(now) && Number.isFinite(start.getTime())) {
    const date = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(start).replace('Sept', 'Sep');
    const dateText = ` Starts ${date}.`;
    if (body.length + dateText.length <= 160) body += dateText;
  }
  return { title, body };
}

export interface DriverPromotionReview {
  loginSessionId: string | null;
  draft: Pick<
    DriverPromotionDraft,
    'kind' | 'title' | 'enabled' | 'pauseSettlement' | 'awardCadence' | 'awardDay' | 'awardMonth'
  >;
  safetyAction?: DriverPromotionSafetyAction;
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
    const { form: storedForm, expectedRevisionId } = value;
    if (
      typeof storedForm !== 'object' ||
      storedForm === null ||
      !('kind' in storedForm) ||
      typeof storedForm.kind !== 'string' ||
      !supportsDriverPromotionEditor(storedForm.kind)
    )
      return undefined;
    const template = driverPromotionForm();
    const form = {
      winnerCount: template.winnerCount,
      awardCadence: template.awardCadence,
      awardDay: template.awardDay,
      awardMonth: template.awardMonth,
      ...storedForm,
    };
    if (!['daily', 'weekly', 'monthly', 'yearly'].includes(form.awardCadence))
      return undefined;
    for (const [field, defaultValue] of Object.entries(template)) {
      const read = Object.getOwnPropertyDescriptor(form, field);
      if (!read || typeof read.value !== typeof defaultValue) return undefined;
    }
    for (const [name, field] of Object.entries(optionalEditorFields)) {
      const read = Object.getOwnPropertyDescriptor(form, name);
      if (
        read &&
        typeof read.value !== (field.dataType === 'bool' ? 'boolean' : 'string')
      ) {
        return undefined;
      }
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
    notifyDriverPromotionDrafts();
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
      notifyDriverPromotionDrafts();
    }
    localStorage.removeItem(attemptKey);
    return attempt.token;
  } catch {
    return undefined;
  }
}

export function driverPromotionRecoveryKey(
  adminId: string,
  kind: DriverPromotionKind,
  campaign?: DriverPromotionCampaign,
  preselected = false,
  safetyAction?: DriverPromotionSafetyAction,
) {
  const scope = safetyAction
    ? `safety:${kind}:${safetyAction}`
    : (campaign?.campaignId ?? (preselected ? `create:${kind}` : 'create'));
  return `ecoride_driver_promotion_draft:${adminId}:${scope}`;
}

export function driverPromotionDraftRows(
  adminId: string | undefined,
  campaigns: DriverPromotionCampaign[],
) {
  type DraftRow = {
    key: string;
    title: string;
    kind: DriverPromotionKind;
    campaign?: DriverPromotionCampaign;
    browser: boolean;
    preselected?: boolean;
  };
  const rows: DraftRow[] = [];
  for (const campaign of campaigns) {
    const key = driverPromotionRecoveryKey(
      adminId ?? '',
      campaign.kind,
      campaign,
    );
    const local =
      adminId &&
      restoreDriverPromotionDraft(readDriverPromotionDraft(key), campaign, [
        campaign.kind,
      ]);
    if (campaign.status !== 'draft' && !local) continue;
    rows.push({
      key,
      campaign,
      kind: campaign.kind,
      browser: Boolean(local),
      title: (local && local.form.title.trim()) || campaign.title,
    });
  }
  if (!adminId) return rows;
  const kinds = Object.keys(driverPromotionKinds).filter(
    supportsDriverPromotionEditor,
  );
  for (const kind of [undefined, ...kinds]) {
    const key = driverPromotionRecoveryKey(
      adminId,
      kind ?? kinds[0],
      undefined,
      !!kind,
    );
    const local = restoreDriverPromotionDraft(
      readDriverPromotionDraft(key),
      undefined,
      kind ? [kind] : kinds,
    );
    if (!local) continue;
    rows.push({
      key,
      kind: local.form.kind,
      browser: true,
      preselected: !!kind,
      title: local.form.title.trim() || driverPromotionKinds[local.form.kind],
    });
  }
  return rows;
}

export function driverPromotionDefinitionForRow(
  definitions: DriverPromotionDefinition[],
  campaign: DriverPromotionCampaign,
) {
  return definitions.find(
    (definition) =>
      definition.kind === campaign.kind &&
      definition.currentCampaignId === campaign.campaignId &&
      definition.currentRevisionId === campaign.revisionId,
  );
}

export function driverPromotionSetupRows(
  definitions: DriverPromotionDefinition[],
  campaigns: DriverPromotionCampaign[],
) {
  return definitions.filter(
    (definition) =>
      (definition.setupStatus === 'unconfigured' ||
        definition.setupStatus === 'invalid') &&
      !campaigns.some(
        (campaign) =>
          campaign.kind === definition.kind &&
          campaign.campaignId === definition.currentCampaignId,
      ),
  );
}

const draftChangeEvent = 'driver-promotion-drafts-changed';

export function subscribeDriverPromotionDrafts(refresh: () => void) {
  window.addEventListener(draftChangeEvent, refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener(draftChangeEvent, refresh);
    window.removeEventListener('storage', refresh);
  };
}

function notifyDriverPromotionDrafts() {
  if (typeof window !== 'undefined')
    window.dispatchEvent(new Event(draftChangeEvent));
}
