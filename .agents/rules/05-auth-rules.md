---
trigger: always_on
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
   - **`organization()`**: Multi-tenant organizations, memberships, invitations, and role management (`owner`, `admin`, `member`).
   - **`bearer()`**: Enables Bearer token authentication for API requests, mobile clients, and external tools (MCP server).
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
   - Use `WorkspaceGuard` to verify that the requesting user is an active member of the target organization or project before granting access.
   - Enforce role hierarchies: `owner` > `admin` > `member`.
3. **Machine-to-Machine & API Keys**:
   - API Keys are prefixed with `lyx_live_`.
   - Never store plaintext keys. Verify incoming keys by computing their SHA-256 hash and looking up `ApiKey.keyHash`.

---

## 4. Frontend Client Integration (`apps/web`)

1. **Client Setup**:
   - The frontend auth client is instantiated in `apps/web/lib/auth-client.ts` using `createAuthClient` from `better-auth/react`.
2. **Session Access**:
   - Access user/session state in React components using `useSession()`.
   - Protect client routes with middleware or redirect hooks, but always rely on backend GraphQL guards for authoritative security.
