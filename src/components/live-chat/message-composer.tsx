import { useId, useState, type FormEvent } from 'react';
import { TextAreaControl } from '../form-controls';
import { MESSAGE_BODY_MAX_LENGTH } from '../../live-chat/contract';
import { clientMessageIdFor } from '../../live-chat/thread';
import { createRequestId } from '../../utils/request-id';
import { useLiveChat } from '../../context/live-chat-context';

/**
 * The Live Chat composer: the shared text area and a send button. Enter
 * sends and Shift+Enter adds a line. The text clears only after the Worker
 * accepts the message; on failure it stays for a retry, and the retry reuses
 * the same `clientMessageId` so the message is stored once. `unsent` keeps a
 * failed message per conversation when we open another one or another page.
 */
export function MessageComposer({
  conversationId,
  recipientName,
  isSending,
  onSend,
}: {
  conversationId: string;
  recipientName: string;
  isSending: boolean;
  onSend: (request: { body: string; clientMessageId: string }) => Promise<void>;
}) {
  const inputId = useId();
  const hintId = useId();
  const { unsent } = useLiveChat();
  const [text, setText] = useState(
    () => unsent.get(conversationId)?.body ?? '',
  );
  const body = text.trim();
  const canSend = body.length > 0 && !isSending;

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;
    const clientMessageId = clientMessageIdFor(
      body,
      unsent.get(conversationId) ?? null,
      createRequestId,
    );
    try {
      await onSend({ body, clientMessageId });
      unsent.delete(conversationId);
      // Keep anything typed while the message was sending.
      setText((current) => (current.trim() === body ? '' : current));
    } catch {
      // The caller shows the failure; keep the text and id for a retry.
      unsent.set(conversationId, { body, clientMessageId });
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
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
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void submit();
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
