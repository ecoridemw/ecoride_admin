import { useQuery } from '@tanstack/react-query';
import { adminPollingTiers } from '../utils/admin-query';
import {
  getCreationDrafts,
  type CreationDraft,
  type CreationDraftKind,
} from '../creation-drafts-api';
import { formatDate } from '../utils/formatters';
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
  emptyMessage,
}: {
  kind: CreationDraftKind;
  onOpen: (draft: CreationDraft<T>) => void;
  emptyMessage?: string;
}) {
  const drafts = useQuery({
    queryKey: ['adminCreationDrafts', kind],
    queryFn: ({ signal }) => getCreationDrafts<T>(kind, signal),
    refetchInterval: adminPollingTiers.standard,
    refetchOnMount: true,
  });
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
    <DataCard>
      <h3 className="px-4 py-3 text-sm font-medium">
        {kind === 'analytics'
          ? 'Shared analytics drafts'
          : kind === 'driver'
            ? 'Saved registration drafts'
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
                        : 'Shared with administrators · Not published'}
                  </p>
                </td>
                <td className="px-4 py-2 text-xs font-mono text-muted-foreground">
                  {formatDate(draft.updatedAt)}
                </td>
                <td className="px-4 py-2 text-right">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onOpen(draft)}
                  >
                    Continue draft
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </StandardTable>
      </TableSurface>
    </DataCard>
  );
}
