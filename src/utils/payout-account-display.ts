import { formatPhoneNumber } from './input-formatters';

export function formatRevealedPayoutAccount(
  number: string,
  methodType: string | null | undefined,
): string {
  if (methodType?.trim().toLowerCase() !== 'mobile_money') return number;

  const compact = number.replace(/[\s()-]/g, '');
  // Check the complete Airtel or TNM number before the input formatter can trim it.
  if (!/^(?:0|(?:\+|00)?265)?[89]\d{8}$/.test(compact)) return number;

  return formatPhoneNumber(compact);
}
