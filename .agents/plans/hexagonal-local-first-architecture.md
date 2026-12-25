# Plan: Hexagonal Local-First Backend & Dynamic Plugin Kernel Architecture

| Field        | Value                             |
| :----------- | :-------------------------------- |
| Status       | ✅ Phases 1–4 (Waves 4A–4C) completed – Ready for user review & live OS smoke test |
| Branch       | `staging`                         |
| Owner        | @OmarTemsah99                     |
| Created      | 2026-12-24                        |
| Last updated | 2026-12-25                        |

> Living document. Update the **Progress log** (§8) and phase status table whenever work lands, and record new architectural decisions in §0.

> [!IMPORTANT]
> Every phase that modifies `apps/api/prisma8/contract.prisma` (Phase 3), alters auth behavior, adds dependencies, or introduces environment variables requires explicit approval under Rules §4, §5, and §8.

---

## 0. Decisions so far

| #   | Decision                                                                                                                                                                                   |
| :-- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Framework-agnostic Core Kernel (`@logyx/core`)**: Pure TypeScript domain, ports, command/query bus, and plugin kernel with zero NestJS, Prisma, Supabase, or Node FS deps.               |
| D2  | **Capability-gated dynamic plugins**: First-party domains and future third-party plugins register through `LogyxKernel` with explicit declared `permissions` and hooks.                    |
| D3  | **ActorContext separation**: Better Auth remains the sole server authentication system (Rule §5); offline desktop mode resolves a local-owner profile via an identity port.                |
| D4  | **Zero `contract.prisma` edits in Phase 1**: Pilot migrations reuse the existing PostgreSQL schema verbatim via `@logyx/adapter-prisma-postgres`.                                          |
| D5  | **Driver-agnostic SQLite adapter (`@logyx/adapter-sqlite`)**: Targets a minimal 3-method `SqliteExecutor` so `node:sqlite` (Node/tests) and Rust `rusqlite` (Tauri IPC) share one adapter. |
| D6  | **Default-preserving env switches**: All 11 adapter driver env vars default to current production behavior (Prisma Postgres, Supabase, Resend, AES-256-GCM, BlockNote).                                  |
| D7  | **Sync-ready mutations from day 1**: Commands declaring `syncEntity` automatically append change records to `OutboxPort` (no-op in Phase 1, cloud sync driver in Phase 3).                               |
| D8  | **No circular package dependencies**: `@logyx/adapters-infra` depends only on `@logyx/core`; DB adapters use `@logyx/adapters-infra` as a devDependency only for E2E tests.                               |
| D9  | **Multi-DB persistence parity (4 engines)**: `@logyx/core` ports and `defineRepositoryContractTests` are verified live against PostgreSQL 19.0, SQLite (`node:sqlite`), MySQL 9.7.4, and MongoDB 9.0.9 (`rs0`). |

---

## 1. Architecture overview

The hexagonal architecture isolates LogyxCode business rules from cloud infrastructure so the same core kernel can run on:

1. **Cloud / Self-Hosted Server (`apps/api`)**: NestJS 12 + Apollo GraphQL + Better Auth + Prisma 8 PostgreSQL + Supabase Storage.
2. **Local-First Node Mode (`apps/api` with driver flags)**: Local SQLite database + filesystem blob storage (`LocalBlobTransportController`).
3. **Offline Desktop App (`apps/desktop`, Phase 4)**: Tauri v2 + Rust `rusqlite` IPC + native filesystem + OS Keychain + optional cloud sync.

### 1.1 Hexagonal topology

```mermaid
flowchart TD
    subgraph hosts["Host Runtimes & Transports"]
        api["apps/api (NestJS 12, Apollo GraphQL, Better Auth)"]
        gateway["PluginGatewayResolver & CoreModule"]
        localCtrl["LocalBlobTransportController (when STORAGE_DRIVER=local-fs)"]
        desktop["apps/desktop (Phase 4: Tauri v2 Host)"]
    end

    subgraph core["@logyx/core (Framework-Agnostic Kernel)"]
        kernel["LogyxKernel (Command & Query Bus, Lifecycle, Hooks)"]
        guard["CapabilityGuard (Permission Enforcement)"]
        plugins["First-Party & Dynamic Plugins (uploads, bookmarks, documents, ...)"]
        ports["Ports (Repositories, Blob, Mail, EventBus, Crypto, DocFormat, PluginStorage, Outbox, Identity)"]
        domain["Pure Domain Logic (file-signature, knowledge-graph, workspace-policy)"]
        kernel --> guard
        kernel --> plugins
        plugins --> domain
        plugins --> ports
    end

    subgraph adapters["Swappable Adapter Packages"]
        pg["@logyx/adapter-prisma-postgres (Prisma 8 Repositories)"]
        sqlite["@logyx/adapter-sqlite (3-method SqliteExecutor)"]
        mysql["@logyx/adapter-mysql (mysql2/promise Pool)"]
        mongo["@logyx/adapter-mongodb (MongoDB Driver + rs0 Tx)"]
        infra["@logyx/adapters-infra (Supabase/LocalFS/Memory Blobs, Resend/Noop Mail, AES-GCM/Noop Crypto, BlockNote/Markdown, Memory Events, PluginStorage, LocalIdentity)"]
    end

    subgraph backing["Backing Stores & Services"]
        postgres[("PostgreSQL 19.0 (contract.prisma)")]
        sqlitedb[("SQLite (.db / :memory: + FTS5)")]
        mysqldb[("MySQL 9.7.4 (InnoDB + FULLTEXT)")]
        mongodb[("MongoDB 9.0.9 (rs0 + $text)")]
        supa["Supabase Storage & Resend API"]
        fs["Device Filesystem Blobs"]
    end

    api --> gateway
    api --> localCtrl
    gateway --> kernel
    localCtrl --> infra
    desktop --> kernel

    ports -.-> pg
    ports -.-> sqlite
    ports -.-> mysql
    ports -.-> mongo
    ports -.-> infra

    pg --> postgres
    sqlite --> sqlitedb
    mysql --> mysqldb
    mongo --> mongodb
    infra --> supa
    infra --> fs
```

### 1.2 Packages and boundaries

| Package                          | Path                               | Role                                                                                                                                                                                                                                                         |
| :------------------------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@logyx/core`                    | `packages/core`                    | `LogyxKernel`, Command/Query Bus, hook pipeline, `CapabilityGuard`, pure domain helpers, all port interfaces, pilot plugins, and reusable repository contract test suite.                                                                                    |
| `@logyx/adapter-prisma-postgres` | `packages/adapter-prisma-postgres` | PostgreSQL repository implementations backed by the existing Prisma 8 contract (zero schema changes in Phase 1).                                                                                                                                             |
| `@logyx/adapter-sqlite`          | `packages/adapter-sqlite`          | Driver-agnostic SQLite repository, migration, `PluginStoragePort`, and `OutboxPort` adapter over a 3-method `SqliteExecutor` (`node:sqlite` driver + future Tauri IPC driver, FTS5 search).                                                                  |
| `@logyx/adapter-mysql`           | `packages/adapter-mysql`           | MySQL 9 repository, migration, `PluginStoragePort`, and `OutboxPort` adapter over `mysql2/promise` (InnoDB `utf8mb4_unicode_ci`, savepoint-safe nested tx, `FULLTEXT`).                                                                                      |
| `@logyx/adapter-mongodb`         | `packages/adapter-mongodb`         | MongoDB 9 repository, index, `PluginStoragePort`, and `OutboxPort` adapter over replica-set ACID sessions (`AsyncLocalStorage` nested tx, sparse unique indexes, `$text`).                                                                                   |
| `@logyx/adapters-infra`          | `packages/adapters-infra`          | Infrastructure adapters: blobs (`supabase`, `local-fs`, `memory`), mail (`resend`, `noop`), events (`memory`), doc-format (`blocknote`, `plain-markdown`), crypto (`aes-gcm`, `noop`), `plugin-storage` (`memory`, `local-fs`), and `identity/local-device`. |

> [!NOTE]
> `@logyx/core` enforces hexagonal isolation via ESLint `no-restricted-imports`, forbidding `@nestjs/*`, `@prisma/*`, `@supabase/*`, `resend`, `pg`, `better-auth`, `@blocknote/*`, `express`, `graphql`, `next`, `react`, `node:fs`, and `node:path`.

### 1.3 Key kernel concepts

- **`LogyxKernel`**: Manages plugin lifecycle (`registerPlugin`, `boot`, `shutdown`, `enablePlugin`, `disablePlugin`, `unregisterPlugin`, `listPlugins`), Zod-validated `executeCommand` / `executeQuery`, and wildcard/targeted hooks (`before`, `after`, `onError`).
- **Capability-Gated Plugins**: Every `LogyxPlugin` declares explicit `permissions` (`PluginCapability`). Plugin setup contexts wrap ports behind `CapabilityGuard`, throwing `CapabilityDeniedError` if an undeclared capability is invoked.
- **`PluginStoragePort`**: Key-value / record storage scoped strictly by `{ workspaceId, pluginId, namespace }` so dynamic plugins persist state without mutating core relational tables.
- **`OutboxPort`**: Append-only mutation log capturing pending sync records (`append`, `listPending`, `markSynced`). `LogyxKernel` records outbox entries automatically for commands declaring `syncEntity`. Defaults to `NoopOutboxAdapter` in cloud-only mode.
- **`ActorContext`**: Normalized caller context passed into every command/query. On `apps/api`, `ActorContext` is constructed exclusively from Better Auth sessions/API keys (Rule §5); on offline desktop runtimes, it resolves a local-owner profile via `identity/local-device`.

---

## 2. Command & query execution pipeline

```mermaid
sequenceDiagram
    participant Client as "Client / Transport (GraphQL, MCP, Desktop)"
    participant Host as "Host Bridge (CoreModule / PluginGatewayResolver)"
    participant Kernel as "LogyxKernel"
    participant Guard as "CapabilityGuard"
    participant Hooks as "Hook Registry (before / after / onError)"
    participant Plugin as "Plugin Handler"
    participant Repo as "Repository & Ports (PG / SQLite / Infra)"
    participant Outbox as "OutboxPort"

    Client->>Host: "Request + Auth (Better Auth or Local Owner)"
    Host->>Kernel: "executeCommand / executeQuery (input, ActorContext)"
    Kernel->>Kernel: "Validate plugin enabled & Zod input schema"
    Kernel->>Guard: "Verify declared permissions for scoped context"
    Kernel->>Hooks: "Run before:<name> and before:* hooks"
    Kernel->>Plugin: "Invoke handler (validated input, guarded ctx, actor)"
    Plugin->>Repo: "Persist / read / publish events / encrypt"
    alt Handler succeeds
        Repo-->>Plugin: "Typed result"
        Plugin-->>Kernel: "Command / Query output"
        opt Command declares syncEntity
            Kernel->>Outbox: "append(sync record)"
        end
        Kernel->>Hooks: "Run after:<name> and after:* hooks"
        Kernel-->>Host: "Typed output"
    else Handler throws
        Kernel->>Hooks: "Run onError:<name> and onError:* hooks"
        Kernel-->>Host: "Propagated typed error"
    end
    Host-->>Client: "Response payload"
```

---

## 3. Future desktop bridge (Tauri v2 + Rust `rusqlite`)

`@logyx/adapter-sqlite` isolates all SQL dialect, repository, and migration logic behind a minimal 3-method `SqliteExecutor` contract (statement execution, parameterized query, and atomic transaction). In Phase 4, `apps/desktop` plugs in a Tauri IPC executor backed by Rust `rusqlite` without changing `@logyx/core` or plugin code.

```mermaid
flowchart LR
    subgraph ui["Tauri WebView (Next.js / TS Runtime)"]
        kernel["@logyx/core (LogyxKernel + Plugins)"]
        sqliteAdapter["@logyx/adapter-sqlite"]
        exec["SqliteExecutor (3-method IPC interface)"]
        blobClient["Blob & Vault Client (logyx-blob://)"]
        kernel --> sqliteAdapter
        sqliteAdapter --> exec
        kernel --> blobClient
    end

    subgraph rust["Rust Host Process (apps/desktop)"]
        ipc["Tauri IPC Commands"]
        rusqlite["rusqlite Connection Pool & Migrations"]
        nativefs["Native FS & logyx-blob:// Protocol"]
        keychain["OS Keychain (KeyManagementPort)"]
        sync["Background Sync Daemon"]
        watcher["Optional Markdown Vault Mirror / Watcher"]
        ipc --> rusqlite
        ipc --> nativefs
        ipc --> keychain
        sync --> rusqlite
        sync --> nativefs
        watcher --> rusqlite
    end

    subgraph cloud["Remote Cloud (apps/api)"]
        api["GraphQL Sync & Auth (Better Auth)"]
    end

    exec --> ipc
    blobClient --> nativefs
    sync --> api
```

---

## 4. Environment configuration

All 11 optional adapter variables are documented in [apps/api/.env.example](../../apps/api/.env.example) (Section 8) and registered in [turbo.json](../../turbo.json) (`globalEnv`). Omitting them preserves existing production behavior.

| Variable               | Values / Format                                               | Default                                  | Purpose                                                                         |
| :--------------------- | :------------------------------------------------------------ | :--------------------------------------- | :------------------------------------------------------------------------------ |
| `DB_DRIVER`            | `"prisma-postgres"` \| `"sqlite"` \| `"mysql"` \| `"mongodb"` | `"prisma-postgres"`                      | Selects primary persistence adapter.                                            |
| `LOCAL_SQLITE_PATH`    | File path or `":memory:"`                                     | `"./.logyx-data/logyx.db"` (when sqlite) | SQLite database location when `DB_DRIVER=sqlite`.                               |
| `MYSQL_URL`            | MySQL connection URI                                          | `""` (required when `DB_DRIVER=mysql`)   | MySQL connection string when `DB_DRIVER=mysql`.                                 |
| `MONGODB_URL`          | MongoDB connection URI                                        | `""` (required when `DB_DRIVER=mongodb`) | MongoDB connection string when `DB_DRIVER=mongodb`.                             |
| `MONGODB_DB_NAME`      | Database name string                                          | `"logyxcode"`                            | Target MongoDB database name when `DB_DRIVER=mongodb`.                          |
| `STORAGE_DRIVER`       | `"supabase"` \| `"local-fs"` \| `"memory"`                    | `"supabase"`                             | Selects blob storage adapter.                                                   |
| `LOCAL_STORAGE_DIR`    | Directory path                                                | `"./.logyx-data/blobs"`                  | Filesystem root directory for blobs when `STORAGE_DRIVER=local-fs`.             |
| `LOCAL_STORAGE_SECRET` | Random secret string                                          | Falls back to `BETTER_AUTH_SECRET` (dev) | HMAC secret for signing local upload/download URLs (`STORAGE_DRIVER=local-fs`). |
| `MAIL_DRIVER`          | `"resend"` \| `"noop"`                                        | `"resend"` (when `RESEND_API_KEY` set)   | Selects transactional mail adapter.                                             |
| `CRYPTO_DRIVER`        | `"aes-gcm"` \| `"noop"`                                       | `"aes-gcm"`                              | Selects per-tenant encryption adapter.                                          |
| `DOC_FORMAT_DRIVER`    | `"blocknote"` \| `"plain-markdown"`                           | `"blocknote"`                            | Selects document serialization and mention/image extraction adapter.            |

---

## 5. Phased roadmap & status

| Phase                                          | Status         | Primary Deliverables                                                                                                                                                                                                                                                                | Exit Criteria                                                                                 |
| :--------------------------------------------- | :------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| **Phase 1: Core Kernel, 4-DB Adapters & Pilot Migrations** | ✅ Completed | `@logyx/core`, `@logyx/adapters-infra`, `@logyx/adapter-sqlite`, `@logyx/adapter-prisma-postgres`, `@logyx/adapter-mysql`, `@logyx/adapter-mongodb`, `CoreModule` (4 drivers), `PluginGatewayResolver`, conditional `LocalBlobTransportController`, pilot plugins (`uploads`, `bookmarks`, `documents`), live 4-DB contract tests, dynamic plugin E2E proof | Zero `contract.prisma` edits; all 4 DB engines pass shared contract suite (0 skipped); `apps/api` pilot modules decoupled & green. |
| **Phase 2: Remaining Core Plugins**            | ✅ **COMPLETE** (Waves 2A–2D ✅) | Migrate `projects`, `folders`, `organizations`, `kanban`, `thoughts-board`/`board-elements`/`fokera`/`thought-bubble`, `notifications`, `search` (with SQLite FTS5), `api-keys`, `users`                                                                                            | Full `apps/api` boots and operates locally on `DB_DRIVER=sqlite STORAGE_DRIVER=local-fs` (`sqlite-local-boot.spec.ts` passing). |
| **Phase 3: Bidirectional Sync & Cloud Schema** | ✅ **COMPLETE** (pending Render dashboard check, commit & push) | `PluginRecord`, `SyncCursor`, `SyncChange` added to `contract.prisma` (`ec3cfc4`); migration graph closed (`align_desc_indexes`: `343abd9 → 1bc4cb5`, `phase3_sync_engine`: `1bc4cb5 → ec3cfc4`); `core.sync` + `SyncReplicator` + LWW/block-op/board-element conflict resolution + `sync.claimWorkspace`; 4-DB parity + `apps/api/src/sync` GraphQL facade + SQLite multi-device E2E | Independent E2E passed across all 9 workspaces (100/100 suites, 875/875 tests, 0 skipped, 0 errors & 0 warnings); `prisma db migrate --dry-run` exits `0` against shared Supabase (`1bc4cb5 → ec3cfc4` pending only); ready for commit/push → Render deploy → Phase 4. |
| **Phase 4: Rust Desktop App (Tauri v2)**       | ✅ **COMPLETE** (Waves 4A–4C ✅) | **Wave 4A (`5f6e909`):** `apps/desktop` Tauri v2 Rust host (`rusqlite`, `logyx-blob://`, OS Keychain, `notify` Markdown vault watcher, 20 IPC commands + `vault:file-changed`, IPC tx lock, transparent official logo). **Wave 4B (`3e9e9b3`):** `@logyx/desktop-runtime` (browser-safe runtime + in-process GraphQL schema/executor/Apollo Link) + full `apps/web` dual SSR/static-export UI wired behind `isTauriRuntime()` / env flags with zero Node.js sidecar. **Wave 4C (uncommitted):** Discord-style 2-pane unified Settings modal (`Cmd+,`), global slim scrollbars, `LOCAL_UNLIMITED`, native folder picker (`tauri-plugin-dialog 2.9.0`), persistent storage config + hot-swappable SQLite/Blob roots (23 IPC commands), Tauri CORS + `set-auth-token` exposure, and 1-click Keychain-backed Postgres/Cloud Sign-In & Sync. | Wave 4A: 19/19 Rust + clippy `-D warnings` + `cargo build`. Wave 4B: 56/56 Turbo tasks (130 passed / 3 skipped suites, 915 passed / 117 skipped tests). Wave 4C: `@logyx/desktop-runtime` 8/8 (44/44, 92.14% stmts), `apps/api` 66/66 (556/556, 84.16% stmts), `apps/web` 17/17 (90/90, 84.04% stmts) + dual builds, `apps/desktop` 26/26 Rust + 1/1 TS (2/2), Turbo CI **56/56 tasks** across 18 packages (**132 passed / 3 skipped suites, 935 passed / 117 skipped tests**). |

### Detailed phase scope

#### Phase 1 – Core Kernel, 4-DB Adapters & Pilot Migrations (Completed)

- Implemented `@logyx/core` (`LogyxKernel`, capability guard, plugin-aware hook enable/disable gating, `PluginStoragePort`, `OutboxPort`, domain helpers, pilot plugins `uploads` / `bookmarks` / `documents`, and `defineRepositoryContractTests`).
- Implemented `@logyx/adapters-infra` plus all 4 persistence adapters: `@logyx/adapter-sqlite` (`node:sqlite` + `TauriIpcExecutor` + FTS5), `@logyx/adapter-prisma-postgres`, `@logyx/adapter-mysql` (`mysql2/promise` + InnoDB + `FULLTEXT`), and `@logyx/adapter-mongodb` (`rs0` ACID sessions + `$text`).
- Wired `CoreModule` (supporting `DB_DRIVER` = `prisma-postgres | sqlite | mysql | mongodb`), `PluginGatewayResolver`, and conditional `LocalBlobTransportController` (`STORAGE_DRIVER=local-fs`) inside `apps/api`, preserving GraphQL contracts and Better Auth guards.
- Decoupled `apps/api/src/uploads`, `apps/api/src/bookmarks`, `apps/api/src/documents`, `MailService`, `pubSub` (`sharedEventBus`), and `auth.ts` onto kernel/port abstractions with zero `contract.prisma` or `.env` edits.
- Verified live across PostgreSQL 19.0, SQLite (`node:sqlite`), MySQL 9.7.4, and MongoDB 9.0.9 (`rs0`) with 0 skipped tests.

### Verified Phase 1 4-Database Live Matrix & Package Verification

Local isolated test database documentation (ports, URIs, GUI instructions, start/stop commands, and local Supabase `auth.uid()` shim notes): `/Users/omartemsah/logyxcode-test-dbs/README.md`.

| Package / Module                   | Backend / Scope                                                              | Suites / Tests                       | Coverage (Stmts / Branch / Funcs / Lines)       | Status |
| :--------------------------------- | :--------------------------------------------------------------------------- | :----------------------------------- | :---------------------------------------------- | :----- |
| `@logyx/core`                      | Kernel, capability guard, hooks, domain helpers, 3 pilot plugins             | 6/6 suites, 21/21 passed             | 89.38% / 76.83% / 84.86% / 89.38%               | ✅     |
| `@logyx/adapters-infra`            | Blobs, mail, events, doc-format, crypto, plugin-storage, identity            | 7/7 suites, 25/25 passed             | 78.89% / 78.04% / 93.93% / 78.89%               | ✅     |
| `@logyx/adapter-sqlite`            | Native `node:sqlite` + FTS5 + `TauriIpcExecutor` + E2E                       | 2/2 suites, 15/15 passed             | 95.29% / 78.92% / 92.24% / 95.29%               | ✅     |
| `@logyx/adapter-prisma-postgres`   | Live **PostgreSQL 19.0** (`127.0.0.1:5439/logyxcode_test`) + unit            | 2/2 suites, 23/23 passed (0 skipped) | 91.43% / 87.83% / 98.98% / 91.43%               | ✅     |
| `@logyx/adapter-mysql`             | Live **MySQL 9.7.4** (`127.0.0.1:3307/logyxcode_test`)                       | 1/1 suite, 14/14 passed (0 skipped)  | 96.58% / 82.62% / 96.06% / 96.58%               | ✅     |
| `@logyx/adapter-mongodb`           | Live **MongoDB 9.0.9 (`rs0`)** (`127.0.0.1:27018/logyxcode_test`)            | 1/1 suite, 14/14 passed (0 skipped)  | 95.74% / 81.2% / 95.86% / 95.74%                | ✅     |
| `apps/api/src/core`                | 4-driver `CoreModule`, `PluginGatewayResolver`, `LocalBlobTransportController` | 4/4 suites, 27/27 passed           | 70.12% / 74.19% (stmts / branch)                | ✅     |
| `apps/api/src/{uploads,bookmarks}` | Thin NestJS facades over `core.uploads` & `core.bookmarks`                   | 6/6 suites, 76/76 passed             | `uploads` 97.94% stmts / `bookmarks` 88.88% stmts | ✅     |
| `apps/api/src/documents`           | Thin NestJS facade over `core.documents` (incl. `presence`)                  | 4/4 suites, 55/55 passed             | 76.84% / 67.25% / 61.79% / 76.84%               | ✅     |

> [!NOTE]
> Architecture purity verified in module reports: 0 matches for `@supabase/supabase-js`, `Prisma8Service`, or `Prisma8Module` in `apps/api/src/{uploads,bookmarks}`, and 0 matches for `Prisma8Service` or `@blocknote/core` in `apps/api/src/documents`. Full cross-repo Step 4 audit is tracked separately in the Progress log (§8).

### Real Bugs Caught & Fixed by Live Database Testing

1. **MongoDB sparse-unique `shareToken: null` (`@logyx/adapter-mongodb`)**: MongoDB's sparse unique index `{ shareToken: 1 }` rejects multiple documents storing an explicit `shareToken: null` with `E11000`. Fixed in `mongo-document.repository.ts` by omitting `shareToken` on insert and issuing `$unset: { shareToken: '' }` when `patch.shareToken === null`; verified live by revoking two shared documents back to `null`.
2. **PostgreSQL `TimestampString(3)` local-TZ `DEFAULT now()` vs UTC cutoffs (`@logyx/adapter-prisma-postgres`)**: `TIMESTAMP(3) WITHOUT TIME ZONE` evaluates Postgres `DEFAULT now()` in the server OS timezone (e.g., `Africa/Cairo`, UTC+2), whereas JS `Date`/ISO cutoffs are UTC — causing `purgeExpiredOperations(now + 60s)` to return `0`. Fixed in `prisma-document.repository.ts` by setting `createdAt: now` explicitly in `createOperations` so stored timestamps are UTC ISO-normalized. *(Operational note: ensure production Postgres uses `TimeZone=UTC` or sets `createdAt` explicitly for tables queried with UTC cutoffs.)*
3. **Test-harness note (`@logyx/adapter-prisma-postgres`)**: Under Jest `--experimental-vm-modules`, Prisma 8's `frozenCodecRef` calls host `structuredClone(typeParams)` whose prototype fails VM-realm `isPlainRecord` for `pg/enum` (normal Node ESM is unaffected). Handled strictly inside `prisma-live-postgres.spec.ts` with a scoped, restored-in-`afterAll` `structuredClone` normalizer.

#### Phase 2 – Remaining Core Plugins

- Port remaining backend modules into first-party `@logyx/core` plugins:
  - Workspace & access: `organizations`, `users`, `api-keys`, `projects`, `folders`
  - Agile & ideation: `kanban`, `thoughts-board`, `board-elements`, `fokera`, `thought-bubble`
  - Platform services: `notifications`, `search` (with SQLite FTS5 indexing)
- Verify full local boot of `apps/api` using `DB_DRIVER=sqlite` and `STORAGE_DRIVER=local-fs` with no cloud credentials required.

#### Phase 3 – Bidirectional Sync Engine & Cloud Schema Migration

- Present formal Rule §4 schema change proposal (motivation, data impact, code impact, rollback plan) before modifying `contract.prisma` to add:
  - `PluginRecord` (cloud mirror of scoped `{ workspaceId, pluginId, namespace }` records)
  - `SyncCursor` (per-device / per-workspace delta checkpoints)
- Build push/pull delta sync engine consuming `OutboxPort` entries.
- Apply LWW reconciliation for entity metadata/records and block-op reconciliation for `Document` edits.
- Implement local-to-cloud workspace claim flow mapping an offline local owner ID to an authenticated Better Auth `userId`.

##### Post-Phase 3 Pre-Push & Render Deployment Gate (before Phase 4)

1. **Close the Prisma 8 migration graph gap (`343abd9 → 1bc4cb5`) + chain Phase 3 schema migration:**
   - Author `cd apps/api && pnpm exec prisma migration plan --from 343abd9 --name align_desc_indexes` to close the `MIGRATION.SIGNATURE_NOT_IN_GRAPH` gap left after `443a39e`'s `prisma db sign`.
   - Chain the approved Phase 3 `PluginRecord` / `SyncCursor` migration on top of that edge.
   - Verify `cd apps/api && pnpm exec prisma db migrate --dry-run` exits `0` against the shared Supabase DB (resolving Render's Prisma `8.0.0-rc.*` vs `8.0.1` GA `createNativeEnumType.BoardType` / `42710` deploy loop once pushed).
2. **Clean up production deploy script & skills:**
   - Update `apps/api/package.json` `"db:migrate:prod"` from `"prisma db migrate --advance-ref db"` to `"prisma db migrate"` (remove local-dev `--advance-ref db`).
   - Run `cd apps/api && pnpm exec prisma skills sync` so local Prisma 8 skill metadata matches `8.0.1`.
3. **Verify Render service settings before pushing `staging` → `main`:**
   - Node version **24** (required for built-in `node:sqlite`) and `pnpm@12.11.2`.
   - Build Command compiles `@logyx/*` workspace packages before `apps/api` (e.g. `pnpm turbo run build --filter=api...` from the repo root).
   - Move `pnpm db:migrate:prod` to Render's **Pre-Deploy Command** and keep **Start Command** as `pnpm start:prod`; verify `DIRECT_URL` is set and default `DB_DRIVER=prisma-postgres` / `STORAGE_DRIVER=supabase` apply.
4. **Commit & push `staging` → `main`:**
   - Land Phases 1–3 + deployment fixes on `staging` and `main` and confirm Render deploys cleanly before beginning Phase 4 (`apps/desktop` Rust/Tauri app, isolated from deployed web/API).

#### Phase 4 – macOS & Windows Rust Desktop App (Tauri v2)

- **Wave 4A (COMPLETE — committed at `5f6e909`):**
  - Scaffolded `apps/desktop` (Tauri v2 + Vite 8.4.5 + React 19 + TS 5.9.3 strict) targeting macOS and Windows, with pure Node/TS `build`, `check-types`, `lint`, and `test` scripts (zero `cargo`/`tauri` CI dependency).
  - Exposed Rust `rusqlite v0.32.1` (`libsqlite3-sys v0.30.1` bundled, WAL/FK/FTS5) implementing the 3-method `SqliteExecutor` across 6 Tauri IPC commands (`sqlite_query`, `sqlite_execute`, `sqlite_begin`, `sqlite_commit`, `sqlite_rollback`, `sqlite_info`), plus IPC transaction locking.
  - Provided native filesystem storage with custom `logyx-blob://` (and Windows WebView2 `http(s)://logyx-blob.localhost/`) protocol handler, `.meta/*.ctype` sidecars, traversal/percent-decode/symlink containment checks, and 5 IPC commands (`blob_put`, `blob_get`, `blob_delete`, `blob_exists`, `blob_info`).
  - Implemented OS Keychain storage (`keyring v3.6.3`: `apple-native`/`windows-native`/`sync-secret-service` + `LOGYX_KEYCHAIN_BACKEND=memory`) and `WebCryptoAesGcmAdapter` (AES-256-GCM + HKDF-SHA-256) across 4 IPC commands (`keychain_set`, `keychain_get`, `keychain_delete`, `keychain_get_or_create_master_key`).
  - Built bidirectional GraphQL sync (`GraphQLSyncTransport` + `DesktopSyncController` wrapping `SyncReplicator`) matching `apps/api/src/sync` (`pushSyncMutations`, `pullSyncChanges`, `syncStatus`, `claimLocalWorkspace`) verbatim.
  - Added two-way Markdown vault mirror & `notify v7.0.0` recursive watcher with self-write suppression across 5 IPC commands (`vault_configure`, `vault_status`, `vault_write_note`, `vault_delete_note`, `vault_scan_notes`) and `"vault:file-changed"` event emission, paired with `PlainMarkdownFormatAdapter` (zero `node:*` imports).
  - Updated desktop brand assets to raw transparent official logo (`apps/desktop/public/icon.svg`, `apps/desktop/src-tauri/icons/icon.png` and generated platform icons).
  - Followed Phase 3 Prisma cloud migration DB ref advancement commit `0e26c8a` (`apps/api/migrations/app/refs/db.json` → `ec3cfc4`).
- **Wave 4B (COMPLETE — committed at `3e9e9b3`):**
  - Promoted the browser-safe desktop runtime into workspace package `@logyx/desktop-runtime` (`packages/desktop-runtime/src/core/**`, ESLint `no-restricted-imports` blocking `node:*` & `@logyx/adapter-sqlite/node`), adding `acquireSharedDesktopRuntime` and Better Auth-compatible `getLocalSessionSnapshot`; replaced `apps/desktop/src/runtime/**` with a thin re-export + smoke test.
  - Built in-process browser-safe GraphQL executor & Apollo Link (`packages/desktop-runtime/src/graphql/**`): verbatim `LOGYX_GRAPHQL_SDL`, `DateTime`/`JSON` scalars, 7 domain resolver modules covering **Query 43/43, Mutation 88/88, Subscription 6/6** (matching `apps/api/src/schema.gql` and validating every `apps/web` `.graphql` file), and `createLocalApolloLink` backed by `runtime.events` (`EventBusPort.subscribe`) with clean teardown.
  - Wired full `apps/web` UI into Tauri v2 (`apps/desktop/src-tauri/tauri.conf.json`: `dev:desktop` on `http://localhost:3002/workspace/`, `build:desktop` → `../../web/out`, `url: "/workspace/"`), gating every desktop path behind `isTauriRuntime()` or `NEXT_DESKTOP_DEV` / `NEXT_DESKTOP_EXPORT` / `NEXT_PUBLIC_DESKTOP_MODE` (`apollo-wrapper.tsx`, `auth-client.ts`, `upload.ts`, `workspace-guard.tsx`, `site-header.tsx`, `DesktopSyncDialog.tsx`, `env.ts`, `next.config.js`, `proxy.ts`, `share/[token]/page.tsx`, `workspace/*`, `robots.ts`, `sitemap.ts`, `turbo.json`, `eslint.config.mjs`).
- **Wave 4C (COMPLETE — ready to commit & push):**
  - **Rust Host, Native Storage Config & Passwordless Keystore (`apps/desktop/src-tauri`):** Added `tauri-plugin-dialog = "2"` (resolved **`2.9.0`**) + `"dialog:default"` capability; refactored `SqliteState` (WAL `checkpoint_truncate`, `reopen`, `swap_with_checkpoint`) and `BlobState` (`Arc<RwLock<BlobStore>>` + live `swap`); added `storage_config.rs` (`storage_get_config`, `storage_pick_directory`, `storage_set_data_dir`, strict lock order `config -> sqlite -> blob`, migration of SQLite + nested blobs + `.meta/` skipping `.logyx-blob-tmp-*`, rollback on error, `openedExisting: true` preservation, `storage-config.json` persistence); auto-restored saved `vaultDir` watcher on boot (23 total IPC commands). Added passwordless `0o600` atomic file keystore (`keystore.json`) with one-time legacy macOS Keychain migration for `master-encryption-key` (`apps/desktop/src-tauri/src/keychain.rs`, eliminating macOS Keychain password prompts on launch).
  - **Tauri CORS, Editable Email, 1-Click Cloud Sign-In & `LOCAL_UNLIMITED` (`apps/api`, `@logyx/desktop-runtime`):** Added deduplicated Tauri origins (`tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`) and non-prod `http://localhost:3010` / `http://127.0.0.1:3010` to `apps/api/src/{main.ts,lib/auth.ts}` with `exposedHeaders: ['set-auth-token']`; enabled Better Auth `user.changeEmail` in `apps/api/src/lib/auth.ts` with `!token` guard in `verify-email-client.tsx`; added Desktop editable email (`users.updateSelf` + `Member.email`). Added `cloud-auth.client.ts` (0 `node:*` imports), idle-until-linked `DesktopSyncController` (`setWorkspaceTarget` / `resetToIdle`), Keychain-backed `signInAndLoadCloudWorkspaces` / `linkCloudWorkspace` / `disconnectCloudSync`, storage IPC wrappers in `tauri-ipc.ts`, moved `desktop-device-id` into SQLite `PluginRecord`, short-circuited unlinked sync keychain reads, and added `LOCAL_UNLIMITED` plan status (`buildLocalUnlimitedPlanStatus`) for unlinked/non-managed-cloud desktop workspaces.
  - **Unified Settings Modal, Appearance, Solo/LAN UX & Mascot Light Mode (`apps/web`):** Added global adaptive 6px slim scrollbars (`globals.css`), `SettingsSectionId` state in `useUIStore.ts`, Discord-style 2-pane searchable `SettingsModal` (`Cmd+,`/`Ctrl+,`, flush sidebar profile with icon-only edit pencil button, neutral color hierarchy, right-aligned action-level `Cancel` `ghost` → primary `solid` buttons, `AccountTab`, `AppearanceTab`, `ShortcutsTab`, `ApiKeysTab`, `StorageTab`, `CloudSyncTab`, `WorkspaceTab`, `PlanTab`) mounted in `layout.tsx`, and cleaned `site-header.tsx` (removed `● Local` pill & gear button), `nav-user.tsx` (no `Local` badge/banner for `LOCAL_UNLIMITED`), `TrialStatusBanner.tsx`, and `DesktopSyncDialog.tsx`. Added Appearance customization (6 accent presets + custom hex + WCAG luminance foreground + offline-bundled `Space Grotesk`/`Inter`/`Plus Jakarta Sans`/`Fira Code`/`JetBrains Mono` in `UserSettingsSchema`, `SettingsProvider`, `layout.tsx`, `appearance.ts`), Solo Local vs. Connected (LogyxCode Cloud / Self-Hosted / LAN) UX (`use-workspace-mode.ts`, `Team Thoughts` → `Project Thoughts` when solo, `Server & Sync`, hidden dead Invite UI in Solo Local), and light-mode contrast fixes for `LogyMascot` (all 9 moods via `.logy-mascot-surface` CSS custom properties) and `NeuralLogoHero` travelling packet. Every desktop-only branch is gated behind `mounted && isTauriRuntime()`.
- **Wave 4D-1 (COMPLETE — uncommitted for user review):**
  - **Rust CORS-Free HTTP IPC Bridge (`apps/desktop/src-tauri`):** Added `ureq = { version = "3", features = ["rustls"] }` (pure-Rust TLS) and `src/http_client.rs` exposing async `net_http_request` IPC command (24 total IPC commands) with strict `http://`/`https://` allowlist, method allowlist (`GET`/`POST`/`PUT`/`PATCH`/`DELETE`/`HEAD`), CR/LF header guard, 30s timeout, 16 MiB capped body reader, non-2xx status pass-through (`http_status_as_error(false)`), lowercased response headers preserving `set-auth-token`, and loopback `TcpListener` unit tests (`cargo test` **33/33 passed**, `cargo clippy --all-targets -- -D warnings` 0 warnings, `cargo build` exit 0).
  - **Bidirectional Sync Author FK Fix (`packages/core/src/plugins/sync`):** Added `SyncApplierOptions` (`ensureMissingUsers`, `enforceActorId`) in `sync-applier.ts`; `SyncReplicator` passes `{ ensureMissingUsers: true }` on pull and conflict reconciliation to stub-upsert missing remote authors into local SQLite (`PRAGMA foreign_keys = ON`) instead of failing `FOREIGN KEY constraint failed`; `sync.plugin.ts` passes `{ enforceActorId: true }` on `sync.push` so pushed Desktop rows attribute to the authenticated cloud `actor.userId` (`packages/core` **21/21 suites, 99/99 passed**, `94.83%` stmts).
  - **Desktop API-Key Connect & Tauri Fetch Adapter (`packages/desktop-runtime`):** Added `invokeNetHttpRequest` and `createTauriFetch` in `tauri-ipc.ts` (wired as default `effectiveFetch` in `createDesktopRuntime` when `isTauriRuntime()` and `!options.fetchImpl`); added `connectWithApiKey` in `cloud-auth.client.ts` (rejects `lyx_live_ro_` read-only keys and invalid prefixes; queries `me` + `myOrganizations` in one GraphQL call); added `connectWithApiKeyAndLoadWorkspaces` and `loadCloudWorkspaces` on `DesktopRuntime` (stores key only in local keystore, never in `pluginRecords`; **8/8 suites, 50/50 passed**, `92.62%` stmts; 0 `node:*` imports in non-test `src/`).
  - **OAuth / API-Key Sync UI (`apps/web/components/settings`):** Upgraded `CloudSyncTab.tsx` section `2. Connect Account` with segmented **`API Key (GitHub / Google)`** (default) and **`Email & Password`** modes plus a **`Load Workspaces`** button in section `3. Link & Sync Workspace`; updated `SettingsModal.test.tsx` (`apps/web` **19/19 suites, 104/104 passed**).
- **Follow-Ups & Optional Future Wave:**
  - Add `'LOCAL_UNLIMITED'` to `PlanTier` in `@logyx/core` to eliminate the narrow type cast in `buildLocalUnlimitedPlanStatus`.
  - **Optional Wave 4D-2 (Built-in Desktop Local MCP Server):** Local `127.0.0.1:47321/mcp` server via shared `@logyx/mcp-tools` + `tiny_http`.
  - **Optional Wave 4E (Web OPFS Local Storage):** Evaluate browser-native Origin Private File System (OPFS) SQLite persistence for offline-first Web usage.
  - Live macOS/Windows `tauri dev` & `tauri build` packaging/runtime smoke test (incl. confirming WKWebView dev mode does not require `'unsafe-eval'` in CSP with Turbopack HMR; static export does not need it).
  - Informational Next.js 16 `build:desktop` warning note: `output: 'export'` disables API routes and `apps/web/proxy.ts` middleware (expected for static export; `proxy.ts` remains active for SSR Web).
  - Hardening follow-ups: `apps/desktop/src-tauri/src/blobs.rs` (`create_dir_all(parent)` before `canonicalize(parent)`), `TauriIpcSqliteExecutor` `Uint8Array -> number[]` BLOB binding support if needed, Vite >500 kB chunk-size notice in `apps/desktop`, and pruning empty coverage glob warning in `apps/desktop/jest.config.cjs`.

---

## 6. Governance & non-overridable invariants

| Invariant                   | Rule    | Enforcement in this plan                                                                            |
| :-------------------------- | :------ | :-------------------------------------------------------------------------------------------------- |
| Schema Safety               | Rule §4 | Zero `contract.prisma` edits in Phases 1–2; Phase 3 requires formal approval & rollback plan.       |
| Authentication Exclusive    | Rule §5 | Better Auth remains the sole auth provider in `apps/api`; offline profile limited to local desktop. |
| Mandatory `.js` ESM Imports | Rule §3 | All relative imports in `apps/api` and `packages/*` explicitly end in `.js`.                        |
| Package Manager             | Rule §1 | `pnpm` exclusively across monorepo and workspace commands.                                          |
| Env Governance              | Rule §8 | Never edit `apps/api/.env`; document defaults in `apps/api/.env.example` and `turbo.json`.          |

---

## 7. Testing strategy

- **Core unit tests (`packages/core`)**: Kernel lifecycle, capability denial, hook execution order (`before`, `after`, `onError`), `OutboxPort` recording, pure domain helpers (`file-signature`, `knowledge-graph`, `workspace-policy`), and pilot plugins against in-memory fakes.
- **Shared repository contract tests**: `defineRepositoryContractTests` executed against both `@logyx/adapter-prisma-postgres` and `@logyx/adapter-sqlite` (covering uploads, bookmarks, documents, operations, links, soft deletes, restore, and `UnitOfWork` rollback).
- **Dynamic plugin E2E proof**: Registers an external-style plugin with scoped permissions and `PluginStoragePort` over SQLite + `adapters-infra`, proving runtime enable/disable, hook interception, and capability rejection.
- **Host integration tests (`apps/api`)**: Verify GraphQL compatibility, Better Auth guards, and `LocalBlobTransportController` HMAC signature validation.

---

## 8. Progress log

| Phase / Wave                         | Status         | Notes                                                                                                                                                                                                                                                                       |
| :----------------------------------- | :------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 1 – Wave 1 (Docs & Env Config) | ✅ Completed   | Created living plan, linked in `.agents/AGENTS.md`, added Section 8 optional adapter env vars to `apps/api/.env.example` and `turbo.json`.                                                                                                                                  |
| Phase 1 – Wave 1 (Core Kernel)       | ✅ Completed   | `@logyx/core` implemented (`LogyxKernel`, capability guard, plugin-aware hooks, domain helpers, 3 pilot plugins, contract suite); 6/6 suites, 21/21 passed (89.38% stmts).                                                                                                  |
| Phase 1 – Wave 2 (4-DB + Infra)      | ✅ Completed   | `@logyx/adapters-infra` (25/25), `@logyx/adapter-sqlite` (15/15), `@logyx/adapter-prisma-postgres` live PG 19.0 (23/23), `@logyx/adapter-mysql` live MySQL 9.7.4 (14/14), `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` (14/14); 2 live DB bugs caught & fixed.         |
| Phase 1 – Wave 3 (API Wiring & Docs) | ✅ Completed   | `CoreModule` wired for all 4 `DB_DRIVER` backends, `uploads`/`bookmarks` (76/76) & `documents` (55/55) migrated to kernel facades, `apps/api/.env.example` & `turbo.json` extended with MySQL/MongoDB vars (11 optional vars total).                                        |
| Phase 1 – Step 4 (Full Verification) | 🚧 In progress | Independent read-only monorepo verification audit (`apps/api`, `apps/web`, `apps/mcp`, all 6 packages, hygiene & rule checks).                                                                                                                                              |
| Phase 2 – Wave 2A (`users`, `api-keys`, `organizations`, `projects`, `folders`) | ✅ Completed   | Committed at `443a39e`. Independent E2E verification passed across all 9 workspaces (85/85 suites, 690/690 tests, 0 skipped) and all 4 live DBs: `@logyx/core` 37/37 (90.79% stmts), `@logyx/adapters-infra` 25/25 (78.89%), `@logyx/adapter-sqlite` 21/21 (92.99%), `@logyx/adapter-prisma-postgres` live PG 19.0 33/33 (99.14%), `@logyx/adapter-mysql` live MySQL 9.7.4 20/20 (93.41%), `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` 21/21 (92.74%), `apps/api` 533/533 (73.05%; `users` 93.23%, `api-keys.service` 93.02%, `organizations` 86.1%, `projects` 93.39%, `folders` 93.18%); `apps/web` & `apps/mcp` check-types + lint clean. Invariants clean: 0 `.env` diffs, 0 `Prisma8Service` in migrated modules (`users`, `api-keys`, `organizations`, `projects`, `folders`, `uploads`, `bookmarks`, `documents`), 0 `crypto` in `apps/api/src/api-keys`, 0 missing `.js` imports (108 TS files), 0 stray DB/temp files. Prisma `8.0.1` GA upgrade completed (Option 1 + Option A, approved under Rule §4): upgraded stored `apps/api/migrations/` metadata (`formatVersion: 1`, `requiredCapabilities`, snapshot hashes), updated 3 `@@index` declarations in `contract.prisma` to `sort(createdAt, Desc)` (`DocumentOperation_blockId_createdAt_idx`, `DocumentOperation_docId_createdAt_idx`, `Notification_userId_createdAt_idx`) with zero dev DB DDL changes, ran `pnpm db:generate`, `prisma db sign`, and `prisma db verify` (exit 0, `storageHash: 1bc4cb583f0323b7e172f71a091736a54a60fc4d64ee6b6d2440ccbac90f20d3`), and re-verified `adapter-prisma-postgres` (33/33 live PG 19.0) and `apps/api` (`check-types` + `build`). |
| Phase 2 – Wave 2B (`thoughts-board`, `board-elements`, `fokera`, `thought-bubble`) | ✅ Completed | Committed at `97aff7e`. Independent E2E verification passed across all 9 workspaces (89/89 suites, 746/746 tests, 0 skipped) and all 4 live DBs: `@logyx/core` 15/15 suites, 55/55 (92.91% stmts / 78.67% branch / 91.16% funcs / 92.91% lines), `@logyx/adapters-infra` 7/7 suites, 25/25 (78.89% / 78.04% / 93.93% / 78.89%), `@logyx/adapter-sqlite` 2/2 suites, 27/27 (94.38% / 84.66% / 94.97% / 94.38%), `@logyx/adapter-prisma-postgres` live PG 19.0 2/2 suites, 43/43 (99.36% / 90.53% / 100% / 99.36%), `@logyx/adapter-mysql` live MySQL 9.7.4 1/1 suite, 26/26 (94.97% / 87.79% / 95.54% / 94.97%), `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` 1/1 suite, 28/28 (94.4% / 86.56% / 96.21% / 94.4%), `apps/api` 61/61 suites, 542/542 (72.96% / 63.5% / 52.7% / 72.96%; `thoughts-board` 97.03%, `board-elements` 93.05%, `fokera` 86.27%, `thought-bubble` 96.98%), build clean (`prisma contract emit && nest build` + `postbuild.js`), 11 pre-existing `turbo/no-undeclared-env-vars` warnings; `apps/web` & `apps/mcp` check-types + lint clean (0 errors, 0 warnings). Invariants clean: 0 `contract.prisma` diffs, 0 `.env` diffs, 0 `Prisma8Service` across all 12 migrated modules, 0 `NotificationService`/`TenantCryptoService`/`@prisma/orm-postgres`/`generated/prisma8`/`document-crypto.helper` in Wave 2B API modules, 0 missing `.js` imports (84 modified/new TS files), 0 stray DB/temp files. |
| Phase 2 – Wave 2C (`kanban`) | ✅ Completed | Committed at `c78e324`. Independent E2E verification passed across all 9 workspaces (90/90 suites, 767/767 tests, 0 skipped) and all 4 live DBs: `@logyx/core` 16/16 suites, 66/66 (93.84% stmts / 79.85% branch / 92.43% funcs / 93.84% lines; `plugins/kanban` 97.91% / 86.74% / 100% / 97.91%), `@logyx/adapters-infra` 7/7 suites, 25/25 (78.89% / 78.04% / 93.93% / 78.89%), `@logyx/adapter-sqlite` 2/2 suites, 33/33 (95.31% / 84.91% / 95.89% / 95.31%), `@logyx/adapter-prisma-postgres` live PG 19.0 2/2 suites, 51/51 (99.38% / 90.16% / 100% / 99.38%), `@logyx/adapter-mysql` live MySQL 9.7.4 1/1 suite, 32/32 (95.92% / 88.84% / 96.46% / 95.92%), `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` 1/1 suite, 34/34 (95.56% / 87.86% / 97.33% / 95.56%), `apps/api` 61/61 suites, 526/526 (75.09% / 65.02% / 53.94% / 75.09%; `src/kanban` 97.75% stmts / 71.14% branch / 66.98% funcs / 97.75% lines; `entity-dataloaders.ts` 93.8% stmts / 76.62% branch / 100% funcs / 93.8% lines), build clean (`prisma contract emit && nest build` + `postbuild.js`), 11 pre-existing `turbo/no-undeclared-env-vars` warnings; `apps/web` & `apps/mcp` check-types + lint clean (0 errors, 0 warnings). Invariants clean: 0 `contract.prisma` diffs, 0 `.env` diffs, 0 `Prisma8Service` across all 13 migrated modules, 0 `DataloaderService`/`UploadsService`/`NotificationService`/`generated/prisma8`/`@prisma/orm-postgres` in `apps/api/src/kanban/`, 0 missing `.js` imports (76 modified/new TS files), `apps/api/prisma8` & `apps/api/generated` clean post-build, 0 stray DB/temp files. |
| Phase 2 – Wave 2D (`notifications`, `search`, `entityBatch`, `sqlite-local-boot`) | ✅ Completed | Committed at `042e749`. Final wave of Phase 2 — **ready for Phase 3**. Independent E2E verification passed across all 9 workspaces (**94/94 suites, 816/816 tests, 0 skipped, 0 errors & 0 warnings everywhere**) and all 4 live DBs: `@logyx/core` 18/18 suites, 78/78 (94.16% stmts / 80.34% branch / 92.87% funcs / 94.16% lines; `plugins/notifications` 100%, `plugins/search` 96.66%), `@logyx/adapters-infra` 7/7 suites, 25/25 (78.89% / 78.04% / 93.93% / 78.89%), `@logyx/adapter-sqlite` 2/2 suites, 39/39 (96.02% / 85.74% / 96.42% / 96.02%), `@logyx/adapter-prisma-postgres` live PG 19.0 2/2 suites, 58/58 (99.4% / 90.48% / 100% / 99.4%), `@logyx/adapter-mysql` live MySQL 9.7.4 1/1 suite, 37/37 (96.44% / 89.13% / 96.82% / 96.44%), `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` 1/1 suite, 39/39 (95.92% / 87.69% / 97.66% / 95.92%), `apps/api` 63/63 suites, 540/540 incl. `sqlite-local-boot.spec.ts` (84.52% stmts / 78.6% branch / 88.36% funcs / 84.52% lines; `src/notifications` 97.31%, `src/search` 77.04% / `search.service.ts` 100%, `src/dataloader` 96.64%, `src/common/dataloaders` 100%, `src/common/crypto` 95.91%, `src/core` 88.19% / `tenant-key-store.adapter.ts` 97.46%, `auth-db.ts` 92.22%, `prisma8.ts` 85.53%), `eslint --max-warnings 0` clean, build clean (`prisma contract emit && nest build` + `postbuild.js`); `apps/web` & `apps/mcp` check-types + `eslint --max-warnings 0` clean. Invariants clean: 0 `contract.prisma`/`.env`/`schema.gql` diffs, `Prisma8Service` restricted solely to `prisma8.service.ts`, `prisma8.module.ts`, and `core/core.module.ts` (`createPostgresHandle`), `notification-dispatch.bridge.ts` & `document-crypto.helper.ts` deleted, 0 missing `.js` imports (80 modified/new TS files), `apps/api/prisma8` & `apps/api/generated` clean post-build, 0 stray DB/temp files. |
| Phase 3 – Sync & Cloud Schema        | ✅ Completed   | Independent E2E verification passed across all 9 workspaces (**100/100 suites, 875/875 tests, 0 skipped, 0 errors & 0 warnings everywhere incl. `--max-warnings 0`**) and all 4 live DBs + `sync-e2e.spec.ts` + `sqlite-local-boot.spec.ts` (**ready for commit/push → Render deploy → Phase 4**). **Schema & Migrations:** `20261225T1203_align_desc_indexes` (`343abd9 → 1bc4cb5`) closed `SIGNATURE_NOT_IN_GRAPH`; `20261225T1204_phase3_sync_engine` (`1bc4cb5 → ec3cfc4`, 20 additive ops: `PluginRecord`, `SyncCursor`, `SyncChange`); `refs/db.json` unchanged at `1bc4cb583f0323b7e172f71a091736a54a60fc4d64ee6b6d2440ccbac90f20d3`; `db:migrate:prod` cleaned to `"prisma db migrate"`. **Render dry-run proof (`prisma db migrate --dry-run`, read-only vs shared Supabase):** **exit 0** — `1bc4cb5 @db (db)` → `ec3cfc4 @contract`, **1 migration will run: `20261225T1204_phase3_sync_engine 1bc4cb5 → ec3cfc4`** (0 `BoardType` errors, 0 `SIGNATURE_NOT_IN_GRAPH`). **Matrix:** `@logyx/core` 21/21, 97/97 (94.81% stmts / 76.77% branch / 93.92% funcs / 94.81% lines; `plugins/sync` 96.85% stmts / 66.49% branch / 100% funcs / 96.85% lines); `@logyx/adapters-infra` 7/7, 25/25 (78.89% / 78.04% / 93.93% / 78.89%); `@logyx/adapter-sqlite` 2/2, 45/45 (96.3% / 86.81% / 96.72% / 96.3%); `@logyx/adapter-prisma-postgres` live PG 19.0 2/2, 66/66 (99.45% / 90.8% / 100% / 99.45%); `@logyx/adapter-mysql` live MySQL 9.7.4 1/1, 42/42 (96.62% / 89.46% / 97.06% / 96.62%); `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` 1/1, 44/44 (96.06% / 88% / 97.81% / 96.06%); `apps/api` 66/66, 556/556 (84.27% / 78.75% / 88.26% / 84.27%; `src/sync` 100% stmts / 76.74% branch / 100% funcs / 100% lines; `src/sync/dto` 100% stmts / 90% branch; `src/sync/entities` 31.21% stmts), `check-types` + `eslint --max-warnings 0` + `pnpm build` clean; `apps/web` & `apps/mcp` `check-types` + `eslint --max-warnings 0` clean. **Invariants:** `.env` diff/status empty; `schema.gql` strictly additive (`+90 / -0`); `Prisma8Service` only in `prisma8.service.ts`, `prisma8.module.ts`, `core/core.module.ts` (`createPostgresHandle`); 0 missing `.js` imports across 93 modified/new TS files; 0 stray `.db`/`.sqlite`/temp files (only expected Phase 3 files + pre-existing untracked `apps/web/AGENTS.md`). **Pre-push remainders:** confirm Render dashboard settings (Node 24, `pnpm@12.11.2`, monorepo build command, Pre-Deploy `pnpm db:migrate:prod`, Start `pnpm start:prod`, `DIRECT_URL`), run `prisma skills sync`, commit & push `staging` → `main`. |
| Phase 4 – Wave 4A (Tauri v2 Host & Local-First Workbench) | ✅ Completed   | Committed at `5f6e909` (following Phase 3 Prisma DB ref advance `0e26c8a` → `ec3cfc4`); added IPC transaction lock and raw transparent official logo (`apps/desktop/public/icon.svg`, `apps/desktop/src-tauri/icons/icon.png` + platform icons). Verified independently across Rust, TypeScript, and Turbo CI: **Rust (`apps/desktop/src-tauri`):** 20 IPC commands + `"vault:file-changed"`, `cargo test` **19/19** (0 failed, 0 ignored), `cargo clippy --all-targets -- -D warnings` 0 warnings, `cargo build` exit 0. **TS:** `pnpm build`/`check-types`/`lint --max-warnings 0` clean; `pnpm test` 6/6 suites, 25/25 (`runtime/` 96.65% stmts). **CI:** 52/52 Turbo tasks across 17 packages (125 passed / 3 skipped suites, 894 passed / 117 skipped tests). |
| Phase 4 – Wave 4B (`@logyx/desktop-runtime`, Local GraphQL Link & Full `apps/web` UI) | ✅ Completed   | Committed at `3e9e9b3`. Independent full-stack verification passed. **Browser safety & isolation:** 0 `node:*` / `@logyx/adapter-sqlite/node` matches in non-test `packages/desktop-runtime/src/**` & `dist/**`; 0 `__vite-browser-external` / `"node:"` in `apps/desktop/dist/assets/`; all desktop hooks in `apps/web/{lib/apollo-wrapper.tsx,lib/auth-client.ts,lib/upload.ts,components/auth/workspace-guard.tsx,components/sideBar/site-header.tsx,lib/env.ts,next.config.js,proxy.ts}` cleanly gated behind `isTauriRuntime()` / env flags; `tauri.conf.json` points to `dev:desktop` (`http://localhost:3002/workspace/`) & `build:desktop` (`../../web/out`, `url: "/workspace/"`), preserving `icons`, `assetProtocol`, and hardened CSP. **`@logyx/desktop-runtime`:** `build`/`check-types`/`lint --max-warnings 0` clean; `test` **7/7 suites, 33/33 passed** (90.82% stmts / 76.32% branch / 86.81% funcs / 90.82% lines; `core/` 96.11% stmts, `graphql/` 86.03% stmts, `graphql/resolvers/` 87.93% stmts; SDL parity + all Web `.graphql` operations validated). **`apps/web` dual builds & tests:** `check-types` clean; `test` **16/16 suites, 81/81 passed** (89.91% stmts / 82.25% branch / 79.36% funcs / 89.91% lines); `build:desktop` exit 0 (`out/workspace/index.html` 28,794 bytes); bare `pnpm lint` (`--max-warnings 0`) exit 0 **with `out/` present** (`out/**/*` ignored in `eslint.config.mjs`); SSR `pnpm build` run after `build:desktop` exit 0 (21/21 pages, `.next` in SSR state). **`apps/desktop`:** `rust:test` **19/19 passed** (0 failed, 0 ignored, 0.78s), `rust:clippy` (`-D warnings`) 0 warnings, `cargo build` exit 0, Vite `build` (142ms, 657.18 kB / 181.85 kB gz), `check-types` & `lint --max-warnings 0` clean, `test` **1/1 suite, 2/2 passed**. **Turbo CI (`pnpm turbo run build lint check-types test`):** **56/56 tasks succeeded** across **18 packages** (33.504s; **130 passed / 3 skipped suites, 915 passed / 117 skipped tests** — PG 31, MySQL 42, MongoDB 44 skipped cleanly). **Hygiene:** `.env` & `contract.prisma` diffs empty; 0 stray `.db`/`.sqlite`/temp files; no `target/`/`gen/`/`out/`/`.next/` in `git status`. |
| Phase 4 – Wave 4C (Unified Settings Modal, Passwordless Keystore, Editable Email, Appearance, Solo/LAN UX & Mascot Light Mode) | ✅ Completed | Committed at `6e3b893` and pushed to `origin/staging` & `origin/main`. **Audit & polish:** verbatim IPC match for `storage_get_config`/`storage_pick_directory`/`storage_set_data_dir` (`tauri-plugin-dialog 2.9.0`, 23 Rust IPC commands); passwordless `0o600` file keystore (`keystore.json`) with one-time legacy macOS Keychain migration; `desktop-device-id` moved to SQLite `PluginRecord` & unlinked sync keychain reads short-circuited; editable email on Desktop (`users.updateSelf` + `Member.email`) and Web (Better Auth `user.changeEmail` + `!token` guard); flush sidebar profile + icon-only edit button, header/`NavUser` cleanup, neutral color & right-aligned action-level button hierarchy; Appearance accent presets/hex + offline-bundled fonts (`UserSettingsSchema`, `SettingsProvider`, `layout.tsx`, `appearance.ts`); Solo Local vs Connected/LAN UX (`use-workspace-mode.ts`, `Project Thoughts`, `Server & Sync`, hidden dead Invite UI); light-mode contrast fixes for `LogyMascot` (9 moods) & `NeuralLogoHero`. **Verified metrics:** `apps/desktop/src-tauri` `cargo test` **29/29 passed**, `cargo clippy --all-targets -- -D warnings` 0 warnings, `cargo build` clean; `@logyx/desktop-runtime` `build`/`check-types`/`lint` 0 warnings, **8/8 suites, 45/45 passed** (`92.25%` stmts); `apps/api` `check-types`/`lint`, **66/66 suites, 556/556 passed**; `apps/web` `check-types`/`lint` 0 warnings, **19/19 suites, 103/103 passed**, `build:desktop` (22/22 pages) & SSR `build` (21/21 pages) exit 0; `apps/desktop` `check-types`/`lint`/`build`, **1/1 suite, 2/2 passed**. **Hygiene:** `.env` & `contract.prisma` diffs empty; 0 stray `.db`/`.sqlite`/temp files. |
| Phase 4 – Wave 4D-1 (OAuth/API-Key Sync, CORS-Free Rust HTTP & Bidirectional Author FK Fix) | ✅ Completed | Committed at `6fa9918` and pushed to `origin/staging` & `origin/main` (along with `25mb` API body-parser limit for `/graphql`). **Rust (`apps/desktop/src-tauri`):** `ureq = { version = "3", features = ["rustls"] }`, `http_client.rs` (`net_http_request`, 24 total IPC commands), `cargo test` **33/33 passed**, `cargo clippy --all-targets -- -D warnings` 0 warnings, `cargo build` exit 0. **`@logyx/core`:** `SyncApplierOptions` (`ensureMissingUsers` on pull/reconcile, `enforceActorId` on `sync.push`), **21/21 suites, 99/99 passed** (`94.83%` stmts). **`@logyx/desktop-runtime`:** `invokeNetHttpRequest` + `createTauriFetch`, `connectWithApiKey`, `connectWithApiKeyAndLoadWorkspaces`, `loadCloudWorkspaces`, **8/8 suites, 50/50 passed** (`92.62%` stmts), 0 `node:*` imports. **`apps/api`:** `25mb` JSON/urlencoded body limit (`bodyParser: false` in `main.ts` + `AuthModule.forRoot` `bodyParser`), **66/66 suites, 557/557 passed**. **`apps/web`:** `CloudSyncTab.tsx` segmented `API Key (GitHub / Google)` / `Email & Password` modes + `Load Workspaces`, **19/19 suites, 104/104 passed** (`85.73%` stmts; `CloudSyncTab.tsx` `92.94%`), `build:desktop` (22/22 pages) & SSR `build` (21/21 pages) exit 0. **`apps/desktop`:** `check-types`/`lint`/`build`, **1/1 suite, 2/2 passed**. |
| Phase 4 – Wave 4D-2a (Cloud Snapshot Bootstrap, Cross-Key Re-Encryption, Live Cloud Outbox, Account Switch & Remove Desktop Home Page) | ✅ Completed | Uncommitted on `staging` for user review (Wave 4D-1 committed at `6fa9918`). **`@logyx/core`:** `OutboxAppendInput.actorId`, `sync.plugin` decrypts `Document`/`BoardElement` on export & excludes `desktop.runtime` records, `sync-claim` / `sync-applier` / `sync-replicator` re-encrypt with destination workspace key, exported `importWorkspaceSnapshotToRepositories`, **21/21 suites, 100/100 passed** (`94.81%` stmts). **`apps/api`:** `CloudSyncChangeOutboxAdapter` wired in `core.module.ts`, additive `exportWorkspaceSnapshot(workspaceId: String!): JSON!` query in `sync.resolver.ts` / `schema.gql`, **67/67 suites, 561/561 passed**, `build` exit 0. **`@logyx/desktop-runtime`:** verbatim `schema-sdl.ts` parity + resolver, `exportWorkspaceSnapshot` transport & `importRemoteWorkspaceSnapshot`, `isUntouchedDefaultSnapshot` (skips claiming empty `Desktop Project` and soft-deletes it after import), switches SQLite `User`/`Member.email`/`Organization` + `actor` to linked Cloud account/workspace, **8/8 suites, 51/51 passed** (`92.68%` stmts), 0 `node:*` imports. **`apps/web`:** `refreshLocalSession`, `CloudSyncTab` refreshes session/orgs/Apollo cache & navigates to `/workspace`, removed Desktop `Home Page` (`NavUser`, `/` redirect, `ErrorFallback`, `AccessDenied`, `NotFoundHomeButton`), `codegen` + `check-types` + `lint` + **19/19 suites, 104/104 passed** + `build:desktop` (22/22) + SSR `build` (21/21). **`apps/desktop`:** `check-types`/`lint`/`build`, **1/1 suite, 2/2 passed**. |

### Changelog

- **2026-12-24** – Living plan created on `staging`; Phase 1–4 architecture and env contract documented; Section 8 optional adapter variables added to `apps/api/.env.example` and `turbo.json`.
- **2026-12-24** – Phase 1 completed with full 4-database live matrix (PostgreSQL 19.0, SQLite `node:sqlite`, MySQL 9.7.4, MongoDB 9.0.9 `rs0`), `uploads`/`bookmarks`/`documents` migrated to `@logyx/core` facades, `CoreModule` extended to all 4 `DB_DRIVER` values, `MYSQL_URL`/`MONGODB_URL`/`MONGODB_DB_NAME` added to `apps/api/.env.example` and `turbo.json`, two real live-DB bugs recorded (MongoDB sparse-unique `shareToken: null` → `$unset`; Postgres `TimestampString(3)` local-TZ `DEFAULT now()` vs UTC cutoffs), and local test DB docs referenced (`/Users/omartemsah/logyxcode-test-dbs/README.md`).
- **2026-12-24** – Phase 2 – Wave 2A (`users`, `api-keys`, `organizations`, `projects`, `folders`) verified end-to-end across all 9 workspaces (85/85 suites, 690/690 tests, 0 skipped) and all 4 live DB engines (PostgreSQL 19.0, SQLite `node:sqlite`, MySQL 9.7.4, MongoDB 9.0.9 `rs0`). Governance checks clean (0 `.env` diffs, 0 `Prisma8Service` across all 8 migrated API modules, 0 `crypto` in `apps/api/src/api-keys`, 0 missing `.js` ESM imports across 108 modified/new TS files, 0 stray DB/temp files). `apps/api` lint noted 11 `turbo/no-undeclared-env-vars` warnings (`ENCRYPTION_MASTER_KEY`, `FOUNDER_USER_IDS`, `FOUNDER_USER_EMAILS`). Under explicit user approval (Option 1 + Option A, Rule §4), upgraded `apps/api/migrations/` metadata to Prisma `8.0.1` GA format, aligned 3 `@@index` entries in `contract.prisma` to `sort(createdAt, Desc)` (zero live DB DDL), ran `pnpm db:generate`, `prisma db sign`, and `prisma db verify` (exit 0, `1bc4cb58...`), and re-verified `adapter-prisma-postgres` (33/33) and `apps/api` (`check-types` + `build`).
- **2026-12-24** – Phase 2 – Wave 2B (`thoughts-board`, `board-elements`, `fokera`, `thought-bubble`) verified end-to-end across all 9 workspaces (89/89 suites, 746/746 tests, 0 skipped) and all 4 live DB engines (PostgreSQL 19.0, SQLite `node:sqlite`, MySQL 9.7.4, MongoDB 9.0.9 `rs0`); Wave 2A previously committed at `443a39e`. All 6 packages built, type-checked, linted (0 warnings), and passed live tests (`@logyx/core` 55/55, 92.91% stmts; `@logyx/adapters-infra` 25/25, 78.89%; `@logyx/adapter-sqlite` 27/27, 94.38%; `@logyx/adapter-prisma-postgres` 43/43, 99.36%; `@logyx/adapter-mysql` 26/26, 94.97%; `@logyx/adapter-mongodb` 28/28, 94.4%). `apps/api` passed check-types, lint (0 errors, 11 pre-existing `turbo/no-undeclared-env-vars` warnings), tests (61/61 suites, 542/542, 72.96% stmts; `thoughts-board` 97.03%, `board-elements` 93.05%, `fokera` 86.27%, `thought-bubble` 96.98%), and build (`prisma contract emit && nest build`). `apps/web` & `apps/mcp` check-types + lint clean (0 errors, 0 warnings). Governance checks clean: 0 `contract.prisma` diffs, 0 `.env` diffs, 0 `Prisma8Service` across all 12 migrated API modules, 0 forbidden Wave 2B imports, 0 missing `.js` ESM imports across 84 modified/new TS files, and 0 stray DB/temp files. (Note: `prisma-live-postgres.spec.ts` logged a non-fatal `CONTRACT.PRISMA_CONTRACT_SPACE_BEHIND` warning from the test PG DB.)
- **2026-12-24** – Phase 2 – Wave 2C (`kanban`) verified end-to-end across all 9 workspaces (90/90 suites, 767/767 tests, 0 skipped) and all 4 live DB engines (PostgreSQL 19.0, SQLite `node:sqlite`, MySQL 9.7.4, MongoDB 9.0.9 `rs0`); Wave 2B previously committed at `97aff7e`. All 6 packages built, type-checked, linted (0 warnings), and passed live tests against the updated #87 `wave2c-repository-contract.suite.ts` (`@logyx/core` 66/66, 93.84% stmts / `plugins/kanban` 97.91%; `@logyx/adapters-infra` 25/25, 78.89%; `@logyx/adapter-sqlite` 33/33, 95.31%; `@logyx/adapter-prisma-postgres` 51/51, 99.38%; `@logyx/adapter-mysql` 32/32, 95.92%; `@logyx/adapter-mongodb` 34/34, 95.56%). `apps/api` passed check-types, lint (0 errors, 11 pre-existing `turbo/no-undeclared-env-vars` warnings), tests (61/61 suites, 526/526, 75.09% stmts; `src/kanban` 97.75% stmts, `entity-dataloaders.ts` 93.8% stmts), and build (`prisma contract emit && nest build` + `postbuild.js`). `apps/web` & `apps/mcp` check-types + lint clean (0 errors, 0 warnings). Governance checks clean: 0 `contract.prisma` diffs, 0 `.env` diffs, 0 `Prisma8Service` across all 13 migrated API modules, 0 forbidden Wave 2C imports in `apps/api/src/kanban/`, 0 missing `.js` ESM imports across 76 modified/new TS files, `apps/api/prisma8` & `apps/api/generated` clean post-build, and 0 stray DB/temp files. (Note: `prisma-live-postgres.spec.ts` logged the same non-fatal `CONTRACT.PRISMA_CONTRACT_SPACE_BEHIND` warning from the test PG DB.)
- **2026-12-24** – **Phase 2 COMPLETE** – Wave 2D (`notifications`, `search`, `entityBatch`, lazy `prisma8`, SQLite Better Auth DB, `sqlite-local-boot.spec.ts`) verified end-to-end across all 9 workspaces (**94/94 suites, 816/816 tests, 0 skipped, 0 errors & 0 warnings everywhere incl. `--max-warnings 0` on `apps/api` and `apps/mcp`**) and all 4 live DB engines; Wave 2C previously committed at `c78e324`. `turbo.json` declared `ENCRYPTION_MASTER_KEY`, `FOUNDER_USER_IDS`, `FOUNDER_USER_EMAILS`, and test DB env vars, and `apps/api/eslint.config.mjs` enabled `projectService`, clearing all prior warnings. All 6 packages built, type-checked, linted (0 warnings), and passed live tests (`@logyx/core` 18/18, 78/78, 94.16% stmts; `@logyx/adapters-infra` 7/7, 25/25, 78.89%; `@logyx/adapter-sqlite` 2/2, 39/39, 96.02%; `@logyx/adapter-prisma-postgres` 2/2, 58/58, 99.4%; `@logyx/adapter-mysql` 1/1, 37/37, 96.44%; `@logyx/adapter-mongodb` 1/1, 39/39, 95.92%). `apps/api` passed check-types, `eslint --max-warnings 0`, tests (63/63 suites, 540/540, 84.52% stmts, incl. full NestJS SQLite + `local-fs` vertical-slice boot test `sqlite-local-boot.spec.ts` with `DATABASE_URL=""` and `hasPrisma8Instance() === false`), and build (`prisma contract emit && nest build` + `postbuild.js`). `apps/web` & `apps/mcp` check-types + `eslint --max-warnings 0` clean. Governance checks clean: 0 `contract.prisma`/`.env`/`schema.gql` diffs, `Prisma8Service` restricted solely to `prisma8.service.ts`, `prisma8.module.ts`, and `core/core.module.ts` (`createPostgresHandle`), `notification-dispatch.bridge.ts` & `document-crypto.helper.ts` removed, 0 missing `.js` ESM imports across 80 modified/new TS files, `apps/api/prisma8` & `apps/api/generated` clean post-build, and 0 stray DB/temp files. (Note: `prisma-live-postgres.spec.ts` logged the same pre-existing non-fatal `CONTRACT.PRISMA_CONTRACT_SPACE_BEHIND` warning from the test PG DB.) **Ready for Phase 3 (Bidirectional Sync Engine & Cloud Schema Migration — Rule §4 proposal required before any `contract.prisma` edit).**
- **2026-12-25** – Wave 2D committed locally on `staging` at `042e749`. Added the **Post-Phase 3 Pre-Push & Render Deployment Gate (before Phase 4)** covering the `343abd9 → 1bc4cb5` migration graph gap (`MIGRATION.SIGNATURE_NOT_IN_GRAPH` observed on the shared Supabase DB via `prisma db migrate --dry-run`), `db:migrate:prod` `--advance-ref db` removal, `prisma skills sync`, Render Node 24 / monorepo build-order / Pre-Deploy Command checks, and pushing `staging` → `main` before starting Phase 4 (`apps/desktop`).
- **2026-12-25** – **Phase 3 COMPLETE** – Bidirectional sync engine (`core.sync`, `SyncReplicator`, `sync.claimWorkspace`, `apps/api/src/sync` GraphQL facade, `SyncReplicator` pull-before-reconcile fix verified by `sync-e2e.spec.ts`), cloud schema & migration graph closure (`20261225T1203_align_desc_indexes` `343abd9 → 1bc4cb5` + `20261225T1204_phase3_sync_engine` `1bc4cb5 → ec3cfc4`, 20 additive ops for `PluginRecord`, `SyncCursor`, `SyncChange`), and `db:migrate:prod` cleanup verified independently across all 9 workspaces (**100/100 suites, 875/875 tests, 0 skipped, 0 errors & 0 warnings everywhere**). All 6 packages built, type-checked, linted (`--max-warnings 0`), and passed live 4-DB tests (`@logyx/core` 21/21, 97/97, 94.81% stmts; `@logyx/adapters-infra` 7/7, 25/25, 78.89%; `@logyx/adapter-sqlite` 2/2, 45/45, 96.3%; `@logyx/adapter-prisma-postgres` live PG 19.0 2/2, 66/66, 99.45%; `@logyx/adapter-mysql` live MySQL 9.7.4 1/1, 42/42, 96.62%; `@logyx/adapter-mongodb` live MongoDB 9.0.9 `rs0` 1/1, 44/44, 96.06%). `apps/api` passed `check-types`, `eslint --max-warnings 0`, tests (66/66, 556/556, 84.27% stmts incl. `sync-e2e.spec.ts` and `sqlite-local-boot.spec.ts`; `src/sync` 100% stmts), and `pnpm build` (`ec3cfc43...`). `apps/web` & `apps/mcp` passed `check-types` + `eslint --max-warnings 0`. Read-only `prisma db migrate --dry-run` against the shared Supabase DB exited `0` showing only `20261225T1204_phase3_sync_engine 1bc4cb5 → ec3cfc4` pending (0 `BoardType` errors, 0 `SIGNATURE_NOT_IN_GRAPH`). Governance invariants clean (`.env` untouched, `schema.gql` `+90/-0` strictly additive, `refs/db.json` still `1bc4cb58...`, `Prisma8Service` restricted to `prisma8.service.ts`/`prisma8.module.ts`/`core/core.module.ts`, 0 missing `.js` imports across 93 TS files, 0 stray DB/temp files). Note: `prisma-live-postgres.spec.ts` logged the pre-existing non-fatal `CONTRACT.PRISMA_CONTRACT_SPACE_BEHIND` warning on the local PG 19.0 test DB; secondary follow-up recorded to compare `clientUpdatedAt` against winning mutation `clientUpdatedAt` in `resolveLwwMutation` and run `prisma skills sync`. **Ready for commit/push & Render dashboard check → deploy `staging` → `main` → Phase 4 (`apps/desktop`).**
- **2026-12-25** – **Phase 4 Wave 4A COMPLETE** – Verified independently across Rust, TypeScript, and the full monorepo Turbo CI (`apps/desktop/` committed at `5f6e909` after Phase 3 Prisma DB ref advance `0e26c8a` → `ec3cfc4`, with IPC transaction lock and raw transparent official logo in `apps/desktop/public/icon.svg` and `apps/desktop/src-tauri/icons/icon.png`). **Cross-boundary audit:** all 20 Rust IPC commands (`sqlite_*`, `blob_*`, `keychain_*`, `vault_*`) + `"vault:file-changed"` event match TS callers verbatim (names, camelCase args, return payloads); `blobs.rs` traversal & symlink checks verified (`..`, `.`, `\`, leading/trailing `/`, `//`, `%2e%2e`, `%2f`, `%5c`, `%00`, `.meta`, symlink escape); `GraphQLSyncTransport` matches `apps/api/src/sync/{sync.resolver,dto/sync.inputs,entities/sync.entities}.ts` and `apps/api/src/schema.gql` 100%; 0 `node:*` / `@logyx/adapter-sqlite/node` imports in non-test `apps/desktop/src/**`; `dist/assets/` clean (0 `__vite-browser-external` / `"node:"`); `apps/desktop/package.json` `build`/`check-types`/`lint`/`test` contain zero `cargo`/`tauri` deps. **Rust (`apps/desktop/src-tauri`):** `cargo test` **19/19 passed** (0 failed, 0 ignored), `cargo clippy --all-targets -- -D warnings` exit 0 (0 warnings), `cargo build` exit 0. **Desktop TS (`apps/desktop`):** `pnpm build` (Vite 8.4.5), `pnpm check-types` (0 errors), `pnpm lint --max-warnings 0` (0 warnings), `pnpm test --coverage` (**6/6 suites, 25/25 passed**, `src/runtime/`: **96.65% stmts / 83.7% branch / 89.09% funcs / 96.65% lines**). **Monorepo CI:** **52/52 tasks succeeded** across 17 packages (125 passed / 3 skipped suites, 894 passed / 117 skipped tests).
- **2026-12-25** – **Phase 4 COMPLETE (Wave 4B verified)** – Promoted browser-safe runtime into `@logyx/desktop-runtime`, implemented in-process GraphQL executor & Apollo Link (`Query 43/43`, `Mutation 88/88`, `Subscription 6/6` matching `apps/api/src/schema.gql` + every `apps/web` `.graphql` file), and wired the full `apps/web` UI inside Tauri v2 with zero Node.js sidecar (uncommitted for user review). **Audit:** 0 `node:*` / `@logyx/adapter-sqlite/node` in non-test `packages/desktop-runtime/src/**` & `dist/**`; 0 `__vite-browser-external` / `"node:"` in `apps/desktop/dist/assets/`; all desktop behaviors in `apps/web` cleanly gated behind `isTauriRuntime()` or `NEXT_DESKTOP_DEV` / `NEXT_DESKTOP_EXPORT` / `NEXT_PUBLIC_DESKTOP_MODE`; `tauri.conf.json` configured for `dev:desktop` (`http://localhost:3002/workspace/`) & `build:desktop` (`../../web/out`, `url: "/workspace/"`), keeping `icons`, `assetProtocol`, and hardened CSP. **Metrics:** `@logyx/desktop-runtime` `build`/`check-types`/`lint --max-warnings 0` clean, **7/7 suites, 33/33 passed** (90.82% stmts / 76.32% branch / 86.81% funcs / 90.82% lines); `apps/web` `check-types` clean, **16/16 suites, 81/81 passed** (89.91% stmts / 82.25% branch / 79.36% funcs / 89.91% lines), `build:desktop` exit 0 (`out/workspace/index.html` 28,794 bytes), bare `pnpm lint` (`--max-warnings 0`) exit 0 with `out/` present (`out/**/*` in `eslint.config.mjs`), SSR `pnpm build` exit 0 after `build:desktop` (21/21 pages); `apps/desktop` `rust:test` **19/19 passed** (0 failed, 0 ignored, 0.78s), `rust:clippy` (`-D warnings`) 0 warnings, `cargo build` exit 0, Vite `build` (142ms, 657.18 kB / 181.85 kB gz), `check-types` & `lint --max-warnings 0` clean, `test` **1/1 suite, 2/2 passed**; **Turbo CI (`pnpm turbo run build lint check-types test`):** **56/56 tasks succeeded** across **18 packages** (33.504s; **130 passed / 3 skipped suites, 915 passed / 117 skipped tests** — live PG 31, MySQL 42, MongoDB 44 skipped cleanly with unset DB env vars; `api:build` logged 4 pre-existing non-fatal Prisma advisories). **Hygiene:** `.env` & `contract.prisma` diffs empty, 0 stray `.db`/`.sqlite`/temp files, no `target/`/`gen/`/`out/`/`.next/` in `git status`. **Remaining optional polish:** live macOS/Windows `tauri dev` & `tauri build` packaging smoke test (incl. WKWebView `'unsafe-eval'` dev check with Turbopack HMR), expected Next.js `output: 'export'` `proxy.ts` warning note, `blobs.rs` `create_dir_all(parent)`-before-`canonicalize` hardening, `TauriIpcSqliteExecutor` `Uint8Array -> number[]` BLOB binding if needed, Vite >500 kB chunk-size notice, and `apps/desktop/jest.config.cjs` empty coverage glob.
- **2026-12-25** – **Phase 4 Wave 4C COMPLETE & POLISHED** – Wave 4B previously committed at `3e9e9b3`. Final Wave 4C includes Discord-style 2-pane unified Settings modal (`Cmd+,`), global adaptive 6px slim scrollbars, `LOCAL_UNLIMITED` plan UX, native folder picker (`tauri-plugin-dialog 2.9.0`), persistent `storage-config.json` + hot-swappable SQLite/Blob roots (23 Rust IPC commands), passwordless `0o600` file keystore (`keystore.json`) with one-time legacy macOS Keychain migration, `desktop-device-id` moved into SQLite `PluginRecord` + short-circuited unlinked sync keychain reads, editable email on Desktop (`users.updateSelf` + `Member.email`) and Web (Better Auth `user.changeEmail` + `!token` guard), Tauri CORS + `set-auth-token` exposure in `apps/api/src/{main.ts,lib/auth.ts}`, flush sidebar profile with icon-only edit button, cleaned header/`NavUser`, neutral color & right-aligned action-level button hierarchy, Appearance accent colors & offline-bundled fonts (`UserSettingsSchema`, `SettingsProvider`, `layout.tsx`, `appearance.ts`), Solo Local vs Connected/LAN UX (`use-workspace-mode.ts`, `Project Thoughts`, `Server & Sync`, hidden dead Invite UI), and light-mode contrast fixes for `LogyMascot` (9 moods) and `NeuralLogoHero`. **Final verified metrics:** `apps/desktop/src-tauri` `cargo test` **29/29 passed**, `cargo clippy --all-targets -- -D warnings` 0 warnings, `cargo build` clean; `@logyx/desktop-runtime` `build`/`check-types`/`lint` 0 warnings, **8/8 suites, 45/45 passed** (`92.25%` stmts); `apps/api` `check-types`/`lint`, **66/66 suites, 556/556 passed**; `apps/web` `check-types`/`lint` 0 warnings, **19/19 suites, 103/103 passed**, `build:desktop` (22/22 pages) & SSR `build` (21/21 pages) exit 0; `apps/desktop` `check-types`/`lint`/`build`, **1/1 suite, 2/2 passed**. Ready to commit on `staging` and fast-forward `main` before Wave 4D-1.
