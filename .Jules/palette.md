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
