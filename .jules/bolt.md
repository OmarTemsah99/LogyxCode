## 2024-05-18 — Optimize large document fetching via Prisma select

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban.service.ts, apps/api/src/documents/documents.service.ts
**Learning**: The `Document` model has very large properties `content` and `rawContent`. Fetching this model along with others utilizing Prisma's `include` results in over-fetching large data fields and bloats the transmission size, affecting query latency and memory usage.
**Action**: When fetching documents as relations (e.g., ticket attachments or document links), explicitly use a structured `select` statement containing the subset of required properties rather than `include: true`.

## 2024-04-16 — Replaced include with select in authorization check

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.resolver.ts
**Learning**: Discovered that `assertCanAccessDocument` was using `include: { project: true }` to fetch the entire document, including potentially massive `content` and `rawContent` columns (megabytes in size). This was unnecessarily pulling large payloads over the network for every document mutation and query just to perform an authorization check based on `project.organizationId`.
**Action**: Replaced `include: { project: true }` with `select: { id: true, projectId: true, project: { select: { organizationId: true } } }` to eliminate overfetching. Always check helper functions used across multiple resolvers for hidden data fetching inefficiencies.
