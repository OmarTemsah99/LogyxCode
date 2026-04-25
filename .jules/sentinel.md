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

## 2024-05-18 - Missing IDOR Validation on Kanban & ThoughtsBoard Resolvers

**Type**: pattern
**File(s)**: apps/api/src/kanban/kanban.resolver.ts, apps/api/src/thoughts-board/thoughts-board.resolver.ts
**Vulnerability**: IDOR vulnerability due to missing `WorkspaceGuard` validation and missing explicit assertions checking if the authenticated user has access to a specific `projectId`, `ticketId`, or `boardId`.
**Learning**: Unlike REST paths which may contain explicit organization parameters, GraphQL arguments are nested, and if a resolver is unprotected by `WorkspaceGuard`, manual assertions against the `Project` -> `Member` mapping are required. NestJS tests break easily if `mockPrisma` is not updated with these new validation calls.
**Prevention**: Always create private helper methods (like `assertCanAccessProject(projectId, userId)`) and execute them explicitly for every mutation/query in unguarded resolvers. Ensure all test stubs account for these new database calls to prevent CI breakage.

## 2024-05-20 - Unhandled Exception on Missing DATABASE_URL in Auth Lib

**Type**: vulnerability
**File(s)**: apps/api/src/lib/auth.ts, apps/api/src/prisma.service.ts, apps/api/src/lib/prisma.ts
**Vulnerability**: The application would crash with an unhandled `TypeError` (e.g., calling `substring` on undefined) or a generic `URL` parsing error if the `DATABASE_URL` environment variable was missing or malformed. This could lead to application instability and potentially leak information in stack traces.
**Learning**: Implicitly trusting that critical environment variables are always present and correctly formatted at runtime is a risk. NestJS `Logger` should be used for detailed error reporting during initialization to avoid unhandled crashes and improve observability.
**Prevention**: Explicitly validate critical environment variables (like `DATABASE_URL`) during startup. Wrap parsing logic (like `new URL()`) in `try-catch` blocks and throw descriptive, generic errors that don't leak secrets while providing enough context in logs for developers to fix the issue.

## 2024-05-24 - Unauthenticated IDOR in GraphQL Resolvers via @AllowAnonymous()

**Type**: vulnerability
**File(s)**: apps/api/src/thoughts-board/thoughts-board.resolver.ts
**Vulnerability**: The `thoughtsBoard` query was marked with `@AllowAnonymous()` to support public share tokens. However, the logic branch that handles fetching boards by `projectId` (which should only be accessible to authenticated members) only optionally checked for a session (`if (projectId && session?.user?.id)`). If an unauthenticated user omitted the session but provided a `projectId`, the authorization check (`assertCanAccessProject`) was completely bypassed, and the resolver directly returned the board data, exposing all project boards to anonymous requests.
**Learning**: Applying `@AllowAnonymous()` to a resolver effectively strips the `@UseGuards(AuthGuard)` protection from the entire endpoint. Any logic path within that resolver that accesses private or sensitive data must manually and explicitly enforce authentication (e.g., `if (!session?.user?.id) throw new GraphQLError('Unauthorized');`) before proceeding with authorization checks.
**Prevention**: In GraphQL resolvers marked with `@AllowAnonymous()` (e.g., to support public share tokens), any logic branch that accesses private data (like fetching by `projectId`) must explicitly verify the existence of a valid session (`session?.user?.id`) and throw an `Unauthorized` `GraphQLError` if missing, before proceeding with authorization checks.

## 2026-05-25 - Unauthenticated Access to Frontend Routes

**Type**: vulnerability
**File(s)**: apps/web/proxy.ts (formerly middleware.ts)
**Vulnerability**: The Next.js frontend proxy (middleware) did not properly protect routes like `/testarea` and `/admin/trash`. This allowed unauthenticated users to access potentially sensitive frontend UI.
**Learning**: We need to explicitly protect routes in frontend as well to prevent sensitive UI from leaking to unauthenticated users. The `proxy.ts` should redirect non-authenticated users from any paths not explicitly listed in `PUBLIC_ROUTES`.
**Prevention**: Always keep a strict whitelist of public routes (`PUBLIC_ROUTES`) in Next.js middleware/proxy and redirect all other traffic to `/login` if no session token is present. Remember that dynamic routes (like `/share/[token]`) must be handled properly (e.g. `pathname.startsWith('/share/')`).

## 2026-06-15 - Unauthenticated User Management via GraphQL Backdoor

**Type**: vulnerability
**File(s)**: apps/api/src/users/users.resolver.ts, apps/api/src/users/dto/create-user.input.ts
**Vulnerability**: The `UsersResolver` was annotated with the class-level `@AllowAnonymous()` decorator, exposing operations like `createUser` (mutation), `findAll` (querying all users), and `findOne` (querying any user by ID) to unauthenticated public access. Since user creation is already officially and securely handled by Better Auth REST routes, this endpoint acted as a backdoor allowing malicious actors to arbitrarily create fake users or dump the user list (information disclosure).
**Learning**: Applying `@AllowAnonymous()` at the class level recursively disables `@UseGuards(AuthGuard)` protection for all methods inside the resolver unless explicitly overridden. Furthermore, authentication logic and user onboarding should have a single source of truth (Better Auth), and exposing a secondary GraphQL `createUser` endpoint without constraints is highly dangerous.
**Prevention**: Never expose direct user creation or listing queries in GraphQL if authentication is managed externally (e.g., via Better Auth REST). Remove the backdoor `createUser` mutations entirely, delete their associated DTOs to reduce dead code, and ensure that read queries (`findAll`, `findOne`) are explicitly protected with `@UseGuards(AuthGuard)`.

## 2026-04-23 — Prevent leaking internal server stack traces in GraphQL errors

**Type**: pattern
**File(s)**: apps/api/src/**/\*.resolver.ts, apps/api/src/**/\*.service.ts
**Vulnerability**: Using `throw new Error(...)` inside GraphQL resolvers causes the Apollo Server to expose a full stack trace to the client, leaking internal details.
**Learning**: Standard errors are not securely masked by Apollo Server when the `formatError` hook is not stripping them perfectly, and natively it's considered poor practice.
**Prevention**: Always throw `throw new GraphQLError('Message', { extensions: { code: '...' } })` with appropriate error codes (`NOT_FOUND`, `UNAUTHORIZED`, `FORBIDDEN`, `BAD_REQUEST`) to ensure secure failing.
