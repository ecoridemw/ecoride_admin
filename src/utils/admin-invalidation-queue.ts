/** Coalesces event bursts without replacing server-owned query results. */
export function createAdminInvalidationQueue(
  invalidate: (key: readonly unknown[]) => void,
  delay = 300,
) {
  const pending = new Map<string, readonly unknown[]>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const flush = () => {
    timer = undefined;
    const keys = [...pending.values()];
    pending.clear();
    if (!disposed) keys.forEach(invalidate);
  };
  return {
    enqueue: (...keys: Array<readonly unknown[]>) => {
      if (disposed) return;
      keys.forEach((key) =>
        pending.set(JSON.stringify(key), key),
      );
      if (timer === undefined)
        timer = setTimeout(flush, delay);
    },
    dispose: () => {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      pending.clear();
    },
  };
}
