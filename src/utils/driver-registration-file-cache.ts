/**
 * Browser cache for the licence, COF and insurance files of a saved driver registration draft.
 * Shared drafts hold form fields only, so the files stay in the browser that chose them, keyed by
 * draft ID. Files are only read back into the Register Driver form; they never leave the browser
 * except through the registration uploads the form already makes.
 */
const DATABASE_NAME = 'ecoride-admin-driver-registration';
const STORE_NAME = 'draft-files';
const DATABASE_VERSION = 1;

/** Total bytes kept across all drafts. Older drafts are evicted first to make room. */
export const DRIVER_REGISTRATION_FILE_CACHE_LIMIT_BYTES = 60 * 1024 * 1024;

export type DriverRegistrationFileField = 'license' | 'cof' | 'insurance';

export const DRIVER_REGISTRATION_FILE_FIELDS: readonly DriverRegistrationFileField[] =
  ['license', 'cof', 'insurance'];

interface CachedFile {
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

interface CachedDraftFiles {
  draftId: string;
  savedAt: number;
  bytes: number;
  files: Partial<Record<DriverRegistrationFileField, CachedFile>>;
}

export interface StoreDriverRegistrationFilesResult {
  /** Fields whose file could not be kept in this browser and must be chosen again later. */
  skipped: DriverRegistrationFileField[];
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

async function openDatabase(): Promise<IDBDatabase | null> {
  // IndexedDB is missing in some private modes and can be blocked by browser settings.
  // Drafts then save without their files.
  if (typeof indexedDB === 'undefined') return null;
  try {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME))
        request.result.createObjectStore(STORE_NAME, { keyPath: 'draftId' });
    };
    return await requestResult(request);
  } catch {
    return null;
  }
}

function isCachedFile(value: unknown): value is CachedFile {
  if (!value || typeof value !== 'object') return false;
  const file = value as Partial<CachedFile>;
  return (
    typeof file.name === 'string' &&
    typeof file.type === 'string' &&
    typeof file.lastModified === 'number' &&
    file.blob instanceof Blob
  );
}

function isCachedDraftFiles(value: unknown): value is CachedDraftFiles {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<CachedDraftFiles>;
  return (
    typeof record.draftId === 'string' &&
    typeof record.savedAt === 'number' &&
    typeof record.bytes === 'number' &&
    !!record.files &&
    typeof record.files === 'object'
  );
}

async function readAll(database: IDBDatabase): Promise<CachedDraftFiles[]> {
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const rows = await requestResult(
    transaction.objectStore(STORE_NAME).getAll(),
  );
  return (rows as unknown[]).filter(isCachedDraftFiles);
}

/**
 * Replaces the files kept for a draft. Returns the fields that could not be kept: over the size
 * cap, storage unavailable, or the browser's quota exceeded.
 */
export async function storeDriverRegistrationFiles(
  draftId: string,
  files: Partial<Record<DriverRegistrationFileField, File | null>>,
): Promise<StoreDriverRegistrationFilesResult> {
  const chosen = DRIVER_REGISTRATION_FILE_FIELDS.filter(
    (field) => !!files[field],
  );
  const record: CachedDraftFiles = {
    draftId,
    savedAt: Date.now(),
    bytes: 0,
    files: {},
  };
  for (const field of chosen) {
    const file = files[field] as File;
    record.files[field] = {
      name: file.name,
      type: file.type,
      lastModified: file.lastModified,
      blob: file,
    };
    record.bytes += file.size;
  }

  const database = await openDatabase();
  if (!database) return { skipped: chosen };
  try {
    if (record.bytes > DRIVER_REGISTRATION_FILE_CACHE_LIMIT_BYTES) {
      await evictWith(database, [draftId]);
      return { skipped: chosen };
    }
    const others = (await readAll(database))
      .filter((row) => row.draftId !== draftId)
      .sort((a, b) => a.savedAt - b.savedAt);
    let total = others.reduce((sum, row) => sum + row.bytes, 0);
    const evicted: string[] = [];
    for (const row of others) {
      if (total + record.bytes <= DRIVER_REGISTRATION_FILE_CACHE_LIMIT_BYTES)
        break;
      evicted.push(row.draftId);
      total -= row.bytes;
    }
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    for (const id of evicted) store.delete(id);
    if (chosen.length) store.put(record);
    else store.delete(draftId);
    await transactionDone(transaction);
    return { skipped: [] };
  } catch {
    // QuotaExceededError aborts the transaction: keep the draft without its files.
    return { skipped: chosen };
  } finally {
    database.close();
  }
}

/** Files kept for a draft in this browser. Missing or unreadable entries are left out. */
export async function loadDriverRegistrationFiles(
  draftId: string,
): Promise<Partial<Record<DriverRegistrationFileField, File>>> {
  const database = await openDatabase();
  if (!database) return {};
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const row: unknown = await requestResult(
      transaction.objectStore(STORE_NAME).get(draftId),
    );
    if (!isCachedDraftFiles(row)) return {};
    const restored: Partial<Record<DriverRegistrationFileField, File>> = {};
    for (const field of DRIVER_REGISTRATION_FILE_FIELDS) {
      const cached = row.files[field];
      if (isCachedFile(cached))
        restored[field] = new File([cached.blob], cached.name, {
          type: cached.type,
          lastModified: cached.lastModified,
        });
    }
    return restored;
  } catch {
    return {};
  } finally {
    database.close();
  }
}

async function evictWith(
  database: IDBDatabase,
  draftIds: string[],
): Promise<void> {
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  for (const id of draftIds) store.delete(id);
  await transactionDone(transaction);
}

/** Removes a draft's files, after it is registered or deleted. */
export async function evictDriverRegistrationFiles(
  draftId: string,
): Promise<void> {
  const database = await openDatabase();
  if (!database) return;
  try {
    await evictWith(database, [draftId]);
  } catch {
    // Nothing to recover: a later prune or size eviction removes the entry.
  } finally {
    database.close();
  }
}

/** Removes files of drafts that are no longer saved, e.g. registered by another administrator. */
export async function pruneDriverRegistrationFiles(
  savedDraftIds: Iterable<string>,
): Promise<void> {
  const keep = new Set(savedDraftIds);
  const database = await openDatabase();
  if (!database) return;
  try {
    // A list fetched while a save was in flight may not show that draft yet.
    const settledBefore = Date.now() - 10 * 60 * 1000;
    const stale = (await readAll(database))
      .filter((row) => !keep.has(row.draftId) && row.savedAt < settledBefore)
      .map((row) => row.draftId);
    if (stale.length) await evictWith(database, stale);
  } catch {
    // Nothing to recover: the next prune retries.
  } finally {
    database.close();
  }
}
