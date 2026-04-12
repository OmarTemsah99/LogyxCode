# Sentinel Journal

## YYYY-MM-DD — Unauthenticated GraphQL Resolvers

**Type**: pattern
**File(s)**: apps/api/src/users/users.resolver.ts
**Vulnerability**: The `UsersResolver` was annotated with a class-level `@AllowAnonymous()` without explicitly applying `@UseGuards(AuthGuard)` to sensitive operations. This exposed endpoints such as `findAll`, `findOne`, and `createUser` to unauthenticated queries.
**Learning**: In NestJS and GraphQL, applying `@AllowAnonymous()` at the class level effectively overrides any global authentication guards for all methods in the class, unless they are explicitly re-secured. This is a common pattern that can easily lead to data leakage or unauthorized data manipulation if sensitive methods inside the class are forgotten.
**Prevention**: Avoid using `@AllowAnonymous()` at the class level if the class contains sensitive operations. Instead, apply it selectively to individual methods that truly require public access (e.g., onboarding endpoints), or explicitly apply `@UseGuards(AuthGuard)` to every method that requires protection.

## 2026-04-12 — IDOR in NotificationsResolver

**Type**: pattern
**File(s)**: apps/api/src/notifications/notifications.resolver.ts, apps/api/src/notifications/notifications.service.ts
**Vulnerability**: Missing `@UseGuards(AuthGuard)` on multiple `NotificationsResolver` endpoints (`getNotifications`, `markNotificationAsRead`, `markAllNotificationsAsRead`). This allowed any user (unauthenticated or authenticated) to query other users' notifications or delete them by ID.
**Learning**: Always ensure new or existing GraphQL resolvers are properly guarded by an AuthGuard, and verify user ID matching or ownership in mutation operations that manipulate records based only on simple IDs.
**Prevention**: Enforce a strict code review policy checking for missing AuthGuard annotations on resolvers, and always include authorization checks either in resolvers or service layer methods to ensure record ownership.
