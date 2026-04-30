# Palette Journal

## 2026-04-29 — Added screen reader labels to notification dropdown buttons
**Type**: pattern
**File(s)**: apps/web/components/notifications-dropdown.tsx
**Learning**: Icon-only utility buttons and buttons hiding their loading spinners with `Loader2` without `aria-hidden` or `sr-only` text are common accessibility gaps.
**Action**: Continue checking dropdown menus and utility toolbars for missing `aria-label` attributes and missing `aria-hidden="true"` on loading/status icons.
