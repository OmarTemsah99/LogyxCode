## 2024-05-18 — Optimize large document fetching via Prisma select

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban.service.ts, apps/api/src/documents/documents.service.ts
**Learning**: The `Document` model has very large properties `content` and `rawContent`. Fetching this model along with others utilizing Prisma's `include` results in over-fetching large data fields and bloats the transmission size, affecting query latency and memory usage.
**Action**: When fetching documents as relations (e.g., ticket attachments or document links), explicitly use a structured `select` statement containing the subset of required properties rather than `include: true`.
