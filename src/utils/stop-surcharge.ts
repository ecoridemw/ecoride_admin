// Stop surcharge percent of a pricing rule: the share of the subtotal added
// for each intermediate stop. Mirrors the API's 0-100 bound.

export const DEFAULT_STOP_SURCHARGE_PERCENT = 10;

// Shown for text that is not a plain number, including a number input the
// browser reports as badInput (such as "1e").
export const STOP_SURCHARGE_NOT_A_NUMBER_MESSAGE =
  'Use a number for the stop surcharge.';

const STOP_SURCHARGE_MIN = 0;
const STOP_SURCHARGE_MAX = 100;

// Plain decimal digits only; Number() would also accept 1e2 and 0x10.
const DECIMAL_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)$/;
// The API stores numeric(5,2): at most two decimal places.
const MAX_DECIMALS_PATTERN = /^[+-]?\d*(\.\d{0,2})?$/;

export interface StopSurchargeValidationOptions {
  // True when the field may be left blank, so the request omits it and the
  // server keeps the stored value (editing a rule an older API returned
  // without a stop surcharge).
  allowEmpty?: boolean;
}

export type StopSurchargeParseResult =
  | { ok: true; value: number | undefined }
  | { ok: false; message: string };

export function parseStopSurchargePercent(
  input: string,
  options: StopSurchargeValidationOptions = {},
): StopSurchargeParseResult {
  const text = input.trim();
  if (text === '') {
    return options.allowEmpty
      ? { ok: true, value: undefined }
      : { ok: false, message: 'Enter a stop surcharge percentage.' };
  }
  if (!DECIMAL_PATTERN.test(text)) {
    return { ok: false, message: STOP_SURCHARGE_NOT_A_NUMBER_MESSAGE };
  }
  const value = Number(text);
  if (
    !Number.isFinite(value) ||
    value < STOP_SURCHARGE_MIN ||
    value > STOP_SURCHARGE_MAX
  ) {
    return { ok: false, message: 'Use a percentage from 0 to 100.' };
  }
  if (!MAX_DECIMALS_PATTERN.test(text)) {
    return { ok: false, message: 'Use at most two decimal places.' };
  }
  return { ok: true, value };
}

export function validateStopSurchargePercent(
  input: string,
  options: StopSurchargeValidationOptions = {},
): string | null {
  const result = parseStopSurchargePercent(input, options);
  return result.ok ? null : result.message;
}

export function formatStopSurchargePercent(
  value: number | null | undefined,
): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value}%`
    : '—';
}

// Form text for a rule's stored value: blank when an older API omitted it.
export function stopSurchargeInputFor(
  value: number | null | undefined,
): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : '';
}
