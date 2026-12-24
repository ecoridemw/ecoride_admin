import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import type { AdminPlaceDetail } from '../types';
import {
  PLACE_CONFIRM_DELAY_MS,
  PLACE_SKIP_MAX_PAGES,
  findPlaceIdAfter,
  isPlaceClickTooSoon,
  isPlaceDraftChanged,
  isPlaceRadiusValid,
  isPlaceSaved,
  lastPlacesPage,
  placeDraft,
  placeHiddenNotice,
  placeNote,
  placeSaveRequest,
  placeSavedNotice,
  placeSavedValues,
  placeTitle,
  readPlaceFailure,
  shareWithoutName,
} from './admin-places';
import { getSearchItems } from './search-registry';

const place: AdminPlaceDetail = {
  id: 'example-1',
  name: null,
  currentText: 'M1',
  kind: null,
  city: 'Lilongwe',
  requests: 148,
  riders: 61,
  possiblyPrivate: false,
  lastRequestAt: '2026-12-22T14:42:00Z',
  state: 'suggested',
  namedBy: null,
  latitude: -13.9816,
  longitude: 33.7832,
  radiusMeters: 60,
  nameSource: null,
  version: 0,
  updatedAt: null,
  suggestions: [],
  position: 1,
  withoutNameCount: 6,
  nextId: 'example-2',
};
const named: AdminPlaceDetail = {
  ...place,
  name: 'Example Market',
  kind: 'shop',
  state: 'published',
  nameSource: 'openstreetmap',
  radiusMeters: 80,
  version: 2,
};
const nearby: AdminPlaceDetail = {
  ...named,
  version: 0,
  namedBy: { id: 'example-9', distanceMeters: 42 },
};

function apiError(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('Request failed', undefined, config, undefined, {
    status,
    statusText: '',
    headers: {},
    config,
    data,
  } as AxiosResponse);
}

describe('place texts', () => {
  it('uses our name, then the current text, then the coordinates', () => {
    expect(placeTitle(named)).toBe('Example Market');
    expect(placeTitle(place)).toBe('M1');
    expect(placeTitle({ ...place, currentText: null })).toBe(
      '-13.981600, 33.783200',
    );
    expect(placeTitle({ name: null, currentText: null })).toBe(
      'No address text',
    );
  });

  it('says what riders see', () => {
    expect(placeNote(place)).toBe('Text riders see now');
    expect(placeNote(named)).toBe('Before: M1');
    expect(placeNote({ ...named, state: 'internal' })).toBe(
      'Riders still see: M1',
    );
    expect(placeNote(nearby)).toBe('Named by a place nearby');
  });

  it('works without a current text', () => {
    const currentText = null;
    expect(placeNote({ ...place, currentText })).toBe('Open it to see the map');
    expect(placeNote({ ...named, currentText })).toBe(
      'Before: no address text',
    );
    expect(placeNote({ ...named, currentText, state: 'internal' })).toBe(
      'Saved for us only',
    );
  });

  it('rounds the share and does not divide by zero', () => {
    expect(
      shareWithoutName({ requestsWithoutName: 474, requestsTotal: 900 }),
    ).toBe(53);
    expect(shareWithoutName({ requestsWithoutName: 0, requestsTotal: 0 })).toBe(
      0,
    );
  });

  it('describes the saved values after a conflict', () => {
    expect(placeSavedValues(named)).toBe(
      '“Example Market” · Shop or market · 80 m · Published',
    );
    expect(placeSavedValues({ ...place, state: 'hidden' })).toBe(
      'no name of its own · Hidden',
    );
  });
});

describe('place form', () => {
  it('starts with the saved values, but not with the name of a nearby place', () => {
    expect(placeDraft(named)).toEqual({
      name: 'Example Market',
      kind: 'shop',
      radius: 80,
      source: 'openstreetmap',
    });
    expect(placeDraft(nearby)).toEqual({
      name: '',
      kind: null,
      radius: 60,
      source: 'own',
    });
  });

  it('knows an untouched form from a changed one', () => {
    expect(isPlaceDraftChanged(placeDraft(named), named)).toBe(false);
    expect(
      isPlaceDraftChanged({ ...placeDraft(named), name: 'Other' }, named),
    ).toBe(true);
    expect(
      isPlaceDraftChanged({ ...placeDraft(named), radius: 70 }, named),
    ).toBe(true);
  });

  it('accepts whole radii from 10 to 300', () => {
    expect([10, 60, 300].every(isPlaceRadiusValid)).toBe(true);
    expect([undefined, 9, 301, 60.5, NaN].some(isPlaceRadiusValid)).toBe(false);
  });

  it('builds the request with the version the admin has seen', () => {
    const draft = { ...placeDraft(named), name: '  New name ' };
    expect(
      placeSaveRequest({ ...draft, source: 'own' }, named.version, 'publish'),
    ).toEqual({
      name: 'New name',
      kind: 'shop',
      radiusMeters: 80,
      nameSource: 'own',
      publish: true,
      confirmPossiblyPrivate: false,
      version: 2,
    });
  });

  it('gives no request while the form is incomplete', () => {
    const draft = placeDraft(named);
    expect(placeSaveRequest({ ...draft, name: '  ' }, 0, 'publish')).toBeNull();
    expect(placeSaveRequest({ ...draft, kind: null }, 0, 'publish')).toBeNull();
    expect(placeSaveRequest({ ...draft, radius: 5 }, 0, 'publish')).toBeNull();
    expect(
      placeSaveRequest({ ...draft, name: 'x'.repeat(201) }, 0, 'publish'),
    ).toBeNull();
  });
});

describe('saving and hiding', () => {
  const request = placeSaveRequest(placeDraft(named), named.version, 'publish');
  const internal = placeSaveRequest(
    placeDraft(named),
    named.version,
    'internal',
  );
  if (!request || !internal) throw new Error('The example form is complete.');

  it('publishes a private place only after the warning, or saves it for us', () => {
    expect(request).toMatchObject({
      publish: true,
      confirmPossiblyPrivate: false,
    });
    expect(
      placeSaveRequest(placeDraft(named), 2, 'publish_private'),
    ).toMatchObject({ publish: true, confirmPossiblyPrivate: true });
    expect(internal).toMatchObject({
      publish: false,
      confirmPossiblyPrivate: false,
    });
  });

  it('recognises our own save after a lost answer', () => {
    const current = { ...named, version: 3 };
    expect(isPlaceSaved(current, request)).toBe(true);
    expect(isPlaceSaved({ ...current, state: 'internal' }, internal)).toBe(
      true,
    );
  });

  it('does not take the values of somebody else for our own', () => {
    for (const other of [
      { name: 'Other' },
      { kind: 'fuel' as const },
      { radiusMeters: 70 },
      { state: 'internal' as const },
      { state: 'hidden' as const },
      { namedBy: { id: 'example-2', distanceMeters: 42 } },
    ])
      expect(isPlaceSaved({ ...named, ...other }, request)).toBe(false);
    expect(isPlaceSaved(named, internal)).toBe(false);
  });

  it('ignores a click that follows too soon', () => {
    expect(isPlaceClickTooSoon(1000, 1000)).toBe(true);
    expect(isPlaceClickTooSoon(1000, 999 + PLACE_CONFIRM_DELAY_MS)).toBe(true);
    expect(isPlaceClickTooSoon(1000, 1000 + PLACE_CONFIRM_DELAY_MS)).toBe(
      false,
    );
  });

  it('names the place in the result', () => {
    expect(placeSavedNotice(request, place).title).toBe(
      '“Example Market” is published',
    );
    expect(placeSavedNotice(internal, place)).toMatchObject({
      title: '“Example Market” is saved for us only',
      description: 'Riders and drivers do not see this name.',
    });
    expect(placeHiddenNotice(named).title).toBe('“Example Market” is hidden');
    expect(placeHiddenNotice(place).title).toBe('“M1” is hidden');
  });

  it('does not promise that a name that was public is gone', () => {
    expect(placeSavedNotice(internal, named).description).toMatch(
      /rides already booked with it keep it/,
    );
  });

  it('speaks of a published name only when this place had one', () => {
    for (const before of [
      { ...named, state: 'internal' as const },
      { ...named, state: 'hidden' as const },
      nearby,
    ])
      expect(placeSavedNotice(internal, before).description).toBe(
        'Riders and drivers do not see this name.',
      );
  });

  describe('the place after one that does not load', () => {
    const pages = (...lists: string[][]) => {
      const read: number[] = [];
      return {
        read,
        readPage: async (page: number) => {
          read.push(page);
          return {
            items: (lists[page - 1] ?? []).map((id) => ({ id })),
            totalPages: lists.length,
          };
        },
      };
    };

    it('is the next one, or the first after the last one', async () => {
      const { readPage } = pages(['a', 'b', 'c']);
      expect(await findPlaceIdAfter('b', readPage)).toBe('c');
      expect(await findPlaceIdAfter('c', readPage)).toBe('a');
      expect(await findPlaceIdAfter('gone', readPage)).toBe('a');
      expect(await findPlaceIdAfter('a', pages(['a']).readPage)).toBeNull();
      expect(await findPlaceIdAfter('a', pages().readPage)).toBeNull();
    });

    it('can be on a later page, and we read no more pages than needed', async () => {
      const list = pages(['a', 'b'], ['c', 'd'], ['e']);
      expect(await findPlaceIdAfter('c', list.readPage)).toBe('d');
      expect(list.read).toEqual([1, 2]);
      expect(await findPlaceIdAfter('b', list.readPage)).toBe('c');
      expect(await findPlaceIdAfter('d', list.readPage)).toBe('e');
      expect(await findPlaceIdAfter('e', list.readPage)).toBe('a');
    });

    it('stops at the limit', async () => {
      const list = pages(...Array.from({ length: 50 }, (_, n) => [`p${n}`]));
      expect(await findPlaceIdAfter('gone', list.readPage)).toBe('p0');
      expect(list.read).toHaveLength(PLACE_SKIP_MAX_PAGES);
    });
  });
});

describe('page search', () => {
  it('finds the page and its table, but not in the corporate portal', () => {
    const entries = (corporate: boolean) =>
      getSearchItems(corporate, { adminRole: 'admin' })
        .filter(({ path }) => path === '/places')
        .map(({ category, targetElementId }) => [category, targetElementId]);
    expect(entries(false)).toEqual([
      ['page', undefined],
      ['table', 'table-places'],
    ]);
    expect(entries(true)).toEqual([]);
  });
});

describe('readPlaceFailure', () => {
  const read = (error: unknown) =>
    readPlaceFailure(error, place.id, 'Could not save.');

  it('returns the new values of a changed place', () => {
    expect(
      read(
        apiError(409, { code: 'place_changed', error: 'x', current: named }),
      ),
    ).toEqual({ kind: 'changed', current: named });
  });

  it('does not trust incomplete values or those of another place', () => {
    for (const current of [undefined, {}, { ...named, id: 'example-3' }])
      expect(
        read(apiError(409, { code: 'place_changed', error: 'x', current })),
      ).toEqual({ kind: 'changed', current: null });
  });

  it('recognises the missing confirmation', () => {
    expect(
      read(apiError(409, { code: 'possibly_private', error: 'x' })),
    ).toEqual({ kind: 'possibly_private' });
  });

  it('puts a field error beside its field', () => {
    expect(
      read(
        apiError(400, {
          code: 'invalid_request',
          field: 'name',
          error: 'Coordinates are not a name.',
        }),
      ),
    ).toEqual({
      kind: 'field',
      field: 'name',
      message: 'Coordinates are not a name.',
    });
  });

  it('shows our sentence, never the text of an exception', () => {
    expect(read(new Error('ECONNRESET'))).toEqual({
      kind: 'other',
      message: 'Could not save.',
    });
    expect(read(apiError(500, '<html>'))).toEqual({
      kind: 'other',
      message: 'Could not save.',
    });
    expect(
      read(
        apiError(409, { code: 'named_by_another', error: 'Open that one.' }),
      ),
    ).toEqual({ kind: 'other', message: 'Open that one.' });
  });
});

describe('lastPlacesPage', () => {
  it('stays on an existing page', () => {
    expect(lastPlacesPage(2, 3)).toBe(2);
    expect(lastPlacesPage(3, 2)).toBe(2);
    expect(lastPlacesPage(1, 0)).toBe(1);
  });
});
