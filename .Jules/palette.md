# Palette Journal
## 2025-05-14 — Add loading states and error handling to social auth buttons
**Type**: pattern
**File(s)**: apps/web/components/login-form.tsx, apps/web/components/signup-form.tsx
**Learning**: Social auth buttons mapping to `signIn.social` do not inherit the default `loading` state from parent form submissions, leading to silent failures or lack of visual feedback when clicked.
**Action**: Wrap async `signIn.social` calls in an explicit `try/catch` and manage a specific `socialProviderLoading` state. Ensure button shows an `isPending` spinner and the error is surfaced to the UI.
