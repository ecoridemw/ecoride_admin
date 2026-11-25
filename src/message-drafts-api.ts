import {
  creationDraftError,
  deleteCreationDraft,
  saveCreationDraft,
  type CreationDraft,
} from './creation-drafts-api';
import type {
  MessageDraftPayload,
  MessageDraftSerializeResult,
} from './utils/message-draft';

/** Shared creation-draft kind of the Marketing Messages compose form. */
export const MESSAGE_DRAFT_KIND = 'message' as const;

/** React Query key of the shared message drafts; the realtime `messages` domain invalidates it. */
export const MESSAGE_DRAFTS_QUERY_KEY = [
  'adminCreationDrafts',
  MESSAGE_DRAFT_KIND,
] as const;

/** Longest draft title the API stores. */
export const MESSAGE_DRAFT_TITLE_MAX_LENGTH = 120;

export const MESSAGE_DRAFT_TOO_LARGE_ERROR =
  'This draft is too large to save. Use Select all with a search instead of picking or unticking recipients one by one, or pick fewer recipients.';

export const MESSAGE_DRAFT_CONFLICT_ERROR =
  'Another administrator changed, sent or deleted this draft. Your changes are still open: save again to keep them as a new draft.';

/** The message title, trimmed to what the API stores, or a placeholder when it is empty. */
export function messageDraftTitle(title: string): string {
  const trimmed = title.trim().slice(0, MESSAGE_DRAFT_TITLE_MAX_LENGTH).trim();
  return trimmed || 'Untitled message';
}

export type SaveMessageDraftResult =
  | { ok: true; draft: CreationDraft<MessageDraftPayload> }
  | {
      ok: false;
      /**
       * `conflict`: the stored draft changed, was sent or was deleted since it was
       * opened; the caller continues under a new draft id. `too_large`: nothing
       * was sent to the API, or the API refused the size.
       */
      reason: 'too_large' | 'conflict' | 'failed';
      /** Fixed, user-safe text; never a raw exception. */
      message: string;
    };

function responseStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

/**
 * Saves the compose state as a shared `message` draft. A serialized draft that
 * failed (too large) is never sent. Never throws.
 */
export async function saveMessageDraft({
  id,
  revision,
  title,
  serialized,
}: {
  id: string;
  /** 0 creates the draft; otherwise the revision last read or saved. */
  revision: number;
  title: string;
  serialized: MessageDraftSerializeResult;
}): Promise<SaveMessageDraftResult> {
  if (!serialized.ok)
    return {
      ok: false,
      reason: 'too_large',
      message: MESSAGE_DRAFT_TOO_LARGE_ERROR,
    };
  try {
    const draft = await saveCreationDraft<MessageDraftPayload>(
      MESSAGE_DRAFT_KIND,
      id,
      messageDraftTitle(title),
      serialized.payload,
      revision,
    );
    return { ok: true, draft };
  } catch (error: unknown) {
    const status = responseStatus(error);
    if (status === 409)
      return {
        ok: false,
        reason: 'conflict',
        message: MESSAGE_DRAFT_CONFLICT_ERROR,
      };
    if (status === 413)
      return {
        ok: false,
        reason: 'too_large',
        message: MESSAGE_DRAFT_TOO_LARGE_ERROR,
      };
    return { ok: false, reason: 'failed', message: creationDraftError(error) };
  }
}

/**
 * Deletes the draft of a message whose batches have all been queued. A draft
 * that is already gone counts as removed. Returns false when the delete failed;
 * the message stays sent either way. Never throws.
 */
export async function removeSentMessageDraft(id: string): Promise<boolean> {
  try {
    await deleteCreationDraft(MESSAGE_DRAFT_KIND, id);
    return true;
  } catch {
    return false;
  }
}
