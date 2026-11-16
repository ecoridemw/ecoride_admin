import type { ReactNode } from 'react';
import {
  EcorideErrorIcon,
  EcorideInfoIcon,
  EcorideSuccessIcon,
  EcorideWarningIcon,
} from '@/icons-barrel';

export type InlineNoticeTone = 'error' | 'success' | 'warning' | 'info';

export interface InlineNoticeAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

// One semantic text colour per tone, from the same `--status-*-fg` tokens as StatusPill
// (they switch with the dark theme). No tint, border or rounding at any width (layout rule 1).
const TONE_TEXT: Record<InlineNoticeTone, string> = {
  error: 'text-[color:var(--status-danger-fg)]',
  success: 'text-[color:var(--status-success-fg)]',
  warning: 'text-[color:var(--status-warning-fg)]',
  info: 'text-[color:var(--status-info-fg)]',
};

const TONE_ICON = {
  error: EcorideErrorIcon,
  success: EcorideSuccessIcon,
  warning: EcorideWarningIcon,
  info: EcorideInfoIcon,
} as const;

/**
 * Inline notice: plain text in the semantic colour, never a box (AGENTS layout rule 1).
 *
 * Use it for an error, success, warning or info message that sits in the page or panel flow,
 * next to the content it is about. Errors use `role="alert"`, every other tone `role="status"`.
 * Operation results that should disappear by themselves belong in `ActionSnackbar`; field
 * validation stays beside its field.
 *
 * It replaces these local patterns (pass the className for spacing only, such as `mb-3`):
 * - `rounded-* border border-<c>-200 bg-<c>-50 p-3 text-xs text-<c>-700` with the
 *   `max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0` overrides and the
 *   `PHONE_PLAIN_NOTICE` constants: `<InlineNotice tone="error">message</InlineNotice>`
 * - the shared `ERROR_CARD` class
 * - a first line in `font-medium` followed by a body line: use `title`
 * - a leading `EcorideInfoIcon` or similar: use `icon`
 * - a notice with a "Dismiss" text button or an inline link-style button: use `onDismiss` or `action`
 * - `bg-red-50 px-3 py-2 text-sm text-red-700` alert paragraphs: same call as the first item
 */
export function InlineNotice({
  tone,
  title,
  children,
  icon = false,
  action,
  onDismiss,
  dismissLabel = 'Dismiss',
  role,
  centered = false,
  className,
}: {
  tone: InlineNoticeTone;
  /** Optional first line in medium weight; `children` is the body. */
  title?: ReactNode;
  children?: ReactNode;
  /** `true` shows the icon of the tone; pass a node to show another icon. */
  icon?: boolean | ReactNode;
  /** One follow-up action, rendered with the existing `btn-secondary` class. */
  action?: InlineNoticeAction;
  /** Shows a dismiss button (`btn-secondary`) that calls this handler. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Defaults to `alert` for errors and `status` for every other tone. */
  role?: 'alert' | 'status';
  /** Centres the message; used by `DataState`. */
  centered?: boolean;
  className?: string;
}) {
  const ToneIcon = TONE_ICON[tone];
  const resolvedRole = role ?? (tone === 'error' ? 'alert' : 'status');
  const hasControls = Boolean(action || onDismiss);

  return (
    <div
      role={resolvedRole}
      data-inline-notice={tone}
      className={[
        'flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs',
        TONE_TEXT[tone],
        centered && 'text-center',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        className={`flex min-w-0 flex-1 basis-48 items-start gap-2${centered ? ' justify-center' : ''}`}
      >
        {icon === true ? (
          <ToneIcon
            aria-hidden="true"
            className="mt-px shrink-0"
            sx={{ fontSize: 16 }}
          />
        ) : icon ? (
          <span
            aria-hidden="true"
            className="mt-px shrink-0"
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 break-words">
          {title ? <p className="font-medium">{title}</p> : null}
          {children ? (
            <div className={title ? 'mt-1' : undefined}>{children}</div>
          ) : null}
        </div>
      </div>
      {hasControls ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {action ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={action.onClick}
              disabled={action.disabled}
            >
              {action.label}
            </button>
          ) : null}
          {onDismiss ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={onDismiss}
            >
              {dismissLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
