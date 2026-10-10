# LogyxCode – AI Agent Instructions & Architecture Guide

Welcome to **LogyxCode**. This repository is an enterprise-grade monorepo combining rich-text collaborative documentation, visual canvas ideation (Thoughts Board), bidirectional knowledge linking, and agile Kanban project management.

---

## 🔒 1. Non-Overridable Rules (Absolute Constraints)

Every AI agent operating in this codebase MUST strictly respect these four rules without exception:

1. **Schema Safety (Rule §4)**: Never modify `apps/api/prisma8/contract.prisma` without explicit user approval, a migration plan, and an impact analysis.
2. **Authentication (Rule §5)**: Better Auth is the ONLY authorized auth system. Custom JWT, mixed strategies, or alternative providers are strictly forbidden.
3. **ESM Import Mandatory Extension (Rule §3)**: All local and relative imports within `apps/api` MUST explicitly include the `.js` file extension (e.g. `import { Service } from './service.js'`).
4. **Package Manager (Rule §1)**: `pnpm` is the sole authorized package manager. Running `npm` or `yarn` is prohibited.

---

## 2. Monorepo Architecture & Tech Stack

```
LogyxCode/
├── apps/
│   ├── api/       → NestJS 12.x, Apollo GraphQL (Code-First), PostgreSQL, Prisma 8.x, Better Auth
│   ├── web/       → Next.js 16.x (App Router), React 19.x, TailwindCSS v4.x, ShadCN UI, Zustand 5.x
│   └── mcp/       → Model Context Protocol server (Express 5, Zod 3, Jose, SSE & stdio transports)
├── packages/
│   ├── api/       → Shared API interfaces & utilities
│   ├── types/     → Shared TypeScript domain types
│   ├── eslint-config/
│   └── typescript-config/
└── .agents/       → Rules, application ontology, and AI skill library
```

---

## 3. Modular Governance & Rules Index

Detailed rules are maintained as specialized domain files under [`.agents/rules/`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules):

| Domain                     | Rule File                                                                                                               | Primary Scope & Enforcements                                                                              |
| :------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| **Governance & Safety**    | [`00-core-authority.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/00-core-authority.md)               | Rule authority, change approval thresholds (§8), clarification protocol (§9), commit contract (§11).      |
| **Backend & API**          | [`01-api-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/01-api-rules.md)                         | NestJS 12, GraphQL resolvers, mandatory `.js` ESM imports, services, guards, subscriptions.               |
| **Frontend & Design**      | [`02-frontend-design-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/02-frontend-design-rules.md) | Next.js 16, React 19, Server Components default, ShadCN UI, Zustand stores, Apollo Client, design system. |
| **MCP Server**             | [`03-mcp-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/03-mcp-rules.md)                         | `@modelcontextprotocol/sdk`, Zod 3 schemas, Express 5, Bearer/Jose authentication, rate limits.           |
| **Database & Schema**      | [`04-database-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/04-database-rules.md)               | Prisma contract single source of truth, migration plan protocol, soft deletes, indexing.                  |
| **Auth & Security**        | [`05-auth-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/05-auth-rules.md)                       | Better Auth exclusive strategy, organization plugin, bearer plugin, session cookies, API keys.            |
| **Code Quality & Testing** | [`06-code-quality-testing.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/06-code-quality-testing.md)   | TypeScript strict mode, 300-line/50-line limits, Jest/RTL/Supertest 70%+ coverage, prohibited patterns.   |

---

## 4. Application Domain Ontology

Before proposing data changes, new resolvers, or UI features, consult the exhaustive domain model in [`.agents/ONTOLOGY.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/ONTOLOGY.md):

- **Identity & Access**: `User`, `Session`, `Account`, `Verification`, `ApiKey` (`lyx_live_...`)
- **Multi-Tenancy**: `Organization`, `Member` (`owner`/`admin`/`member`), `Invitation`
- **Hierarchical Knowledge**: `Project`, `Folder`, `Document` (BlockNote, `sid`, `version`), `DocumentOperation`, `DocumentLink`, `Bookmark`
- **Visual Ideation**: `ThoughtsBoard` (`PERSONAL`/`TEAM`), `Fokera` (canvas node), `ThoughtBubble` (cluster), `RedString`
- **Agile Task Management**: `KanbanColumn`, `KanbanTicket` (cross-linked to `Document` and `Fokera`), `TicketComment`, `TicketAttachment`
- **Assets & Feeds**: `Upload` (Supabase storage), `Notification`

---

## 5. Command Execution Rules (CRITICAL)

> [!WARNING]
> **Never run app-specific commands from the monorepo root.** Always set the working directory to the target workspace.

| Workspace         | Task                   | Command            |
| :---------------- | :--------------------- | :----------------- |
| `apps/api`        | Run tests              | `pnpm test`        |
| `apps/api`        | Type check             | `pnpm check-types` |
| `apps/api`        | Run linter             | `pnpm lint`        |
| `apps/api`        | Prisma contract emit   | `pnpm db:generate` |
| `apps/api`        | Prisma migration plan  | `pnpm db:migrate`  |
| `apps/web`        | Run tests              | `pnpm test`        |
| `apps/web`        | Type check       | `pnpm check-types` |
| `apps/web`        | Run linter       | `pnpm lint`        |
| `apps/web`        | GraphQL codegen  | `pnpm codegen`     |
| `apps/mcp`        | Build server     | `pnpm build`       |
| `apps/mcp`        | Type check       | `pnpm check-types` |
| **Monorepo Root** | Install all deps | `pnpm install`     |
| **Monorepo Root** | Run all tests    | `pnpm test`        |

---

## 6. AI Skills Library

Consult the relevant skill in [`.agents/skills/`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/skills) before writing domain code:

- **Prisma & Postgres**: `prisma-client-api`, `supabase-postgres-best-practices`, `supabase`
- **GraphQL**: `graphql-schema` (Apollo GraphQL best practices)
- **Backend Architecture**: `nestjs-best-practices`
- **Authentication**: `better-auth-best-practices`
- **Frontend & React**: `next-best-practices`, `vercel-react-best-practices`, `react-components`, `shadcn`, `shadcn-ui`, `zustand`
- **Design & UX**: `frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`, `design-md`
- **MCP Integration**: `mcp`, `mcp-builder`
- **Skill Discovery**: `find-skills` (`npx skills find`)

---

## 7. Change Approval Thresholds (Rule §8)

You MUST pause and ask the user for confirmation if your change touches >3 files, >150 lines, changes dependencies/configs, or affects schemas/auth. Always use the **Rule §9 Clarification Protocol**.
Every completed task MUST end with the **Rule §11 Git Commit Contract**.
