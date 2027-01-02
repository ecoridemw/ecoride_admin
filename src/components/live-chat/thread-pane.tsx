import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import type { ActionSnackbarMessage } from '../action-snackbar';
import { DataState } from '../data-state';
import { MessageComposer } from './message-composer';
import { useLiveChat } from '../../context/live-chat-context';
import type { ConversationDto } from '../../live-chat/contract';
import {
  canRepeat,
  flattenMessagePages,
  formatMessageTime,
  groupMessages,
  type PendingSend,
} from '../../live-chat/thread';
import { useLateRefusal } from '../../hooks/use-late-refusal';
import { withAnswerLimit } from '../../utils/answer-limit';
import { getUserFacingError } from '../../utils/user-facing-error';
import {
  useLiveChatMessages,
  useMarkLiveChatRead,
  useSendLiveChatMessage,
} from '../../hooks/use-live-chat-thread';

/** Within this distance of the bottom, new messages keep the view pinned. */
const PINNED_THRESHOLD_PX = 80;

const sendErrorNotice = (
  error: unknown,
  isRefused: boolean,
): ActionSnackbarMessage =>
  !isRefused
    ? {
        tone: 'error',
        title: "We don't know whether your message arrived",
        description:
          'We kept your text. You can send it again, it arrives only once.',
      }
    : {
        tone: 'error',
        title: 'Message not sent',
        description: getUserFacingError(
          error,
          'Your message was kept. Try sending it again.',
        ),
      };

type ChangeNotice = (next: ActionSnackbarMessage | null) => void;

/**
 * The notice about a failed try, by the ID of the chat message. Any later try can bring the answer, also after this
 * pane was built again.
 */
const adviceById = new Map<
  string,
  { change: ChangeNotice; dismissLate: () => void }
>();

/**
 * The open conversation: divided message blocks grouped by day, a control to
 * load older messages, and the composer. Own messages sit on the right; there
 * are no bubbles, only dividers and alignment. Mount with `key` set to the
 * conversation id so scroll and read state reset per conversation.
 */
export function ThreadPane({
  conversation,
  title,
  currentAdminId,
  senderName,
  onSendError,
}: {
  conversation: ConversationDto;
  title: string;
  currentAdminId: string | null;
  senderName: (adminId: string) => string;
  /** The function it returns replaces this notice or takes it away, but never a newer one. */
  onSendError: (notice: ActionSnackbarMessage) => ChangeNotice;
}) {
  const messagesQuery = useLiveChatMessages(conversation.id);
  const send = useSendLiveChatMessage(conversation.id);
  const { unsent } = useLiveChat();
  const reportLate = useLateRefusal(title);
  const pages = messagesQuery.data?.pages;
  const messages = useMemo(() => flattenMessagePages(pages ?? []), [pages]);
  const days = useMemo(() => groupMessages(messages), [messages]);
  const oldest = messages[0] ?? null;
  const newest = messages[messages.length - 1] ?? null;

  useMarkLiveChatRead(
    conversation.id,
    conversation.unreadCount,
    newest?.id ?? null,
  );

  const listRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  // Set by "Load older": the distance from the bottom to restore once the
  // older page renders. `started` turns true while the fetch runs, so a fetch
  // that fails or adds nothing clears it instead of leaving it armed.
  const restoreFromBottom = useRef<{
    distance: number;
    started: boolean;
  } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const isFetchingOlder = messagesQuery.isFetchingNextPage;
  const shown = useRef<{ oldestId: string | null; newestId: string | null }>({
    oldestId: null,
    newestId: null,
  });

  // Keep the reader's place: start at the newest message, stay pinned to the
  // bottom as messages arrive, and hold position when older ones load above.
  useLayoutEffect(() => {
    const list = listRef.current;
    const previous = shown.current;
    const oldestId = oldest?.id ?? null;
    const newestId = newest?.id ?? null;
    shown.current = { oldestId, newestId };
    if (!list) return;
    const restore = restoreFromBottom.current;
    if (restore !== null) {
      if (oldestId !== previous.oldestId) {
        list.scrollTop = list.scrollHeight - restore.distance;
        restoreFromBottom.current = null;
        return;
      }
      if (isFetchingOlder) restore.started = true;
      else if (restore.started) restoreFromBottom.current = null;
    }
    // Announce only messages that arrive while the thread is open, not the
    // first load or older pages.
    if (
      previous.newestId !== null &&
      newestId !== previous.newestId &&
      newest !== null &&
      newest.senderId !== currentAdminId
    ) {
      setAnnouncement(`${senderName(newest.senderId)}: ${newest.body}`);
    }
    if (
      newestId !== previous.newestId &&
      (previous.newestId === null ||
        pinned.current ||
        newest?.senderId === currentAdminId)
    ) {
      list.scrollTop = list.scrollHeight;
      pinned.current = true;
    }
  }, [oldest?.id, newest, currentAdminId, isFetchingOlder, senderName]);

  const loadOlder = () => {
    const list = listRef.current;
    if (list) {
      restoreFromBottom.current = {
        distance: list.scrollHeight - list.scrollTop,
        started: false,
      };
    }
    void messagesQuery.fetchNextPage();
  };

  // The answer goes to `unsent`, because this pane can be gone by then.
  const sendMessage = async (request: PendingSend) => {
    const { clientMessageId } = request;
    const shownBefore = new Set(messages.map(({ id }) => id));
    /** We have already said that this try failed or that we don't know. */
    let hasEnded = false;
    const report = (error: unknown, isLate = false) => {
      // A refusal says nothing about an earlier try that got no answer.
      const notice = sendErrorNotice(
        error,
        unsent.isRefused(conversation.id, clientMessageId),
      );
      const earlier = adviceById.get(clientMessageId);
      // After the limit, a newer message can have a notice of its own.
      const change = (isLate && earlier?.change) || onSendError(notice);
      earlier?.change(isLate ? notice : null);
      earlier?.dismissLate();
      const dismissLate = reportLate(
        'Message to',
        `${notice.title}. ${notice.description}`,
      );
      adviceById.set(clientMessageId, { change, dismissLate });
    };
    const answer = send.mutateAsync(request).then(({ message }) => {
      if (!unsent.accepted(conversation.id, clientMessageId)) return;
      const advice = adviceById.get(clientMessageId);
      adviceById.delete(clientMessageId);
      advice?.dismissLate();
      // A newer message can have a notice of its own by now.
      const show = advice?.change ?? onSendError;
      // The Worker stored the earlier try and did not store a second message.
      if (shownBefore.has(message.id))
        show({
          tone: 'info',
          title: 'Your message had already arrived',
          description:
            'It is in the conversation only once. To say it again, write it again.',
        });
      else if (advice && hasEnded) {
        show({
          tone: 'success',
          title: `Your message to ${title} has arrived after all`,
          description: 'Do not send it again.',
        });
        reportLate(
          'Message to',
          'It has arrived after all. Do not send it again.',
        );
      } else advice?.change(null);
    });
    try {
      // After the limit we can send again. A late answer still counts, and a refusal replaces "We don't know".
      await withAnswerLimit(answer, (refusal) => {
        if (!refusal || canRepeat(refusal)) return;
        unsent.refused(conversation.id, clientMessageId);
        if (unsent.isRefused(conversation.id, clientMessageId))
          report(refusal, true);
      });
    } catch (error) {
      hasEnded = true;
      if (!canRepeat(error)) unsent.refused(conversation.id, clientMessageId);
      if (unsent.failed(conversation.id, clientMessageId)) report(error);
    }
  };

  return (
    <>
      <p
        role="status"
        className="sr-only"
      >
        {announcement}
      </p>
      <div
        ref={listRef}
        id="live-chat-messages"
        role="region"
        aria-label={`Messages with ${title}`}
        onScroll={(event) => {
          const list = event.currentTarget;
          pinned.current =
            list.scrollHeight - list.scrollTop - list.clientHeight <=
            PINNED_THRESHOLD_PX;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
      >
        {messagesQuery.isLoading ? (
          <DataState
            kind="loading"
            label="Loading messages"
          />
        ) : messagesQuery.isError && messages.length === 0 ? (
          <DataState
            kind="error"
            message="Messages could not be loaded."
            onRetry={() => void messagesQuery.refetch()}
          />
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center px-gutter py-12">
            <DataState
              kind="empty"
              icon={
                <ForumOutlinedIcon
                  sx={{ fontSize: 64 }}
                  className="text-muted-foreground opacity-60"
                />
              }
              title="No messages yet"
              description={`Send the first message to ${title}.`}
            />
          </div>
        ) : (
          <>
            {messagesQuery.hasNextPage ? (
              <div className="flex justify-center border-b border-border px-gutter py-3 sm:px-5">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  disabled={messagesQuery.isFetchingNextPage}
                  onClick={loadOlder}
                >
                  {messagesQuery.isFetchingNextPage
                    ? 'Loading…'
                    : 'Load older messages'}
                </button>
              </div>
            ) : null}
            {messagesQuery.isFetchNextPageError ? (
              <p
                role="alert"
                className="border-b border-border px-gutter py-2 text-center text-xs text-red-600 sm:px-5"
              >
                Older messages could not be loaded. Try again.
              </p>
            ) : null}
            {days.map((day) => (
              <section
                key={day.key}
                aria-label={day.label}
              >
                <h3 className="admin-text-caption sticky top-0 z-[1] border-b border-border bg-background px-gutter py-1.5 text-center sm:px-5">
                  {day.label}
                </h3>
                <ul className="divide-y divide-border border-b border-border">
                  {day.blocks.map((block) => {
                    const own = block.senderId === currentAdminId;
                    return (
                      <li
                        key={block.key}
                        data-own={own ? 'true' : undefined}
                        className={`flex px-gutter py-3 sm:px-5 ${
                          own ? 'justify-end' : ''
                        }`}
                      >
                        <div className="min-w-0 max-w-[min(40rem,85%)]">
                          <p
                            className={`flex items-baseline gap-2 text-xs ${
                              own ? 'justify-end' : ''
                            }`}
                          >
                            <span className="truncate font-semibold text-foreground">
                              {own ? 'You' : senderName(block.senderId)}
                            </span>
                            <time
                              dateTime={block.createdAt}
                              className="shrink-0 text-muted-foreground"
                            >
                              {formatMessageTime(block.createdAt)}
                            </time>
                          </p>
                          {block.messages.map((message) => (
                            <p
                              key={message.id}
                              className="mt-1 whitespace-pre-wrap break-words text-xs text-foreground"
                            >
                              {message.body}
                            </p>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>

      <MessageComposer
        conversationId={conversation.id}
        recipientName={title}
        onSend={sendMessage}
      />
    </>
  );
}
