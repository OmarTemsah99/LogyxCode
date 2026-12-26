/**
 * @jest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useTicketShortcuts } from './useTicketShortcuts';

function ShortcutHarness({
  enabled,
  readOnly,
  handlers,
}: {
  enabled: boolean;
  readOnly?: boolean;
  handlers: {
    onOpenStatus: jest.Mock;
    onOpenPriority: jest.Mock;
    onOpenAssignee: jest.Mock;
    onOpenDueDate: jest.Mock;
    onToggleWatch: jest.Mock;
  };
}) {
  useTicketShortcuts({
    enabled,
    readOnly,
    ...handlers,
  });

  return (
    <div>
      <input data-testid="plain-input" />
      <textarea data-testid="plain-textarea" />
      <div data-testid="editable" contentEditable suppressContentEditableWarning />
      <div role="menu">
        <button type="button" data-testid="menu-item">
          Item
        </button>
      </div>
    </div>
  );
}

describe('useTicketShortcuts', () => {
  it('fires s, p, a, d, w when enabled outside form fields', () => {
    const handlers = {
      onOpenStatus: jest.fn(),
      onOpenPriority: jest.fn(),
      onOpenAssignee: jest.fn(),
      onOpenDueDate: jest.fn(),
      onToggleWatch: jest.fn(),
    };

    render(<ShortcutHarness enabled handlers={handlers} />);

    fireEvent.keyDown(document.body, { key: 's' });
    fireEvent.keyDown(document.body, { key: 'P' });
    fireEvent.keyDown(document.body, { key: 'a' });
    fireEvent.keyDown(document.body, { key: 'd' });
    fireEvent.keyDown(document.body, { key: 'w' });

    expect(handlers.onOpenStatus).toHaveBeenCalledTimes(1);
    expect(handlers.onOpenPriority).toHaveBeenCalledTimes(1);
    expect(handlers.onOpenAssignee).toHaveBeenCalledTimes(1);
    expect(handlers.onOpenDueDate).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleWatch).toHaveBeenCalledTimes(1);
  });

  it('ignores shortcuts inside inputs, textareas, contenteditable, menus, or with modifiers', () => {
    const handlers = {
      onOpenStatus: jest.fn(),
      onOpenPriority: jest.fn(),
      onOpenAssignee: jest.fn(),
      onOpenDueDate: jest.fn(),
      onToggleWatch: jest.fn(),
    };

    render(<ShortcutHarness enabled handlers={handlers} />);

    fireEvent.keyDown(screen.getByTestId('plain-input'), { key: 's' });
    fireEvent.keyDown(screen.getByTestId('plain-textarea'), { key: 'p' });
    fireEvent.keyDown(screen.getByTestId('editable'), { key: 'a' });
    fireEvent.keyDown(screen.getByTestId('menu-item'), { key: 'd' });
    fireEvent.keyDown(document.body, { key: 's', metaKey: true });
    fireEvent.keyDown(document.body, { key: 'w', ctrlKey: true });

    expect(handlers.onOpenStatus).not.toHaveBeenCalled();
    expect(handlers.onOpenPriority).not.toHaveBeenCalled();
    expect(handlers.onOpenAssignee).not.toHaveBeenCalled();
    expect(handlers.onOpenDueDate).not.toHaveBeenCalled();
    expect(handlers.onToggleWatch).not.toHaveBeenCalled();
  });

  it('allows only w when readOnly is true and disables all when enabled is false', () => {
    const handlers = {
      onOpenStatus: jest.fn(),
      onOpenPriority: jest.fn(),
      onOpenAssignee: jest.fn(),
      onOpenDueDate: jest.fn(),
      onToggleWatch: jest.fn(),
    };

    const { rerender } = render(
      <ShortcutHarness enabled readOnly handlers={handlers} />,
    );

    fireEvent.keyDown(document.body, { key: 's' });
    fireEvent.keyDown(document.body, { key: 'p' });
    fireEvent.keyDown(document.body, { key: 'a' });
    fireEvent.keyDown(document.body, { key: 'd' });
    fireEvent.keyDown(document.body, { key: 'w' });

    expect(handlers.onOpenStatus).not.toHaveBeenCalled();
    expect(handlers.onOpenPriority).not.toHaveBeenCalled();
    expect(handlers.onOpenAssignee).not.toHaveBeenCalled();
    expect(handlers.onOpenDueDate).not.toHaveBeenCalled();
    expect(handlers.onToggleWatch).toHaveBeenCalledTimes(1);

    rerender(<ShortcutHarness enabled={false} handlers={handlers} />);
    fireEvent.keyDown(document.body, { key: 'w' });
    expect(handlers.onToggleWatch).toHaveBeenCalledTimes(1);
  });
});
