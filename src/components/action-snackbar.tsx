import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '@mui/material/styles';
import {
  EcorideErrorIcon,
  EcorideInfoIcon,
  EcorideSuccessIcon,
  EcorideWarningIcon,
} from '@/icons-barrel';

export interface ActionSnackbarMessage {
  tone: 'error' | 'info' | 'success' | 'warning';
  title: string;
  description: string;
}

/** Screen-level action feedback; does not move focus or block the open panel. */
export function ActionSnackbar({
  tone,
  title,
  description,
  onDismiss,
  duration = 6000,
}: ActionSnackbarMessage & {
  onDismiss: () => void;
  duration?: number;
}) {
  const theme = useTheme();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    // Append after modal effects so the live region is not hidden with page content.
    const element = document.createElement('div');
    element.dataset.actionSnackbarHost = '';
    document.body.appendChild(element);
    setHost(element);
    return () => element.remove();
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss]);

  if (!host) return null;
  const Icon =
    tone === 'error'
      ? EcorideErrorIcon
      : tone === 'success'
        ? EcorideSuccessIcon
        : tone === 'warning'
          ? EcorideWarningIcon
          : EcorideInfoIcon;
  return createPortal(
    <div
      data-action-snackbar={tone}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      className={`pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-1/2 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start gap-2 rounded-[12px] border px-4 py-3 shadow-lg ${
        tone === 'error'
          ? 'border-red-200 bg-red-100 text-red-600'
          : tone === 'success'
            ? 'border-green-200 bg-green-100 text-green-700'
            : tone === 'warning'
              ? // The dark-theme warning tint is translucent, so it sits on the card colour.
                'border-[color:var(--status-warning-bg)] text-[color:var(--status-warning-fg)] [background:linear-gradient(var(--status-warning-bg),var(--status-warning-bg)),hsl(var(--card))]'
              : 'border-border bg-white text-foreground'
      }`}
      style={{ zIndex: theme.zIndex.snackbar }}
    >
      <Icon
        aria-hidden="true"
        className="mt-0.5 shrink-0"
        sx={{ fontSize: 24, '@media (max-width: 639px)': { fontSize: 16 } }}
      />
      <div className="min-w-0 break-words">
        <p className="text-sm max-sm:text-xs font-medium">{title}</p>
        <p
          className={`mt-1 text-xs ${tone === 'info' ? 'text-muted-foreground' : ''}`}
        >
          {description}
        </p>
      </div>
    </div>,
    host,
  );
}
