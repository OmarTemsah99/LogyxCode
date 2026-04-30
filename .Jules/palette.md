# Palette Journal

## 2024-05-18 — Add ARIA label to mobile menu button

**Type**: pattern
**File(s)**: apps/web/components/NavBar/NavBar.tsx
**Learning**: Icon-only buttons (like hamburger menus) require explicit `aria-label` and `title` attributes, and the inner icon must have `aria-hidden="true"` to be properly accessible to screen readers.
**Action**: Always check for missing ARIA labels on `<Button size="icon">` instances without text content.

## 2024-05-19 — Ensure keyboard accessibility for hover-revealed actions

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx
**Learning**: Elements that rely on `group-hover:opacity-100` for visibility are completely inaccessible to keyboard-only users. By applying `focus-within:opacity-100` to the parent and `focus-visible:ring-2 focus-visible:outline-none` to the child, we ensure the elements appear when focused via keyboard.
**Action**: Whenever using hover-only visibility utilities (e.g. `opacity-0 group-hover:opacity-100`), ensure keyboard accessibility by appending `focus-within:opacity-100` on the parent and `focus-visible:ring-2 focus-visible:outline-none` on the interactive child elements.

## 2024-04-23 - Add loading state to async comment addition

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx
**Learning**: Mutational state components that do not currently report an \`isPending\` equivalent loading state should do so. Utilizing standard \`Loader2\` + disabling elements when performing async operations ensures good UX.
**Action**: Expose the loading state out of \`useMutation\` or generic asynchronous requests, pass the flag down as a prop if necessary to child form components, and conditionally insert spinners and \`disabled\` properties.

## 2023-10-27 — Avoid Redundant TooltipProviders

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketMainInfo.tsx
**Learning**: Wrapping every `Tooltip` component with its own `<TooltipProvider delayDuration={300}>` is a performance anti-pattern.
**Action**: Add the `TooltipProvider` closer to the root of the app or parent component to reduce overhead and follow standard best practices.

## 2024-05-01 — Async Button Loading States

**Type**: pattern
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx, apps/web/components/KanbanBoard/TicketDialog.tsx
**Learning**: Relying solely on `group-hover:opacity-100` for action buttons (like Delete) breaks the visual feedback loop during async operations if the element is disabled, as disabled elements often drop hover states or the user's cursor might move. Transitioning from `opacity-0 group-hover:opacity-100` to a forced `opacity-100` when a loading state is active ensures the spinner remains visible while the mutation resolves.
**Action**: When adding `isPending`/`disabled` states to buttons that are normally hidden until hovered, always apply a conditional class (e.g., `${isLoading ? 'opacity-100 cursor-not-allowed' : 'opacity-0 group-hover:opacity-100'}`) to force visibility during the loading phase.
