import axios, { CanceledError } from 'axios';
import { getUserFacingError } from './user-facing-error';

/** The status of a request that we stopped before it left. */
export const NEVER_SENT = 0;

/** True when our server named a reason. */
export const hasReason = (error: unknown) =>
  getUserFacingError(error, '') !== '';

/**
 * A request of a sign-in that has ended. The next person may learn nothing from its answer, so it keeps only the status
 * and whether there was a reason.
 */
export const cancelledRequest = (answer?: number | Error) =>
  Object.assign(
    new CanceledError(),
    axios.isAxiosError(answer)
      ? { status: answer.response?.status, hadReason: hasReason(answer) }
      : { status: typeof answer === 'number' ? answer : undefined },
  );
