# LogyxCode – Agents Directory Index & Guide

This directory (`.agents/`) holds the governance rules, application domain ontology, living feature plans, and AI skills for the LogyxCode monorepo.

> Named `README.md` (rather than `AGENTS.md`) so Antigravity does not double-load this index alongside the root [`AGENTS.md`](../AGENTS.md) inside the 20,000-token always-on rules budget.

---

## Directory Structure

```
.agents/
├── README.md                  # This index
├── ONTOLOGY.md                # Comprehensive application domain ontology (31 models, 5 enums)
├── rules/                     # Modular domain rules (always_on / glob / model_decision)
│   ├── 00-core-authority.md   # [always_on] Authority, thresholds (§8), clarification (§9), commit contract (§11)
│   ├── 01-api-rules.md        # [glob: apps/api, packages/core] NestJS 12, GraphQL, ESM .js, BoardRoomManager
│   ├── 02-frontend-design-rules.md # [glob: apps/web, packages/canvas-*] Next.js 16, ShadCN, desktop export, collab
│   ├── 03-mcp-rules.md        # [glob: apps/mcp, packages/mcp-tools, mcp_server.rs] 51 tools & local MCP
│   ├── 04-database-rules.md   # [model_decision] Prisma 8, 4-DB parity, Sync*, AES-GCM, unified Trash
│   ├── 05-auth-rules.md       # [model_decision] Better Auth, roles (incl. viewer), generateWsToken, keychain
│   ├── 06-code-quality-testing.md # [always_on] TypeScript 5.9.3 strict, complexity limits, test matrix
│   └── 07-desktop-rust-tauri-rules.md # [glob: apps/desktop, packages/desktop-runtime] Tauri v2, Rust, CSP, CI
├── plans/                     # Living feature plans (status + progress log)
│   ├── thoughts-board-canvas-engine.md
│   ├── market-gtm-strategy.md
│   └── hexagonal-local-first-architecture.md
└── skills/                    # 31 curated project skills (19 core + 12 marketing/launch/copy/video)
```

---

## Kept Skills Index (31 Skills)

- **Backend, Database & Auth (5):** `prisma-8`, `supabase-postgres-best-practices`, `graphql-schema`, `nestjs-best-practices`, `better-auth-best-practices`
- **Frontend, React & UI Craft (8):** `next-best-practices`, `vercel-react-best-practices`, `vercel-composition-patterns`, `shadcn`, `impeccable`, `accessibility`, `emil-design-eng`, `break-ui`
- **Desktop, Rust, MCP & Tooling (6):** `rust-best-practices`, `rust-testing`, `tauri-v2`, `mcp-builder`, `deploy-to-vercel`, `find-skills` (`pnpx skills find`)
- **Marketing, Launch, Copywriting & Demo Video (12):** `competitor-profiling`, `copy-editing`, `copywriting`, `customer-research`, `launch`, `marketing-psychology`, `paywalls`, `pricing`, `revops`, `video`, `hyperframes`, `remotion-best-practices`

---

## Quick Reference Links

- **Root Agent Guide**: [`AGENTS.md`](../AGENTS.md)
- **Domain Ontology**: [`ONTOLOGY.md`](ONTOLOGY.md)
- **Core Authority**: [`00-core-authority.md`](rules/00-core-authority.md)
- **API Rules**: [`01-api-rules.md`](rules/01-api-rules.md)
- **Frontend & Design**: [`02-frontend-design-rules.md`](rules/02-frontend-design-rules.md)
- **MCP Rules**: [`03-mcp-rules.md`](rules/03-mcp-rules.md)
- **Database Rules**: [`04-database-rules.md`](rules/04-database-rules.md)
- **Auth Rules**: [`05-auth-rules.md`](rules/05-auth-rules.md)
- **Quality & Testing**: [`06-code-quality-testing.md`](rules/06-code-quality-testing.md)
- **Desktop, Rust & Tauri Rules**: [`07-desktop-rust-tauri-rules.md`](rules/07-desktop-rust-tauri-rules.md)
- **Plan – Thoughts Board Canvas Engine**: [`thoughts-board-canvas-engine.md`](plans/thoughts-board-canvas-engine.md)
- **Plan – Market Research, Pricing & GTM Strategy**: [`market-gtm-strategy.md`](plans/market-gtm-strategy.md)
- **Plan – Hexagonal Local-First Architecture**: [`hexagonal-local-first-architecture.md`](plans/hexagonal-local-first-architecture.md)
