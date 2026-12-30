# LogyxCode – AI Agent Instructions

Enterprise monorepo combining collaborative rich-text docs, infinite canvas ideation (Thoughts Board), bidirectional knowledge graphs, Kanban, local-first Desktop (Tauri v2 + Rust), and MCP tooling.

## 🔒 Non-Overridable Rules (Absolute Constraints)

1. **Schema Safety (Rule §4)**: Never modify `apps/api/prisma8/contract.prisma` without explicit user approval, a migration plan, and an impact analysis.
2. **Authentication (Rule §5)**: Better Auth is the ONLY authorized auth system. Custom JWT, mixed strategies, or alternative providers are strictly forbidden.
3. **ESM Import Mandatory Extension (Rule §3)**: All local and relative imports within `apps/api` (and `packages/*/src/**`) MUST explicitly include the `.js` file extension (e.g. `import { Service } from './service.js'`).
4. **Package Manager (Rule §1)**: `pnpm` is the sole authorized package manager (`pnpm@12.x`). Running `npm` or `yarn` is prohibited.

## Monorepo Layout

- **Apps (4):** `apps/api` (NestJS 12, GraphQL, Prisma 8, Better Auth, port `8000`), `apps/web` (Next.js 16, React 19, Tailwind v4, ShadCN, Zustand 5, static desktop export), `apps/mcp` (Express 5, Zod 4, Jose, SSE/stdio), `apps/desktop` (Tauri v2, 12-module Rust host, SQLite/blobs/keychain/vault/local MCP).
- **Packages (17):** `core` (hexagonal kernel & plugins), `adapter-{prisma-postgres,sqlite,mysql,mongodb}`, `adapters-infra`, `api`, `canvas-core`, `canvas-react`, `desktop-runtime` (browser-safe), `mcp-tools` (51 tools, browser-safe), `plugin-sdk`, `plugin-daily-standup`, `types`, `eslint-config`, `jest-config`, `typescript-config`.
- **Docs & Context:** [`.agents/README.md`](.agents/README.md) (index), [`.agents/ONTOLOGY.md`](.agents/ONTOLOGY.md) (31 models, 5 enums, lifecycles), `.agents/plans/` (living plans).

## Rules Index ([`.agents/rules/`](.agents/rules/))

| Rule File | Trigger | Scope |
| :--- | :--- | :--- |
| [`00-core-authority.md`](.agents/rules/00-core-authority.md) | `always_on` | Authority, thresholds (§8), clarification (§9), commit contract (§11). |
| [`01-api-rules.md`](.agents/rules/01-api-rules.md) | `glob` (`apps/api`, `packages/core`) | NestJS 12, GraphQL, `.js` ESM, `BoardRoomManager`, guards. |
| [`02-frontend-design-rules.md`](.agents/rules/02-frontend-design-rules.md) | `glob` (`apps/web`, `packages/canvas-*`) | Next.js 16, RSC, ShadCN, desktop export, `logyx-blob://`, collab. |
| [`03-mcp-rules.md`](.agents/rules/03-mcp-rules.md) | `glob` (`apps/mcp`, `packages/mcp-tools`, `mcp_server.rs`) | Zod 4, 51 shared tools, Desktop local MCP `127.0.0.1:47321/mcp`. |
| [`04-database-rules.md`](.agents/rules/04-database-rules.md) | `model_decision` | Prisma 8, 4-DB parity, `Sync*`, AES-GCM, unified `Upload` Trash. |
| [`05-auth-rules.md`](.agents/rules/05-auth-rules.md) | `model_decision` | Better Auth, `owner`/`admin`/`member`/`viewer`, `generateWsToken`, keychain. |
| [`06-code-quality-testing.md`](.agents/rules/06-code-quality-testing.md) | `always_on` | TS 5.9.3 strict, complexity limits, Jest/Rust verification workflow. |
| [`07-desktop-rust-tauri-rules.md`](.agents/rules/07-desktop-rust-tauri-rules.md) | `glob` (`apps/desktop`, `packages/desktop-runtime`) | Tauri v2, `spawn_blocking`, `logyx-blob://`, CSP, CI invariants. |

## Command Execution (CRITICAL)

Never run app-specific commands from the monorepo root — set Cwd to the target workspace:

| Workspace | Commands |
| :--- | :--- |
| `apps/api` | `pnpm check-types`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm db:generate`, `pnpm db:migrate` |
| `apps/web` | `pnpm check-types`, `pnpm lint`, `pnpm test`, `pnpm codegen`, `pnpm build:desktop` |
| `apps/mcp` | `pnpm check-types`, `pnpm lint`, `pnpm build` |
| `apps/desktop` | `pnpm rust:check`, `pnpm rust:test`, `pnpm rust:clippy`, `pnpm test`, `pnpm build`, `pnpm tauri:dev` |
| `packages/*` | `pnpm check-types && pnpm lint && pnpm test` (plus `pnpm build` for shared libs) |
| Root | `pnpm install`, `pnpm test` |

## Skills Library ([`.agents/skills/`](.agents/skills/), 31 skills)

- **Core (19):** `prisma-8`, `supabase-postgres-best-practices`, `graphql-schema`, `nestjs-best-practices`, `better-auth-best-practices`, `next-best-practices`, `vercel-react-best-practices`, `vercel-composition-patterns`, `shadcn`, `impeccable`, `accessibility`, `emil-design-eng`, `break-ui`, `deploy-to-vercel`, `mcp-builder`, `rust-best-practices`, `rust-testing`, `tauri-v2`, `find-skills` (`pnpx skills find`).
- **Marketing, Launch, Copy & Video (12):** `competitor-profiling`, `copy-editing`, `copywriting`, `customer-research`, `launch`, `marketing-psychology`, `paywalls`, `pricing`, `revops`, `video`, `hyperframes`, `remotion-best-practices`.
- Plus Google's `modern-web-guidance` plugin (`pnpx modern-web-guidance@latest`).

## Governance Reminder

Pause for approval on >3 files, dependency/config changes, or schema/auth edits (**Rule §8**) using the **Rule §9 Clarification Protocol**. Record user-facing changes in `CHANGELOG.md` under `[Unreleased]` and sync releases via `pnpm version:sync` (**Rule §14**). End every task with the **Rule §11 Git Commit Contract**.
