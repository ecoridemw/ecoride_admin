import { storagePrefix } from '../config/portal-scope';

type SettingsConfirmation = {
  revision: number;
  attemptId?: string;
  legacy?: true;
};

export type SettingsReservation = SettingsConfirmation & { attemptId: string };

const storeName = 'coordination';
const settingsKey = 'settings-confirmation';
const settingsChangedKey = `${storagePrefix}_settings_confirmation_changed`;
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(`${storagePrefix}_coordination`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onblocked = () =>
      reject(new Error('Admin browser storage is blocked.'));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

// A readwrite transaction runs this synchronous callback exclusively across tabs.
async function coordinate<T>(
  key: string,
  mode: 'readonly' | 'readwrite',
  apply: (value: unknown, write: (value: unknown) => void) => T,
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode, {
      durability: 'strict',
    });
    const store = transaction.objectStore(storeName);
    const request = store.get(key);
    let result: T;
    request.onsuccess = () => {
      try {
        result = apply(request.result, (value) => store.put(value, key));
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function coordinateAdminCredentials<T>(apply: () => T) {
  return coordinate('credentials', 'readwrite', apply);
}

export function readSettingsConfirmation() {
  return coordinate(
    settingsKey,
    'readonly',
    (value) => (value as SettingsConfirmation | undefined) ?? { revision: 0 },
  );
}

function updateSettingsConfirmation<T extends SettingsConfirmation>(
  update: (current: SettingsConfirmation) => T | undefined,
) {
  return coordinate(settingsKey, 'readwrite', (value, write) => {
    const current = (value as SettingsConfirmation | undefined) ?? {
      revision: 0,
    };
    const next = update(current);
    if (next) write(next);
    return next;
  }).then((next) => {
    if (next) {
      try {
        localStorage.setItem(settingsChangedKey, JSON.stringify(next));
      } catch {
        // Notifications are advisory. The transactional record remains authoritative.
      }
      window.dispatchEvent(new Event(settingsChangedKey));
    }
    return next;
  });
}

export function claimSettingsConfirmation(
  revision: number,
  attemptId: string,
  legacy = false,
  isCurrent = () => true,
) {
  return updateSettingsConfirmation((current) =>
    current.revision === revision && !current.attemptId && isCurrent()
      ? { revision, attemptId, ...(legacy ? { legacy: true as const } : {}) }
      : undefined,
  );
}

function matchesReservation(current: SettingsConfirmation, reservation: SettingsReservation) {
  return current.revision === reservation.revision &&
    current.attemptId === reservation.attemptId &&
    current.legacy === reservation.legacy;
}

export async function hasSettingsReservation(reservation: SettingsReservation) {
  return matchesReservation(await readSettingsConfirmation(), reservation);
}

export function finishSettingsConfirmation(
  reservation: SettingsReservation,
  rowsMayHaveChanged: boolean,
  isCurrent = () => true,
) {
  return updateSettingsConfirmation((current) =>
    matchesReservation(current, reservation) && isCurrent()
      ? { revision: current.revision + Number(rowsMayHaveChanged) }
      : undefined,
  );
}

// The durable reservation survives tab closure. The lock only tracks live browser work.
export async function withLegacySettingsLock<T>(
  { revision, attemptId }: SettingsReservation,
  work: () => Promise<T>,
) {
  if (typeof navigator.locks?.request !== 'function') return { status: 'unavailable' as const };
  return navigator.locks.request(
    `${storagePrefix}_legacy_settings_confirmation:${revision}:${attemptId}`,
    { ifAvailable: true },
    async (lock) => lock
      ? { status: 'acquired' as const, value: await work() }
      : { status: 'busy' as const },
  );
}

export function subscribeSettingsConfirmation(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === settingsChangedKey || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', listener);
  window.addEventListener(settingsChangedKey, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', listener);
    window.removeEventListener(settingsChangedKey, listener);
  };
}
