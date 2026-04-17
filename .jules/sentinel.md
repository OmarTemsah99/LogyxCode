# Sentinel Journal

## 2026-04-15 - GraphQL Subscriptions Authorization Missing for User Validation

**Type**: pattern
**File(s)**: apps/api/src/notifications/notifications.resolver.ts, apps/api/src/kanban/kanban-events.resolver.ts, apps/api/src/documents/document-events.resolver.ts, apps/api/src/documents/presence.resolver.ts
**Vulnerability**: The GraphQL subscriptions did not validate that the connected user session's ID matched the requested parameter or that the user had permissions for the specific entity. This allowed an authenticated user to subscribe to and receive another user's real-time events by simply providing their `userId` or the entity ID (IDOR vulnerability via WebSocket).
**Learning**: While NestJS `@UseGuards(AuthGuard)` ensures the WebSocket connection has a valid session (via `WsAuthService` and standard `graphql-ws` context integration in `AppModule`), it does not inherently validate that the requested arguments match the authenticated session's user.
**Prevention**: For any GraphQL Subscription that accepts a user identifier (or entity identifier) and is scoped to a specific user or workspace, ensure the resolver explicitly checks `session?.user?.id === requestedId` or does a manual check like `assertCanAccessDocument` before returning the `pubSub.asyncIterableIterator`.

## 2024-04-16 — Sentinel Security Journal

**Type**: pattern
**File(s)**: apps/api/src/notifications/notifications.resolver.ts
**Vulnerability**: Unauthenticated IDOR in GraphQL subscriptions.
**Learning**: NestJS GraphQL Subscriptions are not protected by default. They must explicitly use `@UseGuards(AuthGuard)` and manually implement IDOR checks inside the subscription resolver (`@Session() session: UserSession`) to verify the user is authorized. The `onNotification` endpoint previously accepted any `userId` without verification.
**Prevention**: Always apply `AuthGuard` to `@Subscription` handlers and explicitly verify that the requested target ID matches the authenticated session's ID.

## 2024-05-20 - Unhandled Exception on Missing DATABASE_URL in Auth Lib

**Type**: vulnerability
**File(s)**: apps/api/src/lib/auth.ts, apps/api/src/prisma.service.ts, apps/api/src/lib/prisma.ts
**Vulnerability**: The application would crash with an unhandled `TypeError` (e.g., calling `substring` on undefined) or a generic `URL` parsing error if the `DATABASE_URL` environment variable was missing or malformed. This could lead to application instability and potentially leak information in stack traces.
**Learning**: Implicitly trusting that critical environment variables are always present and correctly formatted at runtime is a risk. NestJS `Logger` should be used for detailed error reporting during initialization to avoid unhandled crashes and improve observability.
**Prevention**: Explicitly validate critical environment variables (like `DATABASE_URL`) during startup. Wrap parsing logic (like `new URL()`) in `try-catch` blocks and throw descriptive, generic errors that don't leak secrets while providing enough context in logs for developers to fix the issue.
