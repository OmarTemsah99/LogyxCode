## 2024-06-25 — Exclude 'content' from list queries

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.service.ts, apps/web/src/graphql/queries/documents.queries.graphql
**Learning**: Fetching Prisma 'content' (JSON) and 'rawContent' (String) fields via `include: true` or default `findMany` during list queries (like `GetMyDocuments`) causes massive payload bloat, especially when those fields are only needed for the document editor view, not lists or sidebars.
**Action**: Replace `findMany`'s default field selection with an explicit `select` object that omits large unused text/JSON fields. Similarly, remove these fields from the corresponding GraphQL list queries. Fetch full content lazily (e.g. using `useLazyQuery`) only when required by components like the ExportShareDialog.
