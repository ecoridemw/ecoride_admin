// Input formatting utilities for form validation

/**
 * Convert string to Title Case
 * Example: "john doe" -> "John Doe"
 */
export function toTitleCase(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .map(
      (word) =>
        word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

/**
 * Force uppercase for license plates and IDs
 */
export function toUpperCase(str: string): string {
  return str.toUpperCase();
}

/**
 * Force lowercase for email addresses
 */
export function toLowerCase(str: string): string {
  return str.toLowerCase();
}

/**
 * Filter phone number to only allow digits and plus symbol
 * Also handles formatting with spaces
 */
export function formatPhoneNumber(str: string): string {
  let raw = str.trim();

  // Strip extensions (common in autofill/contact formats).
  const semicolonIndex = raw.indexOf(';');
  if (semicolonIndex !== -1) {
    raw = raw.substring(0, semicolonIndex).trim();
  }
  const extMatch = raw.match(
    /(?:\bext\b|\bextension\b|#|x(?=\s*\d))/i,
  );
  if (extMatch !== null) {
    raw = raw.substring(0, extMatch.index).trim();
  }

  const hasLeadingPlus = raw.startsWith('+');
  let digits = raw.replace(/[^0-9]/g, '');

  if (digits.length === 0) return '+265';

  // If the user explicitly provided a country code via '+', preserve it.
  if (hasLeadingPlus) return `+${digits}`;

  // Accept international prefix '00' (common paste format) and normalize.
  if (digits.startsWith('00')) {
    digits = digits.substring(2);
  }

  // Guard against accidental duplication (e.g. +265265XXXXXXXXX).
  while (digits.startsWith('265265')) {
    digits = digits.substring(3);
  }

  function trimNational(national: string): string {
    if (national.length <= 9) return national;
    return national.substring(0, 9);
  }

  if (digits.startsWith('265')) {
    const national = trimNational(digits.substring(3));
    return national === '' ? '+265' : `+265${national}`;
  }

  if (digits.startsWith('0') && digits.length >= 10) {
    const national = trimNational(digits.substring(1));
    return national === '' ? '+265' : `+265${national}`;
  }

  const national = trimNational(digits);
  return national === '' ? '+265' : `+265${national}`;
}

/**
 * Validate phone number format (basic validation)
 */
export function isValidPhoneNumber(phone: string): boolean {
  // Should start with + and have at least 10 digits
  const digits = phone.replace(/[^0-9]/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}
