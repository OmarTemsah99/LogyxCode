const CUID_RE = /^c[a-z0-9]{24,}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BETTER_AUTH_ID_RE = /^[A-Za-z0-9]{24,}$/;

export function looksLikeResourceId(value: string): boolean {
  return (
    CUID_RE.test(value) ||
    UUID_RE.test(value) ||
    BETTER_AUTH_ID_RE.test(value)
  );
}

export function buildSearchExcerpt(
  text: string | null | undefined,
  query: string,
  len = 120,
): string {
  if (!text) return '';
  const lower = text.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return text.slice(0, len);
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + query.length + 80);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}
