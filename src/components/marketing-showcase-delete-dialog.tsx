import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { useRef } from 'react';
import type { MarketingShowcaseCard } from '../types';
import { EcorideDeleteIcon } from '@/icons-barrel';

export function MarketingShowcaseDeleteDialog({
  card,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: {
  card: MarketingShowcaseCard;
  isDeleting: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  if (typeof document === 'undefined') return null;

  return (
    <AdminSidePanel
      labelledBy="delete-showcase-title"
      onClose={onCancel}
      size="sm"
      closeDisabled={isDeleting}
    >
      <div
        ref={dialogRef}
        className="flex w-full flex-col border border-border bg-card px-6 pt-6 text-card-foreground space-y-4 min-h-full max-sm:border-0"
        role="alertdialog"

        aria-describedby="delete-showcase-description"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <EcorideDeleteIcon sx={{ fontSize: 22 }} />
          </span>
          <div className="min-w-0">
            <h2
              id="delete-showcase-title"
              className="text-base font-medium text-foreground"
            >
              Permanently delete showcase?
            </h2>
            <p
              id="delete-showcase-description"
              className="mt-1 text-sm text-muted-foreground max-sm:text-xs"
            >
              This removes the card from Admin and the Rider carousel. This
              action cannot be undone.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-muted/40 p-3 max-sm:!rounded-none max-sm:border-x-0 max-sm:bg-transparent max-sm:px-0">
          <p className="text-xs font-medium text-muted-foreground">Showcase</p>
          <p className="mt-1 text-sm font-medium text-foreground max-sm:text-xs">
            {card.badgeText?.trim() || card.heroText}
          </p>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {card.supportingText}
          </p>
        </div>

        {error ? (
          <p
            className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:text-xs"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto !-mx-6 !px-6 max-sm:!-mx-gutter max-sm:!px-gutter`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={isDeleting}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={isDeleting}
            onClick={onConfirm}
          >
            {isDeleting ? 'Deleting showcase...' : 'Permanently delete'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
