import axios from 'axios';

/**
 * An error whose `message` is written for admins: either text from a structured Ecoride API error
 * body or a fixed sentence authored in this app. `getUserFacingError` shows it as is; every other
 * `Error` is treated as an unknown exception and never shown.
 */
export class UserFacingError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'UserFacingError';
    this.status = status;
  }
}

const MAX_SERVER_ERROR_TEXT_LENGTH = 200;

/** Reads the string `error` or `message` of an Ecoride API error body, or null. */
export function readApiErrorText(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  for (const candidate of [record.error, record.message]) {
    if (typeof candidate === 'string' && candidate.trim())
      return candidate.trim();
  }
  return null;
}

/**
 * Text to show an admin when a request or action fails.
 *
 * - A structured Ecoride API error (an axios error whose body has a string `error` or `message`, or a
 *   `UserFacingError` built from one) shows that text, because the API writes it for admins.
 * - A 5xx response shows the API text only when it is short and human-readable: at most
 *   200 characters, one line, no markup, no stack-trace or URL fragments. Otherwise the fallback is used.
 * - Everything else (network failure, timeout, JavaScript exception, HTML or empty body, a 5xx without a
 *   message) shows `fallback`, a fixed sentence written for the action. Never `Error.message`, stack
 *   traces, transport text or URLs.
 */
export function getUserFacingError(error: unknown, fallback: string): string {
  let text: string | null = null;
  let status: number | undefined;
  if (axios.isAxiosError(error)) {
    status = error.response?.status;
    text = readApiErrorText(error.response?.data);
  } else if (error instanceof UserFacingError) {
    status = error.status;
    text = error.message.trim() || null;
  }
  if (!text) return fallback;
  if (status !== undefined && status >= 500 && !isHumanReadableServerText(text))
    return fallback;
  return text;
}

function isHumanReadableServerText(text: string): boolean {
  return (
    text.length <= MAX_SERVER_ERROR_TEXT_LENGTH &&
    !/[\r\n<>]/.test(text) &&
    !/https?:\/\/|\bat\s+\S+\s*\(|\bException\b|\bStackTrace\b/i.test(text)
  );
}
