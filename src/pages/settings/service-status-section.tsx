import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addServiceStatusUpdate,
  createServiceStatusIncident,
  getAdminServiceStatus,
  updateServiceStatusComponents,
} from '../../api';
import { BorderedPageSection } from '../../components/bordered-page-section';
import { ClickableSelectorTab } from '../../components/clickable-selector-tabs';
import { DataState } from '../../components/data-state';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components/data-page-primitives';
import {
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { InlineNotice } from '../../components/inline-notice';
import { ResponsiveDataSurface } from '../../components/responsive-data-surface';
import { StatusPill } from '../../components/status-pill';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { useAuth } from '../../context/auth-context';
import type {
  AddServiceStatusUpdateRequest,
  AdminServiceStatusOverview,
  CreateServiceStatusIncidentRequest,
  ServiceStatusComponent,
  ServiceStatusIncident,
  ServiceStatusIncidentKind,
  ServiceStatusState,
  UpdateServiceStatusComponentsRequest,
} from '../../types';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import {
  buildServiceStatusComponents,
  buildServiceStatusReport,
  buildServiceStatusUpdate,
  canEditServiceStatusComponents,
  closingServiceStatusState,
  COMPONENTS_CONFIRMATION,
  emptyServiceStatusReportForm,
  INCIDENT_IMPACT_OPTIONS,
  reportConfirmation,
  reportSuccessNotice,
  runServiceStatusConfirmed,
  SERVICE_STATUS_PAGE_URL,
  SERVICE_STATUS_PRESENTATION,
  SERVICE_STATUS_STATE_LABELS,
  serviceStatusComponentNames,
  serviceStatusErrorMessage,
  serviceStatusStateOptions,
  serviceStatusWindow,
  suggestedServiceStatusState,
  toServiceStatusComponentDrafts,
  updateConfirmation,
  updateSuccessNotice,
  type IncidentImpact,
  type ServiceStatusComponentDraft,
  type ServiceStatusComponentFieldErrors,
  type ServiceStatusReportField,
  type ServiceStatusReportForm,
} from './service-status';

/** `done` after a confirmed, successful write; `cancelled` when the admin declined. */
type ServiceStatusActionResult =
  | { status: 'done' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

type ServiceStatusPanelsProps = {
  overview: AdminServiceStatusOverview;
  canEditComponents: boolean;
  notice: string | null;
  /** Each handler asks first; `onConfirmed` runs once the admin confirms. */
  onReport: (
    request: CreateServiceStatusIncidentRequest,
    onConfirmed: () => void,
  ) => Promise<ServiceStatusActionResult>;
  onUpdate: (
    incident: ServiceStatusIncident,
    request: AddServiceStatusUpdateRequest,
    onConfirmed: () => void,
  ) => Promise<ServiceStatusActionResult>;
  onSaveComponents: (
    request: UpdateServiceStatusComponentsRequest,
    onConfirmed: () => void,
  ) => Promise<ServiceStatusActionResult>;
};

const ERROR_CLASS = 'text-xs text-destructive';
const HINT_CLASS = 'block text-xs text-muted-foreground';

/** The System Configs "Service Status" tab: publishes what ecoridemw.com/status shows. */
export function ServiceStatusSection() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const dialog = useAdminDialog();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: adminQueryKeys.configs.serviceStatus,
    queryFn: getAdminServiceStatus,
  });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: adminQueryKeys.configs.serviceStatus,
    });

  const reportMutation = useMutation({
    mutationFn: createServiceStatusIncident,
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id: string;
      request: AddServiceStatusUpdateRequest;
    }) => addServiceStatusUpdate(id, request),
    onSuccess: invalidate,
  });
  const componentsMutation = useMutation({
    mutationFn: updateServiceStatusComponents,
    onSuccess: invalidate,
  });

  if (isLoading) {
    return (
      <DataState
        kind="loading"
        label="Loading service status"
      />
    );
  }
  if (isError || !data) {
    return (
      <DataState
        kind="error"
        message="Could not load the service status. Try again."
        onRetry={() => void refetch()}
      />
    );
  }

  const confirmThen = async (
    confirmation: Parameters<typeof runServiceStatusConfirmed>[1],
    action: () => Promise<unknown>,
    success: string,
    fallback: string,
    onConfirmed: () => void,
  ): Promise<ServiceStatusActionResult> => {
    try {
      const ran = await runServiceStatusConfirmed(
        dialog.confirm,
        confirmation,
        action,
        onConfirmed,
      );
      if (!ran) return { status: 'cancelled' };
      setNotice(success);
      return { status: 'done' };
    } catch (error) {
      return {
        status: 'failed',
        message: serviceStatusErrorMessage(error, fallback),
      };
    }
  };

  return (
    <ServiceStatusPanels
      overview={data}
      canEditComponents={canEditServiceStatusComponents(user)}
      notice={notice}
      onReport={(request, onConfirmed) =>
        confirmThen(
          reportConfirmation(request, data.components),
          () => reportMutation.mutateAsync(request),
          reportSuccessNotice(request.kind),
          request.kind === 'maintenance'
            ? 'Could not schedule the maintenance. Try again.'
            : 'Could not publish the incident. Try again.',
          onConfirmed,
        )
      }
      onUpdate={(incident, request, onConfirmed) =>
        confirmThen(
          updateConfirmation(incident, request),
          () => updateMutation.mutateAsync({ id: incident.id, request }),
          updateSuccessNotice(incident.kind, request.state),
          'Could not publish the update. Try again.',
          onConfirmed,
        )
      }
      onSaveComponents={(request, onConfirmed) =>
        confirmThen(
          COMPONENTS_CONFIRMATION,
          () => componentsMutation.mutateAsync(request),
          'Components saved.',
          'Could not save the components. Try again.',
          onConfirmed,
        )
      }
    />
  );
}

/** Everything below the data boundary, so it renders from props alone. */
function ServiceStatusPanels({
  overview,
  canEditComponents,
  notice,
  onReport,
  onUpdate,
  onSaveComponents,
}: ServiceStatusPanelsProps) {
  const overall = SERVICE_STATUS_PRESENTATION[overview.overall];
  const publicComponents = overview.components.filter(
    (component) => component.isPublic,
  );

  // DOM order is the reading order on every screen: status, open items,
  // report, history, components. From xl the grid places the open items and
  // report on the left (spanning three rows; the last row is 1fr so status and
  // history stay together) and status and history on the right. Sections in
  // the grid drop the page bleed at xl so neighbouring columns never overlap.
  // Components stays full width below so its table has room.
  const inGrid = 'xl:mx-0 xl:px-0';
  return (
    <div className="space-y-4">
      {notice && <InlineNotice tone="success">✓ {notice}</InlineNotice>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] xl:grid-rows-[auto_auto_1fr] xl:items-start xl:gap-x-10">
        <BorderedPageSection
          className={`${inGrid} xl:col-start-2 xl:row-start-1`}
          title="Current Public Status"
          right={
            <a
              className="text-xs text-primary underline"
              href={SERVICE_STATUS_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open status page
            </a>
          }
        >
          <p className="text-xs text-muted-foreground">
            Derived from open incidents. Services with no open incident show as
            operational.
          </p>
          <StatusPill
            tone={overall.tone}
            className="mt-2"
          >
            Overall: {overall.label}
          </StatusPill>
          <ul className="mt-3 grid grid-cols-1 gap-x-4 text-xs sm:grid-cols-2 xl:grid-cols-1">
            {publicComponents.map((component) => {
              const status = SERVICE_STATUS_PRESENTATION[component.status];
              return (
                <li
                  key={component.key}
                  className="flex items-center justify-between gap-2 border-b border-border py-2"
                >
                  <span className="text-foreground">{component.name}</span>
                  <StatusPill tone={status.tone}>{status.label}</StatusPill>
                </li>
              );
            })}
          </ul>
        </BorderedPageSection>

        <div className="space-y-4 xl:col-start-1 xl:row-span-3 xl:row-start-1">
          <BorderedPageSection
            className={inGrid}
            title="Open Incidents and Maintenance"
          >
            {overview.openIncidents.length === 0 ? (
              <DataState
                kind="empty"
                title="No open incidents or maintenance"
                description="Report an incident or schedule maintenance below."
              />
            ) : (
              <div className="divide-y divide-border">
                {overview.openIncidents.map((incident) => (
                  <OpenServiceStatusItem
                    key={incident.id}
                    incident={incident}
                    components={overview.components}
                    onUpdate={onUpdate}
                  />
                ))}
              </div>
            )}
          </BorderedPageSection>

          <BorderedPageSection
            className={inGrid}
            title="Report"
          >
            <ServiceStatusReportPanel
              components={overview.components}
              onReport={onReport}
            />
          </BorderedPageSection>
        </div>

        <BorderedPageSection
          className={`${inGrid} xl:col-start-2 xl:row-start-2`}
          title="History (90 days)"
        >
          {overview.history.length === 0 ? (
            <DataState
              kind="empty"
              title="No incidents in the last 90 days"
            />
          ) : (
            <ul className="divide-y divide-border text-xs">
              {overview.history.map((incident) => {
                const impact = SERVICE_STATUS_PRESENTATION[incident.impact];
                return (
                  <li
                    key={incident.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="min-w-0 break-words text-foreground">
                      {incident.title}
                    </span>
                    <span className="flex min-w-0 flex-wrap items-center gap-2 text-muted-foreground">
                      {serviceStatusWindow(incident)}
                      <StatusPill
                        tone={impact.tone}
                        className="shrink-0"
                      >
                        {impact.label}
                      </StatusPill>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </BorderedPageSection>
      </div>

      {canEditComponents && (
        <BorderedPageSection title="Components">
          <ServiceStatusComponentsEditor
            components={overview.components}
            onSave={onSaveComponents}
          />
        </BorderedPageSection>
      )}
    </div>
  );
}

function OpenServiceStatusItem({
  incident,
  components,
  onUpdate,
}: {
  incident: ServiceStatusIncident;
  components: readonly ServiceStatusComponent[];
  onUpdate: ServiceStatusPanelsProps['onUpdate'];
}) {
  const messageId = useId();
  // Null follows the suggestion for the item's current state, so it moves on
  // after a publish once the refreshed item arrives.
  const [chosenState, setState] = useState<ServiceStatusState | null>(null);
  const state = chosenState ?? suggestedServiceStatusState(incident);
  const [message, setMessage] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const impact = SERVICE_STATUS_PRESENTATION[incident.impact];
  const maintenance = incident.kind === 'maintenance';
  const timeWindow = serviceStatusWindow(incident);

  const submit = async (nextState: ServiceStatusState) => {
    setActionError(null);
    const built = buildServiceStatusUpdate(incident.kind, nextState, message);
    if (!built.ok) {
      setFieldError(built.error);
      return;
    }
    setFieldError(null);
    const result = await onUpdate(incident, built.request, () => setBusy(true));
    setBusy(false);
    if (result.status === 'failed') setActionError(result.message);
    if (result.status === 'done') {
      setMessage('');
      setState(null);
    }
  };

  return (
    <article className="space-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">
          {incident.title}
        </h4>
        <div className="flex gap-2">
          <StatusPill tone={impact.tone}>{impact.label}</StatusPill>
          <StatusPill tone="neutral">
            {SERVICE_STATUS_STATE_LABELS[incident.state]}
          </StatusPill>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Affects{' '}
        {serviceStatusComponentNames(incident.componentKeys, components)}
        {timeWindow ? ` · ${timeWindow}` : ''}
      </p>
      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        {incident.updates.length > 0 && (
          <ol className="mt-3 space-y-3 border-l border-border pl-4">
            {incident.updates.map((update) => (
              <li
                key={update.id}
                className="text-xs"
              >
                <p className="font-medium text-foreground">
                  {SERVICE_STATUS_STATE_LABELS[update.state]}{' '}
                  <span className="text-muted-foreground">
                    · {formatDate(update.createdAt)}
                  </span>
                </p>
                <p className="mt-0.5 text-muted-foreground">{update.message}</p>
              </li>
            ))}
          </ol>
        )}
        <div
          className={`mt-3 space-y-2 text-xs ${
            incident.updates.length > 0
              ? ''
              : 'lg:col-span-2 xl:col-span-1 2xl:col-span-2'
          }`}
        >
          <label
            htmlFor={messageId}
            className={`mb-1 ${FORM_LABEL_CLASS}`}
          >
            Add Public Update
          </label>
          <ClickableSelectorTab<ServiceStatusState>
            items={serviceStatusStateOptions(incident.kind)}
            activeValue={state}
            onChange={setState}
            ariaLabel={maintenance ? 'Maintenance state' : 'Incident state'}
          />
          <TextAreaControl
            id={messageId}
            rows={3}
            className="input w-full text-xs"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Say what changed and what people can do."
          />
          {fieldError ? (
            <p
              role="alert"
              className={`mt-1 ${ERROR_CLASS}`}
            >
              {fieldError}
            </p>
          ) : (
            <span className={HINT_CLASS}>
              Shown publicly with the time you publish it.
            </span>
          )}
          {actionError && (
            <p
              role="alert"
              className={ERROR_CLASS}
            >
              {actionError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() =>
                void submit(closingServiceStatusState(incident.kind))
              }
            >
              {maintenance ? 'Complete Maintenance' : 'Resolve Incident'}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => void submit(state)}
            >
              {busy ? 'Publishing...' : 'Publish Update'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ServiceStatusReportPanel({
  components,
  onReport,
}: {
  components: readonly ServiceStatusComponent[];
  onReport: ServiceStatusPanelsProps['onReport'];
}) {
  const idPrefix = useId();
  const [form, setForm] = useState<ServiceStatusReportForm>(() =>
    emptyServiceStatusReportForm(),
  );
  const [errors, setErrors] = useState<
    Partial<Record<ServiceStatusReportField, string>>
  >({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const maintenance = form.kind === 'maintenance';

  const update = (patch: Partial<ServiceStatusReportForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  const toggleService = (key: string, checked: boolean) =>
    setForm((current) => ({
      ...current,
      componentKeys: checked
        ? [...current.componentKeys.filter((entry) => entry !== key), key]
        : current.componentKeys.filter((entry) => entry !== key),
    }));

  const submit = async () => {
    setActionError(null);
    const built = buildServiceStatusReport(form);
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    setErrors({});
    const result = await onReport(built.request, () => setBusy(true));
    setBusy(false);
    if (result.status === 'failed') setActionError(result.message);
    if (result.status === 'done')
      setForm(emptyServiceStatusReportForm(form.kind));
  };

  const fieldError = (field: ServiceStatusReportField) =>
    errors[field] ? (
      <p
        role="alert"
        className={`mt-1 ${ERROR_CLASS}`}
      >
        {errors[field]}
      </p>
    ) : null;

  return (
    <>
      <ClickableSelectorTab<ServiceStatusIncidentKind>
        items={[
          { value: 'incident', label: 'Report an Incident' },
          { value: 'maintenance', label: 'Schedule Maintenance' },
        ]}
        activeValue={form.kind}
        onChange={(kind) => {
          update({ kind });
          setErrors({});
          setActionError(null);
        }}
        ariaLabel="Report type"
      />
      <div className="mt-3 space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-title`}
              className={`mb-1 ${FORM_LABEL_CLASS}`}
            >
              Public Title
            </label>
            <InputControl
              id={`${idPrefix}-title`}
              className="input w-full"
              value={form.title}
              onChange={(event) => update({ title: event.target.value })}
              placeholder={
                maintenance
                  ? 'Payment provider upgrade'
                  : 'Delayed mobile money confirmations'
              }
            />
            {fieldError('title')}
          </div>
          {maintenance ? (
            <div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor={`${idPrefix}-start`}
                    className={`mb-1 ${FORM_LABEL_CLASS}`}
                  >
                    Starts
                  </label>
                  <InputControl
                    id={`${idPrefix}-start`}
                    type="datetime-local"
                    className="input w-full"
                    value={form.scheduledStart}
                    onChange={(event) =>
                      update({ scheduledStart: event.target.value })
                    }
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${idPrefix}-end`}
                    className={`mb-1 ${FORM_LABEL_CLASS}`}
                  >
                    Ends
                  </label>
                  <InputControl
                    id={`${idPrefix}-end`}
                    type="datetime-local"
                    className="input w-full"
                    value={form.scheduledEnd}
                    onChange={(event) =>
                      update({ scheduledEnd: event.target.value })
                    }
                  />
                </div>
              </div>
              {fieldError('schedule')}
            </div>
          ) : (
            <div>
              <span className={`mb-1 ${FORM_LABEL_CLASS}`}>Impact</span>
              <ClickableSelectorTab<IncidentImpact>
                items={INCIDENT_IMPACT_OPTIONS}
                activeValue={form.impact}
                onChange={(impact) => update({ impact })}
                ariaLabel="Incident impact"
              />
            </div>
          )}
        </div>
        <fieldset>
          <legend className={`mb-1 ${FORM_LABEL_CLASS}`}>
            Affected Services
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-4">
            {components.map((component) => (
              <label
                key={component.key}
                className="flex items-center gap-2"
              >
                <InputControl
                  type="checkbox"
                  checked={form.componentKeys.includes(component.key)}
                  onChange={(event) =>
                    toggleService(component.key, event.target.checked)
                  }
                />
                {component.name}
                {!component.isPublic && (
                  <span className="text-muted-foreground">(hidden)</span>
                )}
              </label>
            ))}
          </div>
          {fieldError('services')}
        </fieldset>
        <div>
          <label
            htmlFor={`${idPrefix}-message`}
            className={`mb-1 ${FORM_LABEL_CLASS}`}
          >
            First Public Update
          </label>
          <TextAreaControl
            id={`${idPrefix}-message`}
            rows={3}
            className="input w-full text-xs"
            value={form.message}
            onChange={(event) => update({ message: event.target.value })}
            placeholder="Say what riders or drivers will notice and what they can do."
          />
          {fieldError('message')}
        </div>
        {actionError && (
          <p
            role="alert"
            className={ERROR_CLASS}
          >
            {actionError}
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy
              ? maintenance
                ? 'Scheduling...'
                : 'Publishing...'
              : maintenance
                ? 'Schedule Maintenance'
                : 'Publish Incident'}
          </button>
        </div>
      </div>
    </>
  );
}

function ServiceStatusComponentsEditor({
  components,
  onSave,
}: {
  components: readonly ServiceStatusComponent[];
  onSave: ServiceStatusPanelsProps['onSaveComponents'];
}) {
  // Null until the admin edits, so a refetch after saving shows the saved values.
  const [edited, setEdited] = useState<ServiceStatusComponentDraft[] | null>(
    null,
  );
  const [errors, setErrors] = useState<
    Record<string, ServiceStatusComponentFieldErrors>
  >({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const drafts = edited ?? toServiceStatusComponentDrafts(components);

  const change = (key: string, patch: Partial<ServiceStatusComponentDraft>) =>
    setEdited(
      drafts.map((draft) =>
        draft.key === key ? { ...draft, ...patch } : draft,
      ),
    );

  const save = async () => {
    setActionError(null);
    const built = buildServiceStatusComponents(drafts);
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    setErrors({});
    const result = await onSave(built.request, () => setBusy(true));
    setBusy(false);
    if (result.status === 'failed') setActionError(result.message);
    if (result.status === 'done') setEdited(null);
  };

  const fieldError = (
    key: string,
    field: keyof ServiceStatusComponentFieldErrors,
  ) => {
    const message = errors[key]?.[field];
    return message ? (
      <p
        role="alert"
        className={`mt-1 ${ERROR_CLASS}`}
      >
        {message}
      </p>
    ) : null;
  };

  const nameInput = (draft: ServiceStatusComponentDraft) => (
    <InputControl
      aria-label={`Name of ${draft.key}`}
      aria-invalid={errors[draft.key]?.name ? true : undefined}
      placeholder="Name"
      className="input w-full"
      value={draft.name}
      onChange={(event) => change(draft.key, { name: event.target.value })}
    />
  );
  const descriptionInput = (draft: ServiceStatusComponentDraft) => (
    <InputControl
      aria-label={`Description of ${draft.key}`}
      placeholder="Description"
      className="input w-full"
      value={draft.description}
      onChange={(event) =>
        change(draft.key, { description: event.target.value })
      }
    />
  );
  const orderInput = (draft: ServiceStatusComponentDraft) => (
    <InputControl
      aria-label={`Order of ${draft.key}`}
      aria-invalid={errors[draft.key]?.sortOrder ? true : undefined}
      placeholder="Order"
      type="number"
      step={1}
      className="input w-full"
      value={draft.sortOrder}
      onChange={(event) => change(draft.key, { sortOrder: event.target.value })}
    />
  );
  const publicInput = (draft: ServiceStatusComponentDraft) => (
    <label className="flex items-center gap-2">
      <InputControl
        type="checkbox"
        aria-label={`Show ${draft.name.trim() || draft.key} on the public page`}
        checked={draft.isPublic}
        onChange={(event) =>
          change(draft.key, { isPublic: event.target.checked })
        }
      />
      Public
    </label>
  );

  return (
    <div className="space-y-4 text-xs">
      <p className="text-xs text-muted-foreground">
        Keys never change. Hidden services stay off the public page.
      </p>
      <ResponsiveDataSurface
        mobile={drafts.map((draft) => (
          <article
            key={draft.key}
            className="admin-mobile-data-card space-y-2"
          >
            <p className="admin-mobile-stat-label font-mono">{draft.key}</p>
            {nameInput(draft)}
            {fieldError(draft.key, 'name')}
            {descriptionInput(draft)}
            <div className="grid grid-cols-2 items-start gap-2">
              <div>
                {orderInput(draft)}
                {fieldError(draft.key, 'sortOrder')}
              </div>
              <div className="flex min-h-10 items-center">
                {publicInput(draft)}
              </div>
            </div>
          </article>
        ))}
        desktop={
          <TableSurface>
            {/* Fixed widths for key, name, order and visibility; description takes
                the rest. The lower minimum fits the content width at 1280. */}
            <StandardTable
              resizable={false}
              className="w-full min-w-0 sm:min-w-[760px] table-fixed text-sm"
            >
              <StandardTableHead>
                <tr>
                  <StandardHeadCell
                    sortable={false}
                    className="w-40"
                  >
                    Key
                  </StandardHeadCell>
                  <StandardHeadCell
                    sortable={false}
                    className="w-56"
                  >
                    Name
                  </StandardHeadCell>
                  <StandardHeadCell sortable={false}>
                    Description
                  </StandardHeadCell>
                  <StandardHeadCell
                    sortable={false}
                    className="w-24"
                  >
                    Order
                  </StandardHeadCell>
                  <StandardHeadCell
                    sortable={false}
                    className="w-32"
                  >
                    Visibility
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {drafts.map((draft) => (
                  <tr
                    key={draft.key}
                    className="align-top"
                  >
                    <td className="px-4 py-3 font-mono text-xs">{draft.key}</td>
                    <td className="px-4 py-3 text-xs">
                      {nameInput(draft)}
                      {fieldError(draft.key, 'name')}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {descriptionInput(draft)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {orderInput(draft)}
                      {fieldError(draft.key, 'sortOrder')}
                    </td>
                    <td className="px-4 py-3 text-xs">{publicInput(draft)}</td>
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      {actionError && (
        <p
          role="alert"
          className={ERROR_CLASS}
        >
          {actionError}
        </p>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          className="btn-primary"
          disabled={busy || edited === null}
          onClick={() => void save()}
        >
          {busy ? 'Saving...' : 'Save Components'}
        </button>
      </div>
    </div>
  );
}
