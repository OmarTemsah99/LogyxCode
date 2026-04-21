# Palette Journal
## 2024-05-18 — Add ARIA label to mobile menu button

**Type**: pattern
**File(s)**: apps/web/components/NavBar/NavBar.tsx
**Learning**: Icon-only buttons (like hamburger menus) require explicit `aria-label` and `title` attributes, and the inner icon must have `aria-hidden="true"` to be properly accessible to screen readers.
**Action**: Always check for missing ARIA labels on `<Button size="icon">` instances without text content.
