/**
 * @jest-environment jsdom
 */
import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  TicketMarkdownDescription,
  isSafeMarkdownHref,
  toggleMarkdownChecklistLine,
} from './TicketMarkdownDescription';
import { TicketHeaderBar } from './TicketHeaderBar';

describe('isSafeMarkdownHref', () => {
  it('allows https, http, and relative paths and blocks unsafe schemes', () => {
    expect(isSafeMarkdownHref('https://logyxcode.dev/docs')).toBe(true);
    expect(isSafeMarkdownHref('http://localhost:3001/workspace')).toBe(true);
    expect(isSafeMarkdownHref('/workspace?view=kanban')).toBe(true);

    expect(isSafeMarkdownHref('javascript:alert(1)')).toBe(false);
    expect(isSafeMarkdownHref('data:text/html,<script>alert(1)</script>')).toBe(
      false,
    );
    expect(isSafeMarkdownHref('//evil.example.com')).toBe(false);
    expect(isSafeMarkdownHref('')).toBe(false);
  });
});

describe('toggleMarkdownChecklistLine', () => {
  it('toggles only the specified checklist line between unchecked and checked', () => {
    const input = [
      '# Plan',
      '- [ ] First task',
      '- [x] Second task',
      '* [ ] Third task',
    ].join('\n');

    const checkedFirst = toggleMarkdownChecklistLine(input, 1);
    expect(checkedFirst).toBe(
      [
        '# Plan',
        '- [x] First task',
        '- [x] Second task',
        '* [ ] Third task',
      ].join('\n'),
    );

    const uncheckedSecond = toggleMarkdownChecklistLine(checkedFirst, 2);
    expect(uncheckedSecond).toBe(
      [
        '# Plan',
        '- [x] First task',
        '- [ ] Second task',
        '* [ ] Third task',
      ].join('\n'),
    );

    // Non-checklist lines remain unchanged
    expect(toggleMarkdownChecklistLine(input, 0)).toBe(input);
    expect(toggleMarkdownChecklistLine(input, 99)).toBe(input);
  });
});

describe('TicketMarkdownDescription', () => {
  it('renders markdown blocks, toggles interactive checklist items, and switches Write/Preview', () => {
    const onChange = jest.fn();
    const md = [
      '## Acceptance Criteria',
      '- [ ] Rotate refresh token',
      '- [x] Update RFC doc',
      '',
      'See [Auth Docs](https://logyxcode.dev/docs) and [bad](javascript:alert(1)).',
      '```ts',
      'const ok = true;',
      '```',
    ].join('\n');

    render(
      <TicketMarkdownDescription
        value={md}
        onChange={onChange}
        defaultMode="preview"
      />,
    );

    const preview = screen.getByTestId('ticket-description-preview');
    expect(within(preview).getByText('Acceptance Criteria')).toBeInTheDocument();
    expect(within(preview).getByText('const ok = true;')).toBeInTheDocument();

    const safeLink = within(preview).getByRole('link', { name: 'Auth Docs' });
    expect(safeLink).toHaveAttribute('href', 'https://logyxcode.dev/docs');
    expect(safeLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(preview).queryByRole('link', { name: 'bad' })).toBeNull();
    expect(within(preview).getByText('bad')).toBeInTheDocument();

    const checkbox = within(preview).getByRole('checkbox', {
      name: 'Rotate refresh token',
    });
    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith(
      expect.stringContaining('- [x] Rotate refresh token'),
    );

    // Switch to Write mode
    fireEvent.click(screen.getByTestId('ticket-description-mode-write'));
    expect(screen.getByTestId('ticket-description-input')).toHaveValue(md);
  });

  it('locks readOnly mode to Preview with disabled checkboxes', () => {
    const onChange = jest.fn();
    render(
      <TicketMarkdownDescription
        value="- [ ] Read only task"
        onChange={onChange}
        readOnly
      />,
    );

    expect(screen.queryByTestId('ticket-description-mode-write')).toBeNull();
    const checkbox = screen.getByRole('checkbox', { name: 'Read only task' });
    expect(checkbox).toBeDisabled();
    fireEvent.click(checkbox);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('TicketHeaderBar', () => {
  it('renders breadcrumb, Copy Link, Watch count, overflow actions without duplication, and Close', () => {
    const onCopyLink = jest.fn();
    const onCopyId = jest.fn();
    const onToggleWatch = jest.fn();
    const onDuplicate = jest.fn();
    const onRequestDelete = jest.fn();
    const onClose = jest.fn();

    render(
      <TooltipProvider>
        <TicketHeaderBar
          projectName="Core Platform"
          statusLabel="In Progress"
          statusColor="#3b82f6"
          isCreateMode={false}
          ticketId="tkt_123"
          watcherCount={3}
          isWatching
          canDelete
          onCopyLink={onCopyLink}
          onCopyId={onCopyId}
          onToggleWatch={onToggleWatch}
          onDuplicate={onDuplicate}
          onRequestDelete={onRequestDelete}
          onClose={onClose}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText('Core Platform')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('ticket-copy-link-button'));
    expect(onCopyLink).toHaveBeenCalledTimes(1);

    const watchBtn = screen.getByTestId('ticket-header-watch-button');
    expect(watchBtn).toHaveAttribute('aria-pressed', 'true');
    expect(watchBtn).toHaveTextContent('3');
    fireEvent.click(watchBtn);
    expect(onToggleWatch).toHaveBeenCalledTimes(1);

    // Open overflow menu via pointerDown/keyDown (Radix DropdownMenu)
    const overflowBtn = screen.getByTestId('ticket-overflow-menu-trigger');
    fireEvent.pointerDown(overflowBtn, { button: 0, ctrlKey: false });
    fireEvent.keyDown(overflowBtn, { key: 'Enter' });

    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Copy ticket ID')).toBeInTheDocument();
    expect(within(menu).getByText('Duplicate ticket')).toBeInTheDocument();
    expect(within(menu).getByText('Delete ticket')).toBeInTheDocument();
    expect(within(menu).queryByText('Copy ticket link')).toBeNull();
    expect(within(menu).queryByText('Watch ticket')).toBeNull();

    fireEvent.click(screen.getByLabelText('Close ticket dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
