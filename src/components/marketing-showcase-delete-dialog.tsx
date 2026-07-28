import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isDeleting) onCancel();
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const buttons = Array.from(
        dialogRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
      );
      if (buttons.length === 0) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDeleting, onCancel]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={isDeleting ? undefined : onCancel}
    >
      <div
        ref={dialogRef}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-showcase-title"
        aria-describedby="delete-showcase-description"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <EcorideDeleteIcon sx={{ fontSize: 22 }} />
          </span>
          <div>
            <h2 id="delete-showcase-title" className="text-base font-semibold text-foreground">
              Permanently delete showcase?
            </h2>
            <p id="delete-showcase-description" className="mt-1 text-sm text-muted-foreground">
              This removes the card from Admin and the Rider carousel. This action cannot be undone.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-xs font-semibold text-muted-foreground">Showcase</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {card.badgeText?.trim() || card.heroText}
          </p>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{card.supportingText}</p>
        </div>

        {error ? (
          <p className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" disabled={isDeleting} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-danger" disabled={isDeleting} onClick={onConfirm}>
            {isDeleting ? 'Deleting showcase...' : 'Permanently delete'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
