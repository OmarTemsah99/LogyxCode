import { useEffect } from 'react';

export function isShortcutBlockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  if (
    target.isContentEditable ||
    target.closest('[contenteditable="true"]') !== null
  ) {
    return true;
  }
  return (
    target.closest(
      '[role="menu"], [role="listbox"], [role="alertdialog"], [cmdk-root]',
    ) !== null
  );
}

export interface UseTicketShortcutsOptions {
  enabled: boolean;
  readOnly?: boolean;
  onOpenStatus?: () => void;
  onOpenPriority?: () => void;
  onOpenAssignee?: () => void;
  onOpenDueDate?: () => void;
  onToggleWatch?: () => void;
}

export function useTicketShortcuts({
  enabled,
  readOnly = false,
  onOpenStatus,
  onOpenPriority,
  onOpenAssignee,
  onOpenDueDate,
  onToggleWatch,
}: UseTicketShortcutsOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isShortcutBlockedTarget(event.target)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'w') {
        if (!onToggleWatch) return;
        event.preventDefault();
        onToggleWatch();
        return;
      }

      if (readOnly) {
        return;
      }

      if (key === 's' && onOpenStatus) {
        event.preventDefault();
        onOpenStatus();
      } else if (key === 'p' && onOpenPriority) {
        event.preventDefault();
        onOpenPriority();
      } else if (key === 'a' && onOpenAssignee) {
        event.preventDefault();
        onOpenAssignee();
      } else if (key === 'd' && onOpenDueDate) {
        event.preventDefault();
        onOpenDueDate();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    readOnly,
    onOpenStatus,
    onOpenPriority,
    onOpenAssignee,
    onOpenDueDate,
    onToggleWatch,
  ]);
}
