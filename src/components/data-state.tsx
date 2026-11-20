import type { ReactNode } from 'react';
import { InlineNotice } from './inline-notice';

type DataStateBaseProps = {
  /** Spacing or placement only (for example a `colSpan` cell wrapper); the layout is fixed. */
  className?: string;
};

export type DataStateProps = DataStateBaseProps &
  (
    | {
        kind: 'empty';
        /** First line, for example "No drivers found". */
        title: ReactNode;
        /** Optional second line that says what to do next. */
        description?: ReactNode;
        icon?: ReactNode;
        /** Optional follow-up, such as a `btn-secondary` "Reset filters" button. */
        action?: ReactNode;
      }
    | {
        kind: 'loading';
        /** Defaults to "Loading". */
        label?: string;
      }
    | {
        kind: 'error';
        /** Fixed, user-safe wording. Never pass `error.message` or a server response. */
        message?: string;
        /** Shows a "Try again" button (`btn-secondary`) that calls this handler. */
        onRetry?: () => void;
      }
  );

const DEFAULT_ERROR_MESSAGE = 'Something went wrong. Try again.';

/**
 * The one empty, loading and error layout for a list, table body, panel section or page body:
 * `py-8 text-center text-xs text-muted-foreground`, no box, no dashed border.
 *
 * - `kind="loading"`: the spinner already used by most pages (`animate-spin`, `border-b-2
 *   border-primary-600`) with a short label. Replaces `Loading ...` paragraphs and the
 *   `h-12 w-12` / `h-8 w-8` spinner blocks centred in `h-64` wrappers.
 * - `kind="empty"`: title, optional description, icon and action. Replaces `p-8 text-center
 *   text-xs text-muted-foreground`, `py-8` / `py-12` text-sm variants, `p-10` dashed boxes
 *   (`rounded-md border border-dashed ...`) and the `card text-center py-12` empty blocks.
 * - `kind="error"`: an `InlineNotice` with fixed user-safe wording and an optional "Try again" button. Replaces
 *   `Failed to load ...` boxes. Log the real error elsewhere; it is never shown here.
 *
 * Inside a table, wrap it: `<tr><td colSpan={n}><DataState .../></td></tr>`.
 */
export function DataState(props: DataStateProps) {
  const className = [
    'py-8 text-center text-xs text-muted-foreground',
    props.className,
  ]
    .filter(Boolean)
    .join(' ');

  if (props.kind === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={className}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-2 h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600"
        />
        <p>{props.label ?? 'Loading'}</p>
      </div>
    );
  }

  if (props.kind === 'error') {
    return (
      <div className={className}>
        <InlineNotice
          tone="error"
          centered
        >
          {props.message ?? DEFAULT_ERROR_MESSAGE}
        </InlineNotice>
        {props.onRetry ? (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              className="btn-secondary"
              onClick={props.onRetry}
            >
              Try again
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={className}>
      {props.icon ? (
        <div
          aria-hidden="true"
          className="mb-2 flex justify-center"
        >
          {props.icon}
        </div>
      ) : null}
      <p className="font-medium">{props.title}</p>
      {props.description ? <p className="mt-1">{props.description}</p> : null}
      {props.action ? (
        <div className="mt-3 flex justify-center">{props.action}</div>
      ) : null}
    </div>
  );
}
