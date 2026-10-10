---
trigger: always_on
---

# LogyxCode – Database & Persistence Rules (`Prisma & PostgreSQL`)

## 1. Absolute Authority & Single Source of Truth

> [!CRITICAL]
> **Rule §4 is Non-Overridable:**
> `apps/api/prisma/schema.prisma` is the sole source of truth for the database structure.
> You must **NEVER** modify `schema.prisma` silently, without prior explicit approval, a detailed migration plan, and an impact analysis.

---

## 2. Schema Change Protocol

Any proposed database schema change is treated as a high-risk breaking change. Before touching `schema.prisma`, you MUST present:

1. **Change Motivation**: Clear explanation of why the change is required and what feature it supports.
2. **Data Impact Analysis**:
   - Are existing columns renamed, dropped, or converted?
   - Will backfill migrations or data conversions be needed?
3. **Code Impact Analysis**:
   - Which services, resolvers, DTOs, and frontend queries will be affected?
   - What needs to be updated after `prisma generate` and `pnpm codegen`?
4. **Rollback Plan**:
   - Exact SQL or migration steps to revert the database safely without data loss if issues occur.

---

## 3. Data Modeling Conventions

1. **Identifiers**:
   - Use `cuid()` for primary keys by default (e.g. `@id @default(cuid())`).
   - Use integer short IDs (`sid Int @unique @default(autoincrement())`) only when human-readable/clean URL routing is specifically required (e.g., `Document.sid`).
2. **Soft Deletes**:
   - Primary user-facing resources (`Project`, `Folder`, `Document`, `Upload`) utilize the soft-delete pattern:
     ```prisma
     deletedAt DateTime? // null = active, set = deleted
     ```
   - **Mandatory Filter**: All queries must filter by `{ deletedAt: null }` unless explicitly querying trash/recovery endpoints.
3. **Indexing Standards**:
   - Every foreign key relation must have an index (`@@index([authorId])`, `@@index([projectId])`).
   - High-frequency query filters must be indexed (e.g., `@@index([userId, projectId])`, `@@index([docId, createdAt(sort: Desc)])`).
   - Composite unique constraints must prevent duplicate relations (e.g., `@@unique([userId, documentId])` for bookmarks).
4. **Timestamps**:
   - Every entity must include `createdAt DateTime @default(now())` and `updatedAt DateTime @updatedAt`.

---

## 4. Migration & Command Rules

> [!WARNING]
> Always execute database commands inside `apps/api`. Never execute from the monorepo root.

| Action | Command (Cwd: `apps/api`) | Notes |
| :--- | :--- | :--- |
| Generate Client | `pnpm db:generate` | Runs `prisma generate`. Run after any schema edit. |
| Development Migration | `pnpm db:migrate` | Runs `prisma migrate dev`. Prompts for migration name. |
| Production Deploy | `pnpm db:migrate:prod` | Runs `prisma migrate deploy`. |
| Push Schema (No Migration) | `pnpm db:push` | Use only for prototyping; prohibited in production. |
