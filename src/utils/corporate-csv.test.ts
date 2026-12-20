import { describe, expect, it } from 'vitest';
import { combineCorporateCsv } from './corporate-csv';

describe('corporate CSV exports', () => {
  const csv = (rows: string) =>
    new Blob(['\uFEFFname,department\r\n', rows], { type: 'text/csv' });

  it('keeps a single header and BOM across disjoint filters, including empty slices', async () => {
    const merged = await combineCorporateCsv([
      csv('A,Finance'), csv(''), csv('"B,\nC",HR\r\n'),
    ]);
    expect(merged.type).toBe('text/csv');
    expect(await merged.arrayBuffer()).toEqual(
      await csv('A,Finance\n"B,\nC",HR\r\n').arrayBuffer(),
    );
  });

  it('retains the header when all filters return empty CSVs', async () => {
    expect(await (await combineCorporateCsv([csv(''), csv('')])).text())
      .toBe('name,department\r\n');
  });

  it('passes through one response unchanged', async () => {
    const only = csv('A,Finance');
    expect(await combineCorporateCsv([only])).toBe(only);
  });
});
