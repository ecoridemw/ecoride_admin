import { describe, expect, it } from 'vitest';
import { promotionDraftFolder } from './promotion-drafts';

describe('promotion draft folder', () => {
  const shared = [{ id: 'one' }, { id: 'two' }];
  const linked = { sharedDraft: { id: 'one', revision: 3 } };

  it('counts an independent browser draft alongside shared drafts', () => {
    const recovery = { sharedDraft: undefined };
    expect(promotionDraftFolder(shared, recovery)).toEqual({
      browserDraft: recovery,
      count: 3,
    });
    expect(promotionDraftFolder([], null).count).toBe(0);
  });

  it('counts a linked recovery only once and retains its revision if orphaned', () => {
    expect(promotionDraftFolder(shared, linked)).toEqual({
      browserDraft: null,
      count: 2,
    });
    expect(promotionDraftFolder([], linked)).toEqual({
      browserDraft: linked,
      count: 1,
    });
  });

  it('withholds uncertain totals and duplicates while shared drafts are unavailable', () => {
    expect(promotionDraftFolder(undefined, linked)).toEqual({
      browserDraft: null,
      count: undefined,
    });
    const recovery = { sharedDraft: undefined };
    expect(promotionDraftFolder(undefined, recovery).browserDraft).toBe(
      recovery,
    );
  });
});
