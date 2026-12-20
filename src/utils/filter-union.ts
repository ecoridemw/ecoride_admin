type Choice<T> = {
  [K in keyof T]: T[K] extends readonly (infer V)[] ? V | undefined : never;
};

// Each request takes one value per dimension. An empty selection is unrestricted.
export function filterCombinations<
  T extends Record<string, readonly unknown[]>,
>(selections: T): Choice<T>[] {
  return Object.entries(selections).reduce<Record<string, unknown>[]>(
    (choices, [key, values]) =>
      choices.flatMap((choice) =>
        (values.length ? [...new Set(values)] : [undefined]).map((value) => ({
          ...choice,
          [key]: value,
        })),
      ),
    [{}],
  ) as Choice<T>[];
}

export async function unionPage<F, R, T>(options: {
  filters: F[];
  page: number;
  pageSize: number;
  fetchPage: (filter: F, page: number, pageSize: number) => Promise<R>;
  items: (response: R) => T[];
  total: (response: R) => number;
  id: (item: T) => string | number;
  compare: (a: T, b: T) => number;
  merge: (
    first: R,
    items: T[],
    total: number,
    responses: R[],
    loaded: T[],
  ) => R;
  matches?: (row: T) => boolean;
  overlapping?: boolean;
  signal?: AbortSignal;
}): Promise<R> {
  const { filters, page, pageSize, fetchPage, items, total, signal } = options;
  signal?.throwIfAborted();
  const exhaustive = options.overlapping || !!options.matches;
  if (!options.matches && filters.length === 1)
    return fetchPage(filters[0], page, pageSize);

  const end = page * pageSize;
  const responses: R[] = [];
  const unique = new Map<string | number, T>();
  let count = 0;
  let cursor = 0;
  // Disjoint, ordered streams need only their first page * pageSize rows.
  // Overlapping filters need every ID to determine the distinct total.
  async function load() {
    while (cursor < filters.length) {
      const index = cursor++;
      let loaded = 0;
      let limit = Infinity;
      for (let current = 1; loaded < limit; current++) {
        signal?.throwIfAborted();
        const response = await fetchPage(filters[index], current, pageSize);
        if (current === 1) {
          responses[index] = response;
          count += total(response);
          limit = exhaustive ? total(response) : Math.min(end, total(response));
        }
        const rows = items(response);
        if (!rows.length) break;
        for (const row of rows) {
          if (!options.matches || options.matches(row))
            unique.set(options.id(row), row);
        }
        loaded += rows.length;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, filters.length) }, load));
  const loaded = [...unique.values()].sort(options.compare);
  const rows = loaded.slice(end - pageSize, end);
  return options.merge(
    responses[0],
    rows,
    exhaustive ? unique.size : count,
    responses,
    loaded,
  );
}

export function compareFilterValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  direction: string,
) {
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  const order =
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b));
  return direction === 'ascending' ? order : -order;
}
