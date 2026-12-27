---
trigger: model_decision
description: Apply when working with Better Auth configuration, GraphQL auth or workspace guards, RBAC roles (owner/admin/member/viewer), generateWsToken, API keys, or Desktop OS keychain bearer tokens.
---

# LogyxCode – Authentication & Authorization Rules (`Better Auth`)

## 1. Absolute Authority & Stack Invariant

> [!CRITICAL]
> **Rule §5 is Non-Overridable:**
> **Better Auth is the ONLY permitted authentication system.**
> - Custom JWT generation/verification is strictly forbidden.
> - Alternative auth systems (NextAuth, Supabase Auth, Clerk, Auth0) are strictly forbidden.
> - Client-only authentication checks are strictly forbidden; the backend must always validate the session or token.
> - Hardcoded roles or bypass flags in production code are strictly forbidden.

---

## 2. Server-Side Configuration (`apps/api/src/lib/auth.ts`)

1. **Adapter**:
   - Uses Better Auth PostgreSQL adapter (`pool` from `pg`) bound to the shared database pool with schema-mapped model tables.
2. **Plugins**:
   - **`organization()`**: Multi-tenant organizations, memberships, invitations, and role management (`owner`, `admin`, `member`, `viewer`).
   - **`bearer()`**: Enables Bearer token authentication for API requests, desktop cloud sync, mobile clients, and external tools (MCP server).
3. **Session & Cookie Security**:
   - Sessions are persisted in PostgreSQL (`Session` model).
   - Cookies must use `httpOnly: true`, `secure: true` (in production), and appropriate `sameSite` settings.

---

## 3. Authorization Guards & Decorators

1. **GraphQL Guards**:
   - Protect resolvers using NestJS execution context:
     ```typescript
     @UseGuards(GqlAuthGuard)
     @Query(() => User)
     async me(@CurrentUser() user: UserSession) {
       return user;
     }
     ```
2. **Workspace & Role Authorization**:
   - Use `WorkspaceGuard` and `WorkspacePermissionsService` (`apps/api/src/organizations/workspace-roles.ts`) to verify that the requesting user is an active member of the target organization or project before granting access.
   - Enforce role hierarchies: `owner` > `admin` > `member` > `viewer`. Unknown or unrecognized role values MUST fail closed and normalize to least privilege (`'viewer'`).
3. **WebSocket One-Time Token (`generateWsToken`)**:
   - Authenticate `graphql-ws` subscriptions using the `generateWsToken` GraphQL mutation (`apps/api/src/auth/auth.resolver.ts`), wired into both web (`apps/web/lib/apollo-wrapper.tsx`) and desktop cloud collaboration (`apps/web/lib/desktop-collab-link.ts`). Do not pass long-lived session secrets in WebSocket query strings.
4. **Machine-to-Machine & API Keys**:
   - API Keys are prefixed with `lyx_live_`.
   - Never store plaintext keys. Verify incoming keys by computing their SHA-256 hash and looking up `ApiKey.keyHash`.

---

## 4. Frontend & Desktop Client Integration

1. **Web Client Setup (`apps/web`)**:
   - The frontend auth client is instantiated in `apps/web/lib/auth-client.ts` using `createAuthClient` from `better-auth/react`.
   - Access user/session state in React components using `useSession()`.
   - Protect client routes with middleware or redirect hooks, but always rely on backend GraphQL guards for authoritative security.
2. **Desktop Cloud Sync Bearer Token (Tauri Keychain)**:
   - Store the desktop cloud sync Better Auth bearer token exclusively in the OS keychain via `TauriKeychainStore` under `DEFAULT_SYNC_TOKEN_ACCOUNT` (with Rust's `0o600` file fallback only when the OS keychain is unavailable).
   - Never persist cloud bearer tokens in `localStorage`, `sessionStorage`, or plaintext workspace config files.
3. **Offline Local Actor Context**:
   - When operating offline without a cloud session, `@logyx/desktop-runtime` constructs a local actor context (`local_owner`, `local_ws`, `local_proj`, `local_folder`) and a local runtime session scoped purely to the local SQLite database.
   - All cloud GraphQL, sync, and subscription operations MUST still authenticate with Better Auth server-side.
