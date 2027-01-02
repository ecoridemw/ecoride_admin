import axios from 'axios';
import type {
  AdminPlaceDetail,
  AdminPlaceKind,
  AdminPlaceListItem,
  AdminPlaceNameSource,
  AdminPlaceSaveRequest,
  AdminPlaceState,
  AdminPlaceSummary,
} from '../types';
import type { StatusPillTone } from '../components/status-pill';
import { formatCoordinates } from './formatters';
import { getUserFacingError } from './user-facing-error';

export const PLACE_STATES: Record<
  AdminPlaceState,
  { label: string; tone: StatusPillTone }
> = {
  no_name: { label: 'No name', tone: 'warning' },
  suggested: { label: 'Suggested', tone: 'info' },
  internal: { label: 'Internal', tone: 'neutral' },
  published: { label: 'Published', tone: 'success' },
  hidden: { label: 'Hidden', tone: 'neutral' },
};

export const PLACE_KINDS: { value: AdminPlaceKind; label: string }[] = [
  { value: 'shop', label: 'Shop or market' },
  { value: 'fuel', label: 'Fuel station' },
  { value: 'school', label: 'School' },
  { value: 'health', label: 'Health' },
  { value: 'worship', label: 'Place of worship' },
  { value: 'transport', label: 'Bus or taxi stop' },
  { value: 'office', label: 'Office' },
  { value: 'other', label: 'Other' },
];

export const PLACE_SOURCE_LABELS: Record<
  Exclude<AdminPlaceNameSource, 'own'>,
  string
> = {
  openstreetmap: 'OpenStreetMap',
  overture: 'Overture',
};

export const PLACE_NAME_MAX_LENGTH = 200;
export const PLACE_RADIUS = { min: 10, max: 300, start: 60 } as const;
/** A second click this soon is a double click, not a decision to publish. */
export const PLACE_CONFIRM_DELAY_MS = 700;

export function placeKindLabel(kind: AdminPlaceKind | null): string {
  return PLACE_KINDS.find((item) => item.value === kind)?.label ?? 'Other';
}

/** What the list and the opened place call a place: our name, else the text riders see. */
export function placeTitle(
  place: Pick<AdminPlaceListItem, 'name' | 'currentText'> & {
    latitude?: number;
    longitude?: number;
  },
): string {
  if (place.name) return place.name;
  if (place.currentText) return place.currentText;
  return place.latitude === undefined
    ? 'No address text'
    : formatCoordinates(place.latitude, place.longitude);
}

/** The second line under the title in the list. */
export function placeNote(place: AdminPlaceListItem): string {
  if (place.namedBy) return 'Named by a place nearby';
  // The API leaves the text out when it is a rider's own label.
  if (!place.name)
    return place.currentText ? 'Text riders see now' : 'Open it to see the map';
  if (place.state === 'internal')
    return place.currentText
      ? `Riders still see: ${place.currentText}`
      : 'Saved for us only';
  return `Before: ${place.currentText ?? 'no address text'}`;
}

/** Whole per cent of the requests that went to places without a name. */
export function shareWithoutName(
  summary: Pick<AdminPlaceSummary, 'requestsWithoutName' | 'requestsTotal'>,
): number {
  return summary.requestsTotal > 0
    ? Math.round((100 * summary.requestsWithoutName) / summary.requestsTotal)
    : 0;
}

export type PlaceDraft = {
  name: string;
  kind: AdminPlaceKind | null;
  radius: number | undefined;
  source: AdminPlaceNameSource;
};

/** The form for a place. A name that comes from a nearby place is not this place's own. */
export function placeDraft(place: AdminPlaceDetail): PlaceDraft {
  if (place.namedBy)
    return { name: '', kind: null, radius: PLACE_RADIUS.start, source: 'own' };
  return {
    name: place.name ?? '',
    kind: place.kind,
    radius: place.radiusMeters,
    source: place.nameSource ?? 'own',
  };
}

export function isPlaceDraftChanged(
  draft: PlaceDraft,
  place: AdminPlaceDetail,
): boolean {
  const saved = placeDraft(place);
  return (
    draft.name.trim() !== saved.name.trim() ||
    draft.kind !== saved.kind ||
    draft.radius !== saved.radius
  );
}

export function isPlaceRadiusValid(
  radius: number | undefined,
): radius is number {
  return (
    radius !== undefined &&
    Number.isInteger(radius) &&
    radius >= PLACE_RADIUS.min &&
    radius <= PLACE_RADIUS.max
  );
}

/**
 * `publish` shows the name to riders and drivers, `publish_private` does so for a place of only one
 * rider after the warning, and `internal` saves the name for us only.
 */
export type PlaceSaveMode = 'publish' | 'publish_private' | 'internal';

/** The body of a save, or null while the form is incomplete. */
export function placeSaveRequest(
  draft: PlaceDraft,
  version: number,
  mode: PlaceSaveMode,
): AdminPlaceSaveRequest | null {
  const name = draft.name.trim();
  if (
    !name ||
    name.length > PLACE_NAME_MAX_LENGTH ||
    !draft.kind ||
    !isPlaceRadiusValid(draft.radius)
  )
    return null;
  return {
    name,
    kind: draft.kind,
    radiusMeters: draft.radius,
    nameSource: draft.source,
    publish: mode !== 'internal',
    confirmPossiblyPrivate: mode === 'publish_private',
    version,
  };
}

/**
 * True when the place already is what we asked for. After a lost answer the next try gets
 * `place_changed`, although the change is our own.
 */
export function isPlaceSaved(
  place: AdminPlaceDetail,
  request: AdminPlaceSaveRequest,
): boolean {
  return (
    !place.namedBy &&
    place.state === (request.publish ? 'published' : 'internal') &&
    place.name === request.name &&
    place.kind === request.kind &&
    place.radiusMeters === request.radiusMeters
  );
}

/** A click so soon after the panel changed was meant for what stood there before. */
export function isPlaceClickTooSoon(shownAt: number, now: number): boolean {
  return now - shownAt < PLACE_CONFIRM_DELAY_MS;
}

/** `before` is the place as it was. Riders keep a name that was public in the rides booked with it. */
export function placeSavedNotice(
  request: AdminPlaceSaveRequest,
  before: Pick<AdminPlaceDetail, 'state' | 'namedBy'>,
) {
  return request.publish
    ? {
        tone: 'success' as const,
        title: `“${request.name}” is published`,
        description: 'Riders and drivers see the name within a few minutes.',
      }
    : {
        tone: 'success' as const,
        title: `“${request.name}” is saved for us only`,
        description:
          before.state === 'published' && !before.namedBy
            ? 'Lists can show a published name for up to 2 minutes, and rides already booked with it keep it.'
            : 'Riders and drivers do not see this name.',
      };
}

export function placeHiddenNotice(place: AdminPlaceDetail) {
  return {
    tone: 'success' as const,
    title: `“${placeTitle(place)}” is hidden`,
    description: 'We do not ask for its name again.',
  };
}

/** At most this many pages, so "Skip" ends in time when the place is in none of them. */
export const PLACE_SKIP_MAX_PAGES = 10;

/**
 * The place after `id` in a list that comes in pages. The first other place follows after the last
 * one, or when we do not find `id`. Null when there is no other place.
 */
export async function findPlaceIdAfter(
  id: string,
  readPage: (
    page: number,
  ) => Promise<{ items: Pick<AdminPlaceListItem, 'id'>[]; totalPages: number }>,
): Promise<string | null> {
  let first: string | null = null;
  let found = false;
  for (let page = 1; page <= PLACE_SKIP_MAX_PAGES; page++) {
    const { items, totalPages } = await readPage(page);
    for (const place of items) {
      if (place.id === id) found = true;
      else if (found) return place.id;
      else first ??= place.id;
    }
    if (page >= totalPages) break;
  }
  return first;
}

export type PlaceFailure =
  /** Somebody else changed the place. `current` is null when the answer lacks it. */
  | { kind: 'changed'; current: AdminPlaceDetail | null }
  | { kind: 'possibly_private' }
  | { kind: 'field'; field: 'name' | 'radiusMeters'; message: string }
  | { kind: 'other'; message: string };

export function readPlaceFailure(
  error: unknown,
  id: string,
  fallback: string,
): PlaceFailure {
  const message = getUserFacingError(error, fallback);
  const data: unknown = axios.isAxiosError(error)
    ? error.response?.data
    : undefined;
  if (!data || typeof data !== 'object') return { kind: 'other', message };
  const { code, field, current } = data as Record<string, unknown>;
  if (code === 'place_changed')
    return {
      kind: 'changed',
      current: isPlaceDetail(current, id) ? current : null,
    };
  if (code === 'possibly_private') return { kind: 'possibly_private' };
  if (
    code === 'invalid_request' &&
    (field === 'name' || field === 'radiusMeters')
  )
    return { kind: 'field', field, message };
  return { kind: 'other', message };
}

function isPlaceDetail(value: unknown, id: string): value is AdminPlaceDetail {
  if (!value || typeof value !== 'object') return false;
  const place = value as Partial<AdminPlaceDetail>;
  return (
    place.id === id &&
    typeof place.version === 'number' &&
    typeof place.latitude === 'number' &&
    typeof place.longitude === 'number' &&
    typeof place.state === 'string' &&
    place.state in PLACE_STATES &&
    Array.isArray(place.suggestions)
  );
}

/** What is saved now, for the message after somebody else changed the place. */
export function placeSavedValues(place: AdminPlaceDetail): string {
  const state = PLACE_STATES[place.state].label;
  if (!place.name || place.namedBy) return `no name of its own · ${state}`;
  return `“${place.name}” · ${placeKindLabel(place.kind)} · ${place.radiusMeters} m · ${state}`;
}

/** A page that no longer exists, for example after a save, becomes the last page. */
export function lastPlacesPage(page: number, totalPages: number): number {
  return Math.min(page, Math.max(1, totalPages));
}
