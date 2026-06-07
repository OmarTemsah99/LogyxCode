# Palette Journal

## 2024-05-15 — Accessible Icon-Only Edge Buttons in ReactFlow

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/RedStringEdge.tsx
**Learning**: Custom interactive components rendered within ReactFlow (like `EdgeLabelRenderer`) often contain icon-only buttons that developers forget to label properly, breaking accessibility. Focus states (`focus-visible:ring-2`) must also be explicitly provided since they are removed from normal document flow.
**Action**: When inspecting custom nodes or edges in canvas/graph views, prioritize adding `aria-label` and `focus-visible` styles to interactive buttons, and `aria-hidden="true"` to their internal icons.

## 2024-05-16 — Semantic Labels for Form Inputs and Accessible Async Button States

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketMainInfo.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx
**Learning**: Form inputs inside dynamic dialogs (like Ticket Dialogs) frequently miss explicit, visually-hidden `Label` associations (via `htmlFor` and `id`), making them completely inaccessible to screen readers. Furthermore, async buttons must use `aria-hidden="true"` on loading spinners and provide `sr-only` text (e.g., "Updating ticket...") so screen readers announce the state transition, not just the static text.
**Action**: When implementing or fixing dialog forms, always verify `Input` and `Textarea` have associated `Label` components, even if visually hidden. Ensure async buttons provide `sr-only` alternative text during loading states.

## 2026-05-17 — Add aria-hidden to decorative icons

**Type**: pattern
**File(s)**: apps/web/components/file-search-dialog.tsx
**Learning**: Icons that are purely decorative and visually paired with text (like file type icons next to a file name) should have `aria-hidden="true"` to prevent screen readers from redundantly announcing the graphic.
**Action**: Always check if an icon conveys unique information; if the adjacent text already describes it, hide the icon from assistive technologies using `aria-hidden="true"`.

## 2024-05-18 — Avoid Redundant aria-hidden on Visible Text

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/ConfirmationDialog.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx
**Learning**: Do not wrap visible button text in `<span aria-hidden="true">` alongside a redundant `<span className="sr-only">` element. This is an anti-pattern. Plain text nodes inside buttons are already perfectly accessible and announced by screen readers out of the box. Only use `aria-hidden="true"` on decorative elements like loading spinners.
**Action**: When making async buttons accessible, only hide the loading spinner itself via `aria-hidden="true"`. Leave normal visible text alone, avoiding redundant screen-reader-only labels if the visible text already communicates the state.

## 2024-05-18 — Semantic screen reader context for numeric badges

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/KanbanTicketCard.tsx
**Learning**: Numbers adjacent to decorative icons (like a paperclip followed by "3" for attachments) are confusing for screen reader users because the icon is often not read, or read literally, leaving the number without context.
**Action**: Add `aria-hidden="true"` to purely decorative icons, and explicitly provide visually hidden semantic context for the adjacent data using a `<span className="sr-only">` element (e.g. `<span className="sr-only">Attachments:</span> 3`).

## 2024-05-24 — Accessible Async Buttons with Flex Layout

**Type**: pattern
**File(s)**: apps/web/components/workspace-welcome-dashboard.tsx
**Learning**: When replacing text with a loading spinner inside a button that uses `justify-between` (which separates content to the edges), wrapping the spinner and text in a flex container (`<div className="flex items-center gap-2">`) prevents visual layout degradation. Additionally, use `aria-hidden="true"` on the visible text and provide an `sr-only` span for screen readers.
**Action**: When fixing async button states, always maintain the visual layout structure (e.g., keeping some text alongside the spinner if layout requires it) and properly separate visual decorative text from screen-reader accessible text.

## 2026-05-23 — Add loading state to Mark All Read

**Type**: pattern
**File(s)**: apps/web/components/notifications-dropdown.tsx
**Learning**: Many GraphQL mutations triggered by UI buttons lack inline loading states and success/error toasts, violating basic UX principles for async actions.
**Action**: When interacting with `useMutation`, consistently map the destructured `loading` property to a disabled `<Button>` with a `<Loader2>` spinner and explicit screen-reader text, and wrap the call in a `try/catch` with `toast` alerts.

## 2026-05-25 — Added aria-hidden to decorative icons

**Type**: pattern
**File(s)**: apps/web/components/workspace-settings-modal.tsx, apps/web/components/workspace-onboarding-wizard.tsx
**Learning**: Decorative lucide-react icons should use aria-hidden="true" to prevent screen readers from announcing them redundantly when they are adjacent to descriptive text.
**Action**: Continue adding aria-hidden to purely visual icons.

## 2026-05-28 — Clickable mentions should be semantic buttons

**Type**: pattern
**File(s)**: apps/web/lib/document-mention.tsx
**Learning**: Inline interactive elements (like `@mentions` that open documents) often use `<span>` with `onClick`, which lacks screen reader semantics and keyboard focus (`focus-visible`).
**Action**: Replace clickable `<span>` elements with `<button type="button">`, and add `aria-label` and `focus-visible` ring classes.

## 2026-05-31 — Loader2 Accessibility

**Type**: pattern
**File(s)**: apps/web/app/(main)/profile/page.tsx
**Learning**: Loading spinners (like `Loader2`) inside buttons need `aria-hidden="true"` to avoid being announced as "graphic" or generic content by screen readers, and should be paired with a `sr-only` text span for context.
**Action**: When replacing text with a loading spinner in a button, wrap it in a fragment, add `aria-hidden="true"` to the icon, and append a `<span className="sr-only">Actioning...</span>` element so screen readers can announce the pending state.
