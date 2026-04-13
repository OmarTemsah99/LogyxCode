
## 2024-05-18 — IDOR in GraphQL Read Queries

**Type**: pattern
**File(s)**: apps/api/src/documents/documents.resolver.ts
**Vulnerability**: GraphQL read queries (`document`, `documentBySid`, `documentBacklinks`, `documentOutgoingLinks`) were annotated with `@UseGuards(AuthGuard)` but lacked specific authorization checks, allowing any authenticated user to fetch documents they didn't have access to via IDOR.
**Learning**: `@UseGuards(AuthGuard)` only verifies authentication, not authorization. For global resolvers without `@UseGuards(WorkspaceGuard)`, explicit entity-level access checks are necessary to ensure the requesting user has the right to access the entity.
**Prevention**: Always implement explicit authorization checks (like asserting workspace membership) for queries and mutations fetching or modifying resources by ID, and rename generalized checks (e.g. `assertCanEditDocument` -> `assertCanAccessDocument`) so they are semantic for both reads and writes.
