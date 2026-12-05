# LogyxCode Backend (API)

The backend is built with [NestJS 12](https://nestjs.com/), Express 5, and Apollo Server 5, providing a code-first GraphQL API and WebSocket subscriptions on port `8000`.

## Architecture

- **Resolvers**: Handle GraphQL queries, mutations, and `graphql-ws` subscriptions. Keep them thin and delegate all logic to services.
- **Services**: Encapsulate business logic, multi-tenant authorization checks, and database access.
- **DTOs & Entities**: Define code-first GraphQL `@InputType()` / `@ObjectType()` shapes and `class-validator` rules.
- **Prisma 8 (`@prisma/orm-postgres`)**: Contract-first database layer driven by `prisma8/contract.prisma` and `prisma.config.ts`.
- **Better Auth 1.7**: Handles sessions, organizations (`owner` / `admin` / `member`), Bearer tokens, OAuth providers, and API keys (`lyx_live_...`).

## Key Technical Rules

- **ESM Modules**: All local/relative imports **MUST** include the `.js` extension (e.g., `import { DocumentsService } from './documents.service.js';`).
- **Auth**: **Better Auth** is the exclusive authentication system.
- **Database Contract**: `prisma8/contract.prisma` is the single source of truth for the data model. Never edit it without explicit approval and a migration plan.
- **Multi-Tenant Scoping**: Every workspace, project, folder, document, board, and ticket operation must enforce organization or user ownership.

## Getting Started

1. **Environment Config**:

   Copy `.env.example` to `.env` inside `apps/api/`:

   ```bash
   cp .env.example .env
   ```

   Ensure these required variables are configured for local development:

   ```env
   NODE_ENV="development"
   PORT=8000
   GRAPHQL_INTROSPECTION=true
   IS_PUBLIC_DEPLOYMENT=false

   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/logyxcode"
   DIRECT_URL="postgresql://postgres:postgres@localhost:5432/logyxcode"
   # Set to "false" for local non-SSL Postgres; use "true" for hosted/Supabase Postgres
   DATABASE_SSL=false

   BETTER_AUTH_SECRET="replace-with-a-random-secret-at-least-32-characters-long"
   BETTER_AUTH_URL="http://localhost:8000"
   FRONTEND_URL="http://localhost:3001"

   # Required at boot by UploadsService (4 buckets: editor-uploads, attachments, avatars, ticket-attachment)
   # Placeholder values work locally if you do not need file uploads yet
   PROJECT_URL="https://your-project-ref.supabase.co"
   SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
   ```

   Optional variables (`RESEND_API_KEY` — dev logs verification/reset links to the console when omitted; GitHub/Google OAuth keys; `ENCRYPTION_MASTER_KEY`; `FOUNDER_USER_EMAILS`) are documented in [`.env.example`](./.env.example).

2. **Database Contract & Migrations (Prisma 8)**:

   ```bash
   pnpm db:generate        # Emits generated/prisma8 artifacts (`prisma contract emit`)
   pnpm prisma8:migrate    # Applies existing migrations (`prisma db migrate --advance-ref db`)
   ```

   > **Note**: `pnpm db:migrate` runs `prisma migration plan` to author a new migration after an approved `prisma8/contract.prisma` change.

3. **Run Server**:

   ```bash
   pnpm dev
   ```

   GraphQL endpoint & Playground: [http://localhost:8000/graphql](http://localhost:8000/graphql)

## Internal Tooling

- `pnpm dev`: Starts NestJS in watch mode on port `8000`.
- `pnpm build`: Emits the Prisma 8 contract and builds `dist/`.
- `pnpm check-types`: Runs `tsc --noEmit`.
- `pnpm lint`: Runs ESLint across `src/` and `test/`.
- `pnpm test`: Runs Jest unit/integration tests.
- `pnpm test:watch`: Runs Jest in watch mode.
- `pnpm test:e2e`: Runs Jest E2E tests (`test/jest-e2e.json`).
- `pnpm db:generate`: Emits Prisma 8 contract artifacts (`prisma contract emit`).
- `pnpm db:migrate`: Plans a new migration (`prisma migration plan`).
- `pnpm prisma8:migrate`: Applies pending migrations (`prisma db migrate --advance-ref db`).

---

_Refer to the root [README.md](../../README.md) for full monorepo setup instructions._
