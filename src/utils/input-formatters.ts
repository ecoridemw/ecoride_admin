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
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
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
  // Allow digits, plus, and spaces
  return str.replace(/[^0-9+ ]/g, '');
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
