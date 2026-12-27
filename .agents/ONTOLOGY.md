# LogyxCode – Application Domain Ontology (v0.1.4)

This document is the authoritative, exhaustive domain ontology for the **LogyxCode** monorepo (v0.1.4 architecture). It captures every persisted model, native enum, RLS policy, hexagonal package boundary, sync protocol, multiplayer room lifecycle, plugin trust state, and desktop native host module.

> **Schema Authority Notice**: The PostgreSQL contract in [`apps/api/prisma8/contract.prisma`](../apps/api/prisma8/contract.prisma) is the single source of truth (**31 models**, **5 native enums**, **9 RLS policies**). Local-only tables (such as SQLite `sync_outbox`) and in-JSON records (`RedString`) are called out explicitly where they are not standalone Prisma models.

---

## 1. Executive Platform Overview

**LogyxCode** is a local-first, collaborative developer workspace uniting **rich-text documentation (BlockNote)**, **visual canvas ideation (Thoughts Board v2)**, **bidirectional knowledge graphs**, **agile Kanban task management**, **51-tool MCP automation**, and a **sandboxed plugin ecosystem** across web, cloud API, standalone MCP server, and native Tauri v2 desktop builds.

### Monorepo Applications (4) & Packages (17)

- **Apps (`apps/`)**:
  - `apps/api` (`api`): NestJS 12 GraphQL API (Code-First Apollo Server, port `8000`, WebSocket subscriptions, Better Auth, Prisma 8 Postgres + swappable DB drivers, coalesced `BoardRoomManager`).
  - `apps/web` (`web`): Next.js 16 (App Router) / React 19 / Tailwind CSS v4 / ShadCN UI / Zustand 5 / Apollo Client (dual web + static Tauri desktop export).
  - `apps/mcp` (`@repo/mcp-server`): Standalone MCP server over Express 5 (`stdio` and SSE transports) backed by `@logyx/mcp-tools`.
  - `apps/desktop` (`@logyx/desktop`): Tauri v2 native desktop shell (`dev.logyxcode.desktop`), hosting 12 Rust modules, `.logyx/` local engine storage, Obsidian-style Markdown vault mirroring, `logyx-blob://`, loopback MCP, and auto-updater.
- **Packages (`packages/`)** — **17 total**:
  - **Domain Kernel & Plugins**: `packages/core` (`@logyx/core`), `packages/plugin-sdk` (`@logyx/plugin-sdk`), `packages/plugin-daily-standup` (`@logyx/plugin-daily-standup`).
  - **Database Adapters (4)**: `packages/adapter-prisma-postgres` (`@logyx/adapter-prisma-postgres`), `packages/adapter-sqlite` (`@logyx/adapter-sqlite`), `packages/adapter-mysql` (`@logyx/adapter-mysql`), `packages/adapter-mongodb` (`@logyx/adapter-mongodb`).
  - **Infrastructure & Runtime**: `packages/adapters-infra` (`@logyx/adapters-infra`), `packages/desktop-runtime` (`@logyx/desktop-runtime`), `packages/mcp-tools` (`@logyx/mcp-tools`).
  - **Canvas Engine**: `packages/canvas-core` (`@logyx/canvas-core`), `packages/canvas-react` (`@logyx/canvas-react`).
  - **Shared Contracts & Tooling**: `packages/api` (`@repo/api`), `packages/types` (`@repo/types`), `packages/eslint-config` (`@repo/eslint-config`), `packages/jest-config` (`@repo/jest-config`), `packages/typescript-config` (`@repo/typescript-config`).

### Platform Architecture Diagram

```mermaid
graph TD
    subgraph Clients["Client Applications"]
        Web["apps/web (Next.js 16 + React 19)"]
        Desktop["apps/desktop (Tauri v2 + 12 Rust Modules)"]
        ExtMcp["apps/mcp (Express 5 stdio/SSE MCP)"]
    end

    subgraph Runtime["Shared UI, Canvas, Desktop & Tooling Packages"]
        CanvasReact["canvas-react (@logyx/canvas-react)"]
        CanvasCore["canvas-core (@logyx/canvas-core)"]
        DesktopRT["desktop-runtime (@logyx/desktop-runtime)"]
        McpTools["mcp-tools (@logyx/mcp-tools - 51 tools)"]
        SharedApi["api (@repo/api) & types (@repo/types)"]
        Tooling["eslint-config, jest-config, typescript-config"]
    end

    subgraph CoreLayer["Hexagonal Kernel & Plugin Packages"]
        Core["core (@logyx/core)"]
        PluginSdk["plugin-sdk (@logyx/plugin-sdk)"]
        Standup["plugin-daily-standup (@logyx/plugin-daily-standup)"]
    end

    subgraph Server["Cloud / Self-Hosted Backend"]
        Api["apps/api (NestJS 12 GraphQL + WS)"]
    end

    subgraph Adapters["Infrastructure & 4 Database Adapters"]
        Infra["adapters-infra (@logyx/adapters-infra)"]
        Pg["adapter-prisma-postgres"]
        Sq["adapter-sqlite"]
        My["adapter-mysql"]
        Mg["adapter-mongodb"]
    end

    subgraph Storage["Persistence & Native Assets"]
        Postgres["PostgreSQL 18 (Prisma 8 contract)"]
        LocalEngine[".logyx/ (logyxcode.sqlite, blobs/, plugins/)"]
        Vault["Markdown Vault Mirror (Obsidian-style)"]
        Loopback["Loopback MCP (127.0.0.1:47321/mcp)"]
        ObjStore["Supabase Storage / local-fs / memory"]
    end

    Web --> CanvasReact --> CanvasCore
    Web --> SharedApi
    Web --> DesktopRT
    Web --> Api
    Desktop --> DesktopRT
    Desktop --> LocalEngine
    Desktop --> Vault
    Desktop --> Loopback
    Loopback --> McpTools
    ExtMcp --> McpTools
    McpTools --> Api
    DesktopRT --> Core
    DesktopRT --> Sq
    DesktopRT --> PluginSdk
    DesktopRT --> Standup
    Api --> Core
    Api --> Infra
    Api --> Pg
    Api --> Sq
    Api --> My
    Api --> Mg
    Api --> PluginSdk
    Core --> Tooling
    Pg --> Postgres
    Infra --> ObjStore
    LocalEngine --> Sq
```

---

## 2. Core Domain Layers

### Layer A: Identity, Authentication & Security

Governed exclusively by **Better Auth** (PostgreSQL adapter with `organization()` and `bearer()` plugins). No custom JWT frameworks are permitted.

| Entity | Primary Key | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`User`** | `String` | Core profile (`name`, `email` unique, `emailVerified`, `image`, `settings` JSON string default `"{}"`, `createdAt`, `updatedAt`). Owns/references projects, folders, documents (`authorId`, `updatedBy`), operations, boards, board elements, tickets, comments, assignees, watchers, uploads, bookmarks, API keys, sync cursors/changes, and notifications (`actorId`, `userId`). RLS enabled (`Users_can_manage_their_own_profile`). |
| **`Account`** | `String` | Better Auth OAuth/credential link (`accountId`, `providerId`, `userId`, `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`, `password`). |
| **`Session`** | `String` | Persisted Better Auth session (`token` unique, `expiresAt`, `ipAddress`, `userAgent`, `userId`, `activeOrganizationId`). |
| **`Verification`** | `String` | Ephemeral email-verification / password-reset token (`identifier`, `value`, `expiresAt`). |
| **`ApiKey`** | `String` | Machine-to-machine / IDE / MCP token (`name`, `prefix`, `keyHash` unique SHA-256 hex, `userId`, `lastUsedAt`, `expiresAt`). Plaintext tokens use the `lyx_live_` prefix and are returned once on creation (`ApiKeyWithPlaintext`). |

**Transport & Desktop Credential Architecture**:
- **WebSocket One-Time Tokens (`generateWsToken`)**: Implemented in `apps/api/src/auth/auth.resolver.ts` and `WsAuthService` (`apps/api/src/auth/ws-auth.service.ts`). Issues a UUID token valid for **60 seconds**, single-use (`acknowledgeToken` deletes immediately upon handshake), and auto-evicted via timer to prevent memory leaks.
- **Desktop OS Keychain (`dev.logyxcode.desktop`)**: Implemented in `apps/desktop/src-tauri/src/keychain.rs`. Persists:
  - Cloud **bearer token** captured from Better Auth's `set-auth-token` response header (`packages/desktop-runtime/src/core/cloud-auth.client.ts`).
  - **AES-GCM master encryption key** under account `master-encryption-key` (64 hex characters generated via `OsRng`), used by `WebCryptoAesGcmAdapter` (`packages/desktop-runtime/src/core/tauri-keychain.adapter.ts`) for local field-level AES-GCM JSON/string envelope encryption. Falls back to restricted-permission `keystore.json` when an OS keychain backend is unavailable.

---

### Layer B: Multi-Tenancy, Governance & Plans

| Entity | Primary Key | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`Organization`** | `String` | Top-level tenant boundary (`name`, `slug` unique, `logo`, `metadata` JSON string storing signed plan entitlements, `createdAt`). Scopes `Member`, `Invitation`, `Project`, `PluginRecord`, `SyncCursor`, and `SyncChange`. |
| **`Member`** | `String` | Links `User` to `Organization` with role hierarchy defined in `packages/core/src/auth/workspace-policy.ts`: **`owner` (4) > `admin` (3) > `member` (2) > `viewer` (1)**. Unknown non-empty roles normalize conservatively to `viewer`. |
| **`Invitation`** | `String` | Organization invite (`organizationId`, `email`, `role`, `status`, `expiresAt`, `inviterId`). |
| **`Project`** | `String` | Functional workspace container (`name`, `authorId`, `organizationId`, `position`, `deletedAt`). Owns `Folder`, `Document`, `DocumentLink`, `Bookmark`, `ThoughtsBoard` (1:1 optional), `KanbanColumn`, `KanbanTicket`, and `Upload`. RLS enabled (`Members_can_manage_workspace_projects`). |

**Workspace Plan & Entitlements** (`packages/core/src/plugins/organizations/workspace-plan.logic.ts`, `plan-signer.ts`, exposed via `workspacePlanStatus`):
- **Tiers (`PlanTier`)**: `'FREE' | 'PRO_TRIAL' | 'PRO' | 'TEAM' | 'FOUNDER_UNLIMITED' | 'LOCAL_UNLIMITED'`.
- **Signed Metadata (`StoredPlanMetadata`)**: Stored in `Organization.metadata` and verified via HMAC (`HmacSignerPort` / `buildEntitlementPayload(workspaceId, tier, expiresAt)`). Cached with `DEFAULT_PLAN_CACHE_TTL_MS = 60_000`.
- **Founder Unlimited**: Verified via `isVerifiedFounderIdentity` matching configured founder user IDs or **email-verified** (`emailVerified === true`) founder emails; grants `UNLIMITED_QUOTA` (`999_999`) and `isFounderUnlimited: true`.
- **14-Day Trial (`PRO_TRIAL`)**: `TRIAL_DURATION_MS = 14 days` from workspace creation; active trials grant `UNLIMITED_QUOTA` and `mcpWriteEnabled: true`.
- **Post-Trial `FREE` Limits**: `maxProjects: 1`, `maxDocuments: 15`, `maxCanvasElements: 75`, `mcpWriteEnabled: false`. (Non-free tiers including `LOCAL_UNLIMITED`, `PRO_TRIAL`, `PRO`, `TEAM`, and `FOUNDER_UNLIMITED` grant `999_999` across all three quotas and `mcpWriteEnabled: true`.)
- **Workspace Project Plugin Constant**: `MAX_ACTIVE_PROJECTS_PER_WORKSPACE = 5` is also exported from `packages/core/src/plugins/projects/projects.plugin.ts`.

---

### Layer C: Hierarchical Knowledge & Document Graph

| Entity | Primary Key | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`Folder`** | `String` | Nested folder tree via self-relation `parentId` → `folders`. Scoped to `Project`, soft-deletable (`deletedAt`, `FOLDER_TRASH_RETENTION_MS = 7 days`). RLS enabled (`Members_can_manage_workspace_folders`). |
| **`Document`** | `String` | Rich-text document storing BlockNote JSON (`content: Jsonb`), searchable plain text/Markdown (`rawContent`), autoincrement unique short ID (`sid: Int` for `/d/<sid>` routing via `documentBySid`), optimistic version (`version`), `updatedBy`, `folderId`, `projectId`, `isPublic`, unique `shareToken` (for `publicDocument`), and soft-delete (`deletedAt`, `DOCUMENT_TRASH_EXPIRY_MS = 7 days`). RLS enabled (`Members_can_manage_workspace_documents` allows public docs or org members). |
| **`DocumentOperation`** | `String` | Block-level mutation log (`docId`, `blockId`, `userId`, `opType: OperationType`, `beforeData: Jsonb`, `afterData: Jsonb`, `createdAt`). Retention constant: `DOCUMENT_OPS_EXPIRY_MS = 30 days`. Indexed descending by `(docId, createdAt)` and `(blockId, createdAt)`. |
| **`DocumentLink`** | `String` | Directed semantic link (`sourceId` → `targetId`, `projectId`, unique `[sourceId, targetId]`). Powers backlinks, outgoing links, and the 2D knowledge graph (`documentGraph`). |
| **`Bookmark`** | `String` | User quick-access pin (`userId`, `documentId`, denormalized `projectId`, unique `[userId, documentId]`). RLS enabled (`Members_can_manage_Bookmark`). |

---

### Layer D: Visual Ideation (Thoughts Board v2)

Thoughts Board v2 pairs a custom Excalidraw-style canvas engine (`@logyx/canvas-core` + `@logyx/canvas-react`) with normalized element persistence, field-level LWW merging, AES-GCM encryption, and serialized multiplayer rooms.

| Entity | Primary Key | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`ThoughtsBoard`** | `String` | Infinite canvas workspace. Typed by `BoardType` (`TEAM` scoped 1:1 to `projectId` unique, or `PERSONAL` scoped to `userId`). Tracks monotonic board sequence `seq`, `engineVersion` (default `1`), `strings: Jsonb` (legacy/red-string connections), `isPublic`, and unique `shareToken`. RLS enabled (`Members_can_manage_ThoughtsBoard`). |
| **`BoardElement`** | `String` | Normalized v2 canvas primitive (`thoughtsBoardId`, `type`, optional self-referential `parentId` hierarchy, fractional sort `index`, `data: Jsonb`, `version`, `versionNonce`, `seq`, `isDeleted`, `createdById`). `data` is encrypted at rest under crypto field scope **`BoardElement.data`** (`org` for team boards, `user` for personal boards). RLS enabled (`Members_can_manage_BoardElement`). |
| **`Fokera`** | `String` | Legacy/mirrored floating card node (`thoughtsBoardId`, unique optional `elementId` linking back to `BoardElement`, `name`, `content: Jsonb`, `positionX`, `positionY`, `width`, `height`, `color`, `thoughtBubbleId`). Cross-linkable to Kanban tickets via `TicketFokeraLink`. RLS enabled (`Members_can_manage_Fokera`). |
| **`ThoughtBubble`** | `String` | Legacy/mirrored spatial grouping cluster (`thoughtsBoardId`, `label`, `color`, `positionX`, `positionY`, `width`, `height`, recursive `thoughtBubbleId`). RLS enabled (`Members_can_manage_ThoughtBubble`). |
| **`RedString`** *(in JSON)* | In `ThoughtsBoard.strings` | Not a standalone Prisma table. Stored as JSON array entries inside `ThoughtsBoard.strings` (`id`, `fromFokeraId`, `toFokeraId`, `sourceHandle`, `targetHandle`, optional `color`/`label`). |

**Concurrency, Rooms & Ephemeral Presence**:
- **Per-Property-Group LWW (`_fieldClocks`)**: `reconcileBoardElementOp` (`packages/core/src/plugins/thoughts-board/board-helpers.ts`) partitions element attributes into 4 clock groups stored in `data._fieldClocks`:
  - `geom`: `x`, `y`, `width`, `height`, `angle`, `points`, `controlPoint`, `startBinding`, `endBinding`, `routing`, `pressures`
  - `style`: `style`
  - `text`: `title`, `text`, `label`
  - `layout`: `collapsed`, `expandedSize`, `locked` (also governs `parentId` and z-`index`)
  - Concurrent non-overlapping edits merge without clobbering (`outcome: 'merge'`); ties fall back to `shouldAcceptBoardOp` (higher `version`, then lower `versionNonce`).
- **Server-Side `BoardRoomManager`** (`packages/core/src/plugins/board-elements/board-room.manager.ts`):
  - Serializes mutations per `boardId` via chained promise locks (`withBoardLock`).
  - Hydrates in-memory room state once via `ensureBoardMigrated` + decryption, evicting idle clean rooms after `roomTtlMs` (`DEFAULT_ROOM_TTL_MS = 5 * 60_000`).
  - Stages writes in `dirtyWrites` and coalesces DB flushes on a timer (**`flushDebounceMs: 250`** configured in `apps/api/src/core/core.module.ts`), while flushing **immediately** for new element inserts or deletions (`isDeleted`). Re-queues failed snapshots into `dirtyWrites` on DB errors and flushes remaining rooms on `shutdown()`.
  - Enforces `MAX_OPS_PER_BATCH = 500` and caches read/write access checks for `ACCESS_CACHE_TTL_MS = 30_000`.
- **Ephemeral Presence & Live Transforms**: `updateBoardPresence` publishes `BoardCollaboratorPresence` (cursor, `selectedIds`, `chatMessage`, up to **50** ephemeral `liveTransforms`, deterministic collaborator color) tagged with a per-session **`clientId`** (max 128 chars) so clients suppress echoing their own `boardOps` and drag previews.

---

### Layer E: Agile Project & Task Management (Kanban)

| Entity | Primary Key | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`KanbanColumn`** | `String` | Project workflow stage (`name`, `projectId`, `position`, `color`). Default columns seeded in `packages/core/src/plugins/kanban/kanban.helpers.ts`: `Todo`, `In Progress`, `In Review`, `Completed`. |
| **`KanbanTicket`** | `String` | Work item (`title`, `description: Jsonb`, `priority: TicketPriority` default `MEDIUM`, `position`, `projectId`, `authorId`, `status` FK → `KanbanColumn.id`, `dueDate`, `completedAt`). `isCompletedTicketExpired` marks completed tickets expired once `dueDate` passes end-of-day UTC or 3 days after `completedAt`. |
| **`TicketComment`** | `String` | Discussion comment (`content`, `ticketId`, `authorId`, `createdAt`, `updatedAt`). |
| **`TicketAssignee`** | `String` | Multi-assignee join table (`ticketId`, `userId`, unique `[ticketId, userId]`). |
| **`TicketWatcher`** | `String` | Notification subscription join table (`ticketId`, `userId`). |
| **`TicketAttachment`** | `String` | Asset join table linking `KanbanTicket` to `Upload` (`ticketId`, `uploadId`, unique `[ticketId, uploadId]`). |

---

### Layer F: Cross-System Linkage (Unified Graph)

All three linkage tables participate in `documentGraph` (`ProjectGraphSnapshot` → `DocumentGraph` with node `kind` values such as `DOCUMENT`, `TICKET`, `FOKERA`, `BUBBLE`):

```mermaid
flowchart LR
    Ticket["KanbanTicket"] -->|"TicketDocumentLink"| Doc["Document"]
    Ticket -->|"TicketFokeraLink"| Fokera["Fokera (elementId -> BoardElement)"]
    Doc -->|"DocumentLink"| TargetDoc["Document (target)"]
    Fokera -->|"thoughtBubbleId"| Bubble["ThoughtBubble"]
    BoardEl["BoardElement (parentId)"] -->|"parent/child"| BoardEl
```

| Entity | Unique Constraint | Purpose |
| :--- | :--- | :--- |
| **`TicketDocumentLink`** | `[ticketId, documentId]` | Connects work items directly to specs, RFCs, or runbooks. |
| **`TicketFokeraLink`** | `[ticketId, fokeraId]` | Connects work items to ideation nodes (bridged to v2 canvas via `Fokera.elementId`). |
| **`DocumentLink`** | `[sourceId, targetId]` | Directed doc-to-doc wiki/mention edge powering backlinks and neighborhood graph focus. |

---

### Layer G: Assets, Unified Trash & Activity Feeds

| Entity | Primary Key | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`Upload`** | `String` | Binary asset metadata (`key` unique, `url`, `filename`, `mimeType`, `size`, `_type: UploadType`, `context: UploadContext`, `uploadedBy`, optional `documentId`, `projectId`, `folderId`, soft-delete `deletedAt`). |
| **`Notification`** | `String` | Activity event (`userId` recipient, `actorId`, `_type` mapped from `type`, `action`, `message`, `priority`, `projectId`, `ticketId`, `ticketTitle`, `docId`, `docName`, `boardId`, `metadata: Jsonb`, `read`, `createdAt`). Delivered live via `onNotification` subscription. |

**Asset Storage & Quotas** (`packages/core/src/plugins/uploads/uploads.constants.ts`):
- **`UploadContext` (5 values)** → bucket mapping (`UPLOAD_BUCKET_MAP`):
  - `EDITOR_INLINE` → `editor-uploads`
  - `DOCUMENT_ATTACHMENT` → `attachments`
  - `USER_AVATAR` → `avatars`
  - `TICKET_ATTACHMENT` → `ticket-attachment`
  - `BOARD_IMAGE` → `editor-uploads`
- **`UploadType` (3 values)**: `IMAGE` (`MAX_IMAGE_BYTES = 5 MB`), `VIDEO` (`MAX_VIDEO_BYTES = 50 MB`), `FILE` (audio & documents `20 MB`). Workspace storage quota: `WORKSPACE_STORAGE_QUOTA_BYTES = 200 MB`.
- **Swappable Storage Drivers** (`apps/api/src/core/core.config.ts`): `supabase`, `local-fs`, or `memory`.
- **Unified Soft-Delete Trash**: `TrashBoard` (`apps/web/components/TrashBoard/TrashBoard.tsx`) and `emptyAllTrash` unify soft-deleted `Project` (**7 days**, `TRASH_RETENTION_MS`), `Folder` (**7 days**, `FOLDER_TRASH_RETENTION_MS`), `Document` (**7 days**, `DOCUMENT_TRASH_EXPIRY_MS`), and `Upload` (**3 days**, `UPLOAD_EXPIRY_MS`).
- **Project Attachments Gallery**: `AttachmentsGalleryView` (`apps/web/components/AttachmentsGallery/AttachmentsGalleryView.tsx`) surfaces project-wide media via `projectAttachments` and doc-scoped attachments via `documentAttachments`.
- **Desktop Blob Cache (`logyx-blob://`)**: `apps/desktop/src-tauri/src/blobs.rs` stores binaries under `<data_dir>/.logyx/blobs/` (metadata under `.meta/`) and serves them through the custom `logyx-blob://` URI scheme (and `http(s)://logyx-blob.localhost/` on Windows) with HTTP byte-range (`Accept-Ranges: bytes`, `Content-Range`), CORS, and `Cross-Origin-Resource-Policy: cross-origin` headers.

---

### Layer H: Local-First Sync & Plugin Ecosystem

| Entity / Table | Storage Scope | Key Fields & Semantics |
| :--- | :--- | :--- |
| **`SyncCursor`** | Prisma (Postgres) + Adapters | Per-device replication watermark (`workspaceId`, `deviceId`, `userId`, `lastSeq`, `lastPulledAt`, `lastPushedAt`). Unique on `[workspaceId, deviceId]`. |
| **`SyncChange`** | Prisma (Postgres) + Adapters | Append-only workspace changelog (`workspaceId`, `seq`, `entityType`, `entityId`, `operation`, `payload: Jsonb`, `mutationId`, `deviceId`, `actorId`, `baseVersion`, `serverVersion`, `createdAt`). Unique on `[workspaceId, seq]` and `[workspaceId, mutationId]` for idempotent pushes. |
| **`sync_outbox`** *(local-only)* | SQLite (`0001_init_pilot.sql`) & MongoDB | Not a Prisma model; typed in `@logyx/core/domain` as `SyncOutboxEntry` (`id`, `workspaceId`, `entityType`, `entityId`, `operation: 'upsert' \| 'delete'`, `payload`, `status: 'pending' \| 'synced' \| 'failed'`, `createdAt`, `syncedAt`, `error`). Buffers offline mutations until `SyncReplicator` flushes them to `pushSyncMutations`. |
| **`PluginRecord`** | Prisma (Postgres) + SQLite `plugin_records` | Isolated per-plugin key-value store (`workspaceId`, `pluginId`, `namespace`, `key`, `value: Jsonb`, `version`, `updatedAt`, `deletedAt`). Unique on `[workspaceId, pluginId, namespace, key]`. |

**Replication & Conflict Resolution** (`packages/core/src/plugins/sync/`):
- Covers **18 entity types** in `sync-applier.ts`: `project`, `folder`, `document`, `documentLink`, `upload`, `bookmark`, `thoughtsBoard`, `thoughtBubble`, `fokera`, `boardElement`, `kanbanColumn`, `kanbanTicket`, `ticketComment`, `ticketDocumentLink`, `ticketFokeraLink`, `ticketWatcher`, `ticketAttachment`, and `pluginRecord`.
- **`resolveSyncMutation`** outcomes (`SyncConflictResolution`): `applied`, `deduplicated` (matching `mutationId`), `merged_blocks` (BlockNote block-level merge using `payload.changes` + `_deleted`), `merged_board_element` (`shouldAcceptBoardOp` version/nonce), `client_wins_lww`, `server_wins_lww`.
- **Workspace Claim (`claimLocalWorkspace`)**: Imports a local desktop `WorkspaceClaimSnapshot` (projects, folders, documents, uploads, bookmarks, boards, bubbles, fokeras, boardElements, columns, tickets, ticketAttachments, pluginRecords) into a cloud workspace, remapping IDs and advancing the device `SyncCursor`.
- **Live Notification**: `syncChangesAvailable(workspaceId)` GraphQL subscription wakes connected devices when `latestSeq` advances.

**Plugin Ecosystem & Trust Model** (`packages/plugin-sdk`, `packages/plugin-daily-standup`, `apps/desktop/src-tauri/src/plugins.rs`, `apps/api/src/core/dynamic-plugin-loader.ts`):
- **Storage Layout**: Installed desktop bundles reside in `<data_dir>/.logyx/plugins/` with enablement, approved permissions, `unverified_risk_accepted`, and `removed_unsafe` purge notices persisted in `plugins-state.json` (max manifest `64 KB`, max entry bundle `2 MB`).
- **Verification States (`pluginTrustStatusSchema`)**:
  - **`verified`**: Present in catalog with `verification.status === 'verified'`, matching manifest version, and valid SHA-256 bundle digest.
  - **`unverified`**: Not reviewed, outdated relative to the latest verified release, or SHA-256 mismatch (`integrityValid: false`). Requires explicit user risk acceptance (`unverified_risk_accepted`).
  - **`unsafe`**: Matched by a `PluginSafetyAdvisory` (severity `high` or `critical`, e.g., `LYX-ADV-2026-001` for `community.revoked-demo`). Automatically purged via `plugins_purge_unsafe` with a persistent user notice (`RemovedUnsafeNoticeRecord`).
- **Curated Community Catalog (`CURATED_MARKETPLACE_CATALOG`)**:
  - `community.daily-standup` v1.1.0 (`verified` — Daily Standup Generator)
  - `community.doc-stats` v1.1.0 (`verified` — Workspace Doc Stats)
  - `community.sprint-changelog` v1.0.0 (`unverified` — Sprint Changelog Builder)
- **Server-Side Dynamic Loader**: `loadExternalPluginsFromDir` (`apps/api/src/core/dynamic-plugin-loader.ts`) validates manifests via `@logyx/plugin-sdk` and mounts plugins directly onto the `LogyxKernel`.

---

### Layer I: Desktop Native Host & Local MCP

**Tauri v2 Native Host (`apps/desktop/src-tauri/src/`) — 12 Rust Modules**:

| Module | Responsibility & Key Commands / Mechanics |
| :--- | :--- |
| **`lib.rs`** | Registers `tauri_plugin_dialog`, `tauri_plugin_updater`, the `logyx-blob://` URI scheme handler, initializes managed state (`StorageConfigState`, `SqliteState`, `BlobState`, `KeychainState`, `VaultManager`, `McpServerState`), and exposes all IPC commands. |
| **`main.rs`** | Binary entrypoint calling `logyx_desktop_lib::run()` (suppresses Windows console in release builds). |
| **`sqlite.rs`** | Local SQLite engine (`logyxcode.sqlite`, WAL mode + `PRAGMA foreign_keys`). Commands: `sqlite_query`, `sqlite_execute`, `sqlite_begin`, `sqlite_commit`, `sqlite_rollback`, `sqlite_info`. |
| **`blobs.rs`** | Local blob store (`.logyx/blobs/` + `.meta/`), Range/CORS/CORP URI responses. Commands: `blob_put`, `blob_get`, `blob_delete`, `blob_exists`, `blob_info`, `blob_save_to_disk`. |
| **`keychain.rs`** | OS keychain (`dev.logyxcode.desktop`) with `keystore.json` fallback & 64-hex master key generator. Commands: `keychain_set`, `keychain_get`, `keychain_delete`, `keychain_get_or_create_master_key`. |
| **`storage_config.rs`** | Manages `storage-config.json`, custom data directory picking, `.logyx/` engine layout creation & atomic migration (with WAL checkpoint + rollback) from pre-4D-2c root layouts. Commands: `storage_get_config`, `storage_pick_directory`, `storage_set_data_dir`, `storage_set_workspace_mirror`. |
| **`vault.rs`** | Two-way Obsidian-style Markdown vault mirror backed by `notify` recursive file watcher (`vault:file-changed`), 3s self-write suppression, asset mirroring, and stale file pruning. Commands: `vault_configure`, `vault_status`, `vault_write_note`, `vault_delete_note`, `vault_mirror_asset`, `vault_delete_asset`, `vault_prune_stale`, `vault_scan_notes`. |
| **`mcp_server.rs`** | Built-in loopback HTTP MCP endpoint at **`http://127.0.0.1:47321/mcp`** (configurable port `>= 1024`). Strict loopback `Host` header check (`127.0.0.1`, `localhost`, `[::1]`), `4 MB` max body, `32 KB` max headers, `32` max concurrent requests, `30s` bridge timeout. Forwards requests over `mcp:http-request` to `packages/desktop-runtime/src/mcp/desktop-mcp.bridge.ts`. Commands: `mcp_status`, `mcp_configure`, `mcp_http_respond`, `mcp_set_bridge_ready`. |
| **`plugins.rs`** | Local plugin bundle store (`.logyx/plugins/` & `plugins-state.json`), folder inspection, enable/disable, uninstall, and unsafe purge notices. Commands: `plugins_list_installed`, `plugins_read_entry`, `plugins_install_bundle`, `plugins_inspect_folder`, `plugins_install_from_folder`, `plugins_set_enabled`, `plugins_uninstall`, `plugins_purge_unsafe`, `plugins_list_removed_unsafe`, `plugins_dismiss_removed_notice`. |
| **`http_client.rs`** | Native HTTP transport bypassing WebView CORS limits & streaming blobs. Commands: `net_http_request`, `net_download_to_blob`, `net_upload_blob`, `net_save_url_to_disk`. |
| **`updater.rs`** | Signed Tauri auto-updater targeting GitHub Releases `latest.json` (`updater:download-progress` events). Commands: `updater_current_version`, `updater_check`, `updater_install_and_relaunch`. |
| **`external_url.rs`** | Validates `https://` URLs (max 2048 bytes, rejects shell metacharacters & whitespace) and opens in OS browser. Command: `open_external_url`. |

**`.logyx/` Engine Layout & Vault Mirror**:
```text
<data_dir>/
├── .logyx/
│   ├── logyxcode.sqlite      # Primary local database (WAL, foreign_keys=ON)
│   ├── blobs/                # Content blobs (+ .meta/ MIME & size records)
│   └── plugins/              # Installed bundles + plugins-state.json
└── <Project Name>/           # Optional Obsidian-style mirrored Markdown vault
    ├── <Folder>/<Doc>.md     # Synced bidirectionally with vault.rs watcher
    └── <Assets>              # Mirrored binary attachments
```

**Shared 51-Tool MCP Surface (`packages/mcp-tools/src/tools/`)**:
Both `apps/mcp` (external `stdio`/SSE) and Desktop loopback (`127.0.0.1:47321/mcp`) expose the same **51 tools** across 14 modules:
- `documents` (9): `create_document`, `get_document`, `update_document`, `delete_document`, `list_documents`, `move_document`, `search_documents`, `get_document_backlinks`, `get_document_outgoing_links`
- `kanban` (8): `list_tickets`, `get_ticket`, `create_ticket`, `update_ticket`, `move_ticket`, `delete_ticket`, `add_ticket_comment`, `delete_ticket_comment`
- `folders` (5): `list_folders`, `create_folder`, `rename_folder`, `delete_folder`, `move_folder`
- `thoughts-board` (5): `get_thoughts_board`, `get_personal_board`, `update_board_strings`, `upsert_board_elements`, `toggle_bubble_collapse`
- `trash` (5): `list_trash`, `restore_document`, `restore_folder`, `restore_project`, `empty_trash`
- `fokera` (4): `create_fokera`, `update_fokera_content`, `rename_fokera`, `delete_fokera`
- `projects` (4): `list_projects`, `create_project`, `rename_project`, `delete_project`
- `notifications` (3): `list_notifications`, `mark_notification_read`, `mark_all_notifications_read`
- `bookmarks` (2): `list_bookmarks`, `toggle_bookmark`
- `users` (2): `get_current_user`, `list_workspace_members`
- `graphql` (1): `graphql_query`
- `health` (1): `check_health`
- `search` (1): `search_workspace`
- `workspaces` (1): `list_workspaces`

---

## 3. Complete Prisma Schema Index (31 Models, 5 Native Enums, 9 RLS Policies)

### Models (31)

1. `User` · 2. `Account` · 3. `ApiKey` · 4. `Organization` · 5. `Project` · 6. `Folder` · 7. `Document` · 8. `Bookmark` · 9. `DocumentLink` · 10. `DocumentOperation` · 11. `ThoughtsBoard` · 12. `BoardElement` · 13. `ThoughtBubble` · 14. `Fokera` · 15. `Invitation` · 16. `KanbanColumn` · 17. `KanbanTicket` · 18. `Member` · 19. `Notification` · 20. `Session` · 21. `TicketAssignee` · 22. `Upload` · 23. `TicketAttachment` · 24. `TicketComment` · 25. `TicketDocumentLink` · 26. `TicketFokeraLink` · 27. `TicketWatcher` · 28. `Verification` · 29. `PluginRecord` · 30. `SyncCursor` · 31. `SyncChange`

### Native Enums (5)

| Enum | Values |
| :--- | :--- |
| **`BoardType`** | `PERSONAL`, `TEAM` |
| **`OperationType`** | `update`, `insert`, `delete` |
| **`TicketPriority`** | `LOW`, `MEDIUM`, `HIGH`, `URGENT` |
| **`UploadContext`** | `EDITOR_INLINE`, `DOCUMENT_ATTACHMENT`, `USER_AVATAR`, `TICKET_ATTACHMENT`, `BOARD_IMAGE` |
| **`UploadType`** | `IMAGE`, `VIDEO`, `FILE` |

### PostgreSQL RLS Policies (9)

- `Members_can_manage_BoardElement` (`BoardElement`)
- `Members_can_manage_Bookmark` (`Bookmark`)
- `Members_can_manage_Fokera` (`Fokera`)
- `Members_can_manage_ThoughtBubble` (`ThoughtBubble`)
- `Members_can_manage_ThoughtsBoard` (`ThoughtsBoard`)
- `Members_can_manage_workspace_documents` (`Document`)
- `Members_can_manage_workspace_folders` (`Folder`)
- `Members_can_manage_workspace_projects` (`Project`)
- `Users_can_manage_their_own_profile` (`User`)

---

## 4. Operational Lifecycles & Data Flows

### Unified Document, Folder, Project & Upload Trash Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: "Created (deletedAt = null)"
    Active --> Updated: "Edit / Version Bump (DocumentOperation)"
    Active --> Trashed: "Soft Delete (deletedAt = now())"
    Trashed --> Active: "Restore (deletedAt = null)"
    Trashed --> Expired: "Retention elapsed (Docs/Folders/Projects: 7d, Uploads: 3d)"
    Trashed --> [*]: "Hard Delete / emptyAllTrash (Admin/Owner)"
    Expired --> [*]: "Auto-Purged on Cleanup"
```

### Kanban Ticket Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Todo: "Created in Todo column"
    Todo --> InProgress: "Dragged / Assigned (TicketAssignee)"
    InProgress --> InReview: "Status changed"
    InReview --> Completed: "Completed (completedAt = now())"
    Completed --> InProgress: "Reopened (completedAt = null)"
    Completed --> Expired: "Past dueDate EOD UTC or +3d after completedAt"
    Expired --> [*]: "Cleared via clearCompletedTickets"
```

### Local-First Sync & Multiplayer Board Room Flow

```mermaid
flowchart LR
    LocalEdit["Local Edit (Desktop / Web)"] --> SqliteOutbox["SQLite sync_outbox (pending)"]
    SqliteOutbox -->|"SyncReplicator pushSyncMutations"| SyncApi["API Sync Endpoint (idempotent mutationId)"]
    SyncApi --> Conflict["resolveSyncMutation (blocks / board LWW / ts LWW)"]
    Conflict --> SyncChange["SyncChange (monotonic seq)"]
    SyncChange -->|"syncChangesAvailable + pullSyncChanges"| OtherDevices["Peer Devices (SyncCursor)"]

    CanvasEdit["Canvas Op + _fieldClocks + clientId"] -->|"applyBoardOps (max 500 ops)"| RoomLock["BoardRoomManager (withBoardLock)"]
    RoomLock --> Reconcile["reconcileBoardElementOp (geom/style/text/layout)"]
    Reconcile -->|"boardOps WS broadcast"| Peers["Connected Peers (skip matching clientId)"]
    Reconcile -->|"dirtyWrites (250ms debounce; immediate insert/delete)"| DbFlush["Encrypted BoardElement DB Write"]
    CanvasDrag["Pointer / liveTransforms (max 50)"] -->|"updateBoardPresence"| Peers
```

---

## 5. Key Repository References

- Prisma Contract: [`apps/api/prisma8/contract.prisma`](../apps/api/prisma8/contract.prisma)
- Generated GraphQL Schema: [`apps/api/src/schema.gql`](../apps/api/src/schema.gql)
- Core Domain Entities: [`packages/core/src/domain/entities.ts`](../packages/core/src/domain/entities.ts)
- Core Plugins Index: [`packages/core/src/plugins/index.ts`](../packages/core/src/plugins/index.ts)
- Board Room Manager: [`packages/core/src/plugins/board-elements/board-room.manager.ts`](../packages/core/src/plugins/board-elements/board-room.manager.ts)
- Board Helpers & `_fieldClocks`: [`packages/core/src/plugins/thoughts-board/board-helpers.ts`](../packages/core/src/plugins/thoughts-board/board-helpers.ts)
- Sync Conflict Resolver: [`packages/core/src/plugins/sync/sync-conflict.ts`](../packages/core/src/plugins/sync/sync-conflict.ts)
- Plugin Trust & SHA-256 Evaluation: [`packages/plugin-sdk/src/trust.ts`](../packages/plugin-sdk/src/trust.ts)
- Curated Catalog & Advisories: [`packages/plugin-daily-standup/src/bundle.ts`](../packages/plugin-daily-standup/src/bundle.ts)
- Shared 51 MCP Tools: [`packages/mcp-tools/src/tools/`](../packages/mcp-tools/src/tools/)
- Desktop Tauri Entrypoint: [`apps/desktop/src-tauri/src/lib.rs`](../apps/desktop/src-tauri/src/lib.rs)
- Desktop SQLite Schema (`sync_outbox`): [`packages/adapter-sqlite/src/migrations/0001_init_pilot.sql`](../packages/adapter-sqlite/src/migrations/0001_init_pilot.sql)
