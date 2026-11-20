import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import {
  AdminSidePanel,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  PageHeader,
  ResponsiveDataSurface,
  ScrollableTabNav,
  SearchInputControl,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  type ScrollableTabNavItem,
} from '../../components';
import {
  getAdminSessionApiErrors,
  getAdminSessionCounts,
  getAdminSessions,
  type AdminSession,
  type AdminSessionView,
} from '../../admin-sessions-api';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';
import { adminPollingTiers } from '../../utils/admin-query';
import {
  formatDate,
  formatOsLabel,
  formatStatus,
} from '../../utils/formatters';

const views: AdminSessionView[] = ['all', 'rider', 'driver', 'admin'];
const appLabels: Record<string, string> = {
  rider: 'Rider app',
  driver: 'Driver app',
  admin: 'Admin portal',
};
const rowTapIgnoredTargets =
  'button, a, input, select, textarea, label, [role="button"], [role="menu"]';

const sessionsQueryKey = ['adminSessions'] as const;

function appLabel(appSource: string) {
  return appLabels[appSource] ?? formatStatus(appSource);
}

/** Raw model code, shown only when the catalogue renamed it. */
function sessionRawModel(session: AdminSession): string | null {
  const identity = session.deviceIdentity;
  if (
    identity?.nameSource === 'catalogue' &&
    identity.rawModel &&
    identity.rawModel !== identity.displayName
  ) {
    return identity.rawModel;
  }
  return null;
}

/** OS line for the catalogue name, so the OS shows once beside it. */
function sessionOsLabel(session: AdminSession): string | null {
  const identity = session.deviceIdentity;
  if (!identity?.displayName) return null;
  return formatOsLabel(identity.platform, identity.osVersion);
}

function userLink(session: AdminSession): string | null {
  if (session.userKind === 'rider')
    return `/riders?riderId=${encodeURIComponent(session.userId)}`;
  if (session.userKind === 'driver' && session.driverId)
    return `/drivers/${encodeURIComponent(session.driverId)}`;
  if (session.userKind === 'admin') return '/super-admin';
  return null;
}

export default function SessionsPage() {
  const [params, setParams] = useSearchParams();
  const viewParam = params.get('view');
  const view: AdminSessionView = views.includes(viewParam as AdminSessionView)
    ? (viewParam as AdminSessionView)
    : 'all';
  const parsedPage = Number(params.get('page'));
  const page =
    Number.isSafeInteger(parsedPage) &&
    parsedPage > 0 &&
    parsedPage <= 2147483647
      ? parsedPage
      : 1;
  const pageSize = 25;
  const search = params.get('search') ?? '';
  // Draft input; only a submit or clear commits it to the URL and query key.
  const [searchInput, setSearchInput] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);
  if (syncedSearch !== search) {
    setSyncedSearch(search);
    setSearchInput(search);
  }
  const [selected, setSelected] = useState<AdminSession | null>(null);

  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed !== search) update({ search: trimmed, page: '1' });
  }

  // Emptying the draft (clear button, Backspace, select-all delete) applies at once.
  function changeSearchInput(nextValue: string) {
    setSearchInput(nextValue);
    if (!nextValue && search) update({ search: '', page: '1' });
  }

  const counts = useQuery({
    queryKey: [...sessionsQueryKey, 'counts'],
    queryFn: ({ signal }) => getAdminSessionCounts(signal),
    refetchInterval: adminPollingTiers.standard,
    staleTime: adminPollingTiers.standard,
  });
  const query = useQuery({
    queryKey: [...sessionsQueryKey, { view, search, page, pageSize }],
    queryFn: ({ signal }) =>
      getAdminSessions(
        {
          appSource: view === 'all' ? undefined : view,
          search,
          page,
          pageSize,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const totalPages = data ? Math.ceil(data.totalCount / data.pageSize) : 0;
  useEffect(() => {
    if (data && !query.isPlaceholderData && page > Math.max(1, totalPages)) {
      const next = new URLSearchParams(params);
      next.set('page', String(Math.max(1, totalPages)));
      setParams(next, { replace: true });
    }
  }, [data, page, params, query.isPlaceholderData, setParams, totalPages]);

  const tabs: ScrollableTabNavItem<AdminSessionView>[] = [
    { value: 'all', label: 'All', count: counts.data?.total },
    { value: 'rider', label: 'Rider', count: counts.data?.rider },
    { value: 'driver', label: 'Driver', count: counts.data?.driver },
    { value: 'admin', label: 'Admin', count: counts.data?.admin },
  ];

  const identity = (session: AdminSession) => {
    const to = userLink(session);
    return (
      <div className="min-w-0">
        {to ? (
          <Link
            className="truncate font-medium text-blue-600 underline underline-offset-2 dark:text-blue-400 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center max-sm:whitespace-normal max-sm:text-xs max-sm:[overflow-wrap:anywhere]"
            to={to}
          >
            {session.userName}
          </Link>
        ) : (
          <span className="truncate font-medium text-foreground max-sm:whitespace-normal max-sm:text-xs max-sm:[overflow-wrap:anywhere]">
            {session.userName}
          </span>
        )}
        {session.userKind === 'driver_no_profile' && (
          <p className="text-muted-foreground">No driver profile</p>
        )}
      </div>
    );
  };
  const rowTap = (session: AdminSession) => ({
    tabIndex: 0,
    'aria-label': `View API errors for ${session.userName}`,
    onClick: (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(rowTapIgnoredTargets)
      )
        return;
      setSelected(session);
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setSelected(session);
      }
    },
  });
  const unavailable = query.isPending || query.isError || !data?.items.length;

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={view}
          onChange={(nextView) => update({ view: nextView, page: '1' })}
        />
      </div>
      <PageHeader
        title="Session Table"
        subtitle="Active sessions across the rider, driver and admin apps"
      />
      <DataCard>
        <DataCardHeader>
          <form onSubmit={submitSearch}>
            <SearchInputControl
              aria-label="Search sessions"
              placeholder="Search by name, email, phone, user id or session id"
              value={searchInput}
              maxLength={200}
              onValueChange={changeSearchInput}
            />
          </form>
        </DataCardHeader>
        {unavailable ? (
          query.isPending ? (
            <DataState
              kind="loading"
              label="Loading sessions…"
            />
          ) : query.isError ? (
            <DataState
              kind="error"
              message="Could not load sessions."
              onRetry={() => void query.refetch()}
            />
          ) : (
            <DataState
              kind="empty"
              title="No sessions match this search."
            />
          )
        ) : (
          <ResponsiveDataSurface
            mobile={data.items.map((session) => (
              <div
                key={session.sessionId}
                className="admin-mobile-data-card cursor-pointer text-xs"
                {...rowTap(session)}
              >
                {identity(session)}
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">App</p>
                    <p className="admin-mobile-stat-value">
                      {appLabel(session.appSource)}
                      {session.appVersion ? ` · ${session.appVersion}` : ''}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Last refreshed</p>
                    <p className="admin-mobile-stat-value">
                      {formatDate(session.lastActiveAt)}
                    </p>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <p className="admin-mobile-stat-label">Device</p>
                    <p className="admin-mobile-stat-value [overflow-wrap:anywhere]">
                      {session.deviceIdentity?.displayName ??
                        session.device ??
                        '—'}
                    </p>
                    {sessionOsLabel(session) ? (
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {sessionOsLabel(session)}
                      </p>
                    ) : null}
                    {sessionRawModel(session) ? (
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {sessionRawModel(session)}
                      </p>
                    ) : null}
                  </div>
                  <div className="col-span-2 min-w-0">
                    <p className="admin-mobile-stat-label">User id</p>
                    <p className="admin-mobile-stat-value break-all">
                      {session.userId}
                    </p>
                  </div>
                  {session.driverId && (
                    <div className="col-span-2 min-w-0">
                      <p className="admin-mobile-stat-label">Driver id</p>
                      <p className="admin-mobile-stat-value break-all">
                        {session.driverId}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable
                  id="admin-sessions"
                  sortMode="server"
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="text-left">
                        User name
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        User id
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Driver id
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        App
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        App version
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Device
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Last refreshed
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {data.items.map((session) => (
                      <tr
                        key={session.sessionId}
                        className="cursor-pointer border-t border-border text-xs hover:bg-muted/40"
                        {...rowTap(session)}
                      >
                        <td className="px-4 py-2">{identity(session)}</td>
                        <td className="break-all px-4 py-2">
                          {session.userId}
                        </td>
                        <td className="break-all px-4 py-2">
                          {session.driverId ?? '—'}
                        </td>
                        <td className="px-4 py-2">
                          {appLabel(session.appSource)}
                        </td>
                        <td className="px-4 py-2">
                          {session.appVersion ?? '—'}
                        </td>
                        <td
                          className="px-4 py-2"
                          title={sessionRawModel(session) ?? undefined}
                        >
                          {session.deviceIdentity?.displayName ??
                            session.device ??
                            '—'}
                          {sessionOsLabel(session) ? (
                            <span className="text-muted-foreground">
                              {' · '}
                              {sessionOsLabel(session)}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2">
                          {formatDate(session.lastActiveAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
        <DataPagination
          page={page}
          totalPages={totalPages}
          canPrev={page > 1 && !query.isFetching}
          canNext={page < totalPages && !query.isFetching}
          onPrev={() => update({ page: String(page - 1) })}
          onNext={() => update({ page: String(page + 1) })}
          summary={`${data?.totalCount ?? '—'} sessions`}
        />
      </DataCard>
      {selected && (
        <SessionApiErrorsPanel
          session={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function SessionApiErrorsPanel({
  session,
  onClose,
}: {
  session: AdminSession;
  onClose: () => void;
}) {
  const titleId = useId();
  const errors = useQuery({
    queryKey: [...sessionsQueryKey, 'apiErrors', session.sessionId],
    queryFn: ({ signal }) =>
      getAdminSessionApiErrors(session.sessionId, signal),
    staleTime: 30_000,
  });
  return (
    <AdminSidePanel
      labelledBy={titleId}
      size="lg"
      onClose={onClose}
    >
      <div className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-medium text-foreground"
            >
              API errors
            </h2>
            <p className="admin-text-caption">
              {session.userName} · {appLabel(session.appSource)}
            </p>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            onClick={onClose}
            aria-label="Close API errors"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </div>
        {errors.isPending ? (
          <DataState
            kind="loading"
            label="Loading API errors…"
          />
        ) : errors.isError ? (
          <DataState
            kind="error"
            message="Could not load API errors."
            onRetry={() => void errors.refetch()}
          />
        ) : !errors.data.length ? (
          <DataState
            kind="empty"
            title="No API or client errors recorded for this user."
          />
        ) : (
          <ResponsiveDataSurface
            mobile={errors.data.map((error) => (
              <div
                key={error.messageId}
                className="admin-mobile-data-card text-xs"
              >
                <p className="text-xs font-medium text-foreground">
                  {error.title}
                </p>
                <p className="admin-mobile-stat-label [overflow-wrap:anywhere]">
                  {error.message}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Time</p>
                    <p className="admin-mobile-stat-value">
                      {formatDate(error.createdAt)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">
                      {error.type === 'client_error'
                        ? 'Client error'
                        : 'API error'}
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {[error.httpMethod, error.httpStatus]
                        .filter(Boolean)
                        .join(' ') || '—'}
                    </p>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <p className="admin-mobile-stat-label">Endpoint</p>
                    <p className="admin-mobile-stat-value break-all">
                      {error.endpoint ?? '—'}
                    </p>
                  </div>
                  {error.traceId && (
                    <div className="col-span-2 min-w-0">
                      <p className="admin-mobile-stat-label">Trace</p>
                      <p className="admin-mobile-stat-value break-all">
                        {error.traceId}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable
                  id="admin-session-api-errors"
                  className="w-full min-w-[640px] table-fixed text-sm"
                  sortMode="server"
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[160px] text-left">
                        Time
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[200px] text-left">
                        Request
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Error
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {errors.data.map((error) => (
                      <tr
                        key={error.messageId}
                        className="border-t border-border align-top text-xs"
                      >
                        <td className="px-4 py-2">{formatDate(error.createdAt)}</td>
                        <td className="break-words px-4 py-2">
                          <p className="text-muted-foreground">
                            {error.type === 'client_error'
                              ? 'Client error'
                              : 'API error'}
                          </p>
                          <p className="font-medium text-foreground">
                            {[error.httpMethod, error.httpStatus]
                              .filter(Boolean)
                              .join(' ') || '—'}
                          </p>
                          <p className="break-all text-muted-foreground">
                            {error.endpoint ?? '—'}
                          </p>
                        </td>
                        <td className="break-words px-4 py-2">
                          <p className="font-medium text-foreground">
                            {error.title}
                          </p>
                          <p className="text-muted-foreground">{error.message}</p>
                          {error.traceId && (
                            <p className="break-all text-muted-foreground">
                              Trace {error.traceId}
                            </p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </div>
    </AdminSidePanel>
  );
}
