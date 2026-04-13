## 2026-04-12 ÔÇö IDOR in NotificationsResolver

**Type**: pattern
**File(s)**: apps/api/src/notifications/notifications.resolver.ts, apps/api/src/notifications/notifications.service.ts
**Vulnerability**: Missing `@UseGuards(AuthGuard)` on multiple `NotificationsResolver` endpoints (`getNotifications`, `markNotificationAsRead`, `markAllNotificationsAsRead`). This allowed any user (unauthenticated or authenticated) to query other users' notifications or delete them by ID.
**Learning**: Always ensure new or existing GraphQL resolvers are properly guarded by an AuthGuard, and verify user ID matching or ownership in mutation operations that manipulate records based only on simple IDs.
**Prevention**: Enforce a strict code review policy checking for missing AuthGuard annotations on resolvers, and always include authorization checks either in resolvers or service layer methods to ensure record ownership.

## 2024-05-18 ÔÇö IDOR in GraphQL Read Queries

**Type**: pattern
**File(s)**: apps/api/src/documents/documents.resolver.ts
**Vulnerability**: GraphQL read queries (`document`, `documentBySid`, `documentBacklinks`, `documentOutgoingLinks`) were annotated with `@UseGuards(AuthGuard)` but lacked specific authorization checks, allowing any authenticated user to fetch documents they didn't have access to via IDOR.
**Learning**: `@UseGuards(AuthGuard)` only verifies authentication, not authorization. For global resolvers without `@UseGuards(WorkspaceGuard)`, explicit entity-level access checks are necessary to ensure the requesting user has the right to access the entity.
**Prevention**: Always implement explicit authorization checks (like asserting workspace membership) for queries and mutations fetching or modifying resources by ID, and rename generalized checks (e.g. `assertCanEditDocument` -> `assertCanAccessDocument`) so they are semantic for both reads and writes.
