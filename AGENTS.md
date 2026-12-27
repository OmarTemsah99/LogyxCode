# LogyxCode – AI Agent Instructions & Architecture Guide

Welcome to **LogyxCode**. This repository is an enterprise-grade monorepo combining rich-text collaborative documentation, visual canvas ideation (Thoughts Board), bidirectional knowledge linking, and agile Kanban project management.

---

## 🔒 1. Non-Overridable Rules (Absolute Constraints)

Every AI agent operating in this codebase MUST strictly respect these four rules without exception:

1. **Schema Safety (Rule §4)**: Never modify `apps/api/prisma8/contract.prisma` without explicit user approval, a migration plan, and an impact analysis.
2. **Authentication (Rule §5)**: Better Auth is the ONLY authorized auth system. Custom JWT, mixed strategies, or alternative providers are strictly forbidden.
3. **ESM Import Mandatory Extension (Rule §3)**: All local and relative imports within `apps/api` MUST explicitly include the `.js` file extension (e.g. `import { Service } from './service.js'`).
4. **Package Manager (Rule §1)**: `pnpm` is the sole authorized package manager (`pnpm@12.x`). Running `npm` or `yarn` is prohibited.

---

## 2. Monorepo Architecture & Tech Stack

```
LogyxCode/
├── apps/ (4 apps)
│   ├── api/                      → NestJS 12.x, Apollo GraphQL (Code-First), PostgreSQL, Prisma 8.x, Better Auth 1.7.x (Port 8000)
│   ├── desktop/                  → Tauri v2 + Rust 12-module local-first desktop host (SQLite, blobs, keychain, vault mirror, local MCP)
│   ├── mcp/                      → Model Context Protocol server (Express 5, Zod 4, Jose, SSE & stdio transports)
│   └── web/                      → Next.js 16.x (App Router & static desktop export), React 19.x, TailwindCSS v4.x, ShadCN UI, Zustand 5.x
├── packages/ (17 packages)
│   ├── adapter-mongodb/          → MongoDB persistence adapter for @logyx/core ports
│   ├── adapter-mysql/            → MySQL persistence adapter for @logyx/core ports
│   ├── adapter-prisma-postgres/  → Prisma 8 PostgreSQL persistence adapter for @logyx/core ports
│   ├── adapter-sqlite/           → SQLite (WAL + FTS5 + sync_outbox) adapter for Node and Tauri
│   ├── adapters-infra/           → Infra adapters (blobs, mail, events, formatting, crypto, plugins, local identity)
│   ├── api/                      → Shared API interfaces & utilities (@repo/api)
│   ├── canvas-core/              → Framework-agnostic 2D infinite canvas engine & LWW collab primitives
│   ├── canvas-react/             → React 19 bindings & CanvasView component for @logyx/canvas-core
│   ├── core/                     → Hexagonal plugin kernel, domain logic, ports & first-party plugins
│   ├── desktop-runtime/          → Browser-safe local-first desktop runtime & in-process Apollo Link
│   ├── eslint-config/            → Shared ESLint flat configuration
│   ├── jest-config/              → Shared Jest configuration
│   ├── mcp-tools/                → Browser-safe shared MCP tools (51 tools), resolvers & server factory
│   ├── plugin-daily-standup/     → Reference external plugin (Daily Standup Generator) & catalog
│   ├── plugin-sdk/               → Browser-safe plugin authoring SDK, manifest validator & loader helpers
│   ├── types/                    → Shared TypeScript domain types (TypeScript 5.9.3, Zod 4.6.x)
│   └── typescript-config/        → Shared TypeScript strict configuration
└── .agents/                      → Rules, application ontology, plans & AI skill library
```

---

## 3. Modular Governance & Rules Index

Detailed rules are maintained as specialized domain files under [`.agents/rules/`](.agents/rules/):

| Domain                     | Rule File                                                                  | Primary Scope & Enforcements                                                                              |
| :------------------------- | :------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| **Governance & Safety**    | [`00-core-authority.md`](.agents/rules/00-core-authority.md)               | Rule authority, change approval thresholds (§8), clarification protocol (§9), commit contract (§11).      |
| **Backend & API**          | [`01-api-rules.md`](.agents/rules/01-api-rules.md)                         | NestJS 12, GraphQL resolvers, mandatory `.js` ESM imports, services, guards, subscriptions, Port 8000.    |
| **Frontend & Design**      | [`02-frontend-design-rules.md`](.agents/rules/02-frontend-design-rules.md) | Next.js 16, React 19, Server Components default, ShadCN UI, Zustand stores, Apollo Client, design system. |
| **MCP Server**             | [`03-mcp-rules.md`](.agents/rules/03-mcp-rules.md)                         | `@modelcontextprotocol/sdk`, Zod 4 schemas, Express 5, Bearer/Jose authentication, rate limits.           |
| **Database & Schema**      | [`04-database-rules.md`](.agents/rules/04-database-rules.md)               | Prisma contract single source of truth, migration plan protocol, soft deletes, indexing.                  |
| **Auth & Security**        | [`05-auth-rules.md`](.agents/rules/05-auth-rules.md)                       | Better Auth exclusive strategy, `owner`/`admin`/`member`/`viewer`, `generateWsToken`, keychain tokens.    |
| **Code Quality & Testing** | [`06-code-quality-testing.md`](.agents/rules/06-code-quality-testing.md)   | TypeScript 5.9.3 strict, complexity limits, Jest/RTL/Supertest/Rust checks, prohibited patterns.          |
| **Desktop, Rust & Tauri**  | [`07-desktop-rust-tauri-rules.md`](.agents/rules/07-desktop-rust-tauri-rules.md) | Tauri v2 12-module Rust host, async IPC, `logyx-blob://`, CSP, cross-platform CI, browser-safety.   |

---

## 4. Application Domain Ontology

Before proposing data changes, new resolvers, or UI features, consult the exhaustive domain model in [`.agents/ONTOLOGY.md`](.agents/ONTOLOGY.md):

- **Identity & Access**: `User`, `Session`, `Account`, `Verification`, `ApiKey` (`lyx_live_...`)
- **Multi-Tenancy**: `Organization`, `Member` (`owner`/`admin`/`member`/`viewer`), `Invitation`
- **Hierarchical Knowledge**: `Project`, `Folder`, `Document` (BlockNote, `sid`, `version`), `DocumentOperation`, `DocumentLink`, `Bookmark`
- **Visual Ideation**: `ThoughtsBoard` (`PERSONAL`/`TEAM`), `BoardElement` (AES-GCM encrypted `data`), `Fokera` (canvas node), `ThoughtBubble` (cluster), `RedString`
- **Agile Task Management**: `KanbanColumn`, `KanbanTicket` (cross-linked to `Document` and `Fokera`), `TicketComment`, `TicketAttachment`
- **Sync, Assets & Feeds**: `SyncCursor`, `SyncChange`, `SyncOutbox` (SQLite), `Upload` (Supabase / local blobs, unified soft-delete Trash), `Notification`

---

## 5. Command Execution Rules (CRITICAL)

> [!WARNING]
> **Never run app-specific commands from the monorepo root.** Always set the working directory to the target workspace.

| Workspace         | Task                   | Command                                        |
| :---------------- | :--------------------- | :--------------------------------------------- |
| `apps/api`        | Run tests              | `pnpm test`                                    |
| `apps/api`        | Type check             | `pnpm check-types`                             |
| `apps/api`        | Run linter             | `pnpm lint`                                    |
| `apps/api`        | Prisma contract emit   | `pnpm db:generate`                             |
| `apps/api`        | Prisma migration plan  | `pnpm db:migrate`                              |
| `apps/web`        | Run tests              | `pnpm test`                                    |
| `apps/web`        | Type check             | `pnpm check-types`                             |
| `apps/web`        | Run linter             | `pnpm lint`                                    |
| `apps/web`        | GraphQL codegen        | `pnpm codegen`                                 |
| `apps/web`        | Desktop static export  | `pnpm build:desktop`                           |
| `apps/mcp`        | Build server           | `pnpm build`                                   |
| `apps/mcp`        | Type check             | `pnpm check-types`                             |
| `apps/desktop`    | Rust check/test/clippy | `pnpm rust:check` / `rust:test` / `rust:clippy`|
| `apps/desktop`    | JS tests / build       | `pnpm test` / `pnpm build`                     |
| `apps/desktop`    | Tauri dev / build      | `pnpm tauri:dev` / `pnpm tauri:build`          |
| `packages/*`      | Core/package checks    | `pnpm check-types && pnpm lint && pnpm test`   |
| **Monorepo Root** | Install all deps       | `pnpm install`                                 |
| **Monorepo Root** | Run all tests          | `pnpm test`                                    |

---

## 6. AI Skills Library

Consult the relevant skill in [`.agents/skills/`](.agents/skills/) before writing domain code:

- **Prisma & Postgres**: `prisma-client-api`, `supabase-postgres-best-practices`, `supabase`
- **GraphQL**: `graphql-schema` (Apollo GraphQL best practices)
- **Backend Architecture**: `nestjs-best-practices`
- **Authentication**: `better-auth-best-practices`
- **Frontend & React**: `next-best-practices`, `vercel-react-best-practices`, `react-components`, `shadcn`, `shadcn-ui`, `zustand`
- **Design & UX**: `frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`, `design-md`, `impeccable` (includes critique & polish references), `make-interfaces-feel-better`, `apple-design`, `break-ui`, `accessibility`, `baseline-ui`, plus Google's `modern-web-guidance` plugin (`pnpx modern-web-guidance@latest`)
- **Desktop, Rust & Tauri**: `rust-best-practices`, `rust-testing`, `tauri-v2`
- **MCP Integration**: `mcp`, `mcp-builder`
- **Skill Discovery**: `find-skills` (`npx skills find`)

---

## 7. Change Approval Thresholds (Rule §8)

You MUST pause and ask the user for confirmation if your change touches >3 files, changes dependencies/configs, or affects schemas/auth. Always use the **Rule §9 Clarification Protocol**.
Every completed task MUST end with the **Rule §11 Git Commit Contract**.
