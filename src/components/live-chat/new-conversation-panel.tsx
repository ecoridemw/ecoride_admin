import { useId, useMemo, useState } from 'react';
import { AdminSidePanel } from '../admin-side-panel';
import { FORM_LABEL_CLASS } from '../form-controls';
import { SelectorMenu, type SelectorMenuOption } from '../selector-menu';
import { PANEL_BOTTOM_STYLE } from '../shared-classes-2';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { useOpenLiveChatConversation } from '../../hooks/use-live-chat-thread';
import { getUserFacingError, type LiveChatDirectoryEntry } from '../../api';
import type { ConversationDto } from '../../live-chat/contract';
import { findDirectConversation } from '../../live-chat/thread';

/**
 * Side panel to start a Live Chat conversation with any active admin. The
 * current admin is left out. When a direct conversation already exists it is
 * opened as is; otherwise the Worker opens one.
 */
export function NewConversationPanel({
  directory,
  isDirectoryLoading,
  isDirectoryError,
  conversations,
  currentAdminId,
  onClose,
  onOpened,
}: {
  directory: readonly LiveChatDirectoryEntry[];
  isDirectoryLoading: boolean;
  isDirectoryError: boolean;
  conversations: readonly ConversationDto[];
  currentAdminId: string;
  onClose: () => void;
  onOpened: (conversationId: string) => void;
}) {
  const titleId = useId();
  const menu = useDropdownMenu();
  const [adminId, setAdminId] = useState('');
  const [error, setError] = useState('');
  const open = useOpenLiveChatConversation();

  const admins = useMemo(
    () =>
      directory
        .filter((entry) => entry.id !== currentAdminId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [directory, currentAdminId],
  );
  const options = useMemo<SelectorMenuOption[]>(
    () =>
      admins.map((entry) => ({
        value: entry.id,
        label: entry.name,
        description: entry.role === 'super_admin' ? 'Super admin' : 'Admin',
      })),
    [admins],
  );
  const existing = adminId
    ? findDirectConversation(conversations, currentAdminId, adminId)
    : null;

  const close = () => {
    if (!open.isPending) onClose();
  };

  const submit = () => {
    if (!adminId) {
      setError('Choose an admin.');
      return;
    }
    if (existing) {
      onOpened(existing.id);
      return;
    }
    open.mutate(adminId, {
      onSuccess: ({ conversation }) => onOpened(conversation.id),
      onError: (mutationError) =>
        setError(
          getUserFacingError(
            mutationError,
            'The conversation could not be opened. Try again.',
          ),
        ),
    });
  };

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={close}
      closeDisabled={open.isPending}
      size="md"
    >
      <div className="flex min-h-full w-full flex-col gap-4 border border-border bg-card px-4 pt-4 text-card-foreground max-sm:border-0">
        <h3
          id={titleId}
          className="mb-2 text-base font-medium text-foreground"
        >
          New conversation
        </h3>
        <p className="text-xs text-muted-foreground">
          Choose any active admin. If you already have a conversation with them,
          it opens instead of a new one.
        </p>

        <div>
          <span className={`mb-1 ${FORM_LABEL_CLASS}`}>Admin</span>
          <SelectorMenu
            menuRef={menu.menuRef}
            isOpen={menu.isOpen}
            selectedLabel={
              admins.find((entry) => entry.id === adminId)?.name ??
              (isDirectoryLoading ? 'Loading admins…' : 'Choose an admin')
            }
            selectedValue={adminId}
            options={options}
            onToggle={menu.toggleMenu}
            onSelect={(value) => {
              setAdminId(value);
              setError('');
              menu.closeMenu();
            }}
            showDescriptions
            disabled={isDirectoryLoading || open.isPending}
            ariaLabel="Admin to message"
            searchPlaceholder="Search admins"
            menuClassName="max-h-72 !overflow-y-auto"
            wrapperClassName="w-full"
          />
          {isDirectoryError ? (
            <p
              className="mt-1 text-xs text-red-600"
              role="alert"
            >
              Could not load admins. Close the panel and try again.
            </p>
          ) : !isDirectoryLoading && admins.length === 0 ? (
            <p
              className="mt-1 text-xs text-muted-foreground"
              role="status"
            >
              No other active admins.
            </p>
          ) : existing ? (
            <p
              className="admin-text-caption mt-1"
              role="status"
            >
              You already have a conversation with this admin.
            </p>
          ) : null}
          {error ? (
            <p
              className="mt-1 text-xs text-red-600"
              role="alert"
            >
              {error}
            </p>
          ) : null}
        </div>

        <div className={PANEL_BOTTOM_STYLE}>
          <button
            type="button"
            onClick={close}
            disabled={open.isPending}
            className="btn-secondary text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={open.isPending || !adminId}
            className="btn-primary text-xs"
          >
            {open.isPending
              ? 'Opening…'
              : existing
                ? 'Open conversation'
                : 'Start conversation'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
