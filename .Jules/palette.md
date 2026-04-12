# Palette's Journal

## 2026-04-11 - Shortcut Discoverability in Canvas interfaces
**Learning:** Canvas-based or graph-based UIs often rely on non-standard keyboard shortcuts (e.g., Alt+N) which are invisible to new users. Tooltips on the primary action buttons are a perfect place to reveal these shortcuts, bridging the gap between mouse and power-user keyboard workflows.
**Action:** Always check for hidden keyboard listeners and ensure they are surfaced in relevant tooltips as part of the visual design.

## 2026-04-12 - Keyboard Accessibility for Hover-Only Actions
**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx
**Learning**: Actions that are only visible on `group-hover` (`opacity-0 group-hover:opacity-100`) become invisible and inaccessible to keyboard users unless they also receive focus-based visibility classes.
**Action**: Always pair `opacity-0 group-hover:opacity-100` with `group-focus-within:opacity-100` (on the parent) or `focus-visible:opacity-100` (on the element itself). Add `focus-visible:ring-2` to clearly indicate when the previously hidden element has received keyboard focus.
