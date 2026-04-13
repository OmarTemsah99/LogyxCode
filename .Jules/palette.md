# Palette's Journal

## 2026-04-11 - Shortcut Discoverability in Canvas interfaces
**Learning:** Canvas-based or graph-based UIs often rely on non-standard keyboard shortcuts (e.g., Alt+N) which are invisible to new users. Tooltips on the primary action buttons are a perfect place to reveal these shortcuts, bridging the gap between mouse and power-user keyboard workflows.
**Action:** Always check for hidden keyboard listeners and ensure they are surfaced in relevant tooltips as part of the visual design.

## 2026-04-13 - Focus visibility for hover-only actions
**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx
**Learning**: Interactive elements that only appear on `group-hover` (like inline delete/edit buttons) are invisible to keyboard navigators unless explicitly styled for focus states.
**Action**: Whenever using `opacity-0 group-hover:opacity-100` on an interactive element, always pair it with `focus-visible:opacity-100` and clear focus rings (e.g., `focus-visible:ring-2`) to ensure keyboard accessibility.
