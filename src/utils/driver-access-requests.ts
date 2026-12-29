export type DriverAccessAction = 'restrict' | 'lift';

const running = new Map<string, DriverAccessAction>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function subscribeDriverAccess(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The restriction or the lift of this driver that has no answer yet, also after its panel was closed. */
export const runningDriverAccess = (driverId: string) => running.get(driverId);

/** Keeps the driver locked until the request itself ends, however long we wait for its answer. */
export function trackDriverAccess<T>(
  driverId: string,
  action: DriverAccessAction,
  request: Promise<T>,
): Promise<T> {
  running.set(driverId, action);
  changed();
  const end = () => {
    running.delete(driverId);
    changed();
  };
  request.then(end, end);
  return request;
}
