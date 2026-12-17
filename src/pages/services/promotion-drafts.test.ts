import { describe, expect, it } from 'vitest';
import { matchesPromotionRevision, promotionDraftFolder } from './promotion-drafts';

describe('promotion draft folder', () => {
  const shared = [
    { id: 'one', revision: 3 },
    { id: 'two', revision: 1 },
  ];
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

  it('keeps unsynced edits recoverable when a shared revision advances', () => {
    const newer = { id: 'one', revision: 4 };
    const local = { ...linked, formData: { title: 'Unsynced edits' } };
    const folder = promotionDraftFolder([newer], local);
    expect(folder.count).toBe(2);
    expect(folder.browserDraft).toBe(local);
    expect(folder.browserDraft?.sharedDraft.revision).toBe(3);
    expect(promotionDraftFolder([], local).browserDraft).toBe(local);
  });

  it('only lets the matching shared row reuse or remove browser edits', () => {
    expect(matchesPromotionRevision(linked, shared[0])).toBe(true);
    expect(matchesPromotionRevision(linked, { id: 'one', revision: 4 })).toBe(false);
    expect(matchesPromotionRevision(linked, { id: 'two', revision: 3 })).toBe(false);
    expect(matchesPromotionRevision(null, shared[0])).toBe(false);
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
