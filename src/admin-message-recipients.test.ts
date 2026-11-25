import { afterEach, describe, expect, it, vi } from 'vitest';
import api, {
  ADMIN_MESSAGE_RECIPIENT_IDS_PER_REQUEST,
  getAdminMessageRecipients,
} from './api';

afterEach(() => vi.restoreAllMocks());

/**
 * Answers `api.get` with an empty page and returns the query string axios
 * builds from the options the call passed.
 */
function captureQuery() {
  const queries: string[] = [];
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    queries.push(
      new URL(api.getUri({ ...config, url }), 'http://admin.test').search,
    );
    return { data: { items: [], total: 0, page: 1, pageSize: 0 } };
  });
  return queries;
}

describe('getAdminMessageRecipients', () => {
  it('sends ids as repeated keys that ASP.NET binds', async () => {
    const queries = captureQuery();

    await getAdminMessageRecipients({ audience: 'driver', ids: ['a1', 'b2'] });

    expect(queries[0]).toContain('ids=a1&ids=b2');
    expect(queries[0]).not.toContain('ids%5B');
    expect(queries[0]).not.toContain('ids[');
    expect(queries[0]).toContain('audience=driver');
  });

  it('keeps the paged audience query without ids', async () => {
    const queries = captureQuery();

    await getAdminMessageRecipients({
      audience: 'rider',
      search: 'ann',
      includeInactive: true,
      page: 2,
      pageSize: 50,
    });

    const params = new URLSearchParams(queries[0]);
    expect(params.get('audience')).toBe('rider');
    expect(params.get('search')).toBe('ann');
    expect(params.get('includeInactive')).toBe('true');
    expect(params.get('page')).toBe('2');
    expect(params.get('pageSize')).toBe('50');
    expect(params.has('ids')).toBe(false);
  });

  it('uses the API limit of 150 ids per lookup', () => {
    expect(ADMIN_MESSAGE_RECIPIENT_IDS_PER_REQUEST).toBe(150);
  });
});
