import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminPollingTiers } from '../utils/admin-query';
import {
  canDeleteCreationDraft,
  creationDraftDeleteError,
  deleteCreationDraft,
  getCreationDrafts,
  type CreationDraft,
  type CreationDraftKind,
} from '../creation-drafts-api';
import { formatDate } from '../utils/formatters';
import { useAuth } from '../context/auth-context';
import { useAdminDialog } from '../context/admin-dialog-context';
import { ActionSnackbar } from './action-snackbar';
import {
  DataCard,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './index';

export function CreationDrafts<T>({
  kind,
  onOpen,
  onDelete,
  emptyMessage,
}: {
  kind: CreationDraftKind;
  onOpen: (draft: CreationDraft<T>) => void;
  onDelete?: (draft: CreationDraft<T>) => Promise<void> | void;
  emptyMessage?: string;
}) {
  const { user } = useAuth();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [snackbarError, setSnackbarError] = useState<string | null>(null);
  const dismissSnackbar = useCallback(() => setSnackbarError(null), []);

  const canDelete = canDeleteCreationDraft(kind, user);

  const drafts = useQuery({
    queryKey: ['adminCreationDrafts', kind],
    queryFn: ({ signal }) => getCreationDrafts<T>(kind, signal),
    refetchInterval: adminPollingTiers.standard,
    refetchOnMount: true,
  });

  const handleDelete = async (draft: CreationDraft<T>) => {
    const confirmed = await dialog.confirm(
      `Permanently delete draft "${draft.title}"?`,
      {
        title: 'Delete draft',
        confirmLabel: 'Delete draft',
      },
    );
    if (!confirmed) return;

    setDeletingId(draft.id);
    try {
      if (onDelete) {
        await onDelete(draft);
      } else {
        await deleteCreationDraft(kind, draft.id);
        await queryClient.invalidateQueries({
          queryKey: ['adminCreationDrafts', kind],
        });
      }
    } catch (error) {
      setSnackbarError(creationDraftDeleteError(error));
    } finally {
      setDeletingId(null);
    }
  };

  if (drafts.isPending)
    return (
      <p
        role="status"
        className="text-xs text-muted-foreground"
      >
        Loading shared drafts…
      </p>
    );
  if (drafts.isError)
    return (
      <p
        role="alert"
        className="text-xs text-destructive"
      >
        Shared drafts could not be loaded.{' '}
        <button
          className="btn-secondary"
          onClick={() => void drafts.refetch()}
        >
          Retry
        </button>
      </p>
    );
  if (!drafts.data.length)
    return emptyMessage ? (
      <p className="rounded-md border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
        {emptyMessage}
      </p>
    ) : null;
  return (
    <>
      <DataCard>
        <h3 className="px-4 py-3 text-sm font-medium">
          {kind === 'analytics'
            ? 'Shared analytics drafts'
            : kind === 'driver'
              ? 'Saved registration drafts'
              : kind === 'message'
                ? 'Saved message drafts'
                : 'Saved creation drafts'}
        </h3>
        <TableSurface>
          <StandardTable>
            <StandardTableHead>
              <tr>
                <StandardHeadCell>Draft</StandardHeadCell>
                <StandardHeadCell>Last saved</StandardHeadCell>
                <StandardHeadCell className="text-right">
                  Actions
                </StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">
              {drafts.data.map((draft) => (
                <tr key={draft.id}>
                  <td className="px-4 py-2 text-sm font-medium">
                    {draft.title}
                    <p className="text-xs text-muted-foreground">
                      {kind === 'analytics'
                        ? 'Shared with administrators · Reusable report definition'
                        : kind === 'driver'
                          ? 'Shared with administrators · Not registered'
                          : kind === 'message'
                            ? 'Shared with administrators · Not sent'
                            : 'Shared with administrators · Not published'}
                    </p>
                  </td>
                  <td className="px-4 py-2 text-xs font-mono text-muted-foreground">
                    {formatDate(draft.updatedAt)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => onOpen(draft)}
                      >
                        Continue draft
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          className="btn-danger"
                          disabled={deletingId === draft.id}
                          onClick={() => void handleDelete(draft)}
                        >
                          {deletingId === draft.id ? 'Deleting…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      </DataCard>
      {snackbarError && (
        <ActionSnackbar
          tone="error"
          title="Could not delete draft"
          description={snackbarError}
          onDismiss={dismissSnackbar}
        />
      )}
    </>
  );
}
