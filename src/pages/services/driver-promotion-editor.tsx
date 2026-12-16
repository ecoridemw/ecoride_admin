import axios from 'axios';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getSystemConfigurationChangelog,
  getUserFacingError,
  isStoredAdminLogin,
  previewDriverPromotion,
  type DriverPromotionCampaign,
  type DriverPromotionKind,
} from '../../api';
import {
  DataSelector,
  DataState,
  DateInputField,
  InlineNotice,
} from '../../components';
import { AdminSidePanel } from '../../components/admin-side-panel';
import {
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import {
  PANEL_BOTTOM_STYLE,
  SUBTITLE_STYLE_2,
} from '../../components/shared-classes-2';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  changeDriverPromotionKind,
  driverPromotionForm,
  driverPromotionKinds,
  isDriverPromotionRevisionStale,
  readDriverPromotionDraft,
  validateDriverPromotion,
  writeDriverPromotionDraft,
  type DriverPromotionFieldErrors,
  type DriverPromotionForm,
  type DriverPromotionReview,
} from '../../utils/driver-promotions';
import { formatDate } from '../../utils/formatters';
import { createRequestId } from '../../utils/request-id';

const twoColumns = 'grid grid-cols-1 gap-2 text-xs sm:grid-cols-2';
const kindOptions = Object.entries(driverPromotionKinds).map(
  ([value, label]) => ({ value, label }),
);
const scopeOptions = [{ value: 'national', label: 'Nationwide' }];

export default function DriverPromotionEditor({
  campaign,
  adminId,
  loginSessionId,
  campaigns,
  onClose,
  onReview,
  onRefresh,
}: {
  campaign?: DriverPromotionCampaign;
  adminId: string;
  loginSessionId: string | null;
  campaigns: DriverPromotionCampaign[];
  onClose: () => void;
  onReview: (review: DriverPromotionReview) => void;
  onRefresh: () => Promise<DriverPromotionCampaign[]>;
}) {
  const titleId = useId();
  const dialog = useAdminDialog();
  const recoveryKey = `ecoride_driver_promotion_draft:${adminId}:${campaign?.campaignId ?? 'create'}`;
  const [initial] = useState(() => driverPromotionForm(campaign));
  const currentRevision = (kind: DriverPromotionKind) =>
    campaigns.find((candidate) => candidate.kind === kind && candidate.editable)
      ?.revisionId ?? null;
  const [recovery] = useState(() => readDriverPromotionDraft(recoveryKey));
  const [form, setForm] = useState(recovery?.form ?? initial);
  const [savedForm, setSavedForm] = useState(recovery?.form ?? initial);
  const [expectedRevisionId, setExpectedRevisionId] = useState(() =>
    recovery ? recovery.expectedRevisionId : currentRevision(initial.kind),
  );
  const [fieldErrors, setFieldErrors] = useState<DriverPromotionFieldErrors>(
    {},
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(recovery ? 'Local draft restored' : '');
  const [submitting, setSubmitting] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [conflict, setConflict] = useState(false);
  const selectedRevision = currentRevision(form.kind);
  const stale =
    conflict ||
    isDriverPromotionRevisionStale(expectedRevisionId, selectedRevision);

  useEffect(() => () => request.current?.abort(), []);

  const close = async () => {
    if (request.current) return;
    if (JSON.stringify(form) !== JSON.stringify(savedForm)) {
      const choice = await dialog.confirm(
        'Keep these edits as a local draft before closing?',
        {
          title: 'Unsaved campaign edits',
          confirmLabel: 'Save draft and close',
          secondaryLabel: 'Discard unsaved edits',
        },
      );
      if (choice === null) return;
      if (
        choice &&
        !writeDriverPromotionDraft(recoveryKey, { form, expectedRevisionId })
      ) {
        setError(
          'The browser could not save this draft. Keep the editor open to preserve your changes.',
        );
        return;
      }
    }
    onClose();
  };

  const saveDraft = () => {
    if (!isStoredAdminLogin(loginSessionId, adminId)) return null;
    const token = createRequestId();
    if (
      writeDriverPromotionDraft(recoveryKey, {
        form,
        expectedRevisionId,
        token,
      })
    ) {
      setSavedForm(form);
      setNotice('Draft saved on this browser');
      setError('');
      return { key: recoveryKey, token };
    }
    setError('The browser could not save this draft.');
    return null;
  };

  const clearDraft = async () => {
    if (
      !(await dialog.confirm('Clear the form and its local draft?', {
        title: 'Clear campaign form?',
        confirmLabel: 'Clear form',
      }))
    )
      return;
    if (!writeDriverPromotionDraft(recoveryKey, null)) {
      setError('The browser could not clear this draft.');
      return;
    }
    setForm(initial);
    setSavedForm(initial);
    setExpectedRevisionId(currentRevision(initial.kind));
    setConflict(false);
    setFieldErrors({});
    setError('');
    setNotice('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      request.current ||
      stale ||
      !isStoredAdminLogin(loginSessionId, adminId)
    )
      return;
    const { draft, errors } = validateDriverPromotion(form);
    setFieldErrors(errors);
    setError('');
    if (!draft) {
      const firstError = Object.keys(errors)[0];
      document.getElementById(`${titleId}-${firstError}`)?.focus();
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setSubmitting(true);
    try {
      const preview = await previewDriverPromotion(
        draft,
        expectedRevisionId,
        controller.signal,
        {
          adminLoginSessionId: loginSessionId,
        },
      );
      if (
        controller.signal.aborted ||
        !isStoredAdminLogin(loginSessionId, adminId)
      )
        return;
      if (preview.validationError) {
        setError(preview.validationError);
      } else if (!preview.configChanges.length) {
        setNotice('No changes to stage');
      } else {
        const recovery = saveDraft();
        if (recovery)
          onReview({
            loginSessionId,
            draft,
            preview,
            expectedRevisionId,
            recovery,
          });
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (axios.isAxiosError(failure) && failure.response?.status === 409) {
        setConflict(true);
        void onRefresh();
      }
      setError(
        getUserFacingError(
          failure,
          'We could not validate the campaign. Try again.',
        ),
      );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSubmitting(false);
    }
  };

  const refreshForm = async () => {
    if (
      !(await dialog.confirm(
        'Load the latest campaign rules into the editor? You can save your current draft first.',
        {
          title: 'Load current campaign rules?',
          confirmLabel: 'Load current rules',
        },
      ))
    )
      return;
    const current = await onRefresh();
    const latest = current.find(
      (candidate) => candidate.kind === form.kind && candidate.editable,
    );
    if (campaign && latest?.campaignId !== campaign.campaignId) {
      setError(
        'This campaign can no longer be edited. Your local draft is still available.',
      );
      return;
    }
    const next = campaign
      ? driverPromotionForm(latest)
      : changeDriverPromotionKind(initial, form.kind);
    setForm(next);
    setSavedForm(next);
    setExpectedRevisionId(latest?.revisionId ?? null);
    setConflict(false);
    setFieldErrors({});
    setError('');
  };

  const change = (key: keyof DriverPromotionForm, value: string | boolean) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => ({ ...previous, [key]: undefined }));
    setNotice('');
  };

  const fieldProps = (key: keyof DriverPromotionForm) => ({
    id: `${titleId}-${key}`,
    'aria-invalid': Boolean(fieldErrors[key]),
    'aria-describedby': fieldErrors[key]
      ? `${titleId}-${key}-error`
      : undefined,
  });

  const fieldError = (key: keyof DriverPromotionForm) =>
    fieldErrors[key] ? (
      <p
        id={`${titleId}-${key}-error`}
        role="alert"
        className="mt-1 text-xs text-destructive"
      >
        {fieldErrors[key]}
      </p>
    ) : null;

  const field = (
    label: string,
    key:
      | 'campaignId'
      | 'title'
      | 'icon'
      | 'minimumCompletedRides'
      | 'distanceKm'
      | 'rewardAmount'
      | 'budgetAmount',
    type = 'text',
    step?: string,
  ) => (
    <Field
      label={label}
      id={fieldProps(key).id}
    >
      <InputControl
        {...fieldProps(key)}
        type={type}
        step={step}
        value={form[key]}
        className="input-promotion"
        onChange={(event) => change(key, event.target.value)}
        disabled={key === 'campaignId' && Boolean(campaign)}
      />
      {fieldError(key)}
    </Field>
  );
  const dateField = (
    label: string,
    key: 'startsOn' | 'endsOn' | 'cutoffLocalTime' | 'paymentLocalTime',
    type: 'date' | 'time',
  ) => (
    <div>
      <DateInputField
        {...fieldProps(key)}
        label={label}
        type={type}
        value={form[key]}
        onChange={(value) => change(key, value)}
        inputClassName="input-promotion"
      />
      {fieldError(key)}
    </div>
  );

  const heading = campaign
    ? 'Edit Driver Promotion'
    : 'Create New Driver Promotion';
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={() => void close()}
      closeDisabled={submitting}
      size="lg"
    >
      <div className="relative flex w-full flex-col bg-card px-4 pt-4 min-h-full">
        <div className="flex items-center justify-between mb-4 border-b border-border -mx-4 px-4 pb-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3
              id={titleId}
              className={SUBTITLE_STYLE_2}
            >
              {heading}
            </h3>
            {notice && (
              <span
                role="status"
                className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                {notice}
              </span>
            )}
          </div>
        </div>
        <form
          className="flex flex-1 flex-col space-y-3"
          noValidate
          onSubmit={(event) => void submit(event)}
        >
          {error && <InlineNotice tone="error">{error}</InlineNotice>}
          {stale && (
            <InlineNotice
              tone="warning"
              action={{
                label: 'Load current rules',
                onClick: () => void refreshForm(),
              }}
            >
              This campaign revision changed. Save your draft if needed, then
              load the current rules before staging.
            </InlineNotice>
          )}
          <fieldset
            disabled={submitting}
            className="min-w-0 flex-1 space-y-3"
          >
            <div className={twoColumns}>
              {field('Campaign ID', 'campaignId')}
              {field('Icon', 'icon')}
            </div>
            {field('Title', 'title')}
            <Field
              id={fieldProps('description').id}
              label="Description"
            >
              <TextAreaControl
                {...fieldProps('description')}
                value={form.description}
                onChange={(event) => change('description', event.target.value)}
                rows={2}
                className="input-promotion"
              />
              {fieldError('description')}
            </Field>
            <div className={twoColumns}>
              <Field label="Campaign type">
                <DataSelector
                  ariaLabel="Campaign type"
                  options={kindOptions}
                  value={form.kind}
                  disabled={Boolean(campaign)}
                  onChange={(kind) => {
                    if (kind !== 'shortRidesChampion' && kind !== 'mostRides')
                      return;
                    setForm((previous) =>
                      changeDriverPromotionKind(previous, kind),
                    );
                    setExpectedRevisionId(currentRevision(kind));
                    setConflict(false);
                    setFieldErrors({});
                  }}
                />
              </Field>
              <Field label="Eligibility scope">
                <DataSelector
                  ariaLabel="Eligibility scope"
                  options={scopeOptions}
                  value="national"
                  disabled
                  onChange={() => undefined}
                />
              </Field>
            </div>
            <div className={twoColumns}>
              {dateField('Start date', 'startsOn', 'date')}
              {dateField('End date', 'endsOn', 'date')}
            </div>
            <div className={twoColumns}>
              {dateField(
                'Counting cutoff (Blantyre time)',
                'cutoffLocalTime',
                'time',
              )}
              {dateField(
                'Payment time (Blantyre time)',
                'paymentLocalTime',
                'time',
              )}
            </div>
            <div className={twoColumns}>
              {field(
                'Minimum completed rides',
                'minimumCompletedRides',
                'number',
                '1',
              )}
              {form.kind === 'shortRidesChampion' &&
                field(
                  'Trip distance under (km)',
                  'distanceKm',
                  'number',
                  '0.001',
                )}
            </div>
            <div className={twoColumns}>
              {field('Daily prize (MWK)', 'rewardAmount', 'number', '1')}
              {field('Campaign budget (MWK)', 'budgetAmount', 'number', '1')}
            </div>
            <p className="text-xs text-muted-foreground">
              Ties are decided by who reaches the final qualifying count first.
            </p>
            <div className={twoColumns}>
              <label className="flex items-center gap-2">
                <InputControl
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(event) => change('enabled', event.target.checked)}
                />
                Enable campaign admission
              </label>
              <label className="flex items-center gap-2">
                <InputControl
                  type="checkbox"
                  checked={form.pauseSettlement}
                  onChange={(event) =>
                    change('pauseSettlement', event.target.checked)
                  }
                />
                Pause settlement
              </label>
            </div>
          </fieldset>
          <div
            className={`${PANEL_BOTTOM_STYLE} !mt-auto max-sm:flex-col max-sm:items-stretch`}
          >
            <div className="flex items-center gap-2 max-sm:flex-wrap">
              {(!campaign || stale) && (
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  disabled={submitting}
                  onClick={saveDraft}
                >
                  Save Draft
                </button>
              )}
              {!campaign && (
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs text-red-600 hover:text-red-700"
                  disabled={submitting}
                  onClick={() => void clearDraft()}
                >
                  Clear Form
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 max-sm:flex-wrap">
              <button
                type="button"
                onClick={() => void close()}
                className="btn-secondary"
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-green"
                disabled={submitting || stale}
              >
                {submitting
                  ? 'Validating…'
                  : campaign
                    ? 'Save Changes'
                    : heading}
              </button>
            </div>
          </div>
        </form>
      </div>
    </AdminSidePanel>
  );
}

function Field({
  label,
  id,
  children,
}: {
  label: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <div className="text-xs">
      <label
        htmlFor={id}
        className={`mb-1 ${FORM_LABEL_CLASS}`}
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function DriverPromotionAudit({
  campaign,
  adminId,
  loginSessionId,
  onClose,
}: {
  campaign: DriverPromotionCampaign;
  adminId: string;
  loginSessionId: string | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const key =
    campaign.kind === 'shortRidesChampion'
      ? 'ShortRidesChampion:Enabled'
      : 'MostRidesCampaign:Enabled';
  const audit = useQuery({
    queryKey: ['driverPromotionAudit', adminId, loginSessionId, key],
    queryFn: ({ signal }) =>
      getSystemConfigurationChangelog(key, signal, {
        adminLoginSessionId: loginSessionId,
      }),
    enabled: isStoredAdminLogin(loginSessionId, adminId),
  });
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="lg"
    >
      <div className="relative flex w-full flex-col bg-card px-4 pt-4 min-h-full">
        <div className="flex items-center justify-between mb-4 border-b border-border -mx-4 px-4 pb-4">
          <h3
            id={titleId}
            className={SUBTITLE_STYLE_2}
          >
            {driverPromotionKinds[campaign.kind]} audit log
          </h3>
        </div>
        {audit.isPending ? (
          <DataState
            kind="loading"
            label="Loading the audit log"
          />
        ) : audit.isError ? (
          <DataState
            kind="error"
            message="Unable to load the audit log."
            onRetry={() => void audit.refetch()}
          />
        ) : audit.data.length ? (
          <ul className="divide-y divide-border text-xs">
            {audit.data.map((item) => (
              <li
                key={item.auditId}
                className="py-2"
              >
                <p>
                  {item.actorName || 'Administrator'} ·{' '}
                  {formatDate(item.createdAt)}
                </p>
                <p className="text-muted-foreground">
                  {item.description || item.action}
                </p>
                <p className="text-muted-foreground">
                  Enabled {item.oldValue ?? '—'} to {item.newValue ?? '—'}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <DataState
            kind="empty"
            title="No recorded actions available."
          />
        )}
        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto`}>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
