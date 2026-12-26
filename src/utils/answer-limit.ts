import axios from 'axios';
import { getUserFacingError, UserFacingError } from './user-facing-error';

export const OUTCOME_UNKNOWN =
  "We don't know whether this worked. Check the driver's account before you try again.";

export const RESULT_UNKNOWN =
  "We don't know whether this worked. Check before you try again.";

/** 502 and 504 come from the server in between, while our own server may still be at work. */
const hasNoAnswer = (error: unknown) =>
  axios.isAxiosError(error) &&
  !axios.isCancel(error) &&
  (!error.response || [502, 504].includes(error.response.status));

/** Our server saves and sends before its last steps, so after an error of its own the work can be done already. */
export const mayHaveWorked = (error: unknown) =>
  hasNoAnswer(error) ||
  // What `withAnswerLimit` makes of an answer that did not come.
  (error instanceof UserFacingError && error.message === OUTCOME_UNKNOWN) ||
  (axios.isAxiosError(error) && (error.response?.status ?? 0) >= 500);

/** The text of an action that did not succeed: a refusal, or that we do not know the result. */
export const getActionError = (error: unknown, fallback: string) =>
  mayHaveWorked(error) ? RESULT_UNKNOWN : getUserFacingError(error, fallback);

/**
 * Waits for the answer to an action, but not without end. We never cancel the request, because our server may be
 * doing the work: after the limit we say that we do not know. `onLateAnswer` runs when the answer comes after that,
 * with the error when our server refused.
 */
export function withAnswerLimit<T>(
  request: Promise<T>,
  onLateAnswer: (refusal?: unknown) => void,
  limitMs = 30_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let isLate = false;
    const timer = setTimeout(() => {
      isLate = true;
      reject(new UserFacingError(OUTCOME_UNKNOWN));
    }, limitMs);
    request
      .then(
        (answer) => (isLate ? onLateAnswer() : resolve(answer)),
        (error) => {
          const isRefusal = !hasNoAnswer(error);
          if (isLate) onLateAnswer(isRefusal ? error : undefined);
          else reject(isRefusal ? error : new UserFacingError(OUTCOME_UNKNOWN));
        },
      )
      .finally(() => clearTimeout(timer));
  });
}
