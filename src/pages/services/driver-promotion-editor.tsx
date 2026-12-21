import axios from 'axios';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  getConfigCatalogue,
  getSystemConfigurationChangelog,
  getUserFacingError,
  isStoredAdminLogin,
  previewDriverPromotion,
  previewDriverPromotionSafetyAction,
  type DriverPromotionCampaign,
  type DriverPromotionDefinition,
  type DriverPromotionKind,
  type DriverPromotionSafetyAction,
} from '../../api';
import { campaignCategory, formatConfigName } from '../../utils/system-config-display';
import {
  DataSelector,
  DataState,
  DateInputField,
  InlineNotice,
  SelectorMenu,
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
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { changeAwardCadence, driverPromotionSchedule } from '../../utils/driver-promotion-schedule';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  DRIVER_PROMOTION_AUDIT_QUERY_KEY,
  awardCadenceOptions,
  awardScheduleLabel,
  awardSettlementLabel,
  changeDriverPromotionKind,
  canSetUpDriverPromotion,
  driverPromotionEditorFields,
  driverPromotionForm,
  driverPromotionFormSafetyAction,
  driverPromotionKinds,
  driverPromotionPublicationCopy,
  isDriverPromotionRevisionStale,
  matchesDriverPromotionDefinition,
  driverPromotionRecoveryKey,
  readDriverPromotionDraft,
  restoreDriverPromotionDraft,
  supportsDriverPromotionEditor,
  validateDriverPromotion,
  writeDriverPromotionDraft,
  type DriverPromotionFieldErrors,
  type DriverPromotionForm,
  type DriverPromotionReview,
} from '../../utils/driver-promotions';
import { formatDate, formatMoney } from '../../utils/formatters';
import { createRequestId } from '../../utils/request-id';

const twoColumns = 'grid grid-cols-1 gap-2 text-xs sm:grid-cols-2';
const scopeOptions = [{ value: 'national', label: 'Nationwide' }];

export default function DriverPromotionEditor({
  campaign,
  initialKind,
  preselected = false,
  safetyAction,
  safetyRevisionId,
  adminId,
  loginSessionId,
  definitions,
  publicationPushAvailable,
  creationKinds,
  canEditCampaign,
  onClose,
  onReview,
  onRefresh,
}: {
  campaign?: DriverPromotionCampaign;
  initialKind: DriverPromotionKind;
  preselected?: boolean;
  safetyAction?: DriverPromotionSafetyAction;
  safetyRevisionId?: string | null;
  adminId: string;
  loginSessionId: string | null;
  definitions: DriverPromotionDefinition[];
  publicationPushAvailable: boolean;
  creationKinds: DriverPromotionKind[];
  canEditCampaign: boolean;
  onClose: () => void;
  onReview: (review: DriverPromotionReview) => void;
  onRefresh: (kind: DriverPromotionKind) => Promise<{
    definition?: DriverPromotionDefinition;
    campaign?: DriverPromotionCampaign;
  }>;
}) {
  const titleId = useId();
  const dialog = useAdminDialog();
  const recoveryKey = driverPromotionRecoveryKey(
    adminId, initialKind, campaign, preselected, safetyAction,
  );
  const definitionFor = (kind: DriverPromotionKind) =>
    definitions.find((definition) => definition.kind === kind);
  const [initial] = useState(() =>
    changeDriverPromotionKind(driverPromotionForm(campaign), initialKind),
  );
  const [approved, setApproved] = useState(initial);
  const [recovery] = useState(() => {
    if (safetyAction) return;
    return restoreDriverPromotionDraft(
      readDriverPromotionDraft(recoveryKey),
      campaign,
      campaign || preselected ? [initialKind] : creationKinds,
    );
  });
  const [form, setForm] = useState({ ...initial, ...recovery?.form });
  const [savedForm, setSavedForm] = useState(form);
  const [reviewedRevisions, setReviewedRevisions] = useState(() => {
    const revisions = new Map(
      definitions.map(({ kind, currentRevisionId }) => [
        kind,
        currentRevisionId,
      ]),
    );
    if (recovery)
      revisions.set(recovery.form.kind, recovery.expectedRevisionId);
    else if (safetyRevisionId !== undefined)
      revisions.set(initialKind, safetyRevisionId);
    else if (campaign) revisions.set(campaign.kind, campaign.revisionId);
    return revisions;
  });
  const expectedRevisionId = reviewedRevisions.get(form.kind) ?? null;
  const [fieldErrors, setFieldErrors] = useState<DriverPromotionFieldErrors>(
    {},
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(recovery ? 'Local draft restored' : '');
  const [submitting, setSubmitting] = useState(false);
  const [sendPushWhenPublished, setSendPushWhenPublished] = useState(false);
  const canRequestPublicationPush = publicationPushAvailable &&
    !safetyAction && (!campaign || campaign.status === 'draft');
  const wantsPublicationPush = canRequestPublicationPush && form.enabled && sendPushWhenPublished;
  const publicationCopy = wantsPublicationPush
    ? driverPromotionPublicationCopy(form)
    : undefined;
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [conflictedKinds, setConflictedKinds] = useState<
    ReadonlySet<DriverPromotionKind>
  >(new Set());
  const definition = definitionFor(form.kind);
  const extraFields = driverPromotionEditorFields(definition);
  const hasWinnerCount = definition?.fields.some(({ name, dataType }) =>
    name === 'winnerCount' && dataType === 'int') ?? false;
  const cadenceMenu = useDropdownMenu();
  const cadenceEnabled = extraFields.has('awardCadence');
  const cadence = awardCadenceOptions.find(({ value }) => value === form.awardCadence);
  const schedule = driverPromotionSchedule(form);
  const winnerCount = hasWinnerCount ? Number(form.winnerCount) : 1;
  const prizePerWinner = Number(form.rewardAmount);
  const maximumPayout = Number.isSafeInteger(winnerCount) && winnerCount > 0 &&
    Number.isSafeInteger(prizePerWinner) && prizePerWinner > 0
    ? BigInt(winnerCount) * BigInt(prizePerWinner) : null;
  const period = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[form.awardCadence];
  const kindOptions = definitions
    .filter(
      ({ kind }) =>
        supportsDriverPromotionEditor(kind) &&
        (creationKinds.includes(kind) || kind === form.kind),
    )
    .map(({ kind, displayName }) => ({ value: kind, label: displayName }));
  const blocked =
    !definition ||
    (safetyAction
      ? !definition.actions.includes(safetyAction)
      : campaign
        ? !canEditCampaign
        : preselected
          ? !canSetUpDriverPromotion(definition)
          : !creationKinds.includes(form.kind));
  const stale =
    conflictedKinds.has(form.kind) ||
    Boolean(
      definition &&
      isDriverPromotionRevisionStale(
        expectedRevisionId,
        definition.currentRevisionId,
      ),
    );
  const busy = submitting || refreshing;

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
    setSendPushWhenPublished(false);
    setFieldErrors({});
    setError('');
    setNotice('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      request.current ||
      stale ||
      blocked ||
      !isStoredAdminLogin(loginSessionId, adminId)
    )
      return;
    const toggleAction = campaign
      ? driverPromotionFormSafetyAction(approved, form)
      : undefined;
    const scopedAction =
      safetyAction ??
      (toggleAction && definition?.actions.includes(toggleAction)
        ? toggleAction
        : undefined);
    const { draft, errors } = scopedAction
      ? { draft: undefined, errors: {} }
      : validateDriverPromotion(form, extraFields, hasWinnerCount
        ? { multipleEnabled: definition?.multipleWinnersEnabled === true }
        : undefined);
    setFieldErrors(errors);
    setError('');
    if (!draft && !scopedAction) {
      const firstError = Object.keys(errors)[0];
      document.getElementById(`${titleId}-${firstError}`)?.focus();
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setSubmitting(true);
    try {
      const scope = { adminLoginSessionId: loginSessionId };
      const preview = scopedAction
        ? await previewDriverPromotionSafetyAction(
            form.kind,
            expectedRevisionId,
            scopedAction,
            controller.signal,
            scope,
          )
        : draft &&
          (await previewDriverPromotion(
            draft,
            expectedRevisionId,
            controller.signal,
            scope,
            wantsPublicationPush,
          ));
      if (
        !preview ||
        controller.signal.aborted ||
        !isStoredAdminLogin(loginSessionId, adminId)
      )
        return;
      if (preview.revisionId !== expectedRevisionId) {
        setConflictedKinds((previous) => new Set(previous).add(form.kind));
        void onRefresh(form.kind);
      } else if (preview.validationError) {
        setError(preview.validationError);
      } else if (wantsPublicationPush && !preview.publicationPush) {
        setError('The server could not preview the launch push. Try again or clear the checkbox.');
      } else if (!preview.configChanges.length) {
        setNotice('No changes to stage');
      } else {
        const recovery = saveDraft();
        if (recovery)
          onReview({
            loginSessionId,
            safetyAction: scopedAction,
            draft: scopedAction
              ? {
                  kind: form.kind,
                  title:
                    definition?.currentCampaignTitle ??
                    campaign?.title ??
                    definition?.displayName ??
                    '',
                  enabled:
                    scopedAction !== 'stop' &&
                    definition?.admissionStatus === 'enabled',
                  pauseSettlement:
                    scopedAction === 'hold' ||
                    definition?.settlementStatus === 'held',
                }
              : draft!,
            preview,
            expectedRevisionId,
            recovery,
          });
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (axios.isAxiosError(failure) && failure.response?.status === 409) {
        setConflictedKinds((previous) => new Set(previous).add(form.kind));
        void onRefresh(form.kind);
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
    if (request.current) return;
    if (
      !(await dialog.confirm(
        safetyAction
          ? 'Load the latest revision for this campaign action?'
          : 'Load the latest campaign rules into the editor? You can save your current draft first.',
        {
          title: safetyAction
            ? 'Load current campaign revision?'
            : 'Load current campaign rules?',
          confirmLabel: safetyAction
            ? 'Load current revision'
            : 'Load current rules',
        },
      ))
    )
      return;
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRefreshing(true);
    try {
      const { definition: latestDefinition, campaign: latest } =
        await onRefresh(form.kind);
      if (
        controller.signal.aborted ||
        !isStoredAdminLogin(loginSessionId, adminId)
      )
        return;
      if (
        !latestDefinition ||
        (campaign &&
          (!latest ||
            latest.campaignId !== campaign.campaignId ||
            !matchesDriverPromotionDefinition(latestDefinition, latest)))
      ) {
        setError(
          'This campaign can no longer be edited. Your local draft is still available.',
        );
        return;
      }
      const next = campaign
        ? driverPromotionForm(latest)
        : changeDriverPromotionKind(initial, form.kind);
      setForm(next);
      setApproved(next);
      setSavedForm(next);
      setSendPushWhenPublished(false);
      setReviewedRevisions((previous) =>
        new Map(previous).set(form.kind, latestDefinition.currentRevisionId),
      );
      setConflictedKinds(
        (previous) =>
          new Set([...previous].filter((kind) => kind !== form.kind)),
      );
      setFieldErrors({});
      setError('');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setRefreshing(false);
    }
  };

  const change = (key: keyof DriverPromotionForm, value: string | boolean) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (key === 'enabled' && value === false) setSendPushWhenPublished(false);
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
      | 'winnerCount'
      | 'distanceKm'
      | 'rewardAmount'
      | 'budgetAmount'
      | 'reportFareThresholdMwk'
      | 'reportAcceptanceMinutes',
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
        min={key === 'winnerCount' ? '1' : undefined}
        step={step}
        value={form[key] ?? ''}
        className="input-promotion"
        onChange={(event) => change(key, event.target.value)}
        disabled={key === 'campaignId' && Boolean(campaign)}
      />
      {fieldError(key)}
    </Field>
  );
  const awardNumber = (key: 'awardDay' | 'awardMonth', label: string, max: number, hint: string) => (
    <Field label={label} id={fieldProps(key).id}>
      <InputControl
        {...fieldProps(key)}
        type="number"
        value={form[key]}
        onChange={(event) => change(key, event.target.value)}
        className="input-promotion"
        placeholder="4"
        min="1"
        max={max}
        required
        disabled={!cadenceEnabled}
      />
      <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>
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

  const heading = safetyAction
    ? safetyAction === 'stop'
      ? 'Stop Campaign Admission'
      : 'Hold Campaign Settlement'
    : campaign
      ? 'Edit Driver Promotion'
      : 'Create New Driver Promotion';
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={() => void close()}
      closeDisabled={busy}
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
          {blocked && (
            <InlineNotice tone="warning">
              {safetyAction
                ? 'This campaign action is unavailable.'
                : 'This campaign action is unavailable. Any local draft remains available.'}
            </InlineNotice>
          )}
          {stale && (
            <InlineNotice
              tone="warning"
              action={
                busy
                  ? undefined
                  : {
                      label: safetyAction
                        ? 'Load current revision'
                        : 'Load current rules',
                      onClick: () => void refreshForm(),
                    }
              }
            >
              {safetyAction
                ? 'This campaign revision changed. Load the current revision before staging.'
                : 'This campaign revision changed. Save your draft if needed, then load the current rules before staging.'}
            </InlineNotice>
          )}
          {safetyAction ? (
            <p className="flex-1 text-xs text-foreground">
              {safetyAction === 'stop'
                ? 'Stop admitting rides to'
                : 'Pause settlement for'}{' '}
              {definition?.currentCampaignTitle ??
                definition?.displayName ??
                'this campaign'}
              .
            </p>
          ) : (
            <fieldset
              disabled={busy || blocked}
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
                  onChange={(event) =>
                    change('description', event.target.value)
                  }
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
                    disabled={Boolean(campaign) || preselected}
                    onChange={(kind) => {
                      if (
                        !supportsDriverPromotionEditor(kind) ||
                        !creationKinds.includes(kind)
                      )
                        return;
                      setForm((previous) =>
                        changeDriverPromotionKind(previous, kind),
                      );
                      setSendPushWhenPublished(false);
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
              {(cadenceEnabled || form.awardCadence !== 'daily') && (
                <div className={twoColumns}>
                  <Field label="Award cadence">
                    <SelectorMenu
                      ariaLabel="Award cadence"
                      menuRef={cadenceMenu.menuRef}
                      isOpen={cadenceMenu.isOpen}
                      selectedLabel={cadence?.label ?? 'Schedule unavailable'}
                      options={awardCadenceOptions}
                      disabled={!cadenceEnabled}
                      onToggle={cadenceMenu.toggleMenu}
                      onSelect={(value) => {
                        const option = awardCadenceOptions.find((item) => item.value === value);
                        if (option) {
                          setForm((previous) => changeAwardCadence(previous, option.value));
                          setFieldErrors({});
                          setNotice('');
                        }
                        cadenceMenu.closeMenu();
                      }}
                      wrapperClassName="w-full"
                    />
                    {fieldError('awardCadence')}
                  </Field>
                  {form.awardCadence === 'weekly' &&
                    awardNumber('awardDay', 'Award day (1–7)', 7, '1=Mon, 4=Thu, 7=Sun')}
                  {form.awardCadence === 'monthly' &&
                    awardNumber('awardDay', 'Award day (1–31)', 31, 'Shorter months use the last day.')}
                  {form.awardCadence === 'yearly' && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {awardNumber('awardMonth', 'Award month (1–12)', 12, '1=Jan, 12=Dec')}
                      {awardNumber('awardDay', 'Award day (1–31)', 31, '29 February moves to 28 February in other years.')}
                    </div>
                  )}
                </div>
              )}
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
                  `Minimum completed rides per ${period}`,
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
              {hasWinnerCount ? (
                <>
                  <div className={twoColumns}>
                    {field('Number of winners', 'winnerCount', 'number', '1')}
                    {field(`${cadence?.label} prize per winner (MWK)`, 'rewardAmount', 'number', '1')}
                  </div>
                  {maximumPayout !== null && (
                    <p className="text-xs text-muted-foreground">
                      Up to {winnerCount} qualifying {winnerCount === 1 ? 'driver can win' : 'drivers can each win'} {formatMoney(prizePerWinner)} per {period}.
                      {winnerCount > 1 && <> Maximum payout per {period} MWK {maximumPayout.toLocaleString('en-GB')}.</>}
                    </p>
                  )}
                  <div className={twoColumns}>
                    {field('Campaign budget (MWK)', 'budgetAmount', 'number', '1')}
                  </div>
                </>
              ) : (
                <div className={twoColumns}>
                  {field(`${cadence?.label} prize (MWK)`, 'rewardAmount', 'number', '1')}
                  {field('Campaign budget (MWK)', 'budgetAmount', 'number', '1')}
                </div>
              )}
              {schedule && (
                <div className="space-y-1 border-l border-border pl-2 text-xs text-muted-foreground" aria-live="polite">
                  <p className="font-medium text-foreground">
                    {awardScheduleLabel({ awardCadence: form.awardCadence, awardDay: Number(form.awardDay), awardMonth: Number(form.awardMonth) })}
                    {' · '}{schedule.awardCount} award {schedule.awardCount === 1 ? 'period' : 'periods'}
                  </p>
                  <p>First payment (CAT) {awardSettlementLabel(schedule.firstSettlementLocal)}</p>
                  <p>Last payment (CAT) {awardSettlementLabel(schedule.lastSettlementLocal)}</p>
                  {form.awardCadence !== 'daily' && schedule.lastSettlementLocal.slice(0, 10) > form.endsOn && (
                    <p>The final partial period pays after the campaign ends.</p>
                  )}
                  {maximumPayout !== null && (
                    <p>Maximum campaign spend MWK {(BigInt(schedule.awardCount) * maximumPayout).toLocaleString('en-GB')}</p>
                  )}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Ties are decided by who reaches the final qualifying count
                first.
              </p>
              <div className={twoColumns}>
                <label className="flex items-center gap-2">
                  <InputControl
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(event) =>
                      change('enabled', event.target.checked)
                    }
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
              {extraFields.size > (cadenceEnabled ? 1 : 0) && (
                <div className={`${twoColumns} border-t border-border pt-3`}>
                  {extraFields.has('announceEnabled') && (
                    <label className="flex items-center gap-2">
                      <InputControl
                        type="checkbox"
                        checked={form.announceEnabled ?? false}
                        onChange={(event) =>
                          change('announceEnabled', event.target.checked)
                        }
                      />
                      Advance notice enabled
                    </label>
                  )}
                  {extraFields.has('notifyWinnerEnabled') && (
                    <label className="flex items-center gap-2">
                      <InputControl
                        type="checkbox"
                        checked={form.notifyWinnerEnabled ?? false}
                        onChange={(event) =>
                          change('notifyWinnerEnabled', event.target.checked)
                        }
                      />
                      Winner notification enabled
                    </label>
                  )}
                  {extraFields.has('reportFareThresholdMwk') &&
                    field(
                      'Reporting fare threshold (MWK)',
                      'reportFareThresholdMwk',
                      'number',
                      'any',
                    )}
                  {extraFields.has('reportAcceptanceMinutes') &&
                    field(
                      'Reporting acceptance window (minutes)',
                      'reportAcceptanceMinutes',
                      'number',
                      '1',
                    )}
                </div>
              )}
              {canRequestPublicationPush && (
                <div className="space-y-1 border-t border-border pt-3 text-xs">
                  <label className="flex items-center gap-2">
                    <InputControl
                      type="checkbox"
                      checked={wantsPublicationPush}
                      disabled={!form.enabled}
                      aria-describedby={`${titleId}-publication-audience`}
                      onChange={(event) => setSendPushWhenPublished(event.target.checked)}
                    />
                    Send push when published
                  </label>
                  <p id={`${titleId}-publication-audience`} className="pl-6 text-muted-foreground">
                    {form.enabled
                      ? 'Goes to eligible subscribed drivers after publication.'
                      : 'Enable campaign admission to send a launch push.'}
                  </p>
                  {wantsPublicationPush && (
                    <div className="ml-6 space-y-1 border-l border-border pl-2" aria-live="polite">
                      <p className="text-muted-foreground">Push preview</p>
                      {publicationCopy ? (
                        <>
                          <p className="font-medium">{publicationCopy.title}</p>
                          <p>{publicationCopy.body}</p>
                        </>
                      ) : <p>Enter a title, prize and qualifying ride rules to preview the push.</p>}
                    </div>
                  )}
                </div>
              )}
            </fieldset>
          )}
          <div
            className={`${PANEL_BOTTOM_STYLE} !mt-auto max-sm:flex-col max-sm:items-stretch`}
          >
            <div className="flex items-center gap-2 max-sm:flex-wrap">
              {!safetyAction && (!campaign || stale || blocked) && (
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  disabled={busy}
                  onClick={saveDraft}
                >
                  Save Draft
                </button>
              )}
              {!safetyAction && !campaign && (
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs text-red-600 hover:text-red-700"
                  disabled={busy}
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
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-green"
                disabled={busy || stale || blocked}
              >
                {submitting
                  ? 'Validating…'
                  : safetyAction
                    ? 'Review Change'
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
  definition,
  adminId,
  loginSessionId,
  onClose,
}: {
  campaign: DriverPromotionCampaign;
  definition?: DriverPromotionDefinition;
  adminId: string;
  loginSessionId: string | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const [selectedSetting, setSelectedSetting] = useState<string[]>([]);
  const kindLabel = definition?.displayName ?? driverPromotionKinds[campaign.kind];
  const loginCurrent = isStoredAdminLogin(loginSessionId, adminId);
  const requestScope = { adminLoginSessionId: loginSessionId };
  const catalogue = useQuery({
    queryKey: ['driverPromotionAuditCatalogue', adminId, loginSessionId],
    queryFn: ({ signal }) => getConfigCatalogue(signal, requestScope),
    enabled: loginCurrent && !definition,
  });
  const fields = definition?.fields.map(({ key }) => ({
    key,
    label: formatConfigName(key).replace(/\bMwk\b/g, 'MWK'),
  })) ?? catalogue.data?.filter(({ key }) => campaignCategory(key)?.toLowerCase() === kindLabel.toLowerCase()) ?? [];
  const visibleFields = selectedSetting.length === 0
    ? fields
    : fields.filter(({ key }) => selectedSetting.includes(key));
  const audits = useQueries({
    queries: visibleFields.map(({ key }) => ({
      queryKey: [...DRIVER_PROMOTION_AUDIT_QUERY_KEY, adminId, loginSessionId, key],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        try {
          return await getSystemConfigurationChangelog(key, signal, requestScope);
        } catch (error) {
          if (axios.isAxiosError(error) && error.response?.status === 404) return [];
          throw error;
        }
      },
      enabled: loginCurrent,
    })),
  });
  const failures = audits.filter((audit) => audit.isError);
  const entries = visibleFields.flatMap(({ label }, index) =>
    (audits[index].data ?? []).map((item) => ({ item, label })),
  ).sort((left, right) =>
    Date.parse(right.item.createdAt) - Date.parse(left.item.createdAt) ||
    left.item.auditId.localeCompare(right.item.auditId),
  );
  const loading = (!definition && catalogue.isPending) || audits.some((audit) => audit.isPending);
  const unavailable = (!definition && catalogue.isError) || failures.length > 0;
  if (!loginCurrent) return null;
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
            {kindLabel} audit log
          </h3>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          Configuration history for this campaign type across revisions.
        </p>
        {fields.length > 0 ? (
          <DataSelector
            ariaLabel="Filter audit by setting"
            className="mb-3"
            options={[{ value: 'all', label: 'All settings' }, ...fields.map(({ key, label }) => ({ value: key, label }))]}
            multiple
            value={selectedSetting}
            onChange={setSelectedSetting}
          />
        ) : null}
        {loading ? (
          <DataState
            kind="loading"
            label="Loading the audit log"
          />
        ) : unavailable ? (
          <DataState
            kind="error"
            message="Some audit history could not be loaded."
            onRetry={() => {
              if (!definition && catalogue.isError) void catalogue.refetch();
              for (const audit of failures) void audit.refetch();
            }}
          />
        ) : null}
        {entries.length > 0 ? (
          <ul className="divide-y divide-border text-xs">
            {entries.map(({ item, label }) => (
              <li
                key={item.auditId}
                data-audit-id={item.auditId}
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
                  {label} {item.oldValue ?? '—'} to {item.newValue ?? '—'}
                </p>
              </li>
            ))}
          </ul>
        ) : !loading && !unavailable ? (
          <DataState
            kind="empty"
            title="No recorded actions available."
          />
        ) : null}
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
