import { AdminSidePanel } from './admin-side-panel';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { FieldHelpButton } from './field-help-button';
import {
  AdminMessageWidgetEditor,
  createWidgetDraft,
  selectWidgetRoute,
  validateWidgetDraft,
  widgetDraftFromSnapshot,
  widgetDraftToRequest,
  widgetDraftToSnapshot,
  type WidgetDraft,
} from './admin-message-widget-editor';
import {
  RiderWidgetDialogPreview,
  widgetButtonText,
} from './rider-widget-dialog-preview';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ADMIN_MESSAGE_RECIPIENT_IDS_PER_REQUEST,
  createAdminMessageCampaign,
  getAdminMessageRecipients,
  getAdminMessageRoutes,
  UserFacingError,
  type AdminMessageActionType,
  type AdminMessageAppRoute,
  type AdminMessageCampaignPreview,
  type AdminMessageRecipient,
  type AdminMessageRouteCatalog,
  getUserFacingError,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import {
  ADMIN_MESSAGE_CAMPAIGN_BATCH_SIZE,
  ADVANCED_DESTINATION_ROLLOUT_ERROR,
  buildCampaignBatches,
  buildPushDestinationOptions,
  computeConfirmAttemptSummary,
  DEFAULT_RATE_APP_EXCLUSIONS,
  DRIVER_URL_LOOKUP_ERROR,
  DRIVER_URL_UNSUPPORTED_ERROR,
  executeCampaignSendPlan,
  fetchCampaignExclusionPreview,
  filterWidgetButtonRoutes,
  formatCampaignQueuedMessage,
  formatConfirmQueueSummary,
  formatExclusionReason,
  getWidgetDisabledError,
  getWidgetLookupError,
  isAdvancedDestinationRolloutBlocked,
  isAdvancedMessageDestinationsEnabled,
  isDriverUrlActionBlocked,
  isExclusionPreviewPending,
  isRateAppEligibilityBlocked,
  isWidgetActionBlocked,
  resolveDriverUrlSupport,
  resolveWidgetSupport,
  shouldFetchExclusionPreview,
  validateExternalUrl,
  verifyCampaignDestinationSupport,
  type AdminMessageAudience,
  type AdminMessageChannel,
  type CampaignSendPlanState,
  type WidgetSupportStatus,
} from '../utils/admin-message-compose';
import { createRequestId } from '../utils/request-id';
import {
  addSelectAllScope,
  pruneSelectAllScopes,
  recipientIdChunks,
  recipientRuleFromSelection,
  restoreRecipientRule,
  serializeMessageDraft,
  type MessageDraftRecipients,
  type MessageDraftSelectAllScope,
  type MessageDraftSerializeResult,
  type MessageDraftState,
} from '../utils/message-draft';
import {
  FORM_LABEL_CLASS,
  InputControl,
  SearchInputControl,
  TextAreaControl,
} from './form-controls';
import {
  DataPagination,
  MetricCard,
  MetricsGrid,
  PageHeader,
} from './data-page-primitives';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import { StatusPill } from './status-pill';
import { formatStatus } from '../utils/formatters';
import { SelectorMenu, type SelectorMenuOption } from './selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { toTitleCase } from '@/utils/input-formatters';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';

type Audience = AdminMessageAudience;
type Channel = AdminMessageChannel;
const CAMPAIGN_BATCH_SIZE = ADMIN_MESSAGE_CAMPAIGN_BATCH_SIZE;

const CHANNELS: Array<{ value: Channel; label: string }> = [
  { value: 'push', label: 'Push notification' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
];

function recipientKey(
  recipient: Pick<AdminMessageRecipient, 'audience' | 'userId'>,
) {
  return `${recipient.audience}:${recipient.userId}`;
}

const APP_LABELS: Record<Audience, string> = {
  rider: 'Rider app',
  driver: 'Driver app',
};
const DEFAULT_ROUTE_LABEL = 'App home (default)';

function describeRoute(route: AdminMessageAppRoute) {
  if (route.path === '/update-app')
    return 'Opens the app store listing to update Ecoride.';
  const back = route.isTab
    ? 'App tab'
    : route.backRoute
      ? `Back button: ${route.backRoute}`
      : 'No back button';
  return [
    route.group,
    route.path,
    back,
    route.requiresActiveRide ? 'Needs an active ride' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function routeLabel(routes: AdminMessageAppRoute[] | undefined, path: string) {
  const route = routes?.find((item) => item.path === path);
  return route ? `${route.label} (${route.path})` : DEFAULT_ROUTE_LABEL;
}

/** Picks the app page a push notification opens, from the API route catalog. */
function AppRoutePicker({
  audience,
  routes,
  value,
  onChange,
  disabled,
  label = APP_LABELS[audience],
  includeDefault = true,
}: {
  audience: Audience;
  routes: AdminMessageAppRoute[];
  value: string;
  onChange: (path: string) => void;
  disabled: boolean;
  label?: string;
  /** False when a page must be chosen (the widget route button). */
  includeDefault?: boolean;
}) {
  const menu = useDropdownMenu();
  const selected = routes.find((route) => route.path === value);
  const options: SelectorMenuOption[] = [
    ...(includeDefault
      ? [
          {
            value: '',
            label: DEFAULT_ROUTE_LABEL,
            description: 'Opens the home page, as before',
          },
        ]
      : []),
    ...routes.map((route) => ({
      value: route.path,
      label: route.label,
      description: describeRoute(route),
    })),
  ];

  return (
    <div>
      <span className={`mb-1 ${FORM_LABEL_CLASS}`}>{label}</span>
      <SelectorMenu
        menuRef={menu.menuRef}
        isOpen={menu.isOpen}
        selectedLabel={
          !includeDefault && !value
            ? 'Choose a page'
            : routeLabel(routes, value)
        }
        selectedValue={value}
        options={options}
        onToggle={menu.toggleMenu}
        onSelect={(next) => {
          onChange(next);
          menu.closeMenu();
        }}
        showDescriptions
        disabled={disabled}
        ariaLabel={`${label} page`}
        searchPlaceholder="Search pages or routes"
        menuClassName="max-h-72 !overflow-y-auto"
      />
      {selected ? (
        <span className="admin-text-caption mt-1 block">
          {describeRoute(selected)}
        </span>
      ) : null}
      {selected?.requiresActiveRide ? (
        <InlineNotice
          tone="warning"
          className="mt-1"
        >
          Only useful for recipients who are on a ride when they open the
          notification.
        </InlineNotice>
      ) : null}
    </div>
  );
}

function channelAvailable(recipient: AdminMessageRecipient, channel: Channel) {
  if (channel === 'push') return recipient.hasPushDevice;
  if (channel === 'sms') return recipient.hasSmsDestination;
  return recipient.hasEmailDestination;
}

const RESTORE_PAGE_SIZE = 500;

/** Loads every recipient that matches one filter, page by page. */
async function fetchAllRecipients(filter: {
  audience: Audience;
  search: string;
  includeInactive: boolean;
}) {
  const items: AdminMessageRecipient[] = [];
  for (let page = 1; ; page++) {
    const response = await getAdminMessageRecipients({
      audience: filter.audience,
      search: filter.search || undefined,
      includeInactive: filter.includeInactive,
      page,
      pageSize: RESTORE_PAGE_SIZE,
    });
    items.push(...response.items);
    if (response.items.length === 0 || items.length >= response.total)
      return items;
  }
}

/**
 * Loads the hand-picked recipients of one app by user id, in lookups of at most
 * 150 ids. Ids the API does not return (deleted accounts) drop out.
 */
async function fetchRecipientsById(audience: Audience, ids: string[]) {
  const wanted = new Set(ids);
  const items: AdminMessageRecipient[] = [];
  for (const chunk of recipientIdChunks(
    ids,
    ADMIN_MESSAGE_RECIPIENT_IDS_PER_REQUEST,
  )) {
    const response = await getAdminMessageRecipients({ audience, ids: chunk });
    // Only the asked-for ids count, so an API that ignored the filter cannot
    // select its normal paged audience instead.
    items.push(
      ...response.items.filter((recipient) => wanted.has(recipient.userId)),
    );
  }
  return items;
}

/**
 * Turns a saved recipient rule back into recipients. The draft stores no
 * recipient details, so they are loaded again: a "Select all" scope also picks
 * up anyone who joined since, and an account that no longer exists drops out.
 */
async function resolveDraftRecipients(rule: MessageDraftRecipients) {
  const loaded = new Map<string, AdminMessageRecipient>();
  const remember = (items: AdminMessageRecipient[]) => {
    for (const recipient of items)
      loaded.set(recipientKey(recipient), recipient);
    return items.map((recipient) => recipient.userId);
  };
  const matchedIds: string[][] = [];
  for (const scope of rule.scopes)
    matchedIds.push(
      remember(
        await fetchAllRecipients({
          audience: scope.audience,
          search: scope.search.trim(),
          includeInactive: scope.includeInactive,
        }),
      ),
    );
  const existingIds: Record<Audience, string[]> = { driver: [], rider: [] };
  for (const audience of ['driver', 'rider'] as const) {
    if (rule.extraIds[audience].length === 0) continue;
    existingIds[audience] = remember(
      await fetchRecipientsById(audience, rule.extraIds[audience]),
    );
  }
  const { selected, scopes } = restoreRecipientRule(
    rule,
    matchedIds,
    existingIds,
  );
  return {
    recipients: selected.map((recipient) =>
      loaded.get(recipientKey(recipient))!,
    ),
    scopes,
  };
}

const DRAFT_TOO_LARGE_MESSAGE =
  'Too many recipients are picked or unticked one by one to save this draft. Use Select all with a search, or pick fewer recipients.';

export function SendCustomMessageDialog({
  onClose,
  onSuccess,
  initialState,
  onStateChange,
  onSaveDraft,
  savingDraft = false,
  allowSms = true,
}: {
  onClose: () => void;
  onSuccess?: (message: string) => void;
  /**
   * A saved draft to start from (see `parseMessageDraft`). Read once, when the
   * dialog mounts; give the dialog a new `key` to load another draft.
   */
  initialState?: MessageDraftState;
  /**
   * Receives the current compose state whenever it changes, with its
   * serialized form. A failed `draft` (too large) must not be saved.
   */
  onStateChange?: (
    state: MessageDraftState,
    draft: MessageDraftSerializeResult,
  ) => void;
  /**
   * Shows a "Save draft" action on the compose step. The caller saves the
   * latest state it received through `onStateChange`.
   */
  onSaveDraft?: () => void;
  /** True while the caller is saving; disables "Save draft", review and send. */
  savingDraft?: boolean;
  allowSms?: boolean;
}) {
  const queryClient = useQueryClient();
  // The filters of the latest "Select all" on the open tab are shown again.
  const initialTabScopes =
    initialState?.recipients.scopes.filter(
      (scope) => scope.audience === initialState.audience,
    ) ?? [];
  const initialFilters = initialTabScopes[initialTabScopes.length - 1] ?? null;
  const [audience, setAudience] = useState<Audience>(
    initialState?.audience ?? 'driver',
  );
  const [search, setSearch] = useState(initialFilters?.search ?? '');
  const [includeInactive, setIncludeInactive] = useState(
    initialFilters?.includeInactive ?? false,
  );
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Map<string, AdminMessageRecipient>>(
    new Map(),
  );
  const [channels, setChannels] = useState<Set<Channel>>(
    () => new Set(initialState?.channels ?? ['push']),
  );
  const [contextRoutes, setContextRoutes] = useState<Record<Audience, string>>({
    driver: initialState?.routes.driver ?? '',
    rider: initialState?.routes.rider ?? '',
  });
  const [actionTypes, setActionTypes] = useState<
    Record<Audience, AdminMessageActionType>
  >({
    rider: initialState?.riderAction.type ?? 'route',
    driver: initialState?.driverAction?.type ?? 'route',
  });
  const [widgetDrafts, setWidgetDrafts] = useState<
    Record<Audience, WidgetDraft>
  >(() => ({
    rider: initialState
      ? widgetDraftFromSnapshot(initialState.widget)
      : createWidgetDraft(),
    driver: initialState?.driverWidget
      ? widgetDraftFromSnapshot(initialState.driverWidget)
      : createWidgetDraft(),
  }));
  const [widgetUploadingByAudience, setWidgetUploadingByAudience] = useState<
    Record<Audience, boolean>
  >({ rider: false, driver: false });
  const handleRiderWidgetUploading = useCallback(
    (uploading: boolean) =>
      setWidgetUploadingByAudience((current) =>
        current.rider === uploading ? current : { ...current, rider: uploading },
      ),
    [],
  );
  const handleDriverWidgetUploading = useCallback(
    (uploading: boolean) =>
      setWidgetUploadingByAudience((current) =>
        current.driver === uploading
          ? current
          : { ...current, driver: uploading },
      ),
    [],
  );
  const [externalUrls, setExternalUrls] = useState<Record<Audience, string>>({
    rider: initialState?.riderAction.externalUrl ?? '',
    driver: initialState?.driverAction?.externalUrl ?? '',
  });
  const [excludePositiveReviewUsers, setExcludePositiveReviewUsers] = useState(
    initialState?.rateAppExclusions?.excludePositive ??
      DEFAULT_RATE_APP_EXCLUSIONS.excludePositive,
  );
  const [excludeFrictionCooldownUsers, setExcludeFrictionCooldownUsers] =
    useState(
      initialState?.rateAppExclusions?.excludeFrictionCooldown ??
        DEFAULT_RATE_APP_EXCLUSIONS.excludeFrictionCooldown,
    );
  const [title, setTitle] = useState(initialState?.title ?? '');
  const [body, setBody] = useState(initialState?.body ?? '');
  const [confirming, setConfirming] = useState(false);
  const [acknowledgeInactive, setAcknowledgeInactive] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const advancedDestinationsEnabled = isAdvancedMessageDestinationsEnabled();
  const sendPlan = useRef<CampaignSendPlanState | null>(null);
  const [frozenConfirm, setFrozenConfirm] = useState<{
    reviewedCatalog?: AdminMessageRouteCatalog;
    reviewedPreview?: AdminMessageCampaignPreview | null;
  } | null>(null);
  const [sendProgress, setSendProgress] = useState<{
    queued: number;
    total: number;
  } | null>(null);
  const hasStartedSending = sendProgress !== null;
  // Every "Select all" still in effect; the saved rule is built from these.
  const [selectAllScopes, setSelectAllScopes] = useState<
    MessageDraftSelectAllScope[]
  >([]);
  const [isLoadingAll, setIsLoadingAll] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  // The saved rule stands in for the selection until its recipients are loaded.
  const [initialRecipients] = useState(initialState?.recipients);
  const [restore, setRestore] = useState<
    'pending' | 'done' | 'empty' | 'failed'
  >(initialRecipients ? 'pending' : 'done');
  const isRestoring = restore === 'pending';

  useEffect(() => {
    if (!initialRecipients) return;
    let cancelled = false;
    resolveDraftRecipients(initialRecipients)
      .then(({ recipients, scopes }) => {
        if (cancelled) return;
        setSelected(
          new Map(
            recipients.map((recipient) => [recipientKey(recipient), recipient]),
          ),
        );
        setSelectAllScopes(scopes);
        // A rule that matches nobody today is kept as saved, not emptied.
        setRestore(recipients.length > 0 ? 'done' : 'empty');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setErrorMessage(
          getUserFacingError(
            error,
            "Unable to load this draft's recipients. Select them again.",
          ),
        );
        setRestore('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [initialRecipients]);

  const recipientsQuery = useQuery({
    queryKey: adminQueryKeys.messages.recipients(
      audience,
      search.trim(),
      includeInactive,
      page,
    ),
    queryFn: () =>
      getAdminMessageRecipients({
        audience,
        search: search.trim() || undefined,
        includeInactive,
        page,
        pageSize: 50,
      }),
  });
  const recipients = recipientsQuery.data?.items ?? [];
  const totalRecipients = recipientsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRecipients / 50));
  const selectionScope = JSON.stringify([
    audience,
    search.trim(),
    includeInactive,
  ]);
  const currentScope = selectAllScopes.find(
    (scope) =>
      JSON.stringify([scope.audience, scope.search, scope.includeInactive]) ===
      selectionScope,
  );
  // A restored scope that matched nobody has no keys; the page decides instead,
  // so "deselect all" never removes nothing.
  const currentScopeKeys = useMemo(
    () =>
      currentScope && currentScope.matchedIds.length > 0
        ? currentScope.matchedIds.map((userId) =>
            recipientKey({ audience: currentScope.audience, userId }),
          )
        : null,
    [currentScope],
  );
  const isAllSelected =
    totalRecipients > 0 &&
    (currentScopeKeys && currentScopeKeys.length === totalRecipients
      ? currentScopeKeys.every((key) => selected.has(key))
      : totalRecipients === recipients.length &&
        recipients.every((recipient) => selected.has(recipientKey(recipient))));
  const isIndeterminate = selected.size > 0 && !isAllSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isIndeterminate;
    }
  }, [isIndeterminate]);
  const selectedRecipients = useMemo(() => [...selected.values()], [selected]);
  const selectedChannels = useMemo(
    () => [...channels].filter((channel) => allowSms || channel !== 'sms'),
    [allowSms, channels],
  );
  const pushSelected = channels.has('push');
  const routesQuery = useQuery({
    queryKey: adminQueryKeys.messages.routes,
    queryFn: getAdminMessageRoutes,
    enabled: pushSelected && !hasStartedSending,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  // Pages only apply to push, and only for apps that have selected recipients.
  const routeAudiences = useMemo(
    () =>
      (['rider', 'driver'] as const).filter((app) =>
        selectedRecipients.some((recipient) => recipient.audience === app),
      ),
    [selectedRecipients],
  );
  const widgetSupportByAudience = useMemo<
    Record<Audience, WidgetSupportStatus>
  >(
    () => ({
      rider: resolveWidgetSupport(routesQuery.data, 'rider', {
        isPending: routesQuery.isPending,
        isFetching: routesQuery.isFetching,
        isError: routesQuery.isError,
      }),
      driver: resolveWidgetSupport(routesQuery.data, 'driver', {
        isPending: routesQuery.isPending,
        isFetching: routesQuery.isFetching,
        isError: routesQuery.isError,
      }),
    }),
    [
      routesQuery.data,
      routesQuery.isPending,
      routesQuery.isFetching,
      routesQuery.isError,
    ],
  );
  const driverUrlSupport = useMemo(
    () =>
      resolveDriverUrlSupport(routesQuery.data, {
        isPending: routesQuery.isPending,
        isFetching: routesQuery.isFetching,
        isError: routesQuery.isError,
      }),
    [
      routesQuery.data,
      routesQuery.isPending,
      routesQuery.isFetching,
      routesQuery.isError,
    ],
  );
  // Keep saved/selected destination actions intact; never downgrade widget or driver URL to route.
  const effectiveActions = actionTypes;
  const advancedRolloutBlocked = isAdvancedDestinationRolloutBlocked({
    advancedDestinationsEnabled,
    pushSelected,
    routeAudiences,
    actions: effectiveActions,
    hasStartedSending,
  });
  const widgetActionUnavailable =
    pushSelected &&
    routeAudiences.some((app) =>
      isWidgetActionBlocked({
        widgetActive: effectiveActions[app] === 'widget',
        hasStartedSending,
        support: widgetSupportByAudience[app],
      }),
    );
  const driverUrlActive =
    pushSelected &&
    routeAudiences.includes('driver') &&
    effectiveActions.driver === 'url';
  const widgetActiveByAudience = useMemo<Record<Audience, boolean>>(
    () => ({
      rider:
        pushSelected &&
        routeAudiences.includes('rider') &&
        effectiveActions.rider === 'widget',
      driver:
        pushSelected &&
        routeAudiences.includes('driver') &&
        effectiveActions.driver === 'widget',
    }),
    [pushSelected, routeAudiences, effectiveActions],
  );
  const activeWidgetAudiences = useMemo<Audience[]>(
    () =>
      (['rider', 'driver'] as const).filter(
        (app) => widgetActiveByAudience[app],
      ),
    [widgetActiveByAudience],
  );
  const rateAppActive =
    pushSelected &&
    routeAudiences.some((app) => effectiveActions[app] === 'rate_app');
  const riderWidgetValidation = useMemo(
    () => validateWidgetDraft(widgetDrafts.rider),
    [widgetDrafts.rider],
  );
  const driverWidgetValidation = useMemo(
    () => validateWidgetDraft(widgetDrafts.driver),
    [widgetDrafts.driver],
  );
  const widgetValidations = {
    rider: riderWidgetValidation,
    driver: driverWidgetValidation,
  };
  const riderWidgetRequest = useMemo(
    () => widgetDraftToRequest(widgetDrafts.rider),
    [widgetDrafts.rider],
  );
  const driverWidgetRequest = useMemo(
    () => widgetDraftToRequest(widgetDrafts.driver),
    [widgetDrafts.driver],
  );
  const widgetRequests = useMemo(
    () => ({
      rider: riderWidgetRequest,
      driver: driverWidgetRequest,
    }),
    [riderWidgetRequest, driverWidgetRequest],
  );
  const widgetBlocked =
    (widgetActiveByAudience.rider &&
      (!riderWidgetValidation.valid || widgetUploadingByAudience.rider)) ||
    (widgetActiveByAudience.driver &&
      (!driverWidgetValidation.valid || widgetUploadingByAudience.driver));
  const widgetButtonRoutesByAudience = useMemo<
    Record<Audience, AdminMessageAppRoute[]>
  >(
    () => ({
      rider: filterWidgetButtonRoutes(routesQuery.data?.rider, 'rider'),
      driver: filterWidgetButtonRoutes(routesQuery.data?.driver, 'driver'),
    }),
    [routesQuery.data],
  );
  const effectiveRoute = (app: Audience) =>
    pushSelected &&
    routeAudiences.includes(app) &&
    effectiveActions[app] === 'route'
      ? contextRoutes[app]
      : '';
  const effectiveUrl = (app: Audience) =>
    pushSelected &&
    routeAudiences.includes(app) &&
    effectiveActions[app] === 'url'
      ? externalUrls[app].trim()
      : undefined;
  const urlErrors: Record<Audience, string> = {
    rider: validateExternalUrl(effectiveUrl('rider')),
    driver: validateExternalUrl(effectiveUrl('driver')),
  };
  const hasUrlError = Boolean(urlErrors.rider || urlErrors.driver);
  const inactiveCount = selectedRecipients.filter(
    (recipient) => !recipient.isActive,
  ).length;
  const unavailableCounts = useMemo(
    () =>
      Object.fromEntries(
        selectedChannels.map((channel) => [
          channel,
          selectedRecipients.filter(
            (recipient) => !channelAvailable(recipient, channel),
          ).length,
        ]),
      ) as Record<Channel, number>,
    [selectedChannels, selectedRecipients],
  );

  const previewInput = useMemo(
    () => ({
      channels: selectedChannels,
      recipients: selectedRecipients.map((recipient) => ({
        userId: recipient.userId,
        audience: recipient.audience,
      })),
      actions: effectiveActions,
      rateAppExclusions: {
        excludePositive: excludePositiveReviewUsers,
        excludeFrictionCooldown: excludeFrictionCooldownUsers,
      },
    }),
    [
      selectedChannels,
      selectedRecipients,
      effectiveActions,
      excludePositiveReviewUsers,
      excludeFrictionCooldownUsers,
    ],
  );
  const exclusionPreviewEnabled = shouldFetchExclusionPreview({
    confirming,
    rateAppActive,
    recipientCount: selectedRecipients.length,
    hasStartedSending,
    advancedDestinationsEnabled,
  });
  const exclusionPreviewQuery = useQuery({
    queryKey: adminQueryKeys.messages.campaignPreview(previewInput),
    queryFn: ({ signal }) =>
      fetchCampaignExclusionPreview(previewInput, signal),
    enabled: exclusionPreviewEnabled,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });

  // Until a saved rule's recipients have loaded, or while loading them failed or
  // matched nobody and the admin has not changed the selection since, the saved
  // rule is still the selection.
  const keepSavedRule = restore !== 'done';
  const recipientRule = useMemo<MessageDraftRecipients>(
    () =>
      keepSavedRule && initialRecipients
        ? initialRecipients
        : recipientRuleFromSelection({
            selected: selectedRecipients,
            scopes: selectAllScopes,
          }),
    [keepSavedRule, initialRecipients, selectedRecipients, selectAllScopes],
  );
  const emptyWidgetSnapshotJson = useMemo(
    () => JSON.stringify(widgetDraftToSnapshot(createWidgetDraft())),
    [],
  );
  const draftState = useMemo<MessageDraftState>(() => {
    const driverWidgetSnapshot = widgetDraftToSnapshot(widgetDrafts.driver);
    const includeDriverAction =
      actionTypes.driver !== 'route' || externalUrls.driver.length > 0;
    const includeDriverWidget =
      actionTypes.driver === 'widget' ||
      JSON.stringify(driverWidgetSnapshot) !== emptyWidgetSnapshotJson;
    const includeRateAppExclusions =
      actionTypes.rider === 'rate_app' || actionTypes.driver === 'rate_app';
    return {
      audience,
      channels: selectedChannels,
      routes: contextRoutes,
      riderAction: {
        type: actionTypes.rider,
        externalUrl: externalUrls.rider,
      },
      ...(includeDriverAction
        ? {
            driverAction: {
              type: actionTypes.driver,
              externalUrl: externalUrls.driver,
            },
          }
        : {}),
      widget: widgetDraftToSnapshot(widgetDrafts.rider),
      ...(includeDriverWidget ? { driverWidget: driverWidgetSnapshot } : {}),
      ...(includeRateAppExclusions
        ? {
            rateAppExclusions: {
              excludePositive: excludePositiveReviewUsers,
              excludeFrictionCooldown: excludeFrictionCooldownUsers,
            },
          }
        : {}),
      title,
      body,
      recipients: recipientRule,
    };
  }, [
    audience,
    selectedChannels,
    contextRoutes,
    actionTypes,
    externalUrls,
    widgetDrafts,
    emptyWidgetSnapshotJson,
    excludePositiveReviewUsers,
    excludeFrictionCooldownUsers,
    title,
    body,
    recipientRule,
  ]);
  // Serialized only when a listener can save drafts; without one nothing changes.
  const listening = Boolean(onStateChange);
  const serializedDraft = useMemo(
    () => (listening ? serializeMessageDraft(draftState) : null),
    [listening, draftState],
  );
  const draftTooLarge = serializedDraft?.ok === false;
  const stateListener = useRef(onStateChange);
  useEffect(() => {
    stateListener.current = onStateChange;
  });
  useEffect(() => {
    if (serializedDraft) stateListener.current?.(draftState, serializedDraft);
  }, [draftState, serializedDraft]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      setErrorMessage('');
      return executeCampaignSendPlan({
        plan: sendPlan.current,
        onPlanCreated: (plan) => {
          sendPlan.current = plan;
          setFrozenConfirm({
            reviewedCatalog: plan.reviewedCatalog,
            reviewedPreview: plan.reviewedPreview ?? null,
          });
        },
        onProgress: (progress) => setSendProgress(progress),
        onBatchQueued: () => {
          queryClient.invalidateQueries({
            queryKey: adminQueryKeys.messages.all,
            predicate: (query) => query.queryKey[1] !== 'routes',
          });
          // Refresh the sidebar Marketing Messages badge per batch, so a partly failed send still updates it.
          queryClient.invalidateQueries({
            queryKey: adminQueryKeys.shell.summary,
          });
        },
        verifyBeforeFirstSend: async () => {
          const reviewedCatalog = await verifyCampaignDestinationSupport({
            advancedDestinationsEnabled,
            pushSelected,
            routeAudiences,
            actions: effectiveActions,
            // Not through the query: it can join a load that waits for the network, and the message would then go
            // out by itself when the network returns.
            loadCatalog: async () => {
              const catalog = await getAdminMessageRoutes();
              queryClient.setQueryData(
                adminQueryKeys.messages.routes,
                catalog,
              );
              return catalog;
            },
          });
          if (rateAppActive && rateAppEligibilityBlocked) {
            throw new UserFacingError(
              exclusionPreviewQuery.isError
                ? 'Unable to verify rate-app eligibility on the API. Sending is blocked until eligibility can be confirmed, or choose another push destination.'
                : 'Rate-app exclusion counts are unavailable from the API. Sending is blocked because rate-app eligibility cannot be confirmed; choose another push destination.',
            );
          }
          return {
            reviewedCatalog: reviewedCatalog ?? routesQuery.data,
            reviewedPreview: confirmPreview ?? null,
          };
        },
        buildBatches: () =>
          buildCampaignBatches({
            title,
            body,
            channels: selectedChannels,
            recipients: selectedRecipients.map((recipient) => ({
              userId: recipient.userId,
              audience: recipient.audience,
            })),
            acknowledgeInactiveRecipients: acknowledgeInactive,
            actions: effectiveActions,
            routes: contextRoutes,
            externalUrls,
            widgets: widgetRequests,
            rateAppExclusions: {
              excludePositive: excludePositiveReviewUsers,
              excludeFrictionCooldown: excludeFrictionCooldownUsers,
            },
            batchSize: CAMPAIGN_BATCH_SIZE,
            createId: createRequestId,
          }),
        submitBatch: createAdminMessageCampaign,
        createId: createRequestId,
      });
    },
    onSuccess: (campaign) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });
      // The sidebar Marketing Messages badge reads the sent-campaigns total from the shell summary.
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.summary,
      });
      onSuccess?.(
        formatCampaignQueuedMessage(
          campaign.recipientCount,
          campaign.channels.length,
        ),
      );
      onClose();
    },
    onError: (error) =>
      setErrorMessage(
        sendPlan.current
          ? `${sendPlan.current.queuedBatches} of ${sendPlan.current.batches.length} batches queued. ${getUserFacingError(error, 'Unable to queue this message.')} Retry to continue without resending queued batches.`
          : getUserFacingError(error, 'Unable to queue this message.'),
      ),
  });

  /** Applies an admin change to the selection and drops "Select all" scopes it emptied. */
  const applySelection = (next: Map<string, AdminMessageRecipient>) => {
    setSelected(next);
    const nextRecipients = [...next.values()];
    setSelectAllScopes((current) =>
      pruneSelectAllScopes(current, nextRecipients),
    );
    // The admin changed the selection, so it replaces a saved rule kept so far.
    setRestore((current) => (current === 'pending' ? current : 'done'));
  };

  const toggleRecipient = (
    recipient: AdminMessageRecipient,
    checked: boolean,
  ) => {
    const next = new Map(selected);
    const key = recipientKey(recipient);
    if (checked) {
      next.set(key, recipient);
    } else {
      next.delete(key);
    }
    applySelection(next);
  };

  const clearSelection = () => {
    setSelectAllScopes([]);
    applySelection(new Map());
  };

  const addScope = (matchedIds: string[]) =>
    setSelectAllScopes((current) =>
      addSelectAllScope(current, {
        audience,
        search: search.trim(),
        includeInactive,
        matchedIds,
        savedExcludedIds: [],
        keepWhenEmpty: false,
      }),
    );

  const handleToggleSelectAll = async () => {
    if (isAllSelected) {
      const keys = currentScopeKeys ?? recipients.map(recipientKey);
      const next = new Map(selected);
      keys.forEach((key) => next.delete(key));
      applySelection(next);
      return;
    }

    setErrorMessage('');

    if (totalRecipients <= recipients.length) {
      const next = new Map(selected);
      for (const recipient of recipients) {
        next.set(recipientKey(recipient), recipient);
      }
      addScope(recipients.map((recipient) => recipient.userId));
      applySelection(next);
      return;
    }

    setIsLoadingAll(true);
    try {
      const fetchPageSize = 500;
      const pagesCount = Math.ceil(totalRecipients / fetchPageSize);
      const next = new Map(selected);
      const matchingIds: string[] = [];
      for (let p = 1; p <= pagesCount; p++) {
        const response = await getAdminMessageRecipients({
          audience,
          search: search.trim() || undefined,
          includeInactive,
          page: p,
          pageSize: fetchPageSize,
        });
        for (const recipient of response.items) {
          next.set(recipientKey(recipient), recipient);
          matchingIds.push(recipient.userId);
        }
      }
      addScope(matchingIds);
      applySelection(next);
    } catch (err: unknown) {
      setErrorMessage(
        getUserFacingError(err, 'Unable to select all recipients.'),
      );
    } finally {
      setIsLoadingAll(false);
    }
  };

  const driverUrlActionBlocked = isDriverUrlActionBlocked({
    driverUrlActive,
    hasStartedSending,
    catalog: routesQuery.data,
    isPending: routesQuery.isPending,
    isFetching: routesQuery.isFetching,
    isError: routesQuery.isError,
  });
  const canReview =
    !isLoadingAll &&
    !isRestoring &&
    selectedRecipients.length > 0 &&
    selectedChannels.length > 0 &&
    Boolean(title.trim()) &&
    Boolean(body.trim()) &&
    !advancedRolloutBlocked &&
    !widgetActionUnavailable &&
    !driverUrlActionBlocked &&
    !widgetBlocked &&
    !hasUrlError;
  const exclusionPreviewPending = isExclusionPreviewPending({
    rateAppActive,
    hasStartedSending,
    isPending: exclusionPreviewQuery.isPending,
    isFetching: exclusionPreviewQuery.isFetching,
  });
  const confirmRouteCatalog = hasStartedSending
    ? (frozenConfirm?.reviewedCatalog ?? routesQuery.data)
    : routesQuery.data;
  const confirmPreview = hasStartedSending
    ? (frozenConfirm?.reviewedPreview ?? exclusionPreviewQuery.data)
    : exclusionPreviewPending
      ? null
      : exclusionPreviewQuery.data;
  const rateAppEligibilityBlocked = isRateAppEligibilityBlocked({
    rateAppActive,
    hasStartedSending,
    isPending: exclusionPreviewQuery.isPending,
    isFetching: exclusionPreviewQuery.isFetching,
    isError: exclusionPreviewQuery.isError,
    preview: exclusionPreviewQuery.data,
  });
  const attemptSummary = computeConfirmAttemptSummary({
    recipients: selectedRecipients,
    channels: selectedChannels,
    actions: effectiveActions,
    preview: confirmPreview,
  });
  const canSend =
    canReview &&
    (inactiveCount === 0 || acknowledgeInactive) &&
    !rateAppEligibilityBlocked;

  return (
    <AdminSidePanel
      labelledBy="custom-message-title"
      onClose={() => !sendMutation.isPending && onClose()}
      size="xl"
      closeDisabled={sendMutation.isPending}
    >
      <section
        className="flex w-full flex-col bg-card px-4 pt-4 text-card-foreground space-y-4 min-h-full"

        onClick={(event) => event.stopPropagation()}
      >
        <div className="pb-2 border-b border-border -mx-4 px-4">
          <PageHeader
            title={
              confirming ? 'Confirm Custom Message' : 'Compose Custom Message'
            }
            subtitle="Send one shared message to selected drivers and
              riders using their contact details on file."
          />
          {/* <h3
            id="custom-message-title"
            className="text-base font-medium text-foreground"
          >
            {confirming
              ? 'Confirm Custom Message'
              : 'Compose Custom Message'}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Send one shared message to selected drivers and
            riders using their contact details on file.
          </p> */}
        </div>

        {errorMessage ? (
          <InlineNotice tone="error">{errorMessage}</InlineNotice>
        ) : null}

        {!confirming ? (
          <>
            <fieldset
              disabled={isLoadingAll || isRestoring}
              className="grid min-w-0 gap-5 lg:grid-cols-[1.2fr_0.8fr]"
            >
              <div className="space-y-4 pr-5 border-r border-border py-4 -my-4 max-sm:border-r-0 max-sm:pr-0">
                <div className="flex items-center justify-between gap-2">
                  <ClickableSelectorTab<Audience>
                    ariaLabel="Message recipients"
                    items={[
                      { value: 'driver', label: 'Drivers' },
                      { value: 'rider', label: 'Riders' },
                    ]}
                    activeValue={audience}
                    onChange={(nextAudience) => {
                      setAudience(nextAudience);
                      setPage(1);
                    }}
                  />
                  <span className="text-xs font-medium text-foreground">
                    {selected.size} selected
                  </span>
                </div>

                <SearchInputControl
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  onClear={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  placeholder={`Search ${audience}s by name, phone, or email`}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <InputControl
                        ref={selectAllRef}
                        type="checkbox"
                        checked={isAllSelected}
                        disabled={
                          isLoadingAll || isRestoring || totalRecipients === 0
                        }
                        onChange={handleToggleSelectAll}
                      />
                      <span>
                        {isRestoring
                          ? 'Loading draft recipients...'
                          : isLoadingAll
                            ? 'Selecting all...'
                            : `Select all${totalRecipients > 0 ? ` (${totalRecipients})` : ''}`}
                      </span>
                    </label>
                    {selected.size > 0 && (
                      <button
                        type="button"
                        onClick={clearSelection}
                        className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-foreground">
                    <InputControl
                      type="checkbox"
                      checked={includeInactive}
                      onChange={(event) => {
                        setIncludeInactive(event.target.checked);
                        setPage(1);
                      }}
                    />
                    Include inactive accounts
                  </label>
                </div>

                {draftTooLarge ? (
                  <p
                    id="draft-size-feedback"
                    className="text-xs text-destructive"
                  >
                    {DRAFT_TOO_LARGE_MESSAGE}
                  </p>
                ) : null}

                <div className="max-h-[330px] overflow-y-auto sm:divide-y sm:divide-border sm:border-y sm:border-border">
                  {recipientsQuery.isLoading ? (
                    <DataState
                      kind="loading"
                      label="Loading recipients..."
                    />
                  ) : recipientsQuery.isError ? (
                    <DataState
                      kind="error"
                      message="Unable to load recipients."
                    />
                  ) : recipients.length === 0 ? (
                    <DataState
                      kind="empty"
                      title="No recipients match this search."
                    />
                  ) : (
                    recipients.map((recipient) => {
                      const key = recipientKey(recipient);
                      return (
                        <label
                          key={key}
                          className="flex cursor-pointer items-center gap-2 px-2 hover:bg-muted/40 max-sm:border-y"
                        >
                          <InputControl
                            type="checkbox"
                            checked={selected.has(key)}
                            onChange={(event) =>
                              toggleRecipient(recipient, event.target.checked)
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-xs font-medium text-foreground">
                                {recipient.fullName}
                              </span>
                              {!recipient.isActive ? (
                                <StatusPill tone="warning">Inactive</StatusPill>
                              ) : null}
                              {recipient.driverStatus ? (
                                <StatusPill status={recipient.driverStatus}>
                                  {formatStatus(recipient.driverStatus)}
                                </StatusPill>
                              ) : null}
                            </span>
                            <span className="admin-text-caption mt-1 block">
                              Push{' '}
                              {recipient.hasPushDevice
                                ? 'available'
                                : 'unavailable'}{' '}
                              · SMS {recipient.maskedPhone ?? 'unavailable'} ·
                              Email {recipient.maskedEmail ?? 'unavailable'}
                            </span>
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>

                <DataPagination
                  page={page}
                  totalPages={totalPages}
                  canPrev={page > 1}
                  canNext={page < totalPages}
                  onPrev={() => setPage((current) => Math.max(1, current - 1))}
                  onNext={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                />
              </div>

              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-medium text-foreground">
                    Delivery channels
                  </p>
                  <div className="space-y-2">
                    {CHANNELS.map((channel) => {
                      const disabled = channel.value === 'sms' && !allowSms;
                      return (
                        <label
                          key={channel.value}
                          className={`flex items-center gap-2 text-xs ${disabled ? 'cursor-not-allowed text-muted-foreground opacity-60' : 'cursor-pointer text-foreground'}`}
                        >
                          <InputControl
                            type="checkbox"
                            checked={!disabled && channels.has(channel.value)}
                            disabled={disabled}
                            onChange={(event) =>
                              setChannels((current) => {
                                const next = new Set(current);
                                if (event.target.checked) next.add(channel.value);
                                else next.delete(channel.value);
                                return next;
                              })
                            }
                          />
                          {channel.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {pushSelected ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-medium text-foreground">
                        Push destination
                      </p>
                      <FieldHelpButton
                        title="Push destination"
                        description="The page each app opens when the recipient taps the push notification. SMS and email are not affected."
                      />
                    </div>
                    {routesQuery.isError ? (
                      <InlineNotice tone="error">
                        {routeAudiences.includes('driver') &&
                        advancedDestinationsEnabled
                          ? routeAudiences.includes('rider')
                            ? 'Unable to load app pages. Rider URL destinations remain available, but driver URL destinations cannot be verified.'
                            : 'Unable to load app pages. Driver URL destinations cannot be verified.'
                          : routeAudiences.includes('rider')
                            ? 'Unable to load app pages. URL destinations remain available.'
                            : 'Unable to load app pages.'}
                      </InlineNotice>
                    ) : null}
                    {routeAudiences.length === 0 ? (
                      <p className="admin-text-caption">
                        Select recipients to choose the page each app opens.
                      </p>
                    ) : (
                      routeAudiences.map((app) => {
                        const action = effectiveActions[app];
                        const widgetSupport = widgetSupportByAudience[app];
                        const urlError = urlErrors[app];
                        const audienceTitle =
                          app === 'rider' ? 'Rider' : 'Driver';
                        const feedbackId = `${app}-url-feedback`;
                        return (
                          <div
                            key={app}
                            className="space-y-2"
                          >
                            <ClickableSelectorTab<AdminMessageActionType>
                              ariaLabel={`${audienceTitle} push destination`}
                              items={buildPushDestinationOptions(
                                app,
                                (app === 'rider'
                                  ? widgetSupport === 'enabled'
                                  : advancedDestinationsEnabled &&
                                    widgetSupport === 'enabled') ||
                                  action === 'widget',
                                app === 'rider' ||
                                  (advancedDestinationsEnabled &&
                                    driverUrlSupport === 'supported') ||
                                  action === 'url',
                                advancedDestinationsEnabled ||
                                  action === 'rate_app',
                              )}
                              activeValue={action}
                              onChange={(nextAction) =>
                                setActionTypes((current) => ({
                                  ...current,
                                  [app]: nextAction,
                                }))
                              }
                            />
                            {action === 'widget' ? (
                              app === 'driver' &&
                              !advancedDestinationsEnabled ? (
                                <InlineNotice tone="error">
                                  {ADVANCED_DESTINATION_ROLLOUT_ERROR}
                                </InlineNotice>
                              ) : widgetSupport === 'enabled' ? (
                                <p className="admin-text-caption">
                                  Opens a dialog in the {app} app for 12 hours
                                  after sending. Build it below.
                                </p>
                              ) : routesQuery.isPending ||
                                routesQuery.isFetching ? (
                                <InlineNotice tone="info">
                                  Checking whether {app} widget messages are
                                  available on the API...
                                </InlineNotice>
                              ) : widgetSupport === 'disabled' ? (
                                <InlineNotice tone="error">
                                  {getWidgetDisabledError(app)}
                                </InlineNotice>
                              ) : (
                                <InlineNotice tone="error">
                                  {getWidgetLookupError(app)}
                                </InlineNotice>
                              )
                            ) : action === 'rate_app' ? (
                              !advancedDestinationsEnabled ? (
                                <InlineNotice tone="error">
                                  {ADVANCED_DESTINATION_ROLLOUT_ERROR}
                                </InlineNotice>
                              ) : (
                                <p className="admin-text-caption">
                                  Opens the {app} store review page when tapped.
                                  Older app versions open the store listing.
                                </p>
                              )
                            ) : action === 'url' ? (
                              <div className="space-y-2">
                                <label className={FORM_LABEL_CLASS}>
                                  {audienceTitle} HTTPS URL
                                  <InputControl
                                    className="input mt-1 w-full"
                                    type="url"
                                    maxLength={2048}
                                    placeholder="https://example.com/offer"
                                    value={externalUrls[app]}
                                    onChange={(event) =>
                                      setExternalUrls((current) => ({
                                        ...current,
                                        [app]: event.target.value,
                                      }))
                                    }
                                    aria-invalid={Boolean(urlError)}
                                    aria-describedby={feedbackId}
                                  />
                                  <span
                                    id={feedbackId}
                                    className={`mt-1 block text-xs ${urlError ? 'text-destructive' : 'text-muted-foreground'}`}
                                  >
                                    {urlError ||
                                      `Opens in the browser when the ${app} taps the notification.`}
                                  </span>
                                </label>
                                {app === 'driver' &&
                                !advancedDestinationsEnabled ? (
                                  <InlineNotice tone="error">
                                    {ADVANCED_DESTINATION_ROLLOUT_ERROR}
                                  </InlineNotice>
                                ) : app === 'driver' &&
                                  driverUrlSupport !== 'supported' ? (
                                  routesQuery.isPending ||
                                  routesQuery.isFetching ? (
                                    <InlineNotice tone="info">
                                      Checking whether driver URL destinations
                                      are available on the API...
                                    </InlineNotice>
                                  ) : driverUrlSupport === 'unsupported' ? (
                                    <InlineNotice tone="error">
                                      {DRIVER_URL_UNSUPPORTED_ERROR}
                                    </InlineNotice>
                                  ) : (
                                    <InlineNotice tone="error">
                                      {DRIVER_URL_LOOKUP_ERROR}
                                    </InlineNotice>
                                  )
                                ) : null}
                              </div>
                            ) : (
                              <AppRoutePicker
                                audience={app}
                                routes={routesQuery.data?.[app] ?? []}
                                value={contextRoutes[app]}
                                onChange={(path) =>
                                  setContextRoutes((current) => ({
                                    ...current,
                                    [app]: path,
                                  }))
                                }
                                disabled={
                                  routesQuery.isLoading || routesQuery.isError
                                }
                              />
                            )}
                          </div>
                        );
                      })
                    )}
                    {rateAppActive ? (
                      <div className="space-y-2 border-t border-border pt-3">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-medium text-foreground">
                            Rate-app exclusions
                          </p>
                          <FieldHelpButton
                            title="Rate-app exclusions"
                            description="Audience filters applied by the server before sending a Rate app push. Users sent a rate-app push in the last 90 days are always skipped."
                          />
                        </div>
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                          <InputControl
                            type="checkbox"
                            checked={excludePositiveReviewUsers}
                            onChange={(event) =>
                              setExcludePositiveReviewUsers(
                                event.target.checked,
                              )
                            }
                          />
                          Skip users who already opened the store review page
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                          <InputControl
                            type="checkbox"
                            checked={excludeFrictionCooldownUsers}
                            onChange={(event) =>
                              setExcludeFrictionCooldownUsers(
                                event.target.checked,
                              )
                            }
                          />
                          Skip users in friction cooldown
                        </label>
                        <p className="admin-text-caption">
                          Users sent a rate-app push in the last 90 days are
                          always excluded.
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <label className="block">
                  <span className={`mb-1 ${FORM_LABEL_CLASS}`}>Title</span>
                  <InputControl
                    value={title}
                    maxLength={120}
                    onChange={(event) => setTitle(event.target.value)}
                    className="w-full text-xs"
                    placeholder="Important update"
                  />
                  <span className="admin-text-caption mt-1 block text-right">
                    {title.length}/120
                  </span>
                </label>

                <label className="block">
                  <span className={`mb-1 ${FORM_LABEL_CLASS}`}>Message</span>
                  <TextAreaControl
                    value={body}
                    maxLength={1000}
                    rows={9}
                    onChange={(event) => setBody(event.target.value)}
                    className="w-full text-xs"
                    placeholder="Write the message recipients should receive..."
                  />
                  <span className="admin-text-caption mt-1 flex justify-between">
                    <span>
                      Use {'{FirstName}'} to personalize each delivery.
                    </span>
                    <span>{body.length}/1000</span>
                  </span>
                </label>

                <div className="space-y-4 border-t border-border pt-4">
                  <h3 className="admin-text-section">Delivery preview</h3>
                  <p className="text-xs text-muted-foreground">
                    {selectedRecipients.length} recipient
                    {selectedRecipients.length === 1 ? '' : 's'} ·{' '}
                    {selectedChannels.length} channel
                    {selectedChannels.length === 1 ? '' : 's'} ·{' '}
                    {selectedRecipients.length * selectedChannels.length}{' '}
                    delivery attempts
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {Math.ceil(selectedRecipients.length / CAMPAIGN_BATCH_SIZE)}{' '}
                    batches of up to {CAMPAIGN_BATCH_SIZE} recipients
                  </p>
                  {selectedChannels.map((channel) =>
                    unavailableCounts[channel] > 0 ? (
                      <InlineNotice
                        key={channel}
                        tone="warning"
                      >
                        {unavailableCounts[channel]} recipient
                        {unavailableCounts[channel] === 1 ? '' : 's'} cannot
                        receive {channel.toUpperCase()} and will be recorded as
                        skipped.
                      </InlineNotice>
                    ) : null,
                  )}
                </div>
              </div>
            </fieldset>
            {activeWidgetAudiences.map((app) => {
              const audienceTitle = app === 'rider' ? 'Rider' : 'Driver';
              const headingId = `${app}-widget-heading`;
              const draft = widgetDrafts[app];
              return (
                <section
                  key={app}
                  aria-labelledby={headingId}
                  className="grid min-w-0 gap-5 border-t border-border pt-4 -ml-4 pl-4 lg:grid-cols-[1.2fr_0.8fr] max-sm:ml-0 max-sm:pl-0"
                >
                  <div className="min-w-0 space-y-3 border-r border-border pr-4 py-4 -my-4 max-sm:border-r-0 max-sm:pr-0">
                    <div className="flex items-center gap-2">
                      <p
                        id={headingId}
                        className="admin-text-section"
                      >
                        {audienceTitle} widget
                      </p>
                      <FieldHelpButton
                        title={`${audienceTitle} widget`}
                        description={
                          app === 'rider'
                            ? 'Riders on a current app see this dialog when the notification arrives, when they tap it, or the next time they open the app, for 12 hours. It waits until any active ride and its post-ride screens are finished. The title above is the dialog title.'
                            : 'Drivers on a current app see this dialog when the notification arrives, when they tap it, or the next time they open the app, for 12 hours. It waits until any active offer or ride flow is finished. The title above is the dialog title.'
                        }
                      />
                    </div>
                    <AdminMessageWidgetEditor
                      draft={draft}
                      onChange={(nextDraft) =>
                        setWidgetDrafts((current) => ({
                          ...current,
                          [app]: nextDraft,
                        }))
                      }
                      validation={widgetValidations[app]}
                      onUploadingChange={
                        app === 'rider'
                          ? handleRiderWidgetUploading
                          : handleDriverWidgetUploading
                      }
                      routePicker={
                        <AppRoutePicker
                          audience={app}
                          label="Page the button opens"
                          includeDefault={false}
                          routes={widgetButtonRoutesByAudience[app]}
                          value={draft.route}
                          onChange={(route) =>
                            setWidgetDrafts((current) => ({
                              ...current,
                              [app]: selectWidgetRoute(current[app], route),
                            }))
                          }
                          disabled={
                            routesQuery.isLoading || routesQuery.isError
                          }
                        />
                      }
                    />
                  </div>
                  <div className="min-w-0 lg:sticky lg:top-0 lg:self-start">
                    <p className="admin-text-section mb-2">Live preview</p>
                    <RiderWidgetDialogPreview
                      title={title}
                      body={body}
                      widget={widgetRequests[app]}
                      audience={app}
                    />
                  </div>
                </section>
              );
            })}
          </>
        ) : (
          <div className="space-y-4">
            <p
              className="text-xs text-muted-foreground"
              role="status"
            >
              {sendProgress
                ? `${sendProgress.queued} of ${sendProgress.total} batches queued. Keep this panel open to finish queuing.`
                : formatConfirmQueueSummary({
                    selectedCount: selectedRecipients.length,
                    batchSize: CAMPAIGN_BATCH_SIZE,
                    rateAppActive,
                    preview: confirmPreview,
                    rateAppRecipientCount: attemptSummary.rateAppRecipients,
                    nonPushChannelCount: attemptSummary.nonPushChannelCount,
                  })}
            </p>
            <MetricsGrid>
              <MetricCard
                label={rateAppActive ? 'Selected recipients' : 'Recipients'}
                value={selectedRecipients.length}
              />
              <MetricCard
                label="Channels"
                value={toTitleCase(selectedChannels.join(', '))}
              />
              <MetricCard
                label="Attempts"
                value={attemptSummary.totalAttempts}
                note={
                  rateAppActive &&
                  confirmPreview &&
                  attemptSummary.nonPushChannelCount > 0 ? (
                    <span className="max-sm:hidden">
                      {attemptSummary.confirmedPushRecipients} push +{' '}
                      {selectedRecipients.length *
                        attemptSummary.nonPushChannelCount}{' '}
                      SMS/email
                    </span>
                  ) : undefined
                }
              />
              <MetricCard
                label="Inactive"
                value={inactiveCount}
              />
            </MetricsGrid>

            {/* <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
    
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Recipients
                </p>
                <p className="font-medium text-foreground">
                  {selectedRecipients.length}
                </p>
              </div>
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Channels
                </p>
                <p className="font-medium uppercase text-foreground">
                  {selectedChannels.join(', ')}
                </p>
              </div>
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Attempts
                </p>
                <p className="font-medium text-foreground">
                  {selectedRecipients.length *
                    selectedChannels.length}
                </p>
              </div>
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Inactive
                </p>
                <p className="font-medium text-foreground">
                  {inactiveCount}
                </p>
              </div>
            </div> */}
            <div className="border-y border-border py-4 max-sm:border-y-0 max-sm:border-t max-sm:pb-0">
              <p className="admin-text-section">{title}</p>
              <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                {body}
              </p>
            </div>
            {pushSelected && routeAudiences.length > 0 ? (
              <div className="space-y-1 border-b border-border pb-4 text-xs max-sm:border-b-0 max-sm:border-t max-sm:pb-0 max-sm:pt-3">
                <p className="font-medium text-foreground">Push opens</p>
                {routeAudiences.map((app) => {
                  const action = effectiveActions[app];
                  const widget = widgetRequests[app];
                  const url = effectiveUrl(app);
                  return (
                    <p
                      key={app}
                      className="text-muted-foreground"
                    >
                      {APP_LABELS[app]}:{' '}
                      {action === 'rate_app'
                        ? 'Store review page (Rate app)'
                        : action === 'widget'
                          ? `Widget dialog (${widget.blocks.length} block${widget.blocks.length === 1 ? '' : 's'}) · button “${widgetButtonText(widget.primaryAction)}”${widget.primaryAction.kind === 'route' ? ` opens ${routeLabel(confirmRouteCatalog?.[app], widget.primaryAction.route ?? '')}` : ''} · expires 12 hours after sending`
                          : action === 'url' && url
                            ? url
                            : routeLabel(
                                confirmRouteCatalog?.[app],
                                effectiveRoute(app),
                              )}
                    </p>
                  );
                })}
                {advancedRolloutBlocked ? (
                  <InlineNotice tone="error">
                    {ADVANCED_DESTINATION_ROLLOUT_ERROR}
                  </InlineNotice>
                ) : null}
                {driverUrlActive &&
                advancedDestinationsEnabled &&
                !hasStartedSending ? (
                  routesQuery.isPending || routesQuery.isFetching ? (
                    <p
                      className="text-muted-foreground"
                      role="status"
                    >
                      Checking driver URL support on the API...
                    </p>
                  ) : driverUrlSupport === 'unsupported' ? (
                    <InlineNotice tone="error">
                      {DRIVER_URL_UNSUPPORTED_ERROR}
                    </InlineNotice>
                  ) : driverUrlSupport === 'unknown' ? (
                    <InlineNotice tone="error">
                      {DRIVER_URL_LOOKUP_ERROR}
                    </InlineNotice>
                  ) : null
                ) : null}
                {(['rider', 'driver'] as const).map((app) =>
                  widgetActiveByAudience[app] &&
                  !hasStartedSending &&
                  (app === 'rider' || advancedDestinationsEnabled) ? (
                    widgetSupportByAudience[app] ===
                    'enabled' ? null : routesQuery.isPending ||
                      routesQuery.isFetching ? (
                      <p
                        key={`${app}-widget-status`}
                        className="text-muted-foreground"
                        role="status"
                      >
                        Checking {app} widget support on the API...
                      </p>
                    ) : widgetSupportByAudience[app] === 'disabled' ? (
                      <InlineNotice
                        key={`${app}-widget-disabled`}
                        tone="error"
                      >
                        {getWidgetDisabledError(app)}
                      </InlineNotice>
                    ) : (
                      <InlineNotice
                        key={`${app}-widget-unknown`}
                        tone="error"
                      >
                        {getWidgetLookupError(app)}
                      </InlineNotice>
                    )
                  ) : null,
                )}
              </div>
            ) : null}
            {rateAppActive && (advancedDestinationsEnabled || hasStartedSending) ? (
              <div className="space-y-2 border-b border-border pb-4 text-xs max-sm:border-b-0 max-sm:border-t max-sm:pb-0 max-sm:pt-3">
                <p className="font-medium text-foreground">
                  Rate-app push exclusions
                </p>
                {exclusionPreviewPending ? (
                  <p
                    className="text-muted-foreground"
                    role="status"
                  >
                    Checking excluded recipients...
                  </p>
                ) : confirmPreview ? (
                  <>
                    <p className="text-muted-foreground">
                      {confirmPreview.eligibleCount} eligible for rate-app push
                      {' · '}
                      {confirmPreview.excludedCount} excluded (of{' '}
                      {attemptSummary.rateAppRecipients} rate-app push selected)
                    </p>
                    {attemptSummary.nonPushChannelCount > 0 ? (
                      <p className="text-muted-foreground">
                        Rate-app exclusions apply to rate-app push only; SMS and
                        email still target all {selectedRecipients.length}{' '}
                        selected recipients.
                      </p>
                    ) : null}
                    {attemptSummary.rateAppRecipients <
                    selectedRecipients.length ? (
                      <p className="text-muted-foreground">
                        {selectedRecipients.length -
                          attemptSummary.rateAppRecipients}{' '}
                        selected recipient
                        {selectedRecipients.length -
                          attemptSummary.rateAppRecipients ===
                        1
                          ? ''
                          : 's'}{' '}
                        in non-rate-app push audiences are not filtered by
                        rate-app exclusions.
                      </p>
                    ) : null}
                    {confirmPreview.reasons.length > 0 ? (
                      <ul className="divide-y divide-border border-t border-border">
                        {confirmPreview.reasons.map((item) => (
                          <li
                            key={item.reason}
                            className="flex items-center justify-between gap-2 py-1.5 text-muted-foreground"
                          >
                            <span>{formatExclusionReason(item.reason)}</span>
                            <span className="font-mono text-foreground">
                              {item.count}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : confirmPreview.excludedCount === 0 ? (
                      <p className="text-muted-foreground">
                        No selected rate-app push recipients are excluded by
                        active rate-app filters.
                      </p>
                    ) : null}
                    {confirmPreview.eligibleCount === 0 ? (
                      <InlineNotice tone="warning">
                        All selected rate-app push recipients are excluded by
                        the active rate-app filters.
                      </InlineNotice>
                    ) : null}
                  </>
                ) : (
                  <InlineNotice tone="error">
                    {exclusionPreviewQuery.isError
                      ? 'Unable to verify rate-app eligibility on the API. Sending is blocked until eligibility can be confirmed, or choose another push destination.'
                      : 'Rate-app exclusion counts are unavailable from the API. Sending is blocked because rate-app eligibility cannot be confirmed; choose another push destination.'}
                  </InlineNotice>
                )}
              </div>
            ) : null}
            {inactiveCount > 0 ? (
              <InlineNotice tone="warning">
                <label className="flex cursor-pointer items-start gap-2">
                  <InputControl
                    type="checkbox"
                    checked={acknowledgeInactive}
                    onChange={(event) =>
                      setAcknowledgeInactive(event.target.checked)
                    }
                  />
                  I understand that {inactiveCount} inactive account
                  {inactiveCount === 1 ? '' : 's'} are included in this
                  campaign.
                </label>
              </InlineNotice>
            ) : null}
          </div>
        )}

        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto max-sm:flex-wrap`}>
          {confirming ? (
            <button
              type="button"
              className="btn-blue"
              disabled={
                !canSend ||
                hasUrlError ||
                widgetBlocked ||
                sendMutation.isPending ||
                savingDraft
              }
              onClick={() => sendMutation.mutate()}
            >
              {sendMutation.isPending
                ? `Queuing batch ${Math.min((sendProgress?.queued ?? 0) + 1, sendProgress?.total ?? 1)} of ${sendProgress?.total ?? 1}...`
                : sendProgress
                  ? 'Retry Remaining Batches'
                  : 'Send Message Now'}
            </button>
          ) : (
            <button
              type="button"
              className="btn-blue"
              // A send during a save could finish before the draft exists and leave it behind.
              disabled={!canReview || hasUrlError || savingDraft}
              onClick={() => {
                setErrorMessage('');
                setFrozenConfirm(null);
                sendPlan.current = null;
                if (
                  driverUrlActive ||
                  widgetActiveByAudience.rider ||
                  widgetActiveByAudience.driver
                ) {
                  void queryClient.invalidateQueries({
                    queryKey: adminQueryKeys.messages.routes,
                    exact: true,
                  });
                }
                if (rateAppActive && advancedDestinationsEnabled) {
                  queryClient.removeQueries({
                    queryKey:
                      adminQueryKeys.messages.campaignPreview(previewInput),
                    exact: true,
                  });
                }
                setConfirming(true);
              }}
            >
              Review Message
            </button>
          )}
          {onSaveDraft && !confirming ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={savingDraft || isRestoring || isLoadingAll}
              onClick={onSaveDraft}
            >
              {savingDraft ? 'Saving draft…' : 'Save draft'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn-outline"
            disabled={sendMutation.isPending}
            onClick={() =>
              confirming && !sendProgress ? setConfirming(false) : onClose()
            }
          >
            {sendProgress ? 'Close' : confirming ? 'Back' : 'Cancel'}
          </button>
        </div>
      </section>
    </AdminSidePanel>
  );
}
