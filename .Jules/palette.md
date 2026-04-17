# Palette Journal
## $(date +%Y-%m-%d) — Workspace Settings Modal Accessibility Polish

**Type**: pattern
**File(s)**: apps/web/components/workspace-settings-modal.tsx
**Learning**: Replaced loading button text with `Loader2` without providing context to screen readers, and used `aria-hidden` missing icon-only buttons.
**Action**: When substituting text with a loading spinner inside a `<Button>`, wrap the spinner and a `.sr-only` description span in a React Fragment (`<>`), and add `aria-hidden="true"` to the spinner icon. Add `aria-label` and `title` to icon-only buttons.
