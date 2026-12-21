import axios from 'axios';
import type { StatusPillTone } from '../../components/status-pill';
import type {
  AddServiceStatusUpdateRequest,
  CreateServiceStatusIncidentRequest,
  ServiceStatusComponent,
  ServiceStatusImpact,
  ServiceStatusIncident,
  ServiceStatusIncidentKind,
  ServiceStatusLevel,
  ServiceStatusState,
  UpdateServiceStatusComponentsRequest,
} from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import { formatDate } from '../../utils/formatters';
import { getUserFacingError } from '../../utils/user-facing-error';

/** The public page admins publish to. */
export const SERVICE_STATUS_PAGE_URL = 'https://ecoridemw.com/status';

export const SERVICE_STATUS_PRESENTATION: Record<
  ServiceStatusLevel,
  { tone: StatusPillTone; label: string }
> = {
  operational: { tone: 'success', label: 'Operational' },
  degraded: { tone: 'warning', label: 'Degraded performance' },
  partial_outage: { tone: 'warning', label: 'Partial outage' },
  major_outage: { tone: 'danger', label: 'Major outage' },
  maintenance: { tone: 'info', label: 'Maintenance' },
};

export const SERVICE_STATUS_STATE_LABELS: Record<ServiceStatusState, string> = {
  investigating: 'Investigating',
  identified: 'Identified',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const INCIDENT_STATES: ServiceStatusState[] = [
  'investigating',
  'identified',
  'monitoring',
  'resolved',
];
const MAINTENANCE_STATES: ServiceStatusState[] = [
  'scheduled',
  'in_progress',
  'completed',
];

export type IncidentImpact = Exclude<ServiceStatusImpact, 'maintenance'>;

export const INCIDENT_IMPACT_OPTIONS: {
  value: IncidentImpact;
  label: string;
}[] = [
  { value: 'degraded', label: 'Degraded' },
  { value: 'partial_outage', label: 'Partial Outage' },
  { value: 'major_outage', label: 'Major Outage' },
];

/** States an admin can publish for this kind of item, in timeline order. */
export function serviceStatusStateOptions(
  kind: ServiceStatusIncidentKind,
): { value: ServiceStatusState; label: string }[] {
  return (kind === 'maintenance' ? MAINTENANCE_STATES : INCIDENT_STATES).map(
    (value) => ({ value, label: SERVICE_STATUS_STATE_LABELS[value] }),
  );
}

/** The state that closes an item and moves it to history. */
export function closingServiceStatusState(
  kind: ServiceStatusIncidentKind,
): ServiceStatusState {
  return kind === 'maintenance' ? 'completed' : 'resolved';
}

/** The next state we suggest in the update form. */
export function suggestedServiceStatusState(
  incident: Pick<ServiceStatusIncident, 'kind' | 'state'>,
): ServiceStatusState {
  const states =
    incident.kind === 'maintenance' ? MAINTENANCE_STATES : INCIDENT_STATES;
  const index = states.indexOf(incident.state);
  if (index < 0) return states[0];
  return states[Math.min(index + 1, states.length - 2)] ?? states[index];
}

/** Public message used when an admin resolves or completes without writing one. */
export function defaultClosingMessage(kind: ServiceStatusIncidentKind): string {
  return kind === 'maintenance'
    ? 'The scheduled maintenance is complete.'
    : 'This incident has been resolved.';
}

/** Component super admins may edit; everyone else only publishes incidents. */
export function canEditServiceStatusComponents(
  user: Parameters<typeof hasAdminTier>[0],
): boolean {
  return hasAdminTier(user, 'super_admin');
}

/** "Maps and routing, Ride booking" for the given keys, in component order. */
export function serviceStatusComponentNames(
  keys: readonly string[],
  components: readonly ServiceStatusComponent[],
): string {
  const known = components.filter((component) => keys.includes(component.key));
  const unknown = keys.filter(
    (key) => !components.some((component) => component.key === key),
  );
  const names = [...known.map((component) => component.name), ...unknown];
  return names.length ? names.join(', ') : 'No services';
}

/** "DD-MM-YYYY, HH:mm:ss – HH:mm:ss" on one day, both full dates otherwise. */
export function formatServiceStatusRange(start: string, end: string): string {
  const startValid = !Number.isNaN(Date.parse(start));
  const endValid = !Number.isNaN(Date.parse(end));
  // An unreadable time is left out rather than shown as a placeholder.
  if (!startValid && !endValid) return '';
  if (!endValid) return `Started ${formatDate(start)}`;
  if (!startValid) return `Until ${formatDate(end)}`;
  const from = formatDate(start);
  const to = formatDate(end);
  const sameDay =
    formatDate(start, { mode: 'date' }) === formatDate(end, { mode: 'date' });
  return `${from} – ${sameDay ? to.slice(to.indexOf(', ') + 2) : to}`;
}

/** "Started …", the maintenance window, or the resolved range for history. */
export function serviceStatusWindow(incident: ServiceStatusIncident): string {
  const start =
    incident.kind === 'maintenance'
      ? (incident.scheduledStart ?? incident.startedAt)
      : (incident.startedAt ?? incident.createdAt);
  const end =
    incident.resolvedAt ??
    (incident.kind === 'maintenance' ? incident.scheduledEnd : null);
  if (start && end) return formatServiceStatusRange(start, end);
  if (start) return `Started ${formatDate(start)}`;
  return '';
}

export type ServiceStatusReportForm = {
  kind: ServiceStatusIncidentKind;
  title: string;
  impact: IncidentImpact;
  /** `datetime-local` values, maintenance only. */
  scheduledStart: string;
  scheduledEnd: string;
  componentKeys: string[];
  message: string;
};

export type ServiceStatusReportField =
  'title' | 'schedule' | 'services' | 'message';

export type ServiceStatusReportResult =
  | { ok: true; request: CreateServiceStatusIncidentRequest }
  | { ok: false; errors: Partial<Record<ServiceStatusReportField, string>> };

export function emptyServiceStatusReportForm(
  kind: ServiceStatusIncidentKind = 'incident',
): ServiceStatusReportForm {
  return {
    kind,
    title: '',
    impact: 'degraded',
    scheduledStart: '',
    scheduledEnd: '',
    componentKeys: [],
    message: '',
  };
}

function localDateTimeToIso(value: string): string | null {
  if (!value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Field-level checks before we ask for confirmation. The API repeats them. */
export function buildServiceStatusReport(
  form: ServiceStatusReportForm,
): ServiceStatusReportResult {
  const errors: Partial<Record<ServiceStatusReportField, string>> = {};
  const title = form.title.trim();
  const message = form.message.trim();
  if (!title) errors.title = 'Enter a public title.';
  if (form.componentKeys.length === 0)
    errors.services = 'Select at least one affected service.';
  if (!message) errors.message = 'Write the first public update.';

  let scheduledStart: string | null = null;
  let scheduledEnd: string | null = null;
  if (form.kind === 'maintenance') {
    scheduledStart = localDateTimeToIso(form.scheduledStart);
    scheduledEnd = localDateTimeToIso(form.scheduledEnd);
    if (!scheduledStart || !scheduledEnd) {
      errors.schedule = 'Enter when the maintenance starts and ends.';
    } else if (Date.parse(scheduledEnd) <= Date.parse(scheduledStart)) {
      errors.schedule = 'The end must be after the start.';
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const request: CreateServiceStatusIncidentRequest = {
    title,
    kind: form.kind,
    impact: form.kind === 'maintenance' ? 'maintenance' : form.impact,
    componentKeys: [...form.componentKeys],
    message,
  };
  if (form.kind === 'maintenance' && scheduledStart && scheduledEnd) {
    request.scheduledStart = scheduledStart;
    request.scheduledEnd = scheduledEnd;
  }
  return { ok: true, request };
}

export type ServiceStatusUpdateResult =
  | { ok: true; request: AddServiceStatusUpdateRequest }
  | { ok: false; error: string };

/** A timeline entry. Closing without a message publishes the default closing message. */
export function buildServiceStatusUpdate(
  kind: ServiceStatusIncidentKind,
  state: ServiceStatusState,
  message: string,
): ServiceStatusUpdateResult {
  if (
    !serviceStatusStateOptions(kind).some((option) => option.value === state)
  ) {
    return { ok: false, error: 'Choose a state for this item.' };
  }
  const text = message.trim();
  if (text) return { ok: true, request: { state, message: text } };
  if (state === closingServiceStatusState(kind)) {
    return {
      ok: true,
      request: { state, message: defaultClosingMessage(kind) },
    };
  }
  return { ok: false, error: 'Write the public update.' };
}

export type ServiceStatusConfirmation = {
  title: string;
  message: string;
  confirmLabel: string;
};

export function reportConfirmation(
  request: CreateServiceStatusIncidentRequest,
  components: readonly ServiceStatusComponent[],
): ServiceStatusConfirmation {
  const services = serviceStatusComponentNames(
    request.componentKeys,
    components,
  );
  // The public page omits an item that affects only hidden components.
  const hiddenOnly =
    request.componentKeys.length > 0 &&
    request.componentKeys.every(
      (key) =>
        components.find((component) => component.key === key)?.isPublic ===
        false,
    );
  const timeWindow =
    request.kind === 'maintenance' &&
    request.scheduledStart &&
    request.scheduledEnd
      ? `, ${formatServiceStatusRange(request.scheduledStart, request.scheduledEnd)}`
      : '';
  const maintenance = request.kind === 'maintenance';
  const title = maintenance ? 'Schedule Maintenance?' : 'Publish Incident?';
  const confirmLabel = maintenance
    ? 'Schedule Maintenance'
    : 'Publish Incident';
  if (hiddenOnly) {
    return {
      title,
      message: `"${request.title}" is saved for ${services}${timeWindow}, but every selected service is hidden, so it will not appear on ecoridemw.com/status.`,
      confirmLabel,
    };
  }
  if (maintenance) {
    return {
      title,
      message: `"${request.title}" appears on ecoridemw.com/status as scheduled maintenance for ${services}${timeWindow}.`,
      confirmLabel,
    };
  }
  return {
    title,
    message: `"${request.title}" appears on ecoridemw.com/status straight away as ${SERVICE_STATUS_PRESENTATION[request.impact].label.toLowerCase()} for ${services}.`,
    confirmLabel,
  };
}

export function updateConfirmation(
  incident: Pick<ServiceStatusIncident, 'kind' | 'title'>,
  request: AddServiceStatusUpdateRequest,
): ServiceStatusConfirmation {
  if (request.state === closingServiceStatusState(incident.kind)) {
    const maintenance = incident.kind === 'maintenance';
    return {
      title: maintenance ? 'Complete Maintenance?' : 'Resolve Incident?',
      message: `"${incident.title}" moves to history on ecoridemw.com/status with this update: "${request.message}"`,
      confirmLabel: maintenance ? 'Complete Maintenance' : 'Resolve Incident',
    };
  }
  return {
    title: 'Publish Update?',
    message: `This ${SERVICE_STATUS_STATE_LABELS[request.state]} update appears on ecoridemw.com/status under "${incident.title}": "${request.message}"`,
    confirmLabel: 'Publish Update',
  };
}

export const COMPONENTS_CONFIRMATION: ServiceStatusConfirmation = {
  title: 'Save Components?',
  message:
    'Names, descriptions, order and visibility change on ecoridemw.com/status straight away. Hidden services leave the public page.',
  confirmLabel: 'Save Components',
};

export function updateSuccessNotice(
  kind: ServiceStatusIncidentKind,
  state: ServiceStatusState,
): string {
  if (state === closingServiceStatusState(kind)) {
    return kind === 'maintenance'
      ? 'Maintenance completed on ecoridemw.com/status.'
      : 'Incident resolved on ecoridemw.com/status.';
  }
  return 'Update published to ecoridemw.com/status.';
}

export function reportSuccessNotice(kind: ServiceStatusIncidentKind): string {
  return kind === 'maintenance'
    ? 'Maintenance scheduled on ecoridemw.com/status.'
    : 'Incident published to ecoridemw.com/status.';
}

type ConfirmFn = (
  message: string,
  options: { title: string; confirmLabel: string },
) => Promise<unknown>;

/**
 * Asks first; runs `action` only on an explicit confirm. `onConfirmed` runs between the
 * two, so a form shows its pending label only once the write starts. Resolves to whether
 * the action ran.
 */
export async function runServiceStatusConfirmed(
  confirm: ConfirmFn,
  confirmation: ServiceStatusConfirmation,
  action: () => Promise<unknown>,
  onConfirmed?: () => void,
): Promise<boolean> {
  const answer = await confirm(confirmation.message, {
    title: confirmation.title,
    confirmLabel: confirmation.confirmLabel,
  });
  if (answer !== true) return false;
  onConfirmed?.();
  await action();
  return true;
}

/**
 * User-safe text for a failed write. Validation answers (400/422) supply their detail;
 * a 403 names the role boundary; everything else gets `fallback`.
 */
export function serviceStatusErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 403) return 'Your admin role cannot make this change.';
    if (status === 400 || status === 422) {
      const data: unknown = error.response?.data;
      const errors =
        data && typeof data === 'object'
          ? (data as Record<string, unknown>).errors
          : undefined;
      if (errors && typeof errors === 'object') {
        const text = Object.values(errors as Record<string, unknown>)
          .flat()
          .filter((entry): entry is string => typeof entry === 'string')
          .join(' ')
          .trim();
        if (text) return text;
      }
    }
  }
  return getUserFacingError(error, fallback);
}

export type ServiceStatusComponentDraft = {
  key: string;
  name: string;
  description: string;
  /** Text so the field can be cleared while typing. */
  sortOrder: string;
  isPublic: boolean;
};

export function toServiceStatusComponentDrafts(
  components: readonly ServiceStatusComponent[],
): ServiceStatusComponentDraft[] {
  return components.map((component) => ({
    key: component.key,
    name: component.name,
    description: component.description,
    sortOrder: String(component.sortOrder),
    isPublic: component.isPublic,
  }));
}

/** Validation messages for one component row, keyed by the field that failed. */
export type ServiceStatusComponentFieldErrors = {
  name?: string;
  sortOrder?: string;
};

export type ServiceStatusComponentsResult =
  | { ok: true; request: UpdateServiceStatusComponentsRequest }
  | { ok: false; errors: Record<string, ServiceStatusComponentFieldErrors> };

/** Keys pass through unchanged; errors are keyed by component key, then field. */
export function buildServiceStatusComponents(
  drafts: readonly ServiceStatusComponentDraft[],
): ServiceStatusComponentsResult {
  const errors: Record<string, ServiceStatusComponentFieldErrors> = {};
  const components = drafts.map((draft) => {
    const name = draft.name.trim();
    const order = draft.sortOrder.trim();
    const sortOrder = /^-?\d+$/.test(order) ? Number(order) : Number.NaN;
    const rowErrors: ServiceStatusComponentFieldErrors = {};
    if (!name) rowErrors.name = 'Enter a name.';
    if (!Number.isSafeInteger(sortOrder))
      rowErrors.sortOrder = 'Order must be a whole number.';
    if (rowErrors.name || rowErrors.sortOrder) errors[draft.key] = rowErrors;
    return {
      key: draft.key,
      name,
      description: draft.description.trim(),
      sortOrder,
      isPublic: draft.isPublic,
    };
  });
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, request: { components } };
}
