---
trigger: model_decision
description: Apply when editing Prisma 8 contract or migrations, database repositories, Postgres/SQLite/MySQL/MongoDB adapters, soft-delete Trash, sync outbox/changes, or BoardElement encryption.
---

# LogyxCode – Database & Persistence Rules (`Prisma, 4-DB Parity & Encryption`)

## 1. Absolute Authority & Single Source of Truth

> [!CRITICAL]
> **Rule §4 is Non-Overridable:**
> `apps/api/prisma8/contract.prisma` is the sole source of truth for the PostgreSQL database structure.
> You must **NEVER** modify `contract.prisma` silently, without prior explicit approval, a detailed migration plan, and an impact analysis.

---

## 2. Four-Database Adapter Parity

LogyxCode maintains persistence parity behind `@logyx/core` repository and `UnitOfWork` ports across four database adapters:

| Adapter Package                 | Engine / Runtime | Key Capabilities & Notes                                                                      |
| :------------------------------ | :--------------- | :-------------------------------------------------------------------------------------------- |
| `@logyx/adapter-prisma-postgres`| PostgreSQL       | Primary cloud API persistence via Prisma 8 (`contract.prisma`).                               |
| `@logyx/adapter-sqlite`         | SQLite (WAL)     | Local-first Node & Tauri desktop persistence with `documents_fts` FTS5 virtual table + triggers and `sync_outbox`. |
| `@logyx/adapter-mysql`          | MySQL            | Relational adapter implementing `@logyx/core` repositories, migrations, and query executor.   |
| `@logyx/adapter-mongodb`        | MongoDB          | Document adapter implementing `@logyx/core` repositories and migrations.                      |

- When proposing an approved schema/contract change, keep repository port contracts and all four adapters aligned (including adapter migrations and contract tests).

---

## 3. Schema Change Protocol

Any proposed database schema change is treated as a high-risk breaking change. Before touching `contract.prisma`, you MUST present:

1. **Change Motivation**: Clear explanation of why the change is required and what feature it supports.
2. **Data Impact Analysis**:
   - Are existing columns renamed, dropped, or converted?
   - Will backfill migrations or data conversions be needed?
3. **Code Impact Analysis**:
   - Which services, resolvers, DTOs, and frontend queries will be affected?
   - What needs to be updated after `prisma contract emit` and `pnpm codegen`?
4. **Rollback Plan**:
   - Exact SQL or migration steps to revert the database safely without data loss if issues occur.

---

## 4. Data Modeling Conventions

1. **Identifiers**:
   - Use `cuid()` for primary keys by default (e.g. `@id @default(cuid())`).
   - Use integer short IDs (`sid Int @unique @default(autoincrement())`) only when human-readable/clean URL routing is specifically required (e.g., `Document.sid`).
2. **Soft Deletes & Unified Trash**:
   - Primary user-facing resources (`Project`, `Folder`, `Document`, `Upload`) utilize the soft-delete pattern:
     ```prisma
     deletedAt DateTime? // null = active, set = deleted
     ```
   - `Upload` participates in the unified Trash lifecycle alongside `Project`, `Folder`, and `Document` (`deletedAt`, optional `folderId` / `projectId` / `documentId` associations) for list, restore, and permanent deletion flows.
   - **Mandatory Filter**: All queries must filter by `{ deletedAt: null }` unless explicitly querying trash/recovery endpoints.
3. **Sync & Outbox Models**:
   - **`SyncCursor`**: Tracks per-device pull cursor state with a unique constraint on `[workspaceId, deviceId]` and index on `[userId, workspaceId]`.
   - **`SyncChange`**: Append-oriented workspace change log scoped to `workspaceId` backing `pullSyncChanges` and `syncChangesAvailable` subscriptions.
   - **`SyncOutbox` (`sync_outbox`)**: SQLite-side offline mutation queue (`SqliteOutboxAdapter` in `@logyx/adapter-sqlite`, indexed on `(workspaceId, status, createdAt)`) tracking pending local mutations pushed to the cloud API.
4. **Field-Level Encryption (`BoardElement.data`)**:
   - `BoardElement.data` MUST be encrypted at rest with AES-256-GCM via `@logyx/core`'s `CryptoPort` (`encryptJson` / `decryptJson`) inside the `board-elements` plugin.
   - Cloud API uses `EnvelopeCipher` (`apps/api/src/common/crypto/envelope-cipher.ts`, AES-256-GCM KEK/DEK envelope encryption); desktop uses `WebCryptoAesGcmAdapter` backed by the OS-keychain master key. Never bypass `CryptoPort` to persist plaintext `BoardElement.data`.
5. **Indexing Standards**:
   - Every foreign key relation must have an index (`@@index([authorId])`, `@@index([projectId])`).
   - High-frequency query filters must be indexed (e.g., `@@index([userId, projectId])`, `@@index([docId, createdAt(sort: Desc)])`).
   - Composite unique constraints must prevent duplicate relations (e.g., `@@unique([userId, documentId])` for bookmarks).
6. **Timestamps**:
   - Every entity must include `createdAt DateTime @default(now())` and `updatedAt DateTime @updatedAt`.

---

## 5. Migration & Command Rules

> [!WARNING]
> Always execute database commands inside `apps/api`. Never execute from the monorepo root.

| Action | Command (Cwd: `apps/api`) | Notes |
| :--- | :--- | :--- |
| Generate Contract / Client | `pnpm db:generate` | Runs `prisma contract emit`. Run after any schema/contract edit. |
| Development Migration Plan | `pnpm db:migrate` | Runs `prisma migration plan`. |
| Production Migration Deploy | `pnpm db:migrate:prod` | Runs `prisma db migrate --advance-ref db`. |
