import { filterCombinations, unionPage } from '../../utils/filter-union';
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Refresh from '@mui/icons-material/Refresh';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { getRideActivity, type AdminLiveRide } from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  ResponsiveDataSurface,
  RowActionsMenu,
  SearchInputControl,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { LINK_STYLE_1 } from '../../components/shared-classes-2';
import type { RowActionItem } from '../../components/row-actions-menu';
import type { SelectorMenuOption } from '../../components/selector-menu';
import { getPaymentTypeLabel } from '../../components/ride-fare-evidence';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
  formatRideType,
  formatStatus,
} from '../../utils/formatters';
import { getRideStatusPresentation } from '../../utils/ride-status';
import {
  badgeParams,
  clampQueue,
  dispatchBadge,
  dispatchAge,
  activeOffers,
  dispatchQuery,
  initialDispatchFilters,
  liveSnapshot,
  shouldPollBadge,
  type QueueState,
  type DispatchFilters,
} from './live-dispatch-query';

export function useLiveDispatches(enabled: boolean) {
  const [queue, setQueue] = useState<QueueState>({
    filters: initialDispatchFilters,
  });
  const { filters, selectedId } = queue;
  const combinations = filterCombinations({
    city: filters.city,
    offerState: filters.offerState,
  });
  const requests = combinations.map((choice) => ({
    ...dispatchQuery(filters),
    city: choice.city,
    offerState: choice.offerState ?? 'all',
  }));
  const query = useQuery({
    queryKey: adminQueryKeys.rideActivity.list(
      requests.length === 1 ? requests[0] : { requests },
    ),
    queryFn: ({ signal }) =>
      unionPage({
        filters: requests,
        page: filters.page,
        pageSize: filters.pageSize,
        signal,
        overlapping: filters.city.length > 1,
        fetchPage: async (params, page) =>
          liveSnapshot(await getRideActivity({ ...params, page }, signal)),
        items: (response) => response.items,
        total: (response) => response.totalCount,
        id: (item) => item.ride.id,
        compare: (a, b) =>
          Date.parse(a.ride.dispatchStartedAt ?? a.occurredAt) -
            Date.parse(b.ride.dispatchStartedAt ?? b.occurredAt) ||
          a.ride.id.localeCompare(b.ride.id),
        merge: (first, items, totalCount, responses, loaded) => {
          const liveDispatch = { ...first.liveDispatch };
          const counts = loaded.map((item) =>
            activeOffers(item.ride.dispatchOffers),
          );
          const complete = loaded.length === totalCount;
          const sum = (
            key: 'withActiveOffers' | 'neverOffered' | 'activeOfferCount',
          ) =>
            responses.reduce(
              (total, response) => total + response.liveDispatch[key],
              0,
            );
          liveDispatch.withActiveOffers = complete
            ? counts.filter(Boolean).length
            : sum('withActiveOffers');
          liveDispatch.withoutActiveOffers =
            totalCount - liveDispatch.withActiveOffers;
          liveDispatch.activeOfferCount = complete
            ? counts.reduce((a, b) => a + b, 0)
            : sum('activeOfferCount');
          liveDispatch.neverOffered = complete
            ? loaded.filter((item) => !item.ride.dispatchOffers.length).length
            : sum('neverOffered');
          liveDispatch.oldestDispatchAtUtc =
            loaded[0]?.ride.dispatchStartedAt ?? loaded[0]?.occurredAt ?? null;
          return {
            ...first,
            items,
            totalCount,
            liveDispatch,
            page: filters.page,
            totalPages: Math.ceil(totalCount / filters.pageSize),
          };
        },
      }),
    enabled,
    staleTime: 0,
    retry: false,
    refetchInterval: adminPollingTiers.realtime,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  if (enabled && query.data) {
    const next = clampQueue(queue, query.data.totalPages);
    if (next !== queue) setQueue(next);
  }
  const update = (change: Partial<DispatchFilters>) =>
    setQueue((current) => ({
      filters: { ...current.filters, page: 1, ...change },
    }));
  const select = useCallback(
    (id: string | null) =>
      setQueue((current) => ({ ...current, selectedId: id })),
    [],
  );
  return { filters, update, query, selectedId, select };
}

export function useDispatchBadge(
  enabled: boolean,
  active?: ReturnType<typeof useLiveDispatches>['query'],
) {
  const badge = useQuery({
    queryKey: adminQueryKeys.rideActivity.list(badgeParams),
    queryFn: async ({ signal }) =>
      liveSnapshot(await getRideActivity(badgeParams, signal)),
    enabled: shouldPollBadge(enabled, active),
    staleTime: 0,
    retry: false,
    refetchInterval: adminPollingTiers.frequent,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  return dispatchBadge(enabled, active, badge);
}

type Snapshot = ReturnType<typeof liveSnapshot>;
type Props = {
  state: ReturnType<typeof useLiveDispatches>;
  cityOptions: SelectorMenuOption[];
  actions: (
    ride: AdminLiveRide,
    id: string,
    expanded: boolean,
  ) => RowActionItem[];
  expandedId: string | null;
  toggleDetails: (id: string) => void;
  renderDetails: (ride: AdminLiveRide) => ReactNode;
  renderRider: (item: Snapshot['items'][number], mobile: boolean) => ReactNode;
};

const offerOptions: Array<{
  value: DispatchFilters['offerState'][number];
  label: string;
}> = [
  { value: 'all', label: 'All offer states' },
  { value: 'active', label: 'With active offers' },
  { value: 'inactive', label: 'No active offer' },
  { value: 'none', label: 'No offers yet' },
];
const cell = 'px-4 py-2.5 text-xs';
const muted = 'mt-1 text-xs text-muted-foreground';
const time = (value: string) => formatDate(value).split(', ').pop();
const offerCount = (count: number) =>
  count === 1 ? '1 offer' : count + ' offers';

function OfferState({ ride }: { ride: AdminLiveRide }) {
  const active = activeOffers(ride.dispatchOffers);
  return active ? (
    <StatusPill status="active">
      {active} active {active === 1 ? 'offer' : 'offers'}
    </StatusPill>
  ) : ride.dispatchOffers.length ? (
    <StatusPill tone="warning">No active offer</StatusPill>
  ) : (
    <StatusPill tone="neutral">No offers yet</StatusPill>
  );
}

function Selected({
  ride,
  menu,
  onDetails,
  expanded,
}: {
  ride: AdminLiveRide;
  menu: ReactNode;
  onDetails: () => void;
  expanded: boolean;
}) {
  const status = getRideStatusPresentation(ride.status);
  const rounds = new Set(ride.dispatchOffers.map((o) => o.dispatchRound ?? 1))
    .size;
  return (
    <section className="min-w-0 border-l border-border pl-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="admin-text-section">
            {ride.riderName || 'Unknown rider'}
          </h2>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
        </div>
        {menu}
      </div>
      <div className="text-xs text-muted-foreground">
        {formatRideType(ride.rideType)} ·{' '}
        {ride.fare === null ? '—' : formatMoney(ride.fare)} ·{' '}
        {getPaymentTypeLabel(ride)}
      </div>
      <div className="flex gap-4 py-5 items-center">
        <svg
          width="16"
          height="66"
          viewBox="0 0 16 66"
          aria-hidden="true"
        >
          <path
            d="M8 14V52"
            stroke="currentColor"
            strokeDasharray="3 3"
            className="text-muted-foreground"
          />
          <circle
            cx="8"
            cy="8"
            r="5"
            fill="none"
            className="text-teal-600"
            stroke="currentColor"
            strokeWidth="3"
          />
          <rect
            x="3"
            y="53"
            width="10"
            height="10"
            fill="currentColor"
          />
        </svg>
        <div className="flex-1 text-xs">
          <p className="text-muted-foreground">Pickup</p>
          <p className="font-medium mt-0.5">
            {ride.pickupAddress || ride.pickupLabel}
          </p>
          <p className="text-muted-foreground mt-4">Destination</p>
          <p className="font-medium mt-0.5">
            {ride.destinationAddress || ride.destinationLabel}
          </p>
        </div>
      </div>
      <div className="border-t border-border pt-4 mb-3 flex items-center justify-between">
        <h3 className="admin-text-section">Dispatch Queue</h3>
        <span className="text-xs text-muted-foreground">
          {offerCount(ride.dispatchOffers.length)} · {rounds}{' '}
          {rounds === 1 ? 'round' : 'rounds'}
        </span>
      </div>
      {!ride.dispatchOffers.length ? (
        <DataState
          kind="empty"
          title="No offers yet"
        />
      ) : (
        <TableSurface>
          <StandardTable className="w-full text-xs table-fixed">
            <StandardTableHead>
              <tr>
                {['Round', 'Driver', 'Offered', 'Outcome'].map((h, i) => (
                  <StandardHeadCell
                    key={h}
                    className={['w-[18%]', 'w-[32%]', 'w-[24%]', 'w-[26%]'][i]}
                    sortable={false}
                  >
                    {h}
                  </StandardHeadCell>
                ))}
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">
              {ride.dispatchOffers.map((o) => (
                <tr key={o.offerId}>
                  <td className={cell}>{o.dispatchRound ?? 1}</td>
                  <td className={cell + ' break-words'}>
                    {o.driverId && o.driverName ? (
                      <Link
                        to={'/drivers/' + o.driverId}
                        className={LINK_STYLE_1}
                      >
                        {o.driverName}
                      </Link>
                    ) : (
                      o.driverName || o.driverUserId
                    )}
                  </td>
                  <td
                    className={cell + ' font-mono text-muted-foreground'}
                    title={formatDate(o.offeredAt)}
                  >
                    {time(o.offeredAt)}
                  </td>
                  <td className={cell}>
                    <StatusPill status={o.outcome}>
                      {formatStatus(o.outcome)}
                    </StatusPill>
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      )}
      <button
        className="btn-secondary mt-4"
        onClick={onDetails}
      >
        {expanded ? 'Hide ride details' : 'View ride details'}
        <ChevronRight sx={{ fontSize: 16 }} />
      </button>
    </section>
  );
}

function Queue({
  state: { selectedId, select },
  data,
  actions,
  renderDetails,
  renderRider,
  expandedId,
  toggleDetails,
}: Props & { data: Snapshot }) {
  const surface = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(false);
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const update = () => setSplit(element.clientWidth >= 1280);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const initialId = data.items[0]?.ride.id;
  const selected = data.items.find((item) => item.ride.id === selectedId)?.ride;
  const departed = split
    ? selectedId !== undefined && !selected
    : expandedId !== null &&
      !data.items.some((item) => item.ride.id === expandedId);
  useEffect(() => {
    if (!split) return;
    if (selectedId === undefined && initialId) select(initialId);
    else if (departed && selectedId) select(null);
  }, [split, selectedId, initialId, departed, select]);
  useEffect(() => {
    if (departed && document.activeElement === document.body)
      surface.current?.focus();
  }, [departed]);
  const menu = (ride: AdminLiveRide) => (
    <RowActionsMenu
      key={ride.id}
      items={actions(ride, ride.id, expandedId === ride.id)}
    />
  );
  const row = (item: Snapshot['items'][number], mobile: boolean) => {
    const { ride } = item;
    const isSelected = split && selectedId === ride.id;
    const open = () => (split ? select(ride.id) : toggleDetails(ride.id));
    const age = dispatchAge(
      ride.dispatchStartedAt ?? ride.requestedAt,
      data.liveDispatch.observedAtUtc,
    );
    const rider = (
      <>
        {renderRider(item, mobile)}
        <div className={muted}>{formatRideType(ride.rideType)}</div>
      </>
    );
    const pickup = ride.pickupLabel || ride.pickupAddress;
    const city = ride.pickupAddress?.split(',').pop()?.trim();
    const location = (
      <>
        {pickup}
        {city &&
          city !== pickup &&
          ride.pickupAddress.includes(',') &&
          !pickup.endsWith(city) && <div className={muted}>{city}</div>}
      </>
    );
    const expanded = !split && expandedId === ride.id;
    const selectButton = (
      <button
        type="button"
        className="admin-touch-target inline-flex items-center justify-center"
        aria-label={
          (split ? 'Select ride for ' : 'Toggle ride details for ') +
          ride.riderName
        }
        aria-expanded={split ? undefined : expanded}
        aria-pressed={split ? isSelected : undefined}
        onClick={open}
      >
        <ChevronRight sx={{ fontSize: 18 }} />
      </button>
    );
    if (mobile)
      return (
        <div
          key={ride.id}
          className="admin-mobile-data-card"
        >
          <div className="flex items-center justify-between gap-2">
            {rider}
            {menu(ride)}
          </div>
          <button
            type="button"
            className="admin-touch-target flex w-full items-center justify-between gap-2 text-left text-xs"
            aria-expanded={expanded}
            onClick={open}
          >
            <span>
              {pickup}
              <span className="block font-medium tabular-nums">
                Waiting {age}
              </span>
            </span>
            <OfferState ride={ride} />
            <ChevronRight sx={{ fontSize: 18 }} />
          </button>
          {expanded && renderDetails(ride)}
        </div>
      );
    return (
      <Fragment key={ride.id}>
        <tr
          className={'cursor-pointer ' + (isSelected ? 'bg-teal-600/10' : '')}
          onClick={(event) => {
            if (!(event.target as Element).closest('button,a,[role="menu"]'))
              open();
          }}
        >
          <td
            className={cell + ' font-medium tabular-nums'}
            data-sort-value={
              Date.parse(data.liveDispatch.observedAtUtc) -
              Date.parse(ride.dispatchStartedAt ?? ride.requestedAt)
            }
          >
            {age}
          </td>
          <td
            className={cell}
            data-sort-value={ride.riderName}
          >
            {rider}
          </td>
          <td className={cell}>{location}</td>
          <td
            className={cell}
            data-sort-value={activeOffers(ride.dispatchOffers)}
          >
            <OfferState ride={ride} />
          </td>
          <td className={cell + ' text-right text-muted-foreground'}>
            {split ? (
              selectButton
            ) : (
              <div className="flex justify-end">
                {selectButton}
                {menu(ride)}
              </div>
            )}
          </td>
        </tr>
        {expanded && (
          <tr>
            <td colSpan={5}>{renderDetails(ride)}</td>
          </tr>
        )}
      </Fragment>
    );
  };
  return (
    <div
      ref={surface}
      tabIndex={-1}
    >
      {departed && (
        <div role="status">
          <InlineNotice tone="info">
            The selected ride is no longer on this page.
          </InlineNotice>
        </div>
      )}
      {!data.items.length ? (
        <DataState
          kind="empty"
          title={
            data.liveDispatch.scopeCount
              ? 'No rides match these filters.'
              : 'No rides are being dispatched.'
          }
        />
      ) : (
        <>
          <div
            className={
              split
                ? 'grid grid-cols-[minmax(0,1.48fr)_minmax(0,1fr)] gap-5'
                : ''
            }
          >
            <ResponsiveDataSurface
              mobile={data.items.map((item) => row(item, true))}
              desktop={
                <TableSurface>
                  <StandardTable className="w-full table-fixed text-xs">
                    <StandardTableHead>
                      <tr>
                        {['Waiting', 'Rider', 'Pickup', 'Offer status', ''].map(
                          (label, i) => (
                            <StandardHeadCell
                              key={label}
                              className={
                                [
                                  'w-[15%]',
                                  'w-[24%]',
                                  'w-[28%]',
                                  'w-[25%]',
                                  split ? 'w-[8%]' : 'w-24',
                                ][i]
                              }
                              sortable={Boolean(label)}
                            >
                              {label}
                            </StandardHeadCell>
                          ),
                        )}
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {data.items.map((item) => row(item, false))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
            {split && selected && (
              <Selected
                ride={selected}
                menu={menu(selected)}
                onDetails={() => toggleDetails(selected.id)}
                expanded={expandedId === selected.id}
              />
            )}
          </div>
          {split &&
            selected &&
            expandedId === selected.id &&
            renderDetails(selected)}
        </>
      )}
    </div>
  );
}

export function Dispatching(props: Props) {
  const { query, filters, update } = props.state;
  const { data, isError, isFetching } = query;
  const summary = data?.liveDispatch;
  const offerMenu = useDropdownMenu();
  const cityMenu = useDropdownMenu();
  const refresh = () => void query.refetch();
  return (
    <>
      {summary && (
        <MetricsGrid>
          <MetricCard
            value={String(data.totalCount)}
            label="Rides awaiting a driver"
            note="Requested and unassigned"
          />
          <MetricCard
            value={String(summary.withActiveOffers)}
            label="With active offers"
            note={offerCount(summary.activeOfferCount) + ' awaiting a response'}
          />
          <MetricCard
            value={String(summary.withoutActiveOffers)}
            label="Without active offers"
            note={
              summary.neverOffered +
              (summary.neverOffered === 1 ? ' ride has' : ' rides have') +
              ' yet to receive an offer'
            }
          />
          <MetricCard
            value={dispatchAge(
              summary.oldestDispatchAtUtc,
              summary.observedAtUtc,
            )}
            label="Longest wait"
            note="Since dispatch began"
          />
        </MetricsGrid>
      )}
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-[194px]">
              <SelectorMenu
                {...offerMenu}
                ariaLabel="Filter by offer state"
                multiple
                selectedValue={filters.offerState}
                options={offerOptions}
                onToggle={offerMenu.toggleMenu}
                onSelect={(value) => {
                  update({
                    offerState: value as DispatchFilters['offerState'],
                  });
                }}
              />
            </div>
            <div className="w-full sm:w-[176px]">
              <SelectorMenu
                {...cityMenu}
                ariaLabel="Filter by city"
                multiple
                allValue=""
                selectedValue={filters.city}
                options={props.cityOptions}
                menuClassName="max-h-72 overflow-y-auto"
                showDescriptions
                onToggle={cityMenu.toggleMenu}
                onSelect={(city) => {
                  update({ city });
                }}
              />
            </div>
            <SearchInputControl
              wrapperClassName="min-w-[210px] flex-1"
              placeholder="Search rider, destination or ride ID"
              value={filters.search}
              onValueChange={(search) => update({ search })}
            />
            <button
              className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground"
              onClick={() =>
                update({
                  ...initialDispatchFilters,
                  pageSize: filters.pageSize,
                })
              }
            >
              Reset
            </button>
            <div className="sm:ml-4 flex items-center gap-3 text-xs text-muted-foreground">
              {summary && (
                <>
                  {isError ? (
                    <StatusPill tone="warning">Stale</StatusPill>
                  ) : (
                    <StatusPill status="live">
                      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" />
                      Live
                    </StatusPill>
                  )}
                  <span title={formatDate(summary.observedAtUtc)}>
                    Updated {time(summary.observedAtUtc)} · Every 15s
                  </span>
                </>
              )}
              <button
                className="btn-secondary"
                aria-label="Refresh"
                disabled={isFetching}
                onClick={refresh}
              >
                <Refresh sx={{ fontSize: 16 }} />
              </button>
            </div>
          </div>
        </DataCardHeader>
        {data ? (
          <>
            {isError && (
              <InlineNotice
                tone="warning"
                action={{
                  label: 'Retry',
                  onClick: refresh,
                  disabled: isFetching,
                }}
              >
                Refresh failed. Showing the last successful update from{' '}
                {formatDate(data.liveDispatch.observedAtUtc)}.
              </InlineNotice>
            )}
            <Queue
              key={JSON.stringify(filters)}
              {...props}
              data={data}
            />
            {data.totalCount > 0 && (
              <DataPagination
                page={filters.page}
                totalPages={data.totalPages}
                canPrev={filters.page > 1}
                canNext={filters.page < data.totalPages}
                onPrev={() => update({ page: filters.page - 1 })}
                onNext={() => update({ page: filters.page + 1 })}
                pageSize={filters.pageSize}
                onPageSizeChange={(pageSize) => update({ pageSize })}
                pageSizeOptions={[10, 20, 50, 100]}
                totalCount={data.totalCount}
              />
            )}
          </>
        ) : isError ? (
          <DataState
            kind="error"
            message="Failed to load live dispatches."
            onRetry={refresh}
          />
        ) : (
          <DataState
            kind="loading"
            label="Loading live dispatches"
          />
        )}
      </DataCard>
    </>
  );
}
