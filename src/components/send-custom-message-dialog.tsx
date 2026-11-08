import { AdminSidePanel } from './admin-side-panel';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { FieldHelpButton } from './field-help-button';
import {
  AdminMessageWidgetEditor,
  createWidgetDraft,
  validateWidgetDraft,
  widgetDraftToRequest,
  type WidgetDraft,
} from './admin-message-widget-editor';
import {
  RiderWidgetDialogPreview,
  widgetButtonText,
} from './rider-widget-dialog-preview';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createAdminMessageCampaign,
  getAdminMessageRecipients,
  getAdminMessageRoutes,
  type AdminMessageAppRoute,
  type AdminMessageRecipient,
  type AdminMessageRiderActionType,
  type CreateAdminMessageCampaignRequest,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { createRequestId } from '../utils/request-id';
import {
  InputControl,
  TextAreaControl,
} from './form-controls';
import {
  MetricCard,
  MetricsGrid,
  PageHeader,
} from './data-page-primitives';
import {
  SelectorMenu,
  type SelectorMenuOption,
} from './selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { toTitleCase } from '@/utils/input-formatters';
import {
  PANEL_BOTTOM_STYLE,
  ERROR_CARD,
} from './shared-classes-2';

type Audience = 'driver' | 'rider';
type Channel = 'push' | 'sms' | 'email';
const CAMPAIGN_BATCH_SIZE = 500;

const CHANNELS: Array<{ value: Channel; label: string }> = [
  { value: 'push', label: 'Push notification' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
];

function recipientKey(
  recipient: Pick<
    AdminMessageRecipient,
    'audience' | 'userId'
  >,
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
    route.requiresActiveRide
      ? 'Needs an active ride'
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function routeLabel(
  routes: AdminMessageAppRoute[] | undefined,
  path: string,
) {
  const route = routes?.find((item) => item.path === path);
  return route
    ? `${route.label} (${route.path})`
    : DEFAULT_ROUTE_LABEL;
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
  const selected = routes.find(
    (route) => route.path === value,
  );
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
      <span className="mb-1 block text-xs font-medium text-foreground">
        {label}
      </span>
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
        <span className="mt-1 block text-[11px] text-muted-foreground">
          {describeRoute(selected)}
        </span>
      ) : null}
      {selected?.requiresActiveRide ? (
        <span className="mt-1 block text-[11px] text-amber-700">
          Only useful for recipients who are on a ride when
          they open the notification.
        </span>
      ) : null}
    </div>
  );
}

function channelAvailable(
  recipient: AdminMessageRecipient,
  channel: Channel,
) {
  if (channel === 'push') return recipient.hasPushDevice;
  if (channel === 'sms') return recipient.hasSmsDestination;
  return recipient.hasEmailDestination;
}

export function SendCustomMessageDialog({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess?: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [audience, setAudience] =
    useState<Audience>('driver');
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] =
    useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<
    Map<string, AdminMessageRecipient>
  >(new Map());
  const [channels, setChannels] = useState<Set<Channel>>(
    new Set(['push']),
  );
  const [contextRoutes, setContextRoutes] = useState<
    Record<Audience, string>
  >({ driver: '', rider: '' });
  const [riderActionType, setRiderActionType] =
    useState<AdminMessageRiderActionType>('route');
  const [widgetDraft, setWidgetDraft] = useState<WidgetDraft>(
    createWidgetDraft,
  );
  const [widgetUploading, setWidgetUploading] =
    useState(false);
  const handleWidgetUploading = useCallback(
    (uploading: boolean) => setWidgetUploading(uploading),
    [],
  );
  const [riderExternalUrl, setRiderExternalUrl] =
    useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [acknowledgeInactive, setAcknowledgeInactive] =
    useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const sendPlan = useRef<
    CreateAdminMessageCampaignRequest[] | null
  >(null);
  const queuedBatches = useRef(0);
  const [sendProgress, setSendProgress] = useState<{
    queued: number;
    total: number;
  } | null>(null);
  const [allMatching, setAllMatching] = useState<{
    scope: string;
    keys: string[];
  } | null>(null);
  const [isLoadingAll, setIsLoadingAll] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);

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
  const totalPages = Math.max(
    1,
    Math.ceil(totalRecipients / 50),
  );
  const selectionScope = JSON.stringify([
    audience,
    search.trim(),
    includeInactive,
  ]);
  const isAllSelected =
    totalRecipients > 0 &&
    (allMatching?.scope === selectionScope &&
    allMatching.keys.length === totalRecipients
      ? allMatching.keys.every((key) => selected.has(key))
      : totalRecipients === recipients.length &&
        recipients.every((recipient) =>
          selected.has(recipientKey(recipient)),
        ));
  const isIndeterminate =
    selected.size > 0 && !isAllSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = isIndeterminate;
    }
  }, [isIndeterminate]);
  const selectedRecipients = useMemo(
    () => [...selected.values()],
    [selected],
  );
  const selectedChannels = useMemo(
    () => [...channels],
    [channels],
  );
  const pushSelected = channels.has('push');
  const routesQuery = useQuery({
    queryKey: adminQueryKeys.messages.routes,
    queryFn: getAdminMessageRoutes,
    enabled: pushSelected,
    staleTime: Infinity,
  });
  // Pages only apply to push, and only for apps that have selected recipients.
  const routeAudiences = useMemo(
    () =>
      (['rider', 'driver'] as const).filter((app) =>
        selectedRecipients.some(
          (recipient) => recipient.audience === app,
        ),
      ),
    [selectedRecipients],
  );
  const riderWidgetEnabled =
    routesQuery.data?.riderWidgetEnabled === true;
  // A widget tab chosen before the flag was turned off falls back to a route.
  const riderAction: AdminMessageRiderActionType =
    riderActionType === 'widget' && !riderWidgetEnabled
      ? 'route'
      : riderActionType;
  const widgetActive =
    pushSelected &&
    routeAudiences.includes('rider') &&
    riderAction === 'widget';
  const widgetValidation = useMemo(
    () => validateWidgetDraft(widgetDraft),
    [widgetDraft],
  );
  const widgetRequest = useMemo(
    () => widgetDraftToRequest(widgetDraft),
    [widgetDraft],
  );
  const widgetBlocked =
    widgetActive &&
    (!widgetValidation.valid || widgetUploading);
  // Widget buttons cannot open the store action or active-ride pages (the dialog never shows mid-ride).
  const widgetButtonRoutes = useMemo(
    () =>
      (routesQuery.data?.rider ?? []).filter(
        (route) =>
          route.path !== '/update-app' &&
          !route.requiresActiveRide,
      ),
    [routesQuery.data],
  );
  const effectiveRoute = (app: Audience) =>
    pushSelected && routeAudiences.includes(app)
      ? app === 'rider' && riderAction !== 'route'
        ? ''
        : contextRoutes[app]
      : '';
  const effectiveRiderUrl =
    pushSelected &&
    routeAudiences.includes('rider') &&
    riderAction === 'url'
      ? riderExternalUrl.trim()
      : undefined;
  const riderUrlError = (() => {
    if (effectiveRiderUrl === undefined) return '';
    const message =
      'Enter a complete HTTPS URL without credentials (up to 2048 characters).';
    try {
      const url = new URL(effectiveRiderUrl);
      return url.protocol === 'https:' &&
        url.hostname &&
        !url.username &&
        !url.password &&
        effectiveRiderUrl.length <= 2048
        ? ''
        : message;
    } catch {
      return message;
    }
  })();
  const inactiveCount = selectedRecipients.filter(
    (recipient) => !recipient.isActive,
  ).length;
  const unavailableCounts = useMemo(
    () =>
      Object.fromEntries(
        selectedChannels.map((channel) => [
          channel,
          selectedRecipients.filter(
            (recipient) =>
              !channelAvailable(recipient, channel),
          ).length,
        ]),
      ) as Record<Channel, number>,
    [selectedChannels, selectedRecipients],
  );

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!sendPlan.current) {
        const request = {
          title: title.trim(),
          body: body.trim(),
          channels: selectedChannels,
          recipients: selectedRecipients.map(
            (recipient) => ({
              userId: recipient.userId,
              audience: recipient.audience,
            }),
          ),
          acknowledgeInactiveRecipients:
            acknowledgeInactive,
          riderContextRoute:
            effectiveRoute('rider') || undefined,
          riderExternalUrl: effectiveRiderUrl,
          driverContextRoute:
            effectiveRoute('driver') || undefined,
          riderActionType: widgetActive
            ? ('widget' as const)
            : undefined,
          riderWidget: widgetActive
            ? widgetRequest
            : undefined,
        };
        sendPlan.current = Array.from(
          {
            length: Math.ceil(
              request.recipients.length /
                CAMPAIGN_BATCH_SIZE,
            ),
          },
          (_, index) => {
            const recipients = request.recipients.slice(
              index * CAMPAIGN_BATCH_SIZE,
              (index + 1) * CAMPAIGN_BATCH_SIZE,
            );
            return {
              ...request,
              clientRequestId: createRequestId(),
              recipients,
              riderContextRoute: recipients.some(
                (recipient) =>
                  recipient.audience === 'rider',
              )
                ? request.riderContextRoute
                : undefined,
              riderExternalUrl: recipients.some(
                (recipient) =>
                  recipient.audience === 'rider',
              )
                ? request.riderExternalUrl
                : undefined,
              riderActionType: recipients.some(
                (recipient) =>
                  recipient.audience === 'rider',
              )
                ? request.riderActionType
                : undefined,
              riderWidget: recipients.some(
                (recipient) =>
                  recipient.audience === 'rider',
              )
                ? request.riderWidget
                : undefined,
              driverContextRoute: recipients.some(
                (recipient) =>
                  recipient.audience === 'driver',
              )
                ? request.driverContextRoute
                : undefined,
            };
          },
        );
      }
      const batches = sendPlan.current;
      setErrorMessage('');
      setSendProgress({
        queued: queuedBatches.current,
        total: batches.length,
      });
      while (queuedBatches.current < batches.length) {
        const batch = batches[queuedBatches.current];
        const campaign =
          await createAdminMessageCampaign(batch);
        if (campaign.status === 'failed_to_queue') {
          // This explicit state confirms that no dispatch was queued for this request.
          batch.clientRequestId = createRequestId();
          throw new Error(
            'Message delivery is temporarily unavailable.',
          );
        }
        queuedBatches.current++;
        setSendProgress({
          queued: queuedBatches.current,
          total: batches.length,
        });
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.messages.all,
        });
      }
      return {
        recipientCount: batches.reduce(
          (total, batch) => total + batch.recipients.length,
          0,
        ),
        channels: batches[0].channels,
      };
    },
    onSuccess: (campaign) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });
      onSuccess?.(
        `Message queued for ${campaign.recipientCount} recipient${campaign.recipientCount === 1 ? '' : 's'} across ${campaign.channels.length} channel${campaign.channels.length === 1 ? '' : 's'}.`,
      );
      onClose();
    },
    onError: (error: Error) =>
      setErrorMessage(
        `${queuedBatches.current} of ${sendPlan.current?.length ?? 0} batches queued. ${error.message || 'Unable to queue this message.'} Retry to continue without resending queued batches.`,
      ),
  });

  const toggleRecipient = (
    recipient: AdminMessageRecipient,
    checked: boolean,
  ) => {
    setSelected((current) => {
      const next = new Map(current);
      const key = recipientKey(recipient);
      if (checked) {
        next.set(key, recipient);
      } else {
        next.delete(key);
      }
      return next;
    });
  };

  const handleToggleSelectAll = async () => {
    if (isAllSelected) {
      const keys =
        allMatching?.scope === selectionScope
          ? allMatching.keys
          : recipients.map(recipientKey);
      setSelected((current) => {
        const next = new Map(current);
        keys.forEach((key) => next.delete(key));
        return next;
      });
      return;
    }

    setErrorMessage('');

    if (totalRecipients <= recipients.length) {
      setSelected((current) => {
        const next = new Map(current);
        for (const recipient of recipients) {
          next.set(recipientKey(recipient), recipient);
        }
        return next;
      });
      setAllMatching({
        scope: selectionScope,
        keys: recipients.map(recipientKey),
      });
      return;
    }

    setIsLoadingAll(true);
    try {
      const fetchPageSize = 500;
      const pagesCount = Math.ceil(
        totalRecipients / fetchPageSize,
      );
      const next = new Map(selected);
      const matchingKeys: string[] = [];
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
          matchingKeys.push(recipientKey(recipient));
        }
      }
      setAllMatching({
        scope: selectionScope,
        keys: matchingKeys,
      });
      setSelected(next);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to select all recipients.';
      setErrorMessage(message);
    } finally {
      setIsLoadingAll(false);
    }
  };

  const canReview =
    !isLoadingAll &&
    selectedRecipients.length > 0 &&
    selectedChannels.length > 0 &&
    title.trim() &&
    body.trim() &&
    !widgetBlocked;
  const canSend =
    canReview &&
    (inactiveCount === 0 || acknowledgeInactive);

  return (
    <AdminSidePanel
      labelledBy="custom-message-title"
      onClose={() => !sendMutation.isPending && onClose()}
      size="xl"
      closeDisabled={sendMutation.isPending}
    >
      <section
        className="w-full overflow-y-auto border border-border bg-card p-4 text-card-foreground space-y-4 min-h-full"

        onClick={(event) => event.stopPropagation()}
      >
        <div className="">
          <PageHeader
            title={
              confirming
                ? 'Confirm Custom Message'
                : 'Compose Custom Message'
            }
            subtitle="Send one shared message to selected drivers and
              riders using their contact details on file."
          />
          {/* <h3
            id="custom-message-title"
            className="text-base font-semibold text-foreground"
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
          <div className={ERROR_CARD}>{errorMessage}</div>
        ) : null}

        {!confirming ? (
          <>
            <fieldset
              disabled={isLoadingAll}
              className="grid min-w-0 gap-5 lg:grid-cols-[1.15fr_0.85fr]"
            >
              <div className="space-y-3">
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
                  <span className="text-xs font-semibold text-foreground">
                    {selected.size} selected
                  </span>
                </div>

                <InputControl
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
                  className="w-full text-xs"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <InputControl
                        ref={selectAllRef}
                        type="checkbox"
                        checked={isAllSelected}
                        disabled={
                          isLoadingAll ||
                          totalRecipients === 0
                        }
                        onChange={handleToggleSelectAll}
                      />
                      <span>
                        {isLoadingAll
                          ? 'Selecting all...'
                          : `Select all${totalRecipients > 0 ? ` (${totalRecipients})` : ''}`}
                      </span>
                    </label>
                    {selected.size > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelected(new Map())
                        }
                        className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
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
                        setIncludeInactive(
                          event.target.checked,
                        );
                        setPage(1);
                      }}
                    />
                    Include inactive accounts
                  </label>
                </div>

                <div className="max-h-[330px] space-y-2 overflow-y-auto rounded-md border border-border p-2">
                  {recipientsQuery.isLoading ? (
                    <p className="p-4 text-xs text-muted-foreground">
                      Loading recipients...
                    </p>
                  ) : recipientsQuery.isError ? (
                    <p className="p-4 text-xs text-red-600">
                      Unable to load recipients.
                    </p>
                  ) : recipients.length === 0 ? (
                    <p className="p-4 text-xs text-muted-foreground">
                      No recipients match this search.
                    </p>
                  ) : (
                    recipients.map((recipient) => {
                      const key = recipientKey(recipient);
                      return (
                        <label
                          key={key}
                          className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 hover:bg-muted/40"
                        >
                          <InputControl
                            type="checkbox"
                            checked={selected.has(key)}
                            onChange={(event) =>
                              toggleRecipient(
                                recipient,
                                event.target.checked,
                              )
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-xs font-semibold text-foreground">
                                {recipient.fullName}
                              </span>
                              {!recipient.isActive ? (
                                <span className="badge badge-yellow">
                                  Inactive
                                </span>
                              ) : null}
                              {recipient.driverStatus ? (
                                <span className="badge badge-gray capitalize">
                                  {recipient.driverStatus.replace(
                                    /_/g,
                                    ' ',
                                  )}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-1 block text-[11px] text-muted-foreground">
                              Push{' '}
                              {recipient.hasPushDevice
                                ? 'available'
                                : 'unavailable'}{' '}
                              · SMS{' '}
                              {recipient.maskedPhone ??
                                'unavailable'}{' '}
                              · Email{' '}
                              {recipient.maskedEmail ??
                                'unavailable'}
                            </span>
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={page <= 1}
                    onClick={() =>
                      setPage((current) =>
                        Math.max(1, current - 1),
                      )
                    }
                  >
                    Previous
                  </button>
                  <span className="text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={page >= totalPages}
                    onClick={() =>
                      setPage((current) =>
                        Math.min(totalPages, current + 1),
                      )
                    }
                  >
                    Next
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-medium text-foreground">
                    Delivery channels
                  </p>
                  <div className="space-y-2">
                    {CHANNELS.map((channel) => (
                      <label
                        key={channel.value}
                        className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                      >
                        <InputControl
                          type="checkbox"
                          checked={channels.has(
                            channel.value,
                          )}
                          onChange={(event) =>
                            setChannels((current) => {
                              const next = new Set(current);
                              if (event.target.checked)
                                next.add(channel.value);
                              else
                                next.delete(channel.value);
                              return next;
                            })
                          }
                        />
                        {channel.label}
                      </label>
                    ))}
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
                      <p className="text-xs text-red-600">
                        Unable to load app pages. URL
                        destinations remain available.
                      </p>
                    ) : null}
                    {routeAudiences.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        Select recipients to choose the page
                        each app opens.
                      </p>
                    ) : (
                      routeAudiences.map((app) => (
                        <div
                          key={app}
                          className="space-y-2"
                        >
                          {app === 'rider' ? (
                            <ClickableSelectorTab
                              ariaLabel="Rider push destination"
                              items={[
                                {
                                  value: 'route',
                                  label: 'Rider app route',
                                },
                                {
                                  value: 'url',
                                  label: 'HTTPS URL',
                                },
                                ...(riderWidgetEnabled
                                  ? [
                                      {
                                        value: 'widget' as const,
                                        label: 'Widget',
                                      },
                                    ]
                                  : []),
                              ]}
                              activeValue={riderAction}
                              onChange={setRiderActionType}
                            />
                          ) : null}
                          {app === 'rider' &&
                          riderAction === 'widget' ? (
                            <p className="text-[11px] text-muted-foreground">
                              Opens a dialog in the rider app
                              for 12 hours after sending. Build
                              it below.
                            </p>
                          ) : app === 'rider' &&
                            riderAction === 'url' ? (
                            <label className="block text-xs font-medium text-foreground">
                              Rider HTTPS URL
                              <InputControl
                                className="input mt-1 w-full"
                                type="url"
                                maxLength={2048}
                                placeholder="https://example.com/offer"
                                value={riderExternalUrl}
                                onChange={(event) =>
                                  setRiderExternalUrl(
                                    event.target.value,
                                  )
                                }
                                aria-invalid={Boolean(
                                  riderUrlError,
                                )}
                                aria-describedby="rider-url-feedback"
                              />
                              <span
                                id="rider-url-feedback"
                                className={`mt-1 block text-[11px] ${riderUrlError ? 'text-destructive' : 'text-muted-foreground'}`}
                              >
                                {riderUrlError ||
                                  'Opens in the browser when the rider taps the notification.'}
                              </span>
                            </label>
                          ) : (
                            <AppRoutePicker
                              audience={app}
                              routes={
                                routesQuery.data?.[app] ??
                                []
                              }
                              value={contextRoutes[app]}
                              onChange={(path) =>
                                setContextRoutes(
                                  (current) => ({
                                    ...current,
                                    [app]: path,
                                  }),
                                )
                              }
                              disabled={
                                routesQuery.isLoading ||
                                routesQuery.isError
                              }
                            />
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-foreground">
                    Title
                  </span>
                  <InputControl
                    value={title}
                    maxLength={120}
                    onChange={(event) =>
                      setTitle(event.target.value)
                    }
                    className="w-full text-xs"
                    placeholder="Important update"
                  />
                  <span className="mt-1 block text-right text-[11px] text-muted-foreground">
                    {title.length}/120
                  </span>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-foreground">
                    Message
                  </span>
                  <TextAreaControl
                    value={body}
                    maxLength={1000}
                    rows={9}
                    onChange={(event) =>
                      setBody(event.target.value)
                    }
                    className="w-full text-xs"
                    placeholder="Write the message recipients should receive..."
                  />
                  <span className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                    <span>
                      Use {'{FirstName}'} to personalize
                      each delivery.
                    </span>
                    <span>{body.length}/1000</span>
                  </span>
                </label>

                <div className="admin-panel-muted space-y-1 p-3 text-xs">
                  <p className="font-semibold text-foreground">
                    Delivery preview
                  </p>
                  <p className="text-muted-foreground">
                    {selectedRecipients.length} recipient
                    {selectedRecipients.length === 1
                      ? ''
                      : 's'}{' '}
                    · {selectedChannels.length} channel
                    {selectedChannels.length === 1
                      ? ''
                      : 's'}{' '}
                    ·{' '}
                    {selectedRecipients.length *
                      selectedChannels.length}{' '}
                    delivery attempts
                  </p>
                  <p className="text-muted-foreground">
                    {Math.ceil(
                      selectedRecipients.length /
                        CAMPAIGN_BATCH_SIZE,
                    )}{' '}
                    batches of up to {CAMPAIGN_BATCH_SIZE}{' '}
                    recipients
                  </p>
                  {selectedChannels.map((channel) =>
                    unavailableCounts[channel] > 0 ? (
                      <p
                        key={channel}
                        className="text-amber-700"
                      >
                        {unavailableCounts[channel]}{' '}
                        recipient
                        {unavailableCounts[channel] === 1
                          ? ''
                          : 's'}{' '}
                        cannot receive{' '}
                        {channel.toUpperCase()} and will be
                        recorded as skipped.
                      </p>
                    ) : null,
                  )}
                </div>
              </div>
            </fieldset>
            {widgetActive ? (
              <section
                aria-labelledby="rider-widget-heading"
                className="grid min-w-0 gap-5 border-t border-border pt-4 lg:grid-cols-[1fr_380px]"
              >
                <div className="min-w-0 space-y-3">
                  <div className="flex items-center gap-2">
                    <p
                      id="rider-widget-heading"
                      className="text-sm font-semibold text-foreground"
                    >
                      Rider widget
                    </p>
                    <FieldHelpButton
                      title="Rider widget"
                      description="Riders on a current app see this dialog when the notification arrives, when they tap it, or the next time they open the app, for 12 hours. It waits until any active ride and its post-ride screens are finished. The title above is the dialog title."
                    />
                  </div>
                  <AdminMessageWidgetEditor
                    draft={widgetDraft}
                    onChange={setWidgetDraft}
                    validation={widgetValidation}
                    onUploadingChange={handleWidgetUploading}
                    routePicker={
                      <AppRoutePicker
                        audience="rider"
                        label="Page the button opens"
                        includeDefault={false}
                        routes={widgetButtonRoutes}
                        value={widgetDraft.route}
                        onChange={(route) =>
                          setWidgetDraft((current) => ({
                            ...current,
                            route,
                          }))
                        }
                        disabled={
                          routesQuery.isLoading ||
                          routesQuery.isError
                        }
                      />
                    }
                  />
                </div>
                <div className="min-w-0 lg:sticky lg:top-0 lg:self-start">
                  <p className="mb-2 text-sm font-semibold text-foreground">
                    Live preview
                  </p>
                  <RiderWidgetDialogPreview
                    title={title}
                    body={body}
                    widget={widgetRequest}
                  />
                </div>
              </section>
            ) : null}
          </>
        ) : (
          <div className="space-y-4">
            <p
              className="text-xs text-muted-foreground"
              role="status"
            >
              {sendProgress
                ? `${sendProgress.queued} of ${sendProgress.total} batches queued. Keep this panel open to finish queuing.`
                : `${selectedRecipients.length} recipients will be queued in ${Math.ceil(selectedRecipients.length / CAMPAIGN_BATCH_SIZE)} batches of up to ${CAMPAIGN_BATCH_SIZE}.`}
            </p>
            <MetricsGrid>
              <MetricCard
                label="Recipients"
                value={selectedRecipients.length}
                note="Wallet-related intents and movements"
              />
              <MetricCard
                label="Channels"
                value={toTitleCase(
                  selectedChannels.join(', '),
                )}
                note="External payments into Ecoride"
              />
              <MetricCard
                label="Attempts"
                value={
                  selectedRecipients.length *
                  selectedChannels.length
                }
                note="Payout batches, withdrawals and external refunds"
              />
              <MetricCard
                label="Inactive"
                value={inactiveCount}
                note="Internal ride payments, transfers and adjustments"
              />
            </MetricsGrid>

            {/* <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
    
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Recipients
                </p>
                <p className="font-semibold text-foreground">
                  {selectedRecipients.length}
                </p>
              </div>
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Channels
                </p>
                <p className="font-semibold uppercase text-foreground">
                  {selectedChannels.join(', ')}
                </p>
              </div>
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Attempts
                </p>
                <p className="font-semibold text-foreground">
                  {selectedRecipients.length *
                    selectedChannels.length}
                </p>
              </div>
              <div className="admin-panel-muted p-3">
                <p className="text-[10px] uppercase text-muted-foreground">
                  Inactive
                </p>
                <p className="font-semibold text-foreground">
                  {inactiveCount}
                </p>
              </div>
            </div> */}
            <div className="rounded-md border border-border bg-muted p-4">
              <p className="text-sm font-semibold text-foreground">
                {title}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                {body}
              </p>
            </div>
            {pushSelected && routeAudiences.length > 0 ? (
              <div className="admin-panel-muted space-y-1 p-3 text-xs">
                <p className="font-semibold text-foreground">
                  Push opens
                </p>
                {routeAudiences.map((app) => (
                  <p
                    key={app}
                    className="text-muted-foreground"
                  >
                    {APP_LABELS[app]}:{' '}
                    {app === 'rider' && widgetActive
                      ? `Widget dialog (${widgetRequest.blocks.length} block${widgetRequest.blocks.length === 1 ? '' : 's'}) · button “${widgetButtonText(widgetRequest.primaryAction)}”${widgetRequest.primaryAction.kind === 'route' ? ` opens ${routeLabel(routesQuery.data?.rider, widgetRequest.primaryAction.route ?? '')}` : ''} · expires 12 hours after sending`
                      : app === 'rider' && effectiveRiderUrl
                        ? effectiveRiderUrl
                        : routeLabel(
                            routesQuery.data?.[app],
                            effectiveRoute(app),
                          )}
                  </p>
                ))}
              </div>
            ) : null}
            {inactiveCount > 0 ? (
              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <InputControl
                  type="checkbox"
                  checked={acknowledgeInactive}
                  onChange={(event) =>
                    setAcknowledgeInactive(
                      event.target.checked,
                    )
                  }
                />
                I understand that {inactiveCount} inactive
                account
                {inactiveCount === 1 ? '' : 's'} are
                included in this campaign.
              </label>
            ) : null}
          </div>
        )}

        <div className={PANEL_BOTTOM_STYLE}>
          {confirming ? (
            <button
              type="button"
              className="btn-blue"
              disabled={
                !canSend ||
                Boolean(riderUrlError) ||
                widgetBlocked ||
                sendMutation.isPending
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
              disabled={
                !canReview || Boolean(riderUrlError)
              }
              onClick={() => {
                setErrorMessage('');
                setConfirming(true);
              }}
            >
              Review Message
            </button>
          )}
          <button
            type="button"
            className="btn-outline"
            disabled={sendMutation.isPending}
            onClick={() =>
              confirming && !sendProgress
                ? setConfirming(false)
                : onClose()
            }
          >
            {sendProgress
              ? 'Close'
              : confirming
                ? 'Back'
                : 'Cancel'}
          </button>
        </div>
      </section>
    </AdminSidePanel>
  );
}
