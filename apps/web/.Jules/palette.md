# Palette Journal

## 2026-05-29 — Added CTA to "No linked assets" empty state in Kanban ticket dialog

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx
**Learning**: Empty states within modal dialog sidebars (like linked assets) often lacked actionable next steps.
**Action**: Add small text buttons (e.g., `<Button variant="ghost" size="sm">`) paired with icons inside empty state containers that directly trigger the required action (like opening a linking popover), avoiding dead-end UI states.
