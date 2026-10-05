// Password strength calculation utility
// Based on the Flutter implementation in ecoride_driver

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3;
  label: string;
}

/**
 * Calculate password strength score (0-3)
 * Based on length, character variety, and complexity
 */
export function calculatePasswordStrength(
  password: string,
): number {
  const p = password.trim();
  if (!p) return 0;

  let score = 0;

  // Length criteria
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;

  // Character variety criteria
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
  if (/\d/.test(p)) score++;
  if (/[^a-zA-Z0-9]/.test(p)) score++;

  // Map to 1-3 range
  if (score <= 1) return 1;
  if (score <= 3) return 2;
  return 3;
}

/**
 * Get password strength UI properties
 */
export function getPasswordStrengthUI(
  password: string,
): PasswordStrengthResult {
  const score = calculatePasswordStrength(password);

  switch (score) {
    case 3:
      return {
        score: 3,
        label: 'Strong',
      };
    case 2:
      return {
        score: 2,
        label: 'Medium',
      };
    case 1:
      return {
        score: 1,
        label: 'Weak',
      };
    default:
      return {
        score: 0,
        label: '—',
      };
  }
}
