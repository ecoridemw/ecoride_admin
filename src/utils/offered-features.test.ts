import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { AdminShellSummary } from '../types';
import { offersFeature } from './offered-features';

type Summary = Pick<AdminShellSummary, 'features'>;
const KEY = ['summary'];

describe('offersFeature', () => {
  it('is missing when the API does not send the list', () => {
    expect(offersFeature({}, 'server_load')).toBe(false);
    expect(offersFeature({ features: [] }, 'sms_providers')).toBe(false);
  });

  it('is offered only when the list names it', () => {
    const summary = { features: ['sms_providers'] };
    expect(offersFeature(summary, 'sms_providers')).toBe(true);
    expect(offersFeature(summary, 'server_load')).toBe(false);
  });

  it('does not trust an answer of another shape', () => {
    for (const features of ['server_load', { server_load: true }, null])
      expect(
        offersFeature({ features } as unknown as Summary, 'server_load'),
      ).toBe(false);
  });

  it('keeps the last answer when the connection is lost', async () => {
    const client = new QueryClient();
    client.setQueryData<Summary>(KEY, { features: ['server_load'] });
    await expect(
      client.fetchQuery({
        queryKey: KEY,
        queryFn: () => Promise.reject(new Error('Network Error')),
        retry: false,
        staleTime: 0,
      }),
    ).rejects.toThrow();
    expect(
      offersFeature(client.getQueryData<Summary>(KEY), 'server_load'),
    ).toBe(true);
  });

  it('knows nothing when no answer ever arrived', () => {
    expect(offersFeature(undefined, 'server_load')).toBe(false);
  });
});
