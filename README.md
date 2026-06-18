# LogyxCode 🧠

**LogyxCode** is a developer-first, local-first knowledge base, spatial canvas, and integrated project management hub. It provides an Obsidian-like bidirectional link network, a Miro-like infinite canvas, and a Linear-like issue tracking system in a single, high-performance monorepo.

Built for high-velocity teams and power developers who value keyboard navigation, speed, and absolute ownership of their data.

---

## 🏗️ Architecture Blueprint

LogyxCode uses a split-tier Next.js client and NestJS server connected via a GraphQL layer, managed within a high-performance Turborepo.

```mermaid
graph TD
    %% Clients
    User([User Client]) -->|Next.js App Router| WebClient[apps/web: Next.js 16]

    %% API / Orchestration
    WebClient -->|GraphQL Queries / Subscriptions| APIClient[Apollo Client]
    APIClient -->|GraphQL API Port: 5000| Gateway[apps/api: NestJS 11]

    %% Authentication & Services
    Gateway -->|Session Audits / Org Plugin| Auth[Better Auth Engine]
    Gateway -->|Prisma Client v7| ORM[Prisma ORM]
    Gateway -->|Object Uploads| Storage[Supabase / S3 Bucket]

    %% Data Tier
    ORM -->|Connection Pool| DB[(PostgreSQL Database)]

    classDef tech fill:#0f172a,stroke:#38bdf8,stroke-width:1px,color:#f8fafc;
    classDef client fill:#1e1b4b,stroke:#a855f7,stroke-width:1px,color:#f8fafc;
    classDef storage fill:#064e3b,stroke:#34d399,stroke-width:1px,color:#f8fafc;

    class WebClient,Gateway tech;
    class User,APIClient client;
    class DB,Storage,Auth,ORM storage;
```

---

## 💎 Core Capabilities

### 1. 🗺️ Bidirectional Knowledge Graph

- **Visual Network Mapping**: Documents connect dynamically via incoming/outgoing links. See the structural relationships between your ideas visually through an interactive 2D/3D Graph View.
- **Obsidian-style Links**: Easily link documents to build a wiki-style digital garden.

### 2. 📂 Nested Document Workspace & Editor

- **Block-Level Editing**: Write fluidly using a modern slash-command block editor (EditorJS-powered).
- **Advanced Layouts**: Native support for folder structures, document bookmarking, and side-by-side split document views.
- **Version Control**: Track document edits and history via the `DocumentOperation` audit log.

### 3. 🎨 Thoughts Board (Infinite Canvas)

- **Fokera Sticky Notes**: Rapidly capture ideas on an infinite spatial whiteboard.
- **Thought Bubbles**: Nest and group sticky notes into expandable containers (`ThoughtBubble` models) for complex mind-mapping.
- **Linked Boards**: Share canvases publicly via secure share tokens, or link canvas nodes directly to Kanban issues.

### 4. 📋 Integrated Kanban Board

- **Linear-style Issues**: Manage sprints and project cycles using task columns, custom priority tiers (`LOW` to `URGENT`), assignment pools, and comments.
- **Deep Integrations**: Attach uploads, link document references, and connect Thoughts Board components directly to Kanban cards.

### 5. 🔐 Multi-Tenant Organizations

- **B2B Membership Matrix**: Native organizations hierarchy (`owner`, `admin`, `member`) backed by a secure email-invitation system.
- **Auditable Sessions**: Device/IP-based session tracking, token revoking, and full multi-tenant isolation.

### 6. 🔑 Secure API Keys Management

- **Self-Service API Keys**: Issue secure developer access tokens (`lyx_live_...`) to integrate external services or AI agents (e.g. Claude Code).
- **SHA-256 Key Hashing**: Plaintext keys are never stored; only one-way cryptographic hashes are registered in the DB.

---

## 🛠️ The Technology Stack

| Component              | Technology                                         | Description                                               |
| :--------------------- | :------------------------------------------------- | :-------------------------------------------------------- |
| **Monorepo Manager**   | [Turborepo](https://turbo.build/)                  | Incremental builds, global cache, task orchestration      |
| **Frontend Framework** | [Next.js 16](https://nextjs.org/)                  | App Router, React Server Components (RSC)                 |
| **Backend Framework**  | [NestJS 11](https://nestjs.com/)                   | Strict TypeScript modular architecture, GraphQL provider  |
| **Styling Engine**     | [TailwindCSS v4](https://tailwindcss.com/)         | Modern utility-first CSS configurations                   |
| **UI Components**      | [ShadCN UI](https://ui.shadcn.com/)                | Radix Primitives, premium interactive micro-animations    |
| **State Management**   | [Zustand 5](https://github.com/pmndrs/zustand)     | Lightweight, decoupling client state from React lifecycle |
| **API Protocol**       | [GraphQL / Apollo](https://www.apollographql.com/) | GraphQL schema, hooks-generation, codegen schemas         |
| **Database ORM**       | [Prisma 7.2](https://www.prisma.io/)               | Schema-first migrations, strict client typing             |
| **Authentication**     | [Better Auth](https://www.better-auth.com/)        | Organizations management, session caching                 |
| **Testing Engine**     | [Jest](https://jestjs.io/)                         | Unit tests, mock-integration suites                       |

---

## 📂 Project Structure

```
.
├── apps/
│   ├── web/                     # Next.js Frontend Application
│   │   ├── app/                 # Next.js App Router (RSC & client pages)
│   │   ├── components/          # Reusable UI (GraphView, Kanban, ThoughtsBoard)
│   │   ├── store/               # Zustand global store modules
│   │   └── codegen.ts           # GraphQL Type Codegen setup
│   └── api/                     # NestJS Backend Application
│       ├── src/                 # Services, Resolvers, Guards, Interceptors
│       ├── prisma/              # Prisma DB schemas & migration records
│       └── test/                # Jest E2E test scripts
└── packages/                    # Shared Node/TS configurations
    ├── eslint-config/           # Monorepo-wide ESLint presets
    └── typescript-config/       # Unified strict tsconfig profiles
```

---

## 🚀 Getting Started

### Prerequisites

- [pnpm](https://pnpm.io/) v9.x or higher (Mandatory)
- [Node.js](https://nodejs.org/) v20.x or higher

### 1. Installation

Run from the monorepo root directory:

```bash
pnpm install
```

### 2. Environment Setup

#### Backend (`apps/api/.env`)

Create a `.env` file in `apps/api/` containing:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/logyxcode?schema=public"
BETTER_AUTH_SECRET="your-super-secure-better-auth-secret-key"
BETTER_AUTH_URL="http://localhost:5000"
FRONTEND_URL="http://localhost:3001"
```

#### Frontend (`apps/web/.env`)

Create a `.env` file in `apps/web/` containing:

```env
NEXT_PUBLIC_API_URL="http://localhost:5000/graphql"
```

### 3. Database Migration & Setup

Apply migrations and generate the Prisma Client:

```bash
cd apps/api
pnpm db:migrate
pnpm db:generate
```

### 4. Running the Development Servers

Launch both NestJS and Next.js concurrently:

```bash
pnpm dev
```

- **Web Portal**: [http://localhost:3001](http://localhost:3001)
- **NestJS GraphQL Gateway**: [http://localhost:5000/graphql](http://localhost:5000/graphql)

---

## 📜 Key Development Conventions

To maintain architectural integrity, all contributors must adhere to these rules:

1.  **ESM Import Rule (Backend)**: All local imports in NestJS (`apps/api`) **MUST** specify the `.js` extension.
    - _Correct_: `import { DocumentService } from './document.service.js';`
    - _Incorrect_: `import { DocumentService } from './document.service';`
2.  **Command Location Rule**: Never run app-specific commands (like Prisma or Next.js tools) from the monorepo root. Always `cd` to the corresponding package directory first:
    - DB Migrations: `cd apps/api && pnpm db:migrate`
    - Type Gen: `cd apps/web && pnpm codegen`
3.  **Thin Resolvers**: GraphQL resolvers must remain thin, delegating logic to dedicated Services. Business logic should never reside directly in resolvers.
4.  **No Silent DB Modifications**: Any modification to `apps/api/prisma/schema.prisma` requires an explicit database migration plan and impact analysis.
5.  **Strict Typing**: Do not use `any` unless explicitly documented.
