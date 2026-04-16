## 2024-04-16 — Sentinel Security Journal

**Type**: pattern
**File(s)**: apps/api/src/notifications/notifications.resolver.ts
**Vulnerability**: Unauthenticated IDOR in GraphQL subscriptions.
**Learning**: NestJS GraphQL Subscriptions are not protected by default. They must explicitly use `@UseGuards(AuthGuard)` and manually implement IDOR checks inside the subscription resolver (`@Session() session: UserSession`) to verify the user is authorized. The `onNotification` endpoint previously accepted any `userId` without verification.
**Prevention**: Always apply `AuthGuard` to `@Subscription` handlers and explicitly verify that the requested target ID matches the authenticated session's ID.
