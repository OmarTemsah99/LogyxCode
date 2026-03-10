# LogyxCode - Full-Stack Monorepo Starter

LogyxCode is a modern, full-stack monorepo designed for scalability and performance. It leverages Turborepo to manage a Next.js frontend and a NestJS backend, both written in TypeScript.

## 🏗️ Architecture Overview

```mermaid
graph TD
    User([User]) --> Web[apps/web: Next.js]
    Web --> API[apps/api: NestJS]
    API --> DB[(PostgreSQL: Prisma)]
    API --> Auth[Better Auth]
    Web -.-> GraphQL[Apollo Client / GraphQL]
    GraphQL --> API
```

## 📂 Project Structure

- **`apps/web`**: The Next.js 16+ frontend application using TailwindCSS v4 and ShadCN UI.
- **`apps/api`**: The NestJS 11+ backend application providing a GraphQL API and integrated with Better Auth.
- **`packages/`**: Shared configurations and resources used across the monorepo.
  - `@repo/api`: Shared NestJS modules and utilities.
  - `@repo/eslint-config`: Centralized linting rules.
  - `@repo/typescript-config`: Shared TypeScript configurations.

## 🚀 Getting Started

### Prerequisites

- pnpm 9.x+
- Node.js 20.x+

### Quick Setup

1. **Install dependencies:**

   ```bash
   pnpm install
   ```

2. **Database Setup:**

   - Configure `DATABASE_URL` in `apps/api/.env`.
   - Run migrations: `cd apps/api && pnpm prisma migrate dev`.

3. **Run for Development:**

   ```bash
   pnpm dev
   ```

## 📖 Documentation

- [Backend README](apps/api/README.md) - Backend-specific details.
- [Frontend README](apps/web/README.md) - Frontend-specific details.

## ⚖️ License

Project-specific license goes here.

---

*For questions, please refer to the [nest-cli.json](apps/api/nest-cli.json) or [codegen.ts](apps/web/codegen.ts) for internal tooling specifics.*
