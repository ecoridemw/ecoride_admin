import { describe, expect, it } from 'vitest';
import { filterCombinations, unionPage } from './filter-union';

describe('list filter unions', () => {
  it('combines distinct alternatives across dimensions and leaves empty selections unrestricted', () => {
    expect(
      filterCombinations({
        city: ['A', 'B', 'B'],
        status: ['x', 'y'],
        type: [],
      }),
    ).toEqual([
      { city: 'A', status: 'x', type: undefined },
      { city: 'A', status: 'y', type: undefined },
      { city: 'B', status: 'x', type: undefined },
      { city: 'B', status: 'y', type: undefined },
    ]);
  });
  const options = {
    filters: [
      [1, 3, 5, 7, 9],
      [2, 4, 6, 8, 10],
    ],
    page: 2,
    pageSize: 2,
    fetchPage: async (rows: number[], page: number, pageSize: number) => ({
      items: rows.slice((page - 1) * pageSize, page * pageSize),
      total: rows.length,
    }),
    items: (result: { items: number[] }) => result.items,
    total: (result: { total: number }) => result.total,
    id: (n: number) => n,
    compare: (a: number, b: number) => a - b,
    merge: (_first: unknown, items: number[], total: number) => ({
      items,
      total,
    }),
  };
  it('sorts before pagination and counts matches beyond the current page', async () => {
    expect(await unionPage(options)).toEqual({ items: [3, 4], total: 10 });
  });
  it('counts overlapping IDs only once, including later pages', async () => {
    expect(
      await unionPage({
        ...options,
        overlapping: true,
        filters: [
          [1, 2, 3, 4, 5],
          [1, 2, 4, 6],
        ],
      }),
    ).toEqual({ items: [3, 4], total: 6 });
  });
  it('filters locally before paging a single request stream', async () => {
    expect(
      await unionPage({
        ...options,
        filters: [[1, 2, 3, 4, 5, 6, 7]],
        matches: (n) => n % 2 === 1,
      }),
    ).toEqual({ items: [5, 7], total: 4 });
  });
});
