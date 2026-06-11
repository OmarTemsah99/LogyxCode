# Palette Journal

## 2026-05-29 — Added CTA to "No linked assets" empty state in Kanban ticket dialog

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx
**Learning**: Empty states within modal dialog sidebars (like linked assets) often lacked actionable next steps.
**Action**: Add small text buttons (e.g., `<Button variant="ghost" size="sm">`) paired with icons inside empty state containers that directly trigger the required action (like opening a linking popover), avoiding dead-end UI states.

## 2025-05-18 — Accessible Async Button States

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/ConfirmationDialog.tsx, apps/web/components/ThoughtsBoard/NamingDialog.tsx
**Learning**: When replacing button text with a loading spinner (e.g., `Loader2`), wrap the visible UI (both the loading spinner and the visible text) in `aria-hidden="true"` and provide a single `<span className="sr-only">` element containing the appropriate dynamic state text (e.g., 'Processing...' or 'Confirm'). This ensures screen readers announce the state cleanly without stuttering or misinterpreting the dynamic content.
**Action**: Apply this pattern universally to all async action buttons that replace their labels with loading states.
## 2026-06-01 — Do not duplicate visible button text for screen readers

**Type**: pattern
**File(s)**: apps/web/components/delete-modal.tsx, apps/web/components/workspace-settings-modal.tsx
**Learning**: For async buttons with visible loading text (e.g., 'Deleting...'), do NOT wrap the text in `aria-hidden="true"` or duplicate it with an `sr-only` span. This is an accessibility anti-pattern. Instead, only apply `aria-hidden="true"` to the decorative spinner icon (`<Loader2>`) and render the visible dynamic text normally.
**Action**: When replacing button text with a loading spinner, just add `aria-hidden="true"` to the spinner itself. Only use `<span className="sr-only">` when the button is icon-only and lacks visible text.

## 2024-05-18 — Avoid Redundant aria-hidden on Visible Text

**Type**: pattern
**File(s)**: apps/web/components/move-confirmation-modal.tsx
**Learning**: Do not wrap visible button text in `<span aria-hidden="true">` alongside a redundant `<span className="sr-only">` element if the text is identical. Plain text nodes inside buttons are already perfectly accessible. Only use `aria-hidden="true"` on decorative elements like loading spinners.
**Action**: When making async buttons accessible, only hide the loading spinner itself via `aria-hidden="true"`. Leave normal visible text alone, avoiding redundant screen-reader-only labels if the visible text already communicates the state.

## 2026-06-05 — Accessible Tooltips on Disabled Buttons

**Type**: pattern
**File(s)**: apps/web/components/workspace-settings-modal.tsx
**Learning**: Disabled elements natively drop pointer events and do not trigger hover states, making it impossible to trigger standard Tooltips on them.
**Action**: Wrap the disabled button in a focusable `<span tabIndex={0}>` (with `cursor-not-allowed`) and apply `pointer-events-none` to the button. Attach the TooltipTrigger to the wrapper to ensure it functions for both mouse and keyboard users.
## 2026-06-04 — Add tooltip explaining disabled state on delete workspace button

**Type**: pattern
**File(s)**: apps/web/components/workspace-settings-modal.tsx
**Learning**: Disabled buttons don't trigger hover events, so tooltips won't show. Wrapping the disabled button in a focusable `span` with `cursor-not-allowed` and adding `pointer-events-none` to the button allows the tooltip to work for both mouse and keyboard users.
**Action**: When adding tooltips to disabled elements, always wrap them in an accessible, focusable container so the user knows *why* the action is disabled.
## 2024-06-09 — Fixed accessibility anti-pattern with sr-only dual spans

**Type**: pattern
**File(s)**: apps/web/components/export-share-dialog.tsx
**Learning**: Removing dual-span screen reader/visual text is good, but if the visual layout implicitly provided context (e.g., an "Export" heading above a "Markdown" button), the screen reader needs that context restored using an `sr-only` span appended to the normally rendered visual text (e.g., `<span className="sr-only">Export </span>Markdown`).
**Action**: When fixing the hidden visible text anti-pattern, always evaluate if the visual text is descriptive enough in isolation for a screen reader, and prepend `sr-only` context if needed.
## 2026-06-06 — Missing button types
**Type**: pattern
**File(s)**: Multiple files in apps/web/components
**Learning**: Buttons must have an explicit type attribute to avoid unexpected form submissions or layout issues.
**Action**: Always verify that any new <button> tags include an explicit type attribute, e.g., type="button", when they are used purely for interactions rather than form submission.
