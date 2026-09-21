/** Human-readable label only; never use this in place of a persisted configuration key. */
export function formatConfigName(name: string): string {
  const leaf = name.slice(name.lastIndexOf(':') + 1).trim();
  return leaf
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}
