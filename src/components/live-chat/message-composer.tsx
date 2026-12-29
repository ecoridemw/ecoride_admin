import {
  useCallback,
  useId,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { TextAreaControl } from '../form-controls';
import { MESSAGE_BODY_MAX_LENGTH } from '../../live-chat/contract';
import type { PendingSend } from '../../live-chat/thread';
import { createRequestId } from '../../utils/request-id';
import { useLiveChat } from '../../context/live-chat-context';

/**
 * The Live Chat composer: the shared text area and a send button. Enter
 * sends and Shift+Enter adds a line. The text clears only after the Worker
 * accepts the message; on failure it stays for a retry, and the retry reuses
 * the same `clientMessageId` so the message is stored once. `unsent` holds the
 * text per conversation, so a message under way, a failed one and a draft are
 * still here when we come back from another conversation or another page.
 */
export function MessageComposer({
  conversationId,
  recipientName,
  newestAt,
  onSend,
}: {
  conversationId: string;
  recipientName: string;
  /** When the newest message that we have loaded was stored. */
  newestAt: string;
  onSend: (request: PendingSend) => Promise<void>;
}) {
  const inputId = useId();
  const hintId = useId();
  const { unsent } = useLiveChat();
  const { text, isSending } = useSyncExternalStore(
    unsent.subscribe,
    useCallback(() => unsent.get(conversationId), [conversationId, unsent]),
  );
  const canSend = text.trim().length > 0 && !isSending;

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const request = unsent.start(
      conversationId,
      createRequestId,
      newestAt,
    );
    if (request !== null) void onSend(request);
  };

  return (
    <form
      onSubmit={submit}
      className="border-t border-border px-gutter py-3 sm:px-5"
    >
      <label
        htmlFor={inputId}
        className="sr-only"
      >
        Message {recipientName}
      </label>
      <div className="flex items-end gap-2">
        <TextAreaControl
          id={inputId}
          value={text}
          readOnly={isSending}
          onChange={(event) => unsent.edit(conversationId, event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              submit();
            }
          }}
          rows={2}
          maxLength={MESSAGE_BODY_MAX_LENGTH}
          placeholder={`Message ${recipientName}`}
          aria-describedby={hintId}
          className="input h-auto min-h-[4.25rem] w-full resize-none py-2 text-xs"
        />
        <button
          type="submit"
          className="btn-primary shrink-0"
          disabled={!canSend}
        >
          {isSending ? 'Sending…' : 'Send'}
        </button>
      </div>
      <p
        id={hintId}
        className="admin-text-caption mt-1 max-sm:hidden"
      >
        Enter sends. Shift+Enter starts a new line.
      </p>
    </form>
  );
}
