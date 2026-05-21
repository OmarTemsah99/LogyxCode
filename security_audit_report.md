# Security Audit Report – LogyxCode

This report documents the security audit findings for the LogyxCode application, categorizing vulnerabilities by severity, location, risk, and recommending solutions.

---

## 1. Authentication & Authorization

### **[SEVERITY: HIGH]** Broken Object Level Authorization (BOLA/IDOR) on Organizations

- **File & Line**: [organizations.resolver.ts:L25-L29](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/organizations/organizations.resolver.ts#L25-L29)
- **Issue**: The `findOne` query is protected by `CustomAuthGuard` (which requires a valid logged-in user session) but does not verify whether the requesting user is a member of the organization being retrieved.
- **Risk**: Any authenticated user can read details and metadata of any organization by passing its database ID.
- **Fix**: Modify the resolver or organizations service to ensure that the requesting user's `userId` matches a valid [Member](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/prisma/schema.prisma#L27) record for the target organization.

---

### **[SEVERITY: HIGH]** Broken Object Level Authorization (BOLA/IDOR) on Projects

- **File & Line**: [projects.resolver.ts:L82-L86](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/projects/projects.resolver.ts#L82-L86)
- **Issue**: The `findOne` query for retrieving a single project lacks workspace membership validation.
- **Risk**: Any logged-in user can query project metadata for any arbitrary project ID in the database.
- **Fix**: Update the resolver or service to retrieve the project's `organizationId` and verify that the user belongs to that organization.

---

### **[SEVERITY: HIGH]** Broken Object Level Authorization (BOLA/IDOR) on Folders

- **File & Line**: [folders.resolver.ts:L71-L75](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/folders/folders.resolver.ts#L71-L75)
- **Issue**: The `findOne` folder query does not verify if the requesting user belongs to the folder's parent project workspace.
- **Risk**: Allows unauthorized authenticated users to inspect folder hierarchies and metadata across other workspaces.
- **Fix**: Resolve the parent project's `organizationId` from the folder and verify the requester is a member of that workspace.

---

### **[SEVERITY: HIGH]** Authorization Bypass on Folder Creation

- **File & Line**: [folders.resolver.ts:L22-L32](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/folders/folders.resolver.ts#L22-L32)
- **Issue**: Unlike documents, the `createFolder` mutation only checks `CustomAuthGuard`. It does not verify that the user belongs to the project's workspace where they want to create the folder.
- **Risk**: Any user can write folder structures inside projects belonging to organizations/workspaces they do not belong to.
- **Fix**: Implement an access control assertion verifying the user is a member of the project's workspace before folder creation.

---

### **[SEVERITY: HIGH]** Offboarded Member Authorization Bypass & Creator Lock

- **Files & Lines**:
  - [projects.resolver.ts:L90-L166](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/projects/projects.resolver.ts#L90-L166)
  - [folders.resolver.ts:L79-L155](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/folders/folders.resolver.ts#L79-L155)
  - [uploads.service.ts:L138-L164](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/uploads/uploads.service.ts#L138-L164)
- **Issue**: Resolver actions for updating or deleting projects/folders, and the confirmation handler for uploads, check ownership solely using `authorId === userId` or `uploadedBy === userId` equality checks without workspace membership validation.
- **Risk**:
  1. Offboarded members (users removed from the workspace whose `Member` record is deleted) can still update or delete their authored resources, and upload files to them.
  2. Active workspace members (including admins and owners) cannot delete or modify project/folder structures or confirm uploads for documents they did not personally author.
- **Fix**: Replace creator ID equality checks with workspace membership and role validation (allowing modifications if the user is an active workspace admin/owner or the active author member).

---

### **[SEVERITY: HIGH]** Global Purge Mutations Privilege Escalation

- **Files & Lines**:
  - [documents.resolver.ts:L343-L346](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/documents/documents.resolver.ts#L343-L346)
  - [folders.resolver.ts:L201-L204](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/folders/folders.resolver.ts#L201-L204)
  - [uploads.resolver.ts:L147-L150](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/uploads/uploads.resolver.ts#L147-L150)
- **Issue**: Mutations `purgeExpiredDocuments()`, `purgeExpiredFolders()`, and `purgeExpiredUploads()` are only guarded by `CustomAuthGuard` and run deletion operations globally.
- **Risk**: Any regular authenticated user can trigger a global deletion of soft-deleted records across all workspaces/tenants.
- **Fix**: Restrict these mutations to super-admins or, preferably, extract them from the client-facing GraphQL API entirely and run them as secure cron jobs using key-based authentication.

---

### **[SEVERITY: HIGH]** OAuth CSRF State Cookie Check Disabled

- **File & Line**: [auth.ts:L142-L148](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/lib/auth.ts#L142-L148)
- **Issue**: The configuration sets `skipStateCookieCheck: true` under Better Auth options.
- **Risk**: Bypassing OAuth state validation exposes users to OAuth CSRF attacks, allowing malicious actors to link their third-party login credentials to an unsuspecting user's local account.
- **Fix**: Enable state verification and configure proper SameSite cookie attributes with fallback domains.

---

## 2. Input Validation & Injection

### **[SEVERITY: HIGH]** Unenforced DTO Class-Validator Rules (Missing Global ValidationPipe)

- **File & Line**: [main.ts](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/main.ts)
- **Issue**: A global `ValidationPipe` is not registered in the NestJS application bootstrap.
- **Risk**: All class-validator decorators defined in inputs and DTOs (e.g., in kanban and uploads) are completely ignored at runtime, allowing malformed payload inputs to reach database engines and resolvers.
- **Fix**: Register `app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));` in `bootstrap()`.

---

## 3. API & Endpoint Security

### **[SEVERITY: HIGH]** Permissive CORS Wildcard Origin Fallback

- **File & Line**: [main.ts:L12-L16](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/main.ts#L12-L16)
- **Issue**: The CORS configuration uses `process.env.FRONTEND_URL || true` combined with `credentials: true`.
- **Risk**: If the `FRONTEND_URL` environment variable is not defined, `true` reflects the request's `Origin` header dynamically. This enables malicious cross-origin websites to execute credentialed API operations on behalf of users.
- **Fix**: Define a strict origin whitelist instead of reflecting all origins when credentials support is enabled.

---

### **[SEVERITY: MEDIUM]** Expired API Key Verification Bypass

- **File & Line**: [api-keys.service.ts:L53-L70](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/api-keys/api-keys.service.ts#L53-L70)
- **Issue**: The `verifyApiKey` function retrieves matching records using the key hash but does not evaluate whether `expiresAt` is in the past.
- **Risk**: Code paths calling `verifyApiKey` directly (e.g., custom scripts or internal service components that bypass middleware) will successfully authenticate expired keys.
- **Fix**: Verify `expiresAt` is null or greater than the current date inside `verifyApiKey` itself.

---

### **[SEVERITY: MEDIUM]** Storage Quota Information Disclosure / Leak

- **File & Line**: [uploads.service.ts:L88-L112](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/uploads/uploads.service.ts#L88-L112)
- **Issue**: The `getPresignedUploadUrl` function performs quota aggregate sizing for a supplied `workspaceId` but never verifies if the authenticated user has workspace access.
- **Risk**: Any logged-in user can query organization storage size quotas of other workspaces via targeted error message probing.
- **Fix**: Confirm that the `userId` is an active member of the `workspaceId` prior to running the storage quota aggregate queries.

---

## 4. MCP Server Attack Surface

### **[SEVERITY: CRITICAL]** Unauthenticated MCP Token Fallback Bypass

- **File & Line**: [auth.ts:L19](file:///c:/Users/shine/WebProjects/LogyxCode/apps/mcp/src/lib/auth.ts#L19)
- **Issue**: Inside the MCP server's token verification library, if `authHeader` is missing, it falls back to the server-side environment variable `process.env.MCP_TOKEN`.
- **Risk**: Over the HTTP transport layer, if an external caller makes a request without providing an `Authorization` header, the server automatically authenticates them as the user associated with `MCP_TOKEN`. This allows arbitrary network clients to run GraphQL queries/mutations and control the workspace of the default token owner.
- **Fix**: Remove the automatic fallback to `process.env.MCP_TOKEN` during HTTP request parsing. The fallback should only be used in command-line stdio mode.

---

### **[SEVERITY: HIGH]** Unprotected MCP HTTP Transport Endpoints

- **File & Line**: [index.ts:L322-L479](file:///c:/Users/shine/WebProjects/LogyxCode/apps/mcp/src/index.ts#L322-L479)
- **Issue**: The Express router exposes `/mcp` endpoints without validation checks during the initial HTTP handshake or session creation.
- **Risk**: Attackers can establish MCP session connections, allocate resources, and exhaust server connection pools.
- **Fix**: Protect `/mcp` endpoints with a bearer token verification middleware before invoking the server's connection transport managers.

---

## 5. Secrets & Environment Variables

### **[SEVERITY: HIGH]** Missing Environment Verification checks for critical secrets

- **File & Line**: [auth.ts:L90](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/lib/auth.ts#L90)
- **Issue**: The API service relies on critical environment secrets (e.g. `BETTER_AUTH_SECRET`) but doesn't validate their existence at bootstrap.
- **Risk**: The API could start up in an insecure fallback configuration if environment setup is broken.
- **Fix**: Add startup sanity checks to crash the application early if any required secrets are missing.

---

## 6. Data Exposure & Privacy

### **[SEVERITY: HIGH]** Database Exception Leak (Lack of Error Formatting)

- **File & Line**: [app.module.ts:L45-L89](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/app.module.ts#L45-L89)
- **Issue**: The `GraphQLModule` does not declare a `formatError` options handler.
- **Risk**: Database exceptions (such as Prisma constraint errors, table schema names, or raw values) are leaked directly to API clients.
- **Fix**: Introduce an Apollo error formatting handler to strip internal stack traces and database schemas in production.

---

### **[SEVERITY: HIGH]** File Upload Spoofing (Lack of Magic Bytes Scan)

- **File & Line**: [uploads.service.ts:L138-L176](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/uploads/uploads.service.ts#L138-L176)
- **Issue**: The API accepts and verifies file uploads using client-provided `mimeType` arguments without checking the file headers.
- **Risk**: Attackers can upload malicious HTML files containing inline JavaScript (or remote shell scripts) masquerading as images, which will execute in the context of the storage CDN subdomain.
- **Fix**: Enforce magic bytes inspection (content signature verification) on files during upload confirmation.

---

## 7. Dependency & Supply Chain

### **[SEVERITY: MEDIUM]** Outdated Dependencies & High Transit Package Density

- **File & Line**: [package.json](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/package.json)
- **Issue**: The codebase imports complex dependency frameworks containing deep transitive dependency chains.
- **Risk**: Outdated libraries may expose the system to known CVEs.
- **Fix**: Execute standard auditing procedures (e.g., `pnpm audit`) and update packages to safe minor versions.

---

## 8. Infrastructure & Configuration

### **[SEVERITY: MEDIUM]** Permissive SSL Fallbacks

- **File & Line**: [auth.ts:L45-L51](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/lib/auth.ts#L45-L51)
- **Issue**: SSL settings fall back to unencrypted TCP configurations if `DATABASE_SSL` is set to false.
- **Risk**: Database traffic containing sessions and API keys could travel over plaintext channels.
- **Fix**: Disallow plaintext SSL fallbacks in production environments.

---

### **[SEVERITY: MEDIUM]** GraphQL Introspection Enabled in Development Deployments

- **File & Line**: [app.module.ts:L55](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/app.module.ts#L55)
- **Issue**: GraphQL schema introspection is enabled for all non-production environments.
- **Risk**: If dev/staging environments are exposed on public URLs, the database schema and entrypoints are leaked.
- **Fix**: Disable introspection on public preview, staging, and development domains.

---

## Summary & Security Posture Assessment

### Top 5 Issues to Fix Immediately

1. **Unauthenticated MCP Token Fallback Bypass** ([auth.ts](file:///c:/Users/shine/WebProjects/LogyxCode/apps/mcp/src/lib/auth.ts#L19)): Allows any network caller to hijack the default `MCP_TOKEN` identity.
2. **Permissive CORS Wildcard Origin Fallback** ([main.ts](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/main.ts#L12-L16)): Exposes user cookies/sessions to cross-origin attacks when `FRONTEND_URL` is undefined.
3. **Offboarded Member Authorization Bypass** ([uploads.service.ts](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/uploads/uploads.service.ts#L138-L164)): Enables former members to access/edit projects/documents they authored, while locking out active admins/owners.
4. **Global Purge Mutations Privilege Escalation** ([documents.resolver.ts](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/documents/documents.resolver.ts#L343-L346)): Allows any user to trigger global data purges.
5. **Unenforced DTO Class-Validator Rules** ([main.ts](file:///c:/Users/shine/WebProjects/LogyxCode/apps/api/src/main.ts)): Bypasses input validation and sanitization across all NestJS endpoints due to missing global pipe.

### Architectural Security Concerns

- **Lack of Database-Level Access Control (RLS)**: The PostgreSQL database does not implement Row-Level Security. Tenant isolation relies entirely on application-level checks, which are currently prone to developer omissions (as seen in organizations, projects, and folders).
- **Client-Heavy Validation Boundaries**: Critical access decisions and quota calculations depend on values passed from the client, increasing the surface area for tampering.

### Overall Security Posture Rating

**Rating**: **Needs Work**
_Rationale_: While standard frameworks like NestJS, Apollo, and Better Auth are in use, several authorization checks are missing, inconsistent, or configured in a way that allows cross-tenant leaks and auth bypasses. Implementing the recommended fixes will bring the codebase to an **Adequate** or **Strong** posture.
