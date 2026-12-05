# LogyxCode

**LogyxCode** is a developer-first knowledge base, spatial canvas, and integrated project management hub. It combines an Obsidian-like bidirectional link network, a custom hand-drawn infinite canvas, a Linear-like Kanban issue tracker, and a Model Context Protocol (MCP) server in a single Turborepo monorepo.

Built for high-velocity teams and power developers who value keyboard navigation, speed, and full ownership of their data.

---

## Architecture Blueprint

LogyxCode runs a split-tier Next.js frontend (`apps/web`), a NestJS GraphQL API (`apps/api`), and an MCP server (`apps/mcp`) managed inside a `pnpm` + Turborepo monorepo.

```mermaid
graph TD
    User([User / Browser]) -->|Next.js App Router :3001| WebClient[apps/web: Next.js 16 + React 19]
    AIAgent([AI Agent / IDE]) -->|Streamable HTTP :3002 or --stdio| MCPServer[apps/mcp: Express 5 + MCP SDK]

    WebClient -->|GraphQL Queries / Subscriptions| APIClient[Apollo Client 4 + graphql-ws]
    WebClient -->|Auth Cookies / Session| Auth
    APIClient -->|GraphQL API :8000| Gateway[apps/api: NestJS 12 + Apollo Server 5]
    MCPServer -->|GraphQL + Bearer / API Key| Gateway

    Gateway -->|Session / Org / OAuth| Auth[Better Auth 1.7]
    Gateway -->|Prisma 8 Contract ORM| ORM[Prisma 8 @prisma/orm-postgres]
    Gateway -->|Object Uploads| Storage[Supabase Storage]

    ORM -->|Connection Pool| DB[(PostgreSQL Database)]
    Auth -->|pg Pool| DB

    classDef tech fill:#0f172a,stroke:#38bdf8,stroke-width:1px,color:#f8fafc;
    classDef client fill:#1e1b4b,stroke:#a855f7,stroke-width:1px,color:#f8fafc;
    classDef storage fill:#064e3b,stroke:#34d399,stroke-width:1px,color:#f8fafc;

    class WebClient,Gateway,MCPServer tech;
    class User,AIAgent,APIClient client;
    class DB,Storage,Auth,ORM storage;
```

---

## Core Capabilities

### 1. Bidirectional Knowledge Graph

- **Visual Network Mapping**: Documents connect dynamically via incoming and outgoing links, visualized through an interactive 2D force graph (`react-force-graph-2d`).
- **Wiki-Style Links**: Link documents together to navigate and audit knowledge relationships across projects.

### 2. Nested Document Workspace & Editor

- **Block-Level Editing**: Write with a slash-command block editor powered by **BlockNote** (`@blocknote/*`).
- **Workspace Layouts**: Nested folder hierarchies, document bookmarking, and side-by-side split views.
- **Version History**: Track document edits and audit operations via `DocumentOperation`.

### 3. Thoughts Board (Infinite Canvas)

- **Custom Canvas Engine**: Powered by internal packages `@logyx/canvas-core` and `@logyx/canvas-react` with deterministic hand-drawn rendering, local-only undo/redo, and LWW real-time collaboration.
- **Fokera Cards & Thought Bubbles**: Capture ideas as canvas cards, group them inside nested collapsible `ThoughtBubble` containers, and connect them with 4-side bound `RedString` connectors.
- **Linked Boards**: Share personal or team boards and link canvas nodes directly to documents and Kanban tickets.

### 4. Integrated Kanban Board

- **Issue Tracking**: Manage cycles using custom Kanban columns, priority tiers (`LOW` to `URGENT`), assignees, and threaded comments.
- **Cross-Entity Links**: Attach uploads (`Supabase Storage`), reference documents, and connect Thoughts Board elements directly to tickets.

### 5. Multi-Tenant Organizations & API Keys

- **Workspace Hierarchy**: Organizations with `owner`, `admin`, and `member` roles backed by Better Auth's `organization` plugin and email invitations.
- **Developer API Keys**: Self-service API tokens (`lyx_live_...`) stored exclusively as one-way SHA-256 hashes.

### 6. Model Context Protocol (MCP) Server

- **AI Agent Integration**: `apps/mcp` exposes workspace, project, folder, document, Kanban, Thoughts Board, bookmark, notification, and trash operations over Streamable HTTP (`/mcp`) and `--stdio` transports.

---

## Technology Stack

| Component              | Technology                                                  | Description                                                      |
| :--------------------- | :---------------------------------------------------------- | :--------------------------------------------------------------- |
| **Monorepo Manager**   | [Turborepo](https://turbo.build/) + `pnpm@12.x`             | Workspace task orchestration, caching, strict package management |
| **Frontend**           | [Next.js 16](https://nextjs.org/) + React 19 + TS 5.9.3     | App Router, React Server Components, Turbopack dev server        |
| **Backend**            | [NestJS 12](https://nestjs.com/) + Express 5                | Modular TypeScript architecture, code-first Apollo Server 5      |
| **Styling & UI**       | [TailwindCSS v4](https://tailwindcss.com/) + ShadCN UI      | Radix UI primitives, Motion animations, dark mode                |
| **Rich Text & Canvas** | BlockNote + `@logyx/canvas-core` / `@logyx/canvas-react`    | Slash-command block editor and infinite spatial canvas engine    |
| **State & Data**       | [Zustand 5](https://github.com/pmndrs/zustand) + Apollo 4   | Atomic client stores, `graphql-ws` subscriptions, GraphQL Codegen|
| **Database ORM**       | [Prisma 8](https://www.prisma.io/) (`@prisma/orm-postgres`) | Contract-first `prisma8/contract.prisma` + PostgreSQL            |
| **Authentication**     | [Better Auth 1.7](https://www.better-auth.com/)             | `organization`, `bearer`, and `@better-auth/oauth-provider`      |
| **AI Integration**     | `@modelcontextprotocol/sdk` + Express 5 + Zod 4 + Jose      | Streamable HTTP & stdio MCP server (`apps/mcp`)                  |
| **Testing**            | Jest + React Testing Library + Supertest                    | Unit, component, and E2E test suites                             |

---

## Project Structure

```text
.
├── apps/
│   ├── web/                     # Next.js 16 Frontend Application (Port 3001)
│   ├── api/                     # NestJS 12 GraphQL Backend (Port 8000)
│   │   ├── prisma8/             # Prisma 8 data contract (contract.prisma)
│   │   ├── migrations/          # Prisma 8 migration packages & snapshots
│   │   ├── generated/prisma8/   # Emitted contract artifacts (git-ignored/generated)
│   │   ├── src/                 # Modules, resolvers, services, guards
│   │   └── test/                # Jest E2E suites
│   └── mcp/                     # Model Context Protocol Server (Port 3002 / stdio)
├── packages/
│   ├── canvas-core/             # @logyx/canvas-core framework-agnostic canvas engine
│   ├── canvas-react/            # @logyx/canvas-react React 19 UI bindings
│   ├── api/                     # @repo/api shared API interfaces
│   ├── types/                   # @repo/types shared TypeScript & Zod domain types
│   ├── eslint-config/           # @repo/eslint-config shared ESLint presets
│   ├── typescript-config/       # @repo/typescript-config strict TS configs
│   └── jest-config/             # @repo/jest-config shared Jest presets
└── demo-video/                  # Automated Playwright + TTS + FFmpeg demo video pipeline
```

---

## Getting Started (Local Launch)

### Prerequisites

- **Node.js**: `v20+` (`v22` recommended)
- **pnpm**: `v12.11.2` (**mandatory** — do not use `npm` or `yarn`):
  ```bash
  corepack enable
  corepack prepare pnpm@12.11.2 --activate
  ```
- **PostgreSQL**: `v15+` running locally or via Docker. Quick local Docker instance:
  ```bash
  docker run --name logyxcode-pg \
    -e POSTGRES_USER=postgres \
    -e POSTGRES_PASSWORD=postgres \
    -e POSTGRES_DB=logyxcode \
    -p 5432:5432 -d postgres:16
  ```
- **Supabase Project (for file uploads)**: `apps/api`'s `UploadsService` requires non-empty `PROJECT_URL` and `SUPABASE_SERVICE_ROLE_KEY` values at boot and uses four storage buckets: `editor-uploads`, `attachments`, `avatars`, and `ticket-attachment`. If you do not need file uploads immediately, you can boot locally with placeholder values (`PROJECT_URL="https://placeholder.supabase.co"` and `SUPABASE_SERVICE_ROLE_KEY="placeholder"`).

---

### 1. Install Dependencies

Run from the monorepo root (`apps/api`'s `postinstall` hook automatically emits the Prisma 8 contract artifacts):

```bash
pnpm install
```

---

### 2. Configure Environment Variables

Copy the `.env.example` templates into `.env` files for each app:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/mcp/.env.example apps/mcp/.env
```

#### Backend (`apps/api/.env`)

Verify these required settings for local development:

```env
NODE_ENV="development"
PORT=8000
GRAPHQL_INTROSPECTION=true
IS_PUBLIC_DEPLOYMENT=false

DATABASE_URL="postgresql://postgres:postgres@localhost:5432/logyxcode"
DIRECT_URL="postgresql://postgres:postgres@localhost:5432/logyxcode"
# IMPORTANT: Set false for local non-SSL Postgres; set true for hosted/Supabase Postgres
DATABASE_SSL=false

# Generate with: openssl rand -hex 32
BETTER_AUTH_SECRET="replace-with-a-random-secret-at-least-32-characters-long"
BETTER_AUTH_URL="http://localhost:8000"
FRONTEND_URL="http://localhost:3001"

# Required at boot by UploadsService (use real Supabase values for uploads, or placeholders to boot)
PROJECT_URL="https://your-project-ref.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
```

- **Optional variables** in `apps/api/.env.example`:
  - `RESEND_API_KEY` / `MAIL_FROM`: If omitted in development, email verification and password-reset links are logged directly to the API console.
  - `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` & `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`: Social login providers.
  - `ENCRYPTION_MASTER_KEY` & `FOUNDER_USER_EMAILS`: AES-256-GCM envelope encryption falls back to `BETTER_AUTH_SECRET` in local development when omitted.

#### Frontend (`apps/web/.env`)

```env
# IMPORTANT: Base API URL only — do NOT append /graphql here
NEXT_PUBLIC_API_URL="http://localhost:8000"
NEXT_PUBLIC_GRAPHQL_URL="http://localhost:8000/graphql"
NEXT_PUBLIC_BETTER_AUTH_URL="http://localhost:8000"
```

#### MCP Server (`apps/mcp/.env`)

Pre-configured in `apps/mcp/.env.example` for local development:

```env
PORT=3002
API_URL="http://localhost:8000/graphql"
BETTER_AUTH_URL="http://localhost:8000"
AUTH_ISSUER="http://localhost:8000"
API_AUDIENCE="http://localhost:8000"
WEB_URL="http://localhost:3001"
```

---

### 3. Prepare the Database (Prisma 8)

Run from `apps/api/` to emit the contract artifacts and apply existing migrations to your PostgreSQL database:

```bash
cd apps/api
pnpm db:generate        # Runs `prisma contract emit` -> generated/prisma8/
pnpm prisma8:migrate    # Runs `prisma db migrate --advance-ref db` to apply migrations
cd ../..
```

> **Note**: `pnpm db:migrate` runs `prisma migration plan` (for authoring a new migration after a contract change). To apply existing migrations on a fresh database, use `pnpm prisma8:migrate` (or `pnpm db:migrate:prod`).

---

### 4. Build Shared Workspace Packages (First-Time Setup)

Internal packages (`@logyx/canvas-core`, `@logyx/canvas-react`, `@repo/api`) export compiled `./dist/*` bundles. Build them once before your first `dev` run so `apps/web` and `apps/api` resolve cleanly:

```bash
pnpm --filter @logyx/canvas-core --filter @logyx/canvas-react --filter @repo/api build
```

---

### 5. Run the Development Servers

Start `apps/web`, `apps/api`, `apps/mcp`, and package watchers concurrently from the monorepo root:

```bash
pnpm dev
```

Once running, the local services are available at:

- **Web App**: [http://localhost:3001](http://localhost:3001)
- **GraphQL API & Playground**: [http://localhost:8000/graphql](http://localhost:8000/graphql)
- **MCP Server**: [http://localhost:3002/mcp](http://localhost:3002/mcp) (Health check: [http://localhost:3002/health](http://localhost:3002/health))

---

### 6. Verification & Common Workspace Commands

Run app-specific checks inside each workspace directory:

```bash
# API checks
cd apps/api && pnpm check-types && pnpm lint && pnpm test

# Web checks & GraphQL Codegen (reads ../api/src/schema.gql)
cd apps/web && pnpm codegen && pnpm check-types && pnpm lint && pnpm test

# MCP checks
cd apps/mcp && pnpm check-types && pnpm lint && pnpm build
```

---

## Key Development Conventions

1. **ESM Import Rule (Backend)**: All local/relative imports in `apps/api` **MUST** include the `.js` extension (e.g., `import { DocumentsService } from './documents.service.js';`).
2. **Workspace Command Location**: Run app-specific commands inside the target workspace (`apps/api`, `apps/web`, `apps/mcp`), not from the monorepo root.
3. **Database Schema Safety**: Never modify `apps/api/prisma8/contract.prisma` without explicit approval, a formal migration plan, and an impact analysis.
4. **Better Auth Exclusivity**: Better Auth is the sole authorized authentication system.
5. **Strict Typing**: TypeScript 5.9.3 strict mode is enforced across the monorepo; unjustified `any` is prohibited.

---

## Additional Documentation

- [Backend API (`apps/api`)](./apps/api/README.md)
- [Frontend Web (`apps/web`)](./apps/web/README.md)
- [MCP Server (`apps/mcp`)](./apps/mcp/README.md)
- [Canvas Core (`@logyx/canvas-core`)](./packages/canvas-core/README.md)
- [Canvas React (`@logyx/canvas-react`)](./packages/canvas-react/README.md)
- [Demo Video Pipeline (`demo-video`)](./demo-video/README.md)
