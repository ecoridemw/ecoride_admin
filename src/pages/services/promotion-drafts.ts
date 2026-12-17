type DraftRevision = { id: string; revision: number };
type DraftLink = { sharedDraft?: DraftRevision };

export function matchesPromotionRevision(
  recovery: DraftLink | null,
  draft: DraftRevision,
) {
  return (
    recovery?.sharedDraft?.id === draft.id &&
    recovery.sharedDraft.revision === draft.revision
  );
}

export function promotionDraftFolder<T extends DraftLink>(
  shared: readonly DraftRevision[] | undefined,
  recovery: T | null,
) {
  const browserDraft =
    recovery?.sharedDraft &&
    (!shared || shared.some((draft) => matchesPromotionRevision(recovery, draft)))
      ? null
      : recovery;

  return {
    browserDraft,
    count: shared && shared.length + Number(Boolean(browserDraft)),
  };
}
