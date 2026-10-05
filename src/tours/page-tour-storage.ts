import { storagePrefix } from '../config/portal-scope';

export type PageTourOutcome =
  'started' | 'completed' | 'skipped';

export interface PageTourStorageRecord {
  shown: true;
  revision: number;
  firstShownAt: string;
  lastShownAt: string;
  lastOutcome: PageTourOutcome;
  appVersion: '1.0.0.0';
}

const APP_VERSION = '1.0.0.0' as const;
const memoryFallback = new Map<string, string>();

function encodeKeyPart(value: string): string {
  return encodeURIComponent(value.trim());
}

export function buildPageTourStorageKey(
  userId: string,
  pageId: string,
): string {
  return `${storagePrefix}:tour:${encodeKeyPart(userId)}:${encodeKeyPart(pageId)}`;
}

function isPageTourStorageRecord(
  value: unknown,
): value is PageTourStorageRecord {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PageTourStorageRecord>;
  return (
    candidate.shown === true &&
    typeof candidate.revision === 'number' &&
    Number.isInteger(candidate.revision) &&
    candidate.revision > 0 &&
    typeof candidate.firstShownAt === 'string' &&
    typeof candidate.lastShownAt === 'string' &&
    (candidate.lastOutcome === 'started' ||
      candidate.lastOutcome === 'completed' ||
      candidate.lastOutcome === 'skipped')
  );
}

function readRaw(key: string): string | null {
  try {
    return (
      window.localStorage.getItem(key) ??
      memoryFallback.get(key) ??
      null
    );
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function writeRaw(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The in-memory fallback prevents repeated guides for this tab when
    // localStorage is unavailable or full. Tours must never block the portal.
  }
}

export function readPageTourRecord(
  userId: string,
  pageId: string,
): PageTourStorageRecord | null {
  const raw = readRaw(
    buildPageTourStorageKey(userId, pageId),
  );
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    return isPageTourStorageRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function hasShownPageTour(
  userId: string,
  pageId: string,
  revision: number,
): boolean {
  const record = readPageTourRecord(userId, pageId);
  return Boolean(
    record?.shown && record.revision >= revision,
  );
}

export function markPageTourShown(
  userId: string,
  pageId: string,
  revision: number,
  outcome: PageTourOutcome,
): void {
  const now = new Date().toISOString();
  const existing = readPageTourRecord(userId, pageId);
  const next: PageTourStorageRecord = {
    shown: true,
    revision,
    firstShownAt: existing?.firstShownAt ?? now,
    lastShownAt: now,
    lastOutcome: outcome,
    appVersion: APP_VERSION,
  };
  writeRaw(
    buildPageTourStorageKey(userId, pageId),
    JSON.stringify(next),
  );
}
