import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { getAdminPlaces, type AdminPlacesQuery } from '../../api';
import type { AdminPlaceListItem } from '../../types';
import {
  PLACE_KINDS,
  PLACE_STATES,
  lastPlacesPage,
  placeNote,
  placeTitle,
  shareWithoutName,
} from '../../utils/admin-places';
import { adminQueryKeys, shouldRetryAdminQuery } from '../../utils/admin-query';
import { registerDate } from '../../utils/admin-vehicle';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from '../../components/action-snackbar';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  DataCard,
  DataCardHeader,
  DataState,
  PageHeader,
  ResponsiveDataSurface,
  SearchInputControl,
  SelectorMenu,
  StatusPill,
} from '../../components';
import {
  DataPagination,
  MetricCard,
  MetricsGrid,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components/data-page-primitives';
import {
  PlaceDetailPanel,
  PossiblyPrivatePill,
} from '../../components/place-detail-panel';
import { LINK_STYLE_1 } from '../../components/shared-classes-2';

const defaults: AdminPlacesQuery = {
  page: 1,
  pageSize: 20,
  search: '',
  state: 'all',
  city: 'all',
  kind: 'all',
  minRequests: 3,
  sortBy: 'priority',
  sortDirection: 'desc',
};

const columns: {
  key: Exclude<AdminPlacesQuery['sortBy'], 'priority'>;
  label: string;
  width: string;
  numeric?: boolean;
}[] = [
  { key: 'name', label: 'Place', width: '!w-[30%]' },
  { key: 'city', label: 'City', width: '!w-[12%]' },
  { key: 'requests', label: 'Requests', width: '!w-[12%]', numeric: true },
  {
    key: 'riders',
    label: 'Different riders',
    width: '!w-[20%]',
    numeric: true,
  },
  { key: 'lastRequestAt', label: 'Last request', width: '!w-[14%]' },
  { key: 'state', label: 'State', width: '!w-[12%]' },
];

const orders = [
  { value: 'priority', label: 'Without a name first' },
  { value: 'requests', label: 'Most requested first' },
  { value: 'lastRequestAt', label: 'Latest request first' },
] as const;

const states: { value: AdminPlacesQuery['state']; label: string }[] = [
  { value: 'all', label: 'All states' },
  { value: 'no_name', label: PLACE_STATES.no_name.label },
  { value: 'suggested', label: PLACE_STATES.suggested.label },
  { value: 'internal', label: PLACE_STATES.internal.label },
  { value: 'published', label: PLACE_STATES.published.label },
  { value: 'hidden', label: PLACE_STATES.hidden.label },
];

const kinds: { value: AdminPlacesQuery['kind']; label: string }[] = [
  { value: 'all', label: 'All kinds' },
  ...PLACE_KINDS,
];

const requestLimits = [
  { value: '3', label: '3 or more requests' },
  { value: '1', label: 'All requests' },
] as const;

function Filter<T extends string>({
  label,
  value,
  options,
  onChange,
  otherLabel,
}: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Shown when the current value is none of the options. */
  otherLabel?: string;
}) {
  const menu = useDropdownMenu();
  const selectedLabel =
    options.find((item) => item.value === value)?.label ?? otherLabel ?? label;
  return (
    <SelectorMenu
      menuRef={menu.menuRef}
      isOpen={menu.isOpen}
      ariaLabel={`${label}: ${selectedLabel}`}
      selectedLabel={selectedLabel}
      selectedValue={value}
      options={[...options]}
      onToggle={menu.toggleMenu}
      onSelect={(next) => {
        const selected = options.find((item) => item.value === next);
        if (selected) onChange(selected.value);
        menu.closeMenu();
      }}
      wrapperClassName="w-full"
    />
  );
}

function PlaceName({
  place,
  onOpen,
}: {
  place: AdminPlaceListItem;
  onOpen: () => void;
}) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <button
        type="button"
        className={`text-left ${LINK_STYLE_1}`}
        onClick={(event) => {
          event.stopPropagation();
          onOpen();
        }}
      >
        {placeTitle(place)}
      </button>
      <p className="text-xs text-muted-foreground">{placeNote(place)}</p>
    </div>
  );
}

function PlaceStatePill({ place }: { place: AdminPlaceListItem }) {
  const { label, tone } = PLACE_STATES[place.state];
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

export default function PlacesPage() {
  const client = useQueryClient();
  const [query, setQuery] = useState(defaults);
  const [search, setSearch] = useState('');
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ActionSnackbarMessage | null>(null);
  const dismiss = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (search.trim() === query.search) return;
    const timer = setTimeout(
      () => setQuery((prev) => ({ ...prev, page: 1, search: search.trim() })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search, query.search]);
  const result = useQuery({
    queryKey: adminQueryKeys.places.list(query),
    queryFn: ({ signal }) => getAdminPlaces(query, signal),
    retry: shouldRetryAdminQuery,
    placeholderData: keepPreviousData,
    refetchOnMount: true,
  });
  const { data } = result;
  const rows = data?.items ?? [];
  const summary = data?.summary;
  if (data && result.isSuccess && !result.isPlaceholderData) {
    const page = lastPlacesPage(query.page, data.totalPages);
    if (page !== query.page) setQuery({ ...query, page });
  }

  const filter = (patch: Partial<AdminPlacesQuery>) =>
    setQuery((prev) => ({ ...prev, ...patch, page: 1 }));
  const pageTo = (page: number) => setQuery((prev) => ({ ...prev, page }));
  const reset = () => {
    setSearch('');
    setQuery(defaults);
  };
  // The open panel covers the list and the left pane, so read them once when it goes away.
  const outdatedRef = useRef(false);
  const isOpen = openedId !== null;
  useEffect(() => {
    if (!isOpen) return;
    return () => {
      if (!outdatedRef.current) return;
      outdatedRef.current = false;
      void client.invalidateQueries({ queryKey: adminQueryKeys.places.lists });
      void client.invalidateQueries({ queryKey: adminQueryKeys.shell.summary });
    };
  }, [client, isOpen]);

  const opened = rows.find((place) => place.id === openedId);
  const rowProps = (place: AdminPlaceListItem) => ({
    tabIndex: 0,
    onClick: () => setOpenedId(place.id),
    onKeyDown: (event: KeyboardEvent) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setOpenedId(place.id);
      }
    },
  });
  const order =
    query.sortDirection === 'desc'
      ? orders.find((item) => item.value === query.sortBy)?.value
      : undefined;
  const sortedColumn = columns.find((column) => column.key === query.sortBy);

  return (
    <div className="space-y-4">
      {notice && (
        <ActionSnackbar
          {...notice}
          onDismiss={dismiss}
        />
      )}
      <PageHeader
        title="All places"
        subtitle="Places that riders asked for, joined when they are close together"
      />
      <MetricsGrid>
        <MetricCard
          label="Without a name"
          value={summary?.withoutName ?? '—'}
          note={summary && `${summary.withSuggestion} with a suggested name`}
        />
        <MetricCard
          label="Requests without a name"
          value={summary ? `${shareWithoutName(summary)}%` : '—'}
          note={
            summary &&
            `${summary.requestsWithoutName} of ${summary.requestsTotal} requests`
          }
        />
        <MetricCard
          label="Published"
          value={summary?.published ?? '—'}
        />
        <MetricCard
          label="Hidden"
          value={summary?.hidden ?? '—'}
        />
      </MetricsGrid>
      <DataCard>
        <DataCardHeader>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 min-[1400px]:grid-cols-[minmax(0,1fr)_168px_128px_128px_144px_160px_72px]">
            <SearchInputControl
              aria-label="Search by name or current text"
              wrapperClassName="col-span-2 min-[1400px]:col-span-1"
              placeholder="Search by name or current text"
              maxLength={100}
              value={search}
              onValueChange={setSearch}
            />
            <Filter
              label="Order"
              value={order}
              options={orders}
              otherLabel={`Order by ${sortedColumn?.label.toLowerCase() ?? 'column'}`}
              onChange={(sortBy) => filter({ sortBy, sortDirection: 'desc' })}
            />
            <Filter
              label="State"
              value={query.state}
              options={states}
              onChange={(state) => filter({ state })}
            />
            <Filter
              label="City"
              value={query.city}
              options={[
                { value: 'all', label: 'All cities' },
                ...(data?.cities ?? []).map((city) => ({
                  value: city.key,
                  label: city.name,
                })),
                { value: 'other', label: 'Outside our cities' },
              ]}
              onChange={(city) => filter({ city })}
            />
            <Filter
              label="Kind"
              value={query.kind}
              options={kinds}
              onChange={(kind) => filter({ kind })}
            />
            <Filter
              label="Number of requests"
              value={query.minRequests === 1 ? '1' : '3'}
              options={requestLimits}
              onChange={(value) => filter({ minRequests: Number(value) })}
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={reset}
            >
              Reset
            </button>
          </div>
        </DataCardHeader>
        {result.isPending ? (
          <DataState
            kind="loading"
            label="Loading places"
          />
        ) : result.isError ? (
          <DataState
            kind="error"
            message="Places could not be loaded."
            onRetry={() => void result.refetch()}
          />
        ) : !rows.length ? (
          <DataState
            kind="empty"
            title="No places found"
            action={
              <button
                type="button"
                className="btn-secondary"
                onClick={reset}
              >
                Reset filters
              </button>
            }
          />
        ) : (
          <>
            <ResponsiveDataSurface
              mobile={rows.map((place) => (
                <div
                  key={place.id}
                  role="group"
                  aria-label={placeTitle(place)}
                  className="admin-mobile-data-card cursor-pointer space-y-2 text-xs"
                  {...rowProps(place)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <PlaceName
                      place={place}
                      onOpen={() => setOpenedId(place.id)}
                    />
                    <PlaceStatePill place={place} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-muted-foreground">City</div>
                      {place.city ?? '—'}
                    </div>
                    <div>
                      <div className="text-muted-foreground">Requests</div>
                      {place.requests}
                    </div>
                    <div>
                      <div className="text-muted-foreground">
                        Different riders
                      </div>
                      {place.riders}{' '}
                      {place.possiblyPrivate && <PossiblyPrivatePill />}
                    </div>
                    <div>
                      <div className="text-muted-foreground">Last request</div>
                      {registerDate(place.lastRequestAt)}
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <TableSurface id="table-places">
                  <StandardTable
                    sortMode="server"
                    sort={{
                      key: query.sortBy,
                      direction:
                        query.sortDirection === 'asc'
                          ? 'ascending'
                          : 'descending',
                    }}
                    onSortChange={({ key, direction }) => {
                      const column = columns.find((item) => item.key === key);
                      if (column)
                        filter({
                          sortBy: column.key,
                          sortDirection:
                            direction === 'ascending' ? 'asc' : 'desc',
                        });
                    }}
                  >
                    <StandardTableHead>
                      <tr>
                        {columns.map((column) => (
                          <StandardHeadCell
                            key={column.key}
                            sortKey={column.key}
                            numeric={column.numeric}
                            className={column.width}
                          >
                            {column.label}
                          </StandardHeadCell>
                        ))}
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {rows.map((place) => (
                        <tr
                          key={place.id}
                          className="cursor-pointer hover:bg-muted/40"
                          {...rowProps(place)}
                        >
                          <td className="px-4 py-2 text-xs">
                            <PlaceName
                              place={place}
                              onOpen={() => setOpenedId(place.id)}
                            />
                          </td>
                          <td className="px-4 py-2 text-xs">
                            {place.city ?? '—'}
                          </td>
                          <td
                            className={`px-4 py-2 text-xs font-medium ${TABLE_NUMERIC_CELL}`}
                          >
                            {place.requests}
                          </td>
                          <td
                            className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL}`}
                          >
                            {place.possiblyPrivate && <PossiblyPrivatePill />}{' '}
                            {place.riders}
                          </td>
                          <td className="px-4 py-2 text-xs">
                            {registerDate(place.lastRequestAt)}
                          </td>
                          <td className="px-4 py-2">
                            <PlaceStatePill place={place} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
            <DataPagination
              page={result.data.page}
              pageSize={result.data.pageSize}
              totalCount={result.data.totalCount}
              totalPages={result.data.totalPages}
              onPageSizeChange={(pageSize) => filter({ pageSize })}
              canPrev={query.page > 1 && !result.isFetching}
              canNext={
                query.page < result.data.totalPages && !result.isFetching
              }
              onPrev={() => pageTo(query.page - 1)}
              onNext={() => pageTo(query.page + 1)}
            />
          </>
        )}
      </DataCard>
      {openedId && (
        <PlaceDetailPanel
          id={openedId}
          title={opened && placeTitle(opened)}
          scope={{ city: query.city, minRequests: query.minRequests }}
          onOpen={setOpenedId}
          onClose={(message) => {
            setNotice(message ?? null);
            setOpenedId(null);
          }}
          onSend={() => {
            outdatedRef.current = true;
          }}
        />
      )}
    </div>
  );
}
