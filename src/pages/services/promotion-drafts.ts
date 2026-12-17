type DraftLink = { sharedDraft?: { id: string } };

export function promotionDraftFolder<T extends DraftLink>(
  shared: readonly { id: string }[] | undefined,
  recovery: T | null,
) {
  const linkedId = recovery?.sharedDraft?.id;
  const browserDraft =
    linkedId && (!shared || shared.some(({ id }) => id === linkedId))
      ? null
      : recovery;

  return {
    browserDraft,
    count: shared && shared.length + Number(Boolean(browserDraft)),
  };
}
