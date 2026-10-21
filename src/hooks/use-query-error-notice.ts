import { useEffect, useRef } from 'react';
import type { ActionSnackbarMessage } from '../components/action-snackbar';

/** Announce a failed query once until it recovers or its error message changes. */
export function useQueryErrorNotice(
  error: unknown,
  title: string,
  formatError: (error: unknown) => string,
  notify: (message: ActionSnackbarMessage | null) => void,
) {
  const lastMessage = useRef<string>();
  const description = error
    ? formatError(error)
    : undefined;
  useEffect(() => {
    if (!description) {
      lastMessage.current = undefined;
      return;
    }
    if (lastMessage.current === description) return;
    lastMessage.current = description;
    notify({ tone: 'error', title, description });
  }, [description, title, notify]);
}
