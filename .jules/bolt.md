## 2024-04-16 — Replaced include with select in authorization check

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.resolver.ts
**Learning**: Discovered that `assertCanAccessDocument` was using `include: { project: true }` to fetch the entire document, including potentially massive `content` and `rawContent` columns (megabytes in size). This was unnecessarily pulling large payloads over the network for every document mutation and query just to perform an authorization check based on `project.organizationId`.
**Action**: Replaced `include: { project: true }` with `select: { id: true, projectId: true, project: { select: { organizationId: true } } }` to eliminate overfetching. Always check helper functions used across multiple resolvers for hidden data fetching inefficiencies.
