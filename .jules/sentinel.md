# Sentinel Journal

## YYYY-MM-DD — IDOR in Kanban Entity Linking

**Type**: pattern
**File(s)**: apps/api/src/kanban/kanban.resolver.ts
**Vulnerability**: The mutations for linking entities (`linkDocumentToTicket`, `linkFokeraToTicket`, `addTicketAttachment`) verified the user had access to the `ticketId` but failed to verify access to the target (`documentId`, `fokeraId`, `uploadId`). This allowed an attacker to link any arbitrary entity to a ticket they own, and then query that ticket to extract metadata from the linked entities.
**Learning**: Always verify access to BOTH the source and target entities in relation-creating mutations.
**Prevention**: Implemented specific authorization helper methods (`assertCanAccessDocument`, `assertCanAccessFokera`, `assertCanAccessUpload`) and called them before creating the associations.

## 2024-05-24 — IDOR in Bulk Thought Bubble Deletion

**Type**: pattern
**File(s)**: apps/api/src/thought-bubble/thought-bubble.service.ts
**Vulnerability**: The `deleteThoughtBubbles` mutation accepted an array of bubble IDs, but the authorization check only verified permissions against the first element in the array. This allowed an attacker to delete arbitrary thought bubbles they do not own by prepending an ID of a bubble they do own to the array.
**Learning**: In mutations that perform bulk operations over multiple IDs, verifying permissions on a single ID is insufficient and leads to IDOR vulnerabilities.
**Prevention**: Before applying changes in bulk, query all unique parent entities (e.g., boards) corresponding to the requested IDs and perform authorization checks on every affected entity in a `Promise.all` block.

## 2026-05-01 — Missing ThrottlerGuard implementation

**Type**: pattern
**File(s)**: apps/api/src/auth/auth.resolver.ts
**Vulnerability**: Missing rate limits on authentication endpoints like resetPassword and resendVerificationEmail.
**Learning**: Using `@Throttle` alone in NestJS GraphQL does not enforce rate limiting. It requires explicitly applying the `GqlThrottlerGuard` via `@UseGuards(GqlThrottlerGuard)`.
**Prevention**: Always ensure `GqlThrottlerGuard` is included in the `@UseGuards` array alongside `AuthGuard` or used on its own for `@AllowAnonymous()` endpoints when defining `@Throttle` limits.

## 2024-05-24 — Fix IDOR / Data Leak in deletedUploads Endpoint

**Type**: pattern
**File(s)**: apps/api/src/uploads/uploads.resolver.ts, apps/api/src/uploads/uploads.service.ts
**Vulnerability**: The `deletedUploads` GraphQL query was missing `WorkspaceGuard` protection and fetched all deleted uploads globally, exposing data across all workspaces to any authenticated user (IDOR / Data Leakage).
**Learning**: Unlike explicitly scoped queries (e.g. `deletedDocuments`), general queries for shared entities (`Uploads`) can be overlooked. The `Upload` model doesn't directly contain an `organizationId`, making it easier to miss isolation requirements.
**Prevention**: Always enforce `WorkspaceGuard` on endpoints that return lists of soft-deleted resources, and traverse Prisma relations (`project`, `document`, `folder`) to strictly scope queries to the target `workspaceId`.

## 2024-05-24 — IDOR / Data Leak in deletedProjects Endpoint

**Type**: pattern
**File(s)**: apps/api/src/projects/projects.resolver.ts
**Vulnerability**: The `deletedProjects` GraphQL query was missing `WorkspaceGuard` protection. It only used `AuthGuard`, which meant any authenticated user could query deleted projects for any arbitrary workspace (organization) by providing its `workspaceId`.
**Learning**: Similar to the `deletedUploads` issue, general queries that accept a `workspaceId` but fail to enforce `WorkspaceGuard` allow unauthorized access across tenants.
**Prevention**: Always enforce `WorkspaceGuard` on endpoints that return workspace-scoped data (like `deletedProjects`, `deletedUploads`, `deletedDocuments`, etc.) to prevent IDOR and cross-tenant data leakage.

## 2026-05-05 — Prevent IDOR in GraphQL Bulk Operations

**Type**: pattern
**File(s)**: apps/api/src/documents/documents.resolver.ts
**Vulnerability**: The `syncDocumentLinks` mutation checked authorization on the `sourceId` but failed to verify authorization on the `newTargetIds` array, allowing users to link their documents to documents in other workspaces.
**Learning**: In GraphQL mutations that accept an array of target IDs for linking or association, checking authorization only on the parent/source entity is insufficient.
**Prevention**: Always verify authorization on all provided target IDs in bulk operations, for example by mapping over them with `Promise.all` and checking permissions.

## 2025-03-03 — Missing Admin Guards on Entity Restoration

**Type**: pattern
**File(s)**: apps/api/src/projects/projects.resolver.ts, apps/api/src/documents/documents.resolver.ts
**Vulnerability**: Missing RBAC validation. Soft-deleted projects and documents could be restored by regular members because the resolvers did not explicitly fetch and check `organizationId` and the corresponding `member.role`.
**Learning**: The underlying service methods (`restoreDocument`, `restoreProject`) did not check user roles, only returning the data. Resolvers must fetch the relationship graph (e.g., via nested Prisma select statements) to verify that the user's role allows the mutation.
**Prevention**: Always cross-reference user requests with `Prisma.member.findFirst` when performing administrative mutations, and verify `role === 'admin' || role === 'owner'` in the GraphQL Resolver layer.
## 2025-05-08 — IDOR in Unlink/Remove Mutations

**Type**: pattern
**File(s)**: apps/api/src/kanban/kanban.resolver.ts
**Vulnerability**: GraphQL mutations that removed relationships (e.g., `unlinkDocumentFromTicket`, `removeTicketAttachment`) only verified user access to the parent entity (`ticketId`), missing checks for the target entities being unlinked (`documentId`, `uploadId`). This is a common pattern where developers focus on the primary object but forget to protect the associated objects during deletion/unlinking.
**Learning**: In GraphQL mutations that link or unlink multiple entities, authorization guards must explicitly verify access to *all* target entities being linked/unlinked, not just the parent entity.
**Prevention**: Always apply `assertCanAccessX` or similar guards to every ID parameter provided to a mutation, whether it's an add, update, or remove operation.

## 2024-05-24 — Fix IDOR in ThoughtsBoard Import

**Type**: pattern
**File(s)**: apps/api/src/thoughts-board/thoughts-board.service.ts
**Vulnerability**: Insecure Direct Object Reference (IDOR) where the `importFromPersonalBoard` service method did not authorize whether the requesting user actually had permission to mutate the target project ID they supplied.
**Learning**: Mutative operations that accept abstract target identifiers (like `targetProjectId`) must re-verify that the authenticated user possesses edit or write access to the targeted entity before proceeding with the operation, even if the source data belongs to them.
**Prevention**: Ensure authorization validation (e.g. `checkEditPermission`) is invoked on any destination object in import/export workflows.

## 2025-05-08 — Memory leak in WsAuthService token store
**Type**: pattern
**File(s)**: apps/api/src/auth/ws-auth.service.ts
**Vulnerability**: Unbounded Map growth in memory when short-lived authentication tokens are generated but never used/acknowledged. Malicious users could generate many tokens to cause Out-Of-Memory (OOM) crashes.
**Learning**: Short-lived, in-memory stores must have active cleanup mechanisms (like `setTimeout`) in addition to passive ones (like expiration checks during retrieval) to prevent exhaustion attacks.
**Prevention**: Always implement automatic eviction or TTL for in-memory collections that grow based on user input.

## 2026-05-16 — IDOR / Data Leak in myFokeras Endpoint

**Type**: pattern
**File(s)**: apps/api/src/fokera/fokera.resolver.ts
**Vulnerability**: The `myFokeras` GraphQL query was missing `WorkspaceGuard` protection. It only used `AuthGuard`, which meant any authenticated user could query fokeras for any arbitrary workspace (organization) by providing its `workspaceId`.
**Learning**: Similar to the `deletedUploads` and `deletedProjects` issues, general queries that accept a `workspaceId` but fail to enforce `WorkspaceGuard` allow unauthorized access across tenants.
**Prevention**: Always enforce `WorkspaceGuard` on endpoints that return workspace-scoped data (like `myFokeras`, `deletedProjects`, `deletedUploads`, `deletedDocuments`, etc.) to prevent IDOR and cross-tenant data leakage.

## 2025-10-24 — IDOR / Data Leak in resolveResource Endpoint

**Type**: pattern
**File(s)**: apps/api/src/search/search.service.ts
**Vulnerability**: The `resolveResource` GraphQL query was missing `WorkspaceGuard` protection and didn't check the `userId` / `orgIds` when resolving an item by its direct `id` (using `looksLikeId(hint)`). It just did a plain `prisma.project.findFirst({ where: { id: hint } })` or `prisma.document.findFirst({ where: { id: hint } })` or `prisma.organization.findUnique({ where: { id: hint } })`. This means an attacker could leak the names of projects, documents, tickets, folders, and organizations that they don't have access to, as long as they provide the ID as the hint. Furthermore, `workspaceId` was passed into `resolveResource` to scope the query and if a `workspaceId` was provided but the user wasn't a member of it, it would skip authorization checks and search within it.
**Learning**: Unlike explicitly scoped queries (e.g. `deletedDocuments`), general queries for shared entities (`resolveResource`) can be overlooked. The `workspaceId` wasn't being validated against the user's actual `orgIds` before being used to scope the query, and `findFirst`/`findUnique` calls by ID didn't include the `organizationId: { in: orgIds }` condition.
**Prevention**: Always validate that the user is a member of the provided `workspaceId` (or restrict to `getUserOrgIds(userId)`) and ensure that every Prisma query, even those matching by direct ID, includes the `organizationId` constraint to restrict access to allowed workspaces.

## 2026-05-26 — IDOR in Fokera Deletion

**Type**: pattern
**File(s)**: apps/api/src/fokera/fokera.service.ts
**Vulnerability**: An empty array bypass for Prisma `in` queries allowed skipping authorization checks when permissions were tied to the fetched array contents rather than explicitly checking the provided contextual identifiers.
**Learning**: If a method accepts an array of identifiers AND a contextual identifier (like a board or project ID) to apply an action to, authorization must explicitly validate the contextual identifier independent of the array contents, because the array could be empty.
**Prevention**: Always perform authorization checks against the provided target container ID directly, rather than extracting it dynamically from the items fetched via a potentially empty array.
