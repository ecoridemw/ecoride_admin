import { describe, expect, it } from 'vitest';
import { pageTransitionKey } from './page-transition-key';

const key = (pathname: string, search = '') =>
  pageTransitionKey({ pathname, search, hash: '' });

describe('page transition key', () => {
  it('keeps the driver page when only its tab changes', () => {
    expect(key('/drivers/1', '?tab=access')).toBe(key('/drivers/1'));
    expect(key('/drivers/1', '?tab=access')).toBe(
      key('/drivers/1', '?tab=money'),
    );
  });

  it('builds a new page for another driver or another parameter', () => {
    expect(key('/drivers/1', '?tab=access')).not.toBe(
      key('/drivers/2', '?tab=access'),
    );
    expect(key('/drivers/1', '?a=1&tab=access')).not.toBe(
      key('/drivers/1', '?tab=access'),
    );
  });

  it('leaves every other page as it is', () => {
    expect(key('/messages/marketing', '?tab=drafts')).toBe(
      '/messages/marketing?tab=drafts',
    );
    expect(key('/pending-approvals', '?tab=vehicles')).toBe(
      '/pending-approvals?tab=vehicles',
    );
    expect(key('/drivers', '?search=a')).toBe('/drivers?search=a');
  });
});
