import type {
  AdminRideActivityResponse,
  GetRideActivityQuery,
} from '../../api';

export type DispatchFilters = {
  page: number;
  pageSize: number;
  city: string[];
  search: string;
  offerState: NonNullable<GetRideActivityQuery['offerState']>[];
};

export const initialDispatchFilters: DispatchFilters = {
  page: 1,
  pageSize: 20,
  city: [],
  search: '',
  offerState: [],
};

export type QueueState = {
  filters: DispatchFilters;
  selectedId?: string | null;
};

export function clampQueue(state: QueueState, totalPages: number): QueueState {
  const page = Math.max(1, totalPages);
  if (state.filters.page <= page) return state;
  return { ...state, filters: { ...state.filters, page } };
}

export const badgeParams = dispatchQuery({
  ...initialDispatchFilters,
  pageSize: 1,
});

type BadgeSource = {
  isError: boolean;
  data?: { liveDispatch: { scopeCount: number } };
};

export function shouldPollBadge(enabled: boolean, active?: BadgeSource) {
  return enabled && !active;
}

export function dispatchBadge(
  enabled: boolean,
  active: BadgeSource | undefined,
  badge: BadgeSource,
) {
  const source = active ?? badge;
  return enabled && !source.isError
    ? source.data?.liveDispatch.scopeCount
    : undefined;
}

export function dispatchQuery({
  page,
  pageSize,
  city,
  search,
  offerState,
}: DispatchFilters): GetRideActivityQuery {
  return {
    liveDispatches: true,
    scope: 'normal',
    activityType: 'ride',
    status: 'requested',
    page,
    pageSize,
    offerState: offerState[0] ?? 'all',
    city: city[0],
    search: search.trim() || undefined,
  };
}

export function liveSnapshot(response: AdminRideActivityResponse) {
  const { liveDispatch } = response;
  if (
    !liveDispatch ||
    !Number.isFinite(Date.parse(liveDispatch.observedAtUtc))
  ) {
    throw new Error('Missing live dispatch summary');
  }
  const items = response.items.map((item) => {
    if (
      item.activityType !== 'ride' ||
      item.ride.driverId ||
      item.ride.status.toLowerCase() !== 'requested'
    ) {
      throw new Error('Unexpected live dispatch item');
    }
    return item;
  });
  return { ...response, liveDispatch, items };
}

export function dispatchAge(start: string | null, observed: string) {
  if (!start) return '—';
  const seconds = Math.max(
    0,
    Math.floor((Date.parse(observed) - Date.parse(start)) / 1000),
  );
  if (!Number.isFinite(seconds)) return '—';
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export function reportingView(
  view: string | null,
  normal: boolean,
  canReport: boolean,
  canApprove: boolean,
) {
  if (!canReport) return 'activity';
  if (view === 'live-dispatches' && normal) return view;
  if (view === 'pending-bookings' && canApprove) return view;
  if (view === 'funnel') return view;
  return 'activity';
}

export function reportingParams(
  current: URLSearchParams,
  view: ReturnType<typeof reportingView>,
) {
  const next = new URLSearchParams(current);
  next.delete('bookingId');
  if (view !== 'live-dispatches') next.delete('liveMode');
  if (view === 'activity') next.delete('view');
  else next.set('view', view);
  if (view === 'live-dispatches') next.set('scope', 'normal');
  return next;
}

// The API evaluates the current round and generation at observedAtUtc.
export function activeOffers(offers: readonly { outcome: string }[]) {
  return offers.filter((offer) => offer.outcome === 'active').length;
}
