## 2026-04-12 — IDOR in NotificationsResolver

**Type**: pattern
**File(s)**: apps/api/src/notifications/notifications.resolver.ts, apps/api/src/notifications/notifications.service.ts
**Vulnerability**: Missing `@UseGuards(AuthGuard)` on multiple `NotificationsResolver` endpoints (`getNotifications`, `markNotificationAsRead`, `markAllNotificationsAsRead`). This allowed any user (unauthenticated or authenticated) to query other users' notifications or delete them by ID.
**Learning**: Always ensure new or existing GraphQL resolvers are properly guarded by an AuthGuard, and verify user ID matching or ownership in mutation operations that manipulate records based only on simple IDs.
**Prevention**: Enforce a strict code review policy checking for missing AuthGuard annotations on resolvers, and always include authorization checks either in resolvers or service layer methods to ensure record ownership.
