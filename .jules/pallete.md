# Palette Journal

## 2024-05-18 — Keyboard accessibility for hover-revealed action buttons

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/FokeraEditor.tsx
**Learning**: Many action buttons (like edit/delete/close) are grouped in containers that are hidden by default (`opacity-0`) and revealed on hover (`group-hover:opacity-100`). This makes them inaccessible to keyboard users navigating via Tab.
**Action**: When fixing hover-revealed buttons, always ensure they can be accessed via keyboard by adding `focus-within:opacity-100` to the parent container, and `focus-visible:opacity-100 focus-visible:ring-2` to the buttons themselves, along with `aria-label`s for screen readers.
