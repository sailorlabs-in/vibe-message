/** Joins class names, skipping falsy values. */
export function cn(...parts: Array<string | number | boolean | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
