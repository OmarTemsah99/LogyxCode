# LogyxCode

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24-339933.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-12.11.2-F69220.svg)](https://pnpm.io/)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB.svg)](https://tauri.app/)

**LogyxCode** is an open-source (MIT), developer-first engineering workspace combining BlockNote technical RFCs, a 2D force-directed knowledge graph, a custom hand-drawn infinite canvas (**Thoughts Board**), an integrated agile **Kanban** tracker, a capability-guarded **Plugin SDK & Marketplace**, and a **51-tool Model Context Protocol (MCP)** server.

Use it in the browser, self-host it with your choice of database, or install the **local-first Desktop app** for macOS (Apple Silicon & Intel), Windows, and Linux—free forever with offline SQLite storage, optional Obsidian-style Markdown mirroring, signed in-app auto-updates, and optional Cloud / Self-Hosted / LAN sync.

- **Web App**: [logyxcode.dev](https://logyxcode.dev)
- **Download Desktop**: [logyxcode.dev/download](https://logyxcode.dev/download)
- **Documentation**: [logyxcode.dev/docs](https://logyxcode.dev/docs)
- **Interactive Canvas Playground (No Login)**: [logyxcode.dev/canvas-playground](https://logyxcode.dev/canvas-playground)
- **AI / Agent Index**: [logyxcode.dev/llms.txt](https://logyxcode.dev/llms.txt)

---

## Hexagonal Architecture Blueprint

LogyxCode isolates all core business logic inside `@logyx/core` behind ports, a command/query bus, and capability-guarded plugins. The exact same kernel runs inside NestJS (`apps/api`), the Tauri v2 Desktop host (`apps/desktop` + `@logyx/desktop-runtime`), and all four database adapters.

```mermaid
graph TD
    subgraph Clients
        Web[apps/web: Next.js 16 + React 19]
        Desktop[apps/desktop: Tauri v2 + Rust Host]
        Agent[AI Agents / IDEs: Claude Code, Cursor, Antigravity, Codex]
    end

    subgraph Runtime["Kernel, GraphQL & Shared MCP"]
        DesktopRT["@logyx/desktop-runtime (In-Process GraphQL + Apollo Link)"]
        MCPTools["@logyx/mcp-tools (51 Shared Tools)"]
        MCPServer["apps/mcp: Express 5 (/mcp & --stdio)"]
        LocalMCP["Desktop Loopback MCP (127.0.0.1:47321/mcp)"]
        API["apps/api: NestJS 12 + Apollo Server 5 (:8000)"]
        Core["@logyx/core (LogyxKernel, CapabilityGuard, Sync Engine)"]
        SDK["@logyx/plugin-sdk (Manifest, Trust Tiers, UI Slots)"]
    end

    subgraph Persistence["Swappable Persistence & Infra Adapters"]
        PG["PostgreSQL (Prisma 8 @logyx/adapter-prisma-postgres)"]
        SQLite["SQLite WAL + FTS5 (@logyx/adapter-sqlite)"]
        MySQL["MySQL 9 (@logyx/adapter-mysql)"]
        Mongo["MongoDB 9 rs0 (@logyx/adapter-mongodb)"]
        Infra["@logyx/adapters-infra (Supabase / Local FS Blobs, Resend, AES-256-GCM)"]
    end

    Web -->|GraphQL / graphql-ws| API
    Web -->|Static Export in WebView| Desktop
    Desktop --> DesktopRT
    DesktopRT --> Core
    DesktopRT --> LocalMCP
    LocalMCP --> MCPTools
    Desktop -->|Optional Outbox Sync| API

    Agent -->|Streamable HTTP / stdio| MCPServer
    Agent -->|Local Bearer lyx_local_| LocalMCP
    MCPServer --> MCPTools
    MCPServer -->|GraphQL + lyx_live_| API

    API --> Core
    Core --> SDK
    Core --> PG
    Core --> SQLite
    Core --> MySQL
    Core --> Mongo
    Core --> Infra
```

---

## Core Capabilities

### 1. Connected Technical Specs (BlockNote)
- Block-level rich-text editor powered by **BlockNote** with slash commands (`/`), code blocks, callouts (`>[!`), emoji picker (`:`), and side-by-side split views.
- Inline `[[` wiki-style linking builds a live bidirectional graph across documents with operation history (`DocumentOperation`).
- Instant document export to Markdown (`.md`) and fast trash recovery (**7 days** for docs, folders, and projects; **3 days** for uploads).

### 2. 2D Knowledge Graph
- Force-directed interactive graph (`react-force-graph-2d`) connecting documents, Kanban tickets, and Thoughts Board elements.
- Click any node directly in the graph to jump straight to that document, ticket, or canvas element.

### 3. Thoughts Board (Infinite Hand-Drawn Canvas)
- Custom canvas engine (`@logyx/canvas-core` + `@logyx/canvas-react`) with deterministic seeded sketchy strokes, local undo/redo, and 60fps Canvas 2D rendering.
- Nested, recursively collapsible `ThoughtBubble` containers, `Fokera` architecture cards, curved `RedString` connectors with draggable control points, SVG/PNG/JSON export, and real-time multi-cursor collaboration (`boardOps` + `boardPresence`).

### 4. Integrated Kanban Board
- Responsive columns, drag-and-drop ticket reordering, priority tiers (`LOW`–`URGENT`), status-colored cards, multi-assignees, watchers, threaded comments, and direct cross-links to documents and canvas nodes.
- Unified ticket details dialog with Markdown/checklist description editor, clipboard screenshot paste, drag-and-drop attachments, and single-key shortcuts (`s`, `p`, `a`, `d`, `w`, `Esc`).

### 5. App-Wide Attachments & Sandboxed Previewer
- Attach images (incl. `avif`, `bmp`, `svg`), videos (`mp4`, `webm`, `mov`, `m4v`, `mkv`, `avi`, `ogv`), audio (`mp3`, `wav`, `m4a`, `ogg`), PDFs, HTML, Markdown, plain text, CSV, JSON, and `.url` web bookmarks across both the File Tree and Kanban tickets.
- Dangerous executables and unsupported office formats (`.docx`, `.xlsx`, `.pptx`, `.exe`) are rejected.
- Unified in-app previewer renders native `<img>`, byte-range `<video>`/`<audio>`, `blob:`-backed PDF `<iframe>`, strictly isolated `<iframe sandbox="">` HTML previews (+ Source tab), and validated web link cards.

### 6. Local-First Desktop App (Tauri v2)
- Zero Node.js sidecar: Rust `rusqlite` SQLite WAL engine, custom `logyx-blob://` asset protocol, passwordless `0o600` local `keystore.json` (with legacy OS Keychain migration), and native folder selection under `<dataDir>/.logyx/`.
- **Opt-in Obsidian-Style Markdown Mirror**: Two-way watcher mirrors `<Project>/<Folder>/<Note>.md` and `assets/` on disk (plaintext when enabled) so external editors like Obsidian or VS Code stay synced with SQLite.
- **Flexible Sync Modes**: Run local-only forever (`LOCAL_UNLIMITED`), or link to LogyxCode Cloud, a self-hosted server, or a LAN API via OAuth API key (`lyx_live_...`) or email/password.
- **Signed In-App Auto-Updater**: Minisign-verified updates published to GitHub Releases `latest.json` (`Settings → Storage & Location → Check for Updates` + silent startup checks).
- **Zero Cookie Banners**: Native Desktop disables browser cookie consent prompts.

### 7. 51-Tool Model Context Protocol (MCP) Server
- Shared browser-safe `@logyx/mcp-tools` powers both `apps/mcp` (Express 5 Streamable HTTP `/mcp` & `--stdio`) and the built-in Desktop loopback server (`http://127.0.0.1:47321/mcp` with `lyx_local_...` tokens).
- Covers **51 tools across 14 domains**: Workspaces, Projects, Folders, Documents, Bookmarks, Thoughts Board, Fokeras, Kanban, Search, Notifications, Trash, Users, Health, and GraphQL.
- Remote API keys (`lyx_live_...`) are stored exclusively as one-way SHA-256 hashes.

### 8. Dynamic Plugin SDK & 3-Tier Trust Marketplace
- Build self-contained ESM extensions using `@logyx/plugin-sdk` (`defineLogyxPlugin`, flat `uiContributions` slots across `kanban-header`, `workspace-header`, `document-toolbar`, and `command-palette`, and safe structured `logyx.ui.view.v1` outputs).
- Enforced **30-capability `CapabilityGuard`**, manifest drift detection (`needsReapproval`), local folder sideloading, and **3-tier trust enforcement** (`verified` SHA-256 pinned, `unverified` explicit user consent, `unsafe` advisory auto-purge).
- See [docs/PLUGINS.md](./docs/PLUGINS.md) and [logyxcode.dev/docs/plugins](https://logyxcode.dev/docs/plugins).

### 9. Multi-Tenant Auth & Security
- Powered exclusively by **Better Auth 1.7** (`organization`, `bearer`, and OAuth plugins) with `owner`, `admin`, and `member` workspace roles and email invitations.
- Per-tenant AES-256-GCM encryption for stored documents and canvas payloads, TLS in transit, and strict CSP (no `'unsafe-eval'`) on Desktop.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Monorepo & Tooling** | [Turborepo](https://turbo.build/), `pnpm@12.11.2`, Node.js `>=24`, TypeScript `5.9.3` (strict) |
| **Frontend (`apps/web`)** | [Next.js 16](https://nextjs.org/) (App Router, dual SSR + static export), React 19, TailwindCSS v4, ShadCN UI / Radix, Zustand 5, Apollo Client 4 |
| **Backend (`apps/api`)** | [NestJS 12](https://nestjs.com/), Express 5, Apollo Server 5 (code-first GraphQL + `graphql-ws`), [Prisma 8](https://www.prisma.io/) |
| **Desktop (`apps/desktop`)** | [Tauri v2](https://tauri.app/), Rust (`rusqlite`, `notify`, `ureq`, `tauri-plugin-updater`, `tauri-plugin-dialog`), Vite 8 |
| **Persistence (4 Engines)** | PostgreSQL (Prisma 8), SQLite (WAL + FTS5 via `node:sqlite` / `rusqlite`), MySQL 9 (`mysql2`), MongoDB 9 (`rs0`) |
| **Authentication** | [Better Auth 1.7](https://www.better-auth.com/) (`organization`, `bearer`, GitHub/Google OAuth) |
| **Editor & Canvas** | BlockNote (`@blocknote/*`), `react-force-graph-2d`, `@logyx/canvas-core`, `@logyx/canvas-react` |
| **AI & Extensions** | `@modelcontextprotocol/sdk`, `@logyx/mcp-tools` (51 tools), `@logyx/plugin-sdk`, Zod 4 |
| **Testing** | Jest, React Testing Library, Supertest, `cargo test`, `clippy -D warnings` |

---

## Monorepo Structure

```text
.
├── apps/
│   ├── web/                       # Next.js 16 Web App (SSR :3001 & Desktop static export)
│   ├── api/                       # NestJS 12 GraphQL API (:8000, Prisma 8 contract)
│   ├── mcp/                       # Express 5 Remote & stdio MCP Server (:3002)
│   └── desktop/                   # Tauri v2 + Rust host (macOS, Windows, Linux)
├── packages/
│   ├── core/                      # @logyx/core hexagonal kernel, ports, sync engine, plugins
│   ├── adapters-infra/            # Blobs, mail, crypto, doc-format, events, local identity
│   ├── adapter-prisma-postgres/   # PostgreSQL adapter (Prisma 8)
│   ├── adapter-sqlite/            # Driver-agnostic SQLite WAL + FTS5 adapter
│   ├── adapter-mysql/             # MySQL 9 adapter (InnoDB + FULLTEXT)
│   ├── adapter-mongodb/           # MongoDB 9 adapter (replica-set tx + $text)
│   ├── desktop-runtime/           # Browser-safe runtime, in-process GraphQL, MCP & plugin bridge
│   ├── mcp-tools/                 # Shared 51-tool MCP definitions (browser & Node safe)
│   ├── plugin-sdk/                # Manifest Zod schemas, capabilities, trust/SHA-256, UI views
│   ├── plugin-daily-standup/      # Example & curated community plugin package
│   ├── canvas-core/               # Framework-agnostic hand-drawn canvas engine (MIT)
│   ├── canvas-react/              # React 19 canvas UI bindings (MIT)
│   ├── api/                       # @repo/api shared interfaces
│   ├── types/                     # @repo/types shared TypeScript & Zod types
│   ├── eslint-config/             # Shared ESLint presets
│   ├── typescript-config/         # Shared strict tsconfig presets
│   └── jest-config/               # Shared Jest presets
├── docs/PLUGINS.md                # Plugin SDK, manifest, security review & marketplace guide
├── .github/workflows/             # 4-platform Tauri Desktop release & auto-updater CI
└── demo-video/                    # Automated Playwright + TTS + FFmpeg demo video pipeline
```

---

## Getting Started

### Prerequisites

- **Node.js**: `>=24` (required for built-in `node:sqlite`)
- **pnpm**: `12.11.2` (**mandatory** — do not use `npm` or `yarn`)
  ```bash
  corepack enable
  corepack prepare pnpm@12.11.2 --activate
  ```
- **Rust stable** *(only if building or running `apps/desktop`)*: plus platform prerequisites (Xcode Command Line Tools on macOS; MSVC C++ Build Tools & WebView2 on Windows; `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf` on Ubuntu/Debian).

### 1. Install Dependencies & Copy Env Templates

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/mcp/.env.example apps/mcp/.env
```

### 2. Choose Your Backend Mode

#### Path A — Zero-Dependency Local SQLite Mode (Fastest)
No Docker, PostgreSQL, or Supabase account required. Set in `apps/api/.env`:

```env
DB_DRIVER="sqlite"
LOCAL_SQLITE_PATH="./.logyx-data/logyx.db"
STORAGE_DRIVER="local-fs"
LOCAL_STORAGE_DIR="./.logyx-data/blobs"
BETTER_AUTH_SECRET="replace-with-a-random-secret-at-least-32-characters-long"
BETTER_AUTH_URL="http://localhost:8000"
FRONTEND_URL="http://localhost:3001"
```

#### Path B — Full PostgreSQL + Prisma 8 Mode (Production Parity)
Start PostgreSQL (`v15+`):

```bash
docker run --name logyxcode-pg \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=logyxcode \
  -p 5432:5432 -d postgres:16
```

Configure `DATABASE_URL`, `DIRECT_URL`, `DATABASE_SSL=false`, `BETTER_AUTH_SECRET`, and either Supabase (`PROJECT_URL` / `SUPABASE_SERVICE_ROLE_KEY`) or `STORAGE_DRIVER="local-fs"` in `apps/api/.env`, then run from `apps/api/`:

```bash
cd apps/api
pnpm db:generate        # Emits Prisma 8 contract artifacts
pnpm prisma8:migrate    # Applies existing migrations
cd ../..
```

> `pnpm db:migrate` runs `prisma migration plan` (for authoring new migrations). To apply existing migrations on a fresh database, use `pnpm prisma8:migrate` (or `pnpm db:migrate:prod` in production).

### 3. Build Shared Workspace Packages & Start Dev Servers

```bash
pnpm turbo run build --filter=web^... --filter=api^... --filter=mcp^...
pnpm dev
```

Local services:
- **Web App**: `http://localhost:3001`
- **GraphQL API**: `http://localhost:8000/graphql`
- **MCP Server**: `http://localhost:3002/mcp` (health: `http://localhost:3002/health`)

---

## Self-Hosting & Adapter Drivers

All 11 optional driver variables are documented in `apps/api/.env.example` and default to standard cloud behavior when omitted:

| Variable | Allowed Values / Format | Default |
| :--- | :--- | :--- |
| `DB_DRIVER` | `prisma-postgres` \| `sqlite` \| `mysql` \| `mongodb` | `prisma-postgres` |
| `LOCAL_SQLITE_PATH` | File path or `:memory:` | `./.logyx-data/logyx.db` |
| `MYSQL_URL` | MySQL URI | `""` |
| `MONGODB_URL` | MongoDB URI | `""` |
| `MONGODB_DB_NAME` | Database name | `logyxcode` |
| `STORAGE_DRIVER` | `supabase` \| `local-fs` \| `memory` | `supabase` |
| `LOCAL_STORAGE_DIR` | Directory path | `./.logyx-data/blobs` |
| `LOCAL_STORAGE_SECRET` | HMAC secret string | Falls back to `BETTER_AUTH_SECRET` (dev) |
| `MAIL_DRIVER` | `resend` \| `noop` | `resend` (when `RESEND_API_KEY` set) |
| `CRYPTO_DRIVER` | `aes-gcm` \| `noop` | `aes-gcm` |
| `DOC_FORMAT_DRIVER` | `blocknote` \| `plain-markdown` | `blocknote` |

---

## Desktop App Development & Releases

```bash
# Run Tauri v2 Desktop in dev mode (builds against apps/web dev:desktop)
pnpm --filter @logyx/desktop tauri:dev

# Run Rust tests & lints
cd apps/desktop/src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cd ../../..

# Build native installer for the current OS (unsigned local build)
pnpm turbo run build --filter=web^...
pnpm --filter @logyx/desktop tauri:build -- --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

Signed release installers and `latest.json` auto-updater manifests for **macOS (Apple Silicon & Intel)**, **Windows (x64)**, and **Linux (x64)** are built automatically on `v*` tags via [`.github/workflows/desktop-release.yml`](./.github/workflows/desktop-release.yml). Configure `TAURI_SIGNING_PRIVATE_KEY` (and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) in GitHub Actions Secrets to enable signed updater artifacts.

---

## Verification & Workspace Commands

Always execute app-specific commands inside the target workspace directory:

```bash
# API
cd apps/api && pnpm check-types && pnpm lint && pnpm test

# Web (codegen reads ../api/src/schema.gql)
cd apps/web && pnpm codegen && pnpm check-types && pnpm lint && pnpm test
cd apps/web && pnpm build:desktop && pnpm build

# MCP
cd apps/mcp && pnpm check-types && pnpm lint && pnpm build

# Full monorepo CI pipeline
pnpm turbo run build lint check-types test
```

---

## Plugin Development, Contributing & Governance

Contributions are welcome! Please follow our repository conventions:

1. **ESM `.js` Extensions**: Relative imports inside `apps/api` and `packages/*` must include the `.js` extension.
2. **Database Schema Safety**: Any change to `apps/api/prisma8/contract.prisma` requires an explicit migration plan and impact analysis.
3. **Better Auth Exclusivity**: Better Auth is the sole authentication strategy on `apps/api`.
4. **Strict TypeScript**: TypeScript `5.9.3` strict mode; avoid unjustified `any`.
5. **UI Standards**: Use ShadCN primitives and semantic theme tokens (no pure `#000000` or `#ffffff`).
6. **Plugins**: Read [docs/PLUGINS.md](./docs/PLUGINS.md) before authoring or submitting extensions to the Marketplace.

Report security vulnerabilities or privacy/legal questions privately to [logyxcode@gmail.com](mailto:logyxcode@gmail.com).

---

## Additional Documentation

- [Plugins & Marketplace Guide](./docs/PLUGINS.md)
- [Backend API (`apps/api`)](./apps/api/README.md)
- [Frontend Web (`apps/web`)](./apps/web/README.md)
- [MCP Server (`apps/mcp`)](./apps/mcp/README.md)
- [Canvas Core (`@logyx/canvas-core`)](./packages/canvas-core/README.md)
- [Canvas React (`@logyx/canvas-react`)](./packages/canvas-react/README.md)
- [Demo Video Pipeline (`demo-video`)](./demo-video/README.md)

---

## License

Released under the [MIT License](./LICENSE). Copyright © 2026 Omar Temsah and LogyxCode Contributors.
