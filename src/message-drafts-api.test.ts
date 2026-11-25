import { afterEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import {
  MESSAGE_DRAFT_CONFLICT_ERROR,
  MESSAGE_DRAFT_TOO_LARGE_ERROR,
  messageDraftTitle,
  removeSentMessageDraft,
  saveMessageDraft,
} from './message-drafts-api';
import {
  emptyRecipientRule,
  serializeMessageDraft,
  type MessageDraftSerializeResult,
  type MessageDraftState,
} from './utils/message-draft';

const state = (title = 'Weekend offer'): MessageDraftState => ({
  audience: 'rider',
  channels: ['push'],
  routes: { driver: '', rider: '' },
  riderAction: { type: 'route', externalUrl: '' },
  widget: {
    blocks: [],
    actionKind: 'dismiss',
    dismissLabel: 'Got it',
    routeLabel: '',
    route: '',
  },
  title,
  body: 'Two rides earn a credit.',
  recipients: emptyRecipientRule(),
});

const serialized = (title?: string) => {
  const result = serializeMessageDraft(state(title));
  if (!result.ok) throw new Error('fixture draft too large');
  return result;
};

const tooLarge: MessageDraftSerializeResult = {
  ok: false,
  reason: 'too_large',
  bytes: 300_000,
  limit: 250_000,
};

const apiError = (status: number, data: unknown = {}) => ({
  response: { status, data },
});

afterEach(() => vi.restoreAllMocks());

describe('messageDraftTitle', () => {
  it('uses the trimmed message title', () => {
    expect(messageDraftTitle('  Weekend offer  ')).toBe('Weekend offer');
  });

  it('keeps at most 120 characters', () => {
    expect(messageDraftTitle('x'.repeat(130))).toHaveLength(120);
  });

  it('names an untitled message', () => {
    expect(messageDraftTitle('   ')).toBe('Untitled message');
  });
});

describe('saveMessageDraft', () => {
  it('stores the serialized payload under kind message', async () => {
    const draft = serialized();
    const row = {
      id: 'draft-1',
      kind: 'message',
      title: 'Weekend offer',
      payload: draft.payload,
      revision: 3,
    };
    const put = vi.spyOn(api, 'put').mockResolvedValueOnce({ data: row });

    const result = await saveMessageDraft({
      id: 'draft-1',
      revision: 2,
      title: ' Weekend offer ',
      serialized: draft,
    });

    expect(result).toEqual({ ok: true, draft: row });
    expect(put).toHaveBeenCalledWith('/admin/creation-drafts/message/draft-1', {
      title: 'Weekend offer',
      payload: draft.payload,
      revision: 2,
    });
  });

  it('never sends a draft over the size limit', async () => {
    const put = vi.spyOn(api, 'put');

    const result = await saveMessageDraft({
      id: 'draft-1',
      revision: 0,
      title: 'Big',
      serialized: tooLarge,
    });

    expect(result).toEqual({
      ok: false,
      reason: 'too_large',
      message: MESSAGE_DRAFT_TOO_LARGE_ERROR,
    });
    expect(put).not.toHaveBeenCalled();
  });

  it('reports a revision conflict with a clear message', async () => {
    vi.spyOn(api, 'put').mockRejectedValueOnce(
      apiError(409, {
        error:
          'Another administrator changed or published this draft. Reload it before saving.',
      }),
    );

    const result = await saveMessageDraft({
      id: 'draft-1',
      revision: 1,
      title: 'Weekend offer',
      serialized: serialized(),
    });

    expect(result).toEqual({
      ok: false,
      reason: 'conflict',
      message: MESSAGE_DRAFT_CONFLICT_ERROR,
    });
  });

  it('reports a request the API refused as too large', async () => {
    vi.spyOn(api, 'put').mockRejectedValueOnce(
      apiError(413, 'Payload Too Large'),
    );

    const result = await saveMessageDraft({
      id: 'draft-1',
      revision: 0,
      title: 'Weekend offer',
      serialized: serialized(),
    });

    expect(result).toMatchObject({ ok: false, reason: 'too_large' });
  });

  it('shows the API text of a validation error', async () => {
    vi.spyOn(api, 'put').mockRejectedValueOnce(
      apiError(400, {
        error:
          'Provide a draft title and form contents within the supported size.',
      }),
    );

    const result = await saveMessageDraft({
      id: 'draft-1',
      revision: 0,
      title: 'Weekend offer',
      serialized: serialized(),
    });

    expect(result).toEqual({
      ok: false,
      reason: 'failed',
      message:
        'Provide a draft title and form contents within the supported size.',
    });
  });

  it('hides a raw server or network error', async () => {
    vi.spyOn(api, 'put').mockRejectedValueOnce(
      new Error('Network Error at http://internal'),
    );

    const result = await saveMessageDraft({
      id: 'draft-1',
      revision: 0,
      title: 'Weekend offer',
      serialized: serialized(),
    });

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
    expect(JSON.stringify(result)).not.toContain('internal');
  });
});

describe('removeSentMessageDraft', () => {
  it('deletes the message draft', async () => {
    const remove = vi.spyOn(api, 'delete').mockResolvedValueOnce({ data: {} });

    await expect(removeSentMessageDraft('draft-1')).resolves.toBe(true);
    expect(remove).toHaveBeenCalledWith(
      '/admin/creation-drafts/message/draft-1',
    );
  });

  it('counts a draft that is already gone as removed', async () => {
    vi.spyOn(api, 'delete').mockRejectedValueOnce(apiError(404));

    await expect(removeSentMessageDraft('draft-1')).resolves.toBe(true);
  });

  it('reports a failed delete without throwing', async () => {
    vi.spyOn(api, 'delete').mockRejectedValueOnce(apiError(500));

    await expect(removeSentMessageDraft('draft-1')).resolves.toBe(false);
  });
});
