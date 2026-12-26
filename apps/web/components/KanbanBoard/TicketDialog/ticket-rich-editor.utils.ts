export const TICKET_DESCRIPTION_MAX_CHARS = 2000;

export function normalizeTicketMarkdown(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n').trimEnd();
  if (!normalized.trim()) {
    return '';
  }
  return normalized;
}

const BLOCKNOTE_PORTAL_SELECTOR = [
  '.bn-suggestion-menu',
  '.bn-formatting-toolbar',
  '.bn-side-menu',
  '.bn-shadcn',
  '[data-floating-ui-portal]',
  '[data-radix-popper-content-wrapper]',
].join(', ');

export function isBlockNoteFloatingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.closest(BLOCKNOTE_PORTAL_SELECTOR) !== null;
}
