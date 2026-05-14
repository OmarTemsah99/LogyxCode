# Palette Journal

## 2026-04-29 — Added screen reader labels to notification dropdown buttons

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketMainInfo.tsx
**Learning**: Wrapping every `Tooltip` component with its own `<TooltipProvider delayDuration={300}>` is a performance anti-pattern.
**Action**: Add the `TooltipProvider` closer to the root of the app or parent component to reduce overhead and follow standard best practices.

## 2024-05-01 — Async Button Loading States

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx, apps/web/components/KanbanBoard/TicketDialog.tsx
**Learning**: Relying solely on `group-hover:opacity-100` for action buttons (like Delete) breaks the visual feedback loop during async operations if the element is disabled, as disabled elements often drop hover states or the user's cursor might move. Transitioning from `opacity-0 group-hover:opacity-100` to a forced `opacity-100` when a loading state is active ensures the spinner remains visible while the mutation resolves.
**Action**: When adding `isPending`/`disabled` states to buttons that are normally hidden until hovered, always apply a conditional class (e.g., `${isLoading ? 'opacity-100 cursor-not-allowed' : 'opacity-0 group-hover:opacity-100'}`) to force visibility during the loading phase.
**File(s)**: apps/web/components/notifications-dropdown.tsx
**Learning**: Icon-only utility buttons and buttons hiding their loading spinners with `Loader2` without `aria-hidden` or `sr-only` text are common accessibility gaps.
**Action**: Continue checking dropdown menus and utility toolbars for missing `aria-label` attributes and missing `aria-hidden="true"` on loading/status icons.

## $(date +%Y-%m-%d) — Semantic Labels in Forms

**Type**: pattern
**File(s)**: apps/web/components/workspace-settings-modal.tsx
**Learning**: Using visual `<h3>` tags instead of semantic `<label>` tags above form inputs prevents screen readers from understanding the input context and breaks native click-to-focus behavior.
**Action**: Always use `<label htmlFor="...">` and matching `<Input id="...">` attributes in React/Next.js forms. Do not rely solely on visual styling or `aria-label` when a visible label exists.

## $(date +%Y-%m-%d) — Duplicate Native and Custom Tooltips

**Type**: pattern
**File(s)**: apps/web/components/sideBar/app-sidebar.tsx
**Learning**: Using the native browser `title` attribute on buttons wrapped in a custom UI tooltip (e.g., ShadCN `<Tooltip>`) causes duplicate tooltips to appear simultaneously.
**Action**: When replacing `title` attributes with custom tooltips, remove the `title` attribute entirely and replace it with an `aria-label` attribute on the button to ensure screen reader accessibility without visual duplication.

## $(date +%Y-%m-%d) — Keyboard Accessibility for Hover-Only Actions

**Type**: pattern
**File(s)**: apps/web/components/sideBar/fileTree.tsx
**Learning**: Action buttons (like "More options" menus) that are hidden by default and only shown on hover (`opacity-0 group-hover:opacity-100`) become invisible traps for keyboard users navigating via the Tab key.
**Action**: When implementing hover-only visibility for child elements, always apply `focus-visible:opacity-100` to the focusable element itself, or `focus-within:opacity-100` to its parent container, ensuring the element becomes visible when it receives keyboard focus.

## 2026-05-05 — Add async loading state to export and accessible label to share link

**Type**: pattern
**File(s)**: apps/web/components/export-share-dialog.tsx
**Learning**: Ensure async actions have explicit loading states and disabled buttons to prevent double-clicks, and add aria-labels to read-only inputs for screen readers.
**Action**: Always check for async functions triggered by buttons to add a loading spinner and use `isPending`/`disabled` states, and verify inputs have accessible names.

## $(date +%Y-%m-%d) — Keyboard Accessibility for Nested Hover Actions

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx
**Learning**: Replacing `focus-within` with `group-focus-visible` on an interactive container breaks keyboard accessibility if the parent `.group` element has no `tabIndex` and never natively receives focus. The `group-focus-within` variant correctly cascades the visibility state down to child elements when a keyboard user tabs into one of the nested buttons.
**Action**: When fixing hover-only visibility (`opacity-0 group-hover:opacity-100`) on nested action menus, always pair it with `group-focus-within:opacity-100` (or `focus-within:opacity-100` if not using groups) rather than `focus-visible`, ensuring the container becomes visible when its interactive descendants receive focus.

## $(date +%Y-%m-%d) — Member Removal Confirmation Modal

**Type**: pattern
**File(s)**: apps/web/components/workspace-settings-modal.tsx
**Learning**: Destructive actions like removing a member from a workspace must include a confirmation step to prevent accidental data loss or disruption of access.
**Action**: When implementing or updating destructive actions in settings modals, always insert a confirmation dialog (e.g., `DeleteModal`) and manage a pending state rather than executing the deletion immediately on click.

## 2026-05-06 — Add screen reader labels and `aria-hidden` attributes to icon-only action buttons

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/KanbanColumn.tsx
**Learning**: Icon-only utility buttons often lack `aria-label` attributes and missing `aria-hidden="true"` on their icons. This breaks screen reader accessibility. When an icon button is wrapped in a custom `<Tooltip>` from ShadCN, there is no need to add a `title` attribute since the tooltip serves that purpose visually, but the button still requires an `aria-label` for screen readers.
**Action**: When inspecting `.tsx` files for accessibility issues, check icon-only `<Button>`s. Add descriptive `aria-label`s to the button and `aria-hidden="true"` to the SVG icons within them.

## 2026-05-13 — Add async loading state and accessible tooltips to thought bubbles

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/ThoughtBubbleNode.tsx
**Learning**: Ensure async actions (like renaming thought bubbles) have explicit loading states passed to their dialogs. Also, replace native HTML `title` attributes with custom ShadCN Tooltips to prevent duplicate tooltips, and fix keyboard navigation visibility for hover-only actions by updating `focus-within` to `group-focus-within` on the parent container.
**Action**: Extract `loading` state from `useMutation` and pass it to dialogs. Always use `Tooltip` components instead of `title` attributes on action buttons. Apply `group-focus-within:opacity-100` instead of `focus-within:opacity-100` when relying on Tailwind `group` variants for hover visibility.
## $(date +%Y-%m-%d) — Add confirmation dialog to comment deletion

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx
**Learning**: Destructive actions (like deleting a comment) should always have a confirmation step to prevent accidental data loss.
**Action**: Wrap destructive actions with a `ConfirmationDialog` and pass the `isLoading` state from the parent to ensure feedback while the async action completes.
## $(date +%Y-%m-%d) — ToolbarButton icon-only ARIA labels

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/FokeraEditor.tsx
**Learning**: When using `TooltipTrigger asChild` around a `Button`, `aria-label` should be passed to the underlying `Button` rather than assumed to be handled by the tooltip text. Furthermore, the icons passed to these buttons should have `aria-hidden="true"`.
**Action**: When wrapping icon-only buttons in tooltips, always add `aria-label` to the `Button` and `aria-hidden="true"` to the inner icon to ensure clean and redundant-free screen reader announcements.
