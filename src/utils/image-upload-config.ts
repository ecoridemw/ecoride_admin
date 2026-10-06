export const imageUploadSizeKey = 'Uploads:ImageMaxSize';
export const imageUploadSizeUnits = [
  'kB',
  'MB',
  'GB',
] as const;

export function validateImageUploadSize(
  value: string,
  unit: string,
): string | null {
  const multipliers: Record<string, number> = {
    kB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
  };
  const quantity = Number(value.trim());
  const multiplier = multipliers[unit];
  const bytes = quantity * multiplier;
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) &&
    multiplier !== undefined &&
    Number.isFinite(bytes) &&
    quantity > 0 &&
    Math.floor(bytes) >= 1 &&
    bytes <= 2147483647
    ? null
    : 'Enter a positive size in kB, MB or GB, resolving to 1–2,147,483,647 bytes. Use a decimal point for fractional sizes.';
}
