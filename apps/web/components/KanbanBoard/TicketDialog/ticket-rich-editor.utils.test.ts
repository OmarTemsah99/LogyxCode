/**
 * @jest-environment jsdom
 */
import {
  TICKET_DESCRIPTION_MAX_CHARS,
  isBlockNoteFloatingTarget,
  normalizeTicketMarkdown,
} from './ticket-rich-editor.utils';

describe('ticket-rich-editor.utils', () => {
  it('exports the 2000 char description limit matching CreateTicketInput', () => {
    expect(TICKET_DESCRIPTION_MAX_CHARS).toBe(2000);
  });

  it('normalizes CRLF and trailing blank lines and collapses empty whitespace', () => {
    expect(normalizeTicketMarkdown('  \r\n\n  ')).toBe('');
    expect(normalizeTicketMarkdown('# Title\r\n- [ ] Task\r\n\r\n')).toBe(
      '# Title\n- [ ] Task',
    );
  });

  it('detects BlockNote floating portals and ignores unrelated nodes', () => {
    const suggestion = document.createElement('div');
    suggestion.className = 'bn-suggestion-menu';
    const child = document.createElement('button');
    suggestion.appendChild(child);

    const floating = document.createElement('div');
    floating.setAttribute('data-floating-ui-portal', '');
    const floatingChild = document.createElement('div');
    floating.appendChild(floatingChild);

    const plain = document.createElement('div');

    expect(isBlockNoteFloatingTarget(child)).toBe(true);
    expect(isBlockNoteFloatingTarget(floatingChild)).toBe(true);
    expect(isBlockNoteFloatingTarget(plain)).toBe(false);
    expect(isBlockNoteFloatingTarget(null)).toBe(false);
  });
});
