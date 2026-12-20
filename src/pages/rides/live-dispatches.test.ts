import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { AdminRideActivityResponse } from '../../api';
import {
  activeOffers,
  badgeParams,
  shouldPollBadge,
  dispatchBadge,
  clampQueue,
  dispatchAge,
  dispatchQuery,
  initialDispatchFilters,
  liveSnapshot,
  reportingParams,
  reportingView,
} from './live-dispatch-query';

const observedAtUtc = '2026-12-19T11:30:00Z';
const empty: AdminRideActivityResponse = {
  page: 1,
  pageSize: 20,
  totalPages: 0,
  totalCount: 0,
  items: [],
  metrics: {
    estimatedIntentCount: 0,
    requestedRideCount: 0,
    conversionRatePercent: null,
  },
  liveDispatch: {
    observedAtUtc,
    scopeCount: 0,
    withActiveOffers: 0,
    withoutActiveOffers: 0,
    neverOffered: 0,
    activeOfferCount: 0,
    oldestDispatchAtUtc: null,
  },
};

describe('Live dispatches', () => {
  it('polls a one-row unfiltered badge on first Activity visit and resumes after leaving Live', () => {
    expect(badgeParams).toEqual(
      dispatchQuery({ ...initialDispatchFilters, pageSize: 1 }),
    );
    const badge = { isError: false, data: { liveDispatch: { scopeCount: 3 } } };
    const live = { isError: false, data: { liveDispatch: { scopeCount: 8 } } };
    expect(shouldPollBadge(true)).toBe(true);
    expect(dispatchBadge(true, undefined, badge)).toBe(3);
    expect(shouldPollBadge(true, live)).toBe(false);
    expect(dispatchBadge(true, live, badge)).toBe(8);
    expect(shouldPollBadge(true, undefined)).toBe(true);
    expect(
      dispatchBadge(true, undefined, {
        ...badge,
        data: { liveDispatch: { scopeCount: 0 } },
      }),
    ).toBe(0);
    expect(shouldPollBadge(false)).toBe(false);
    expect(dispatchBadge(false, undefined, badge)).toBeUndefined();
    expect(
      dispatchBadge(true, { ...live, isError: true }, badge),
    ).toBeUndefined();
    expect(
      dispatchBadge(true, undefined, { ...badge, isError: true }),
    ).toBeUndefined();
  });
  it('keeps the selected ride while fetching the replacement for a removed last page', () => {
    const queue = {
      filters: { ...initialDispatchFilters, page: 2 },
      selectedId: 'assigned',
    };
    const clamped = clampQueue(queue, 1);
    expect(clamped.filters.page).toBe(1);
    expect(clamped.selectedId).toBe('assigned');
    expect(clampQueue(clamped, 1)).toBe(clamped);
    expect(clampQueue({ ...queue, selectedId: null }, 0).selectedId).toBeNull();
  });
  it('requests only requested normal rides independently of Activity dates, filters and sort', () => {
    expect(
      dispatchQuery({
        ...initialDispatchFilters,
        city: ['Zomba'],
        search: '  Moyo ',
        offerState: ['none'],
        page: 2,
      }),
    ).toStrictEqual({
      liveDispatches: true,
      scope: 'normal',
      activityType: 'ride',
      status: 'requested',
      city: 'Zomba',
      search: 'Moyo',
      offerState: 'none',
      page: 2,
      pageSize: 20,
    });
  });
  it('respects reporting access, scope and separate booking permissions on direct entry', () => {
    expect(reportingView('live-dispatches', true, true, false)).toBe(
      'live-dispatches',
    );
    expect(reportingView('live-dispatches', true, false, false)).toBe(
      'activity',
    );
    expect(reportingView('live-dispatches', false, true, true)).toBe(
      'activity',
    );
    expect(reportingView('pending-bookings', true, true, false)).toBe(
      'activity',
    );
    expect(reportingView('pending-bookings', true, true, true)).toBe(
      'pending-bookings',
    );
    expect(reportingView('funnel', false, true, false)).toBe('funnel');
  });
  it('leaves history intact and clears a stale booking when entering dispatches', () => {
    const before = new URLSearchParams(
      'period=all&search=Alice&view=pending-bookings&bookingId=1',
    );
    const live = reportingParams(before, 'live-dispatches');
    expect(live.get('scope')).toBe('normal');
    expect(live.get('view')).toBe('live-dispatches');
    expect(live.has('bookingId')).toBe(false);
    expect(before.get('bookingId')).toBe('1');
    expect(reportingParams(live, 'activity').toString()).toBe(
      'period=all&search=Alice&scope=normal',
    );
  });
  it('counts concurrent active outcomes separately from past offers', () => {
    expect(activeOffers([])).toBe(0);
    expect(activeOffers([{ outcome: 'expired' }])).toBe(0);
    expect(
      activeOffers([
        { outcome: 'active' },
        { outcome: 'declined' },
        { outcome: 'active' },
      ]),
    ).toBe(2);
  });
  it('freezes age at the server observation and handles a queue without a start', () => {
    expect(dispatchAge('2026-12-19T11:24:32Z', observedAtUtc)).toBe('5m 28s');
    expect(dispatchAge(null, observedAtUtc)).toBe('—');
  });
  it('retains the last observation when a poll lacks live evidence and recovers on refresh', async () => {
    const client = new QueryClient();
    const queryKey = [
      'adminRidesActivity',
      dispatchQuery(initialDispatchFilters),
    ];
    const poll = (response: AdminRideActivityResponse) =>
      client.fetchQuery({
        queryKey,
        queryFn: () => liveSnapshot(response),
        retry: false,
        staleTime: 0,
      });
    const snapshot = await poll(empty);
    await expect(poll({ ...empty, liveDispatch: null })).rejects.toThrow(
      'Missing live dispatch summary',
    );
    expect(client.getQueryState(queryKey)?.status).toBe('error');
    expect(client.getQueryData(queryKey)).toBe(snapshot);
    const updated = await poll({
      ...empty,
      liveDispatch: {
        ...snapshot.liveDispatch,
        observedAtUtc: '2026-12-19T11:30:30Z',
      },
    });
    expect(updated.liveDispatch.observedAtUtc).not.toBe(observedAtUtc);
    expect(client.getQueryState(queryKey)?.status).toBe('success');
    client.clear();
  });
});
