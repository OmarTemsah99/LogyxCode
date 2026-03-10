# LogyxCode Backend (API)

The backend is built with [NestJS](https://nestjs.com/), providing a robust and scalable GraphQL API.

## 🏗️ Architecture

- **Resolvers**: Handle GraphQL queries and mutations. They should be "thin" and delegate logic to services.
- **Services**: Contain business logic and interact with repositories/Prisma.
- **DTOs & Entities**: Define input and output shapes for the GraphQL API.
- **Prisma**: Type-safe database client and migration tool.
- **Better Auth**: Handles user authentication and session management.

## 📜 Key Technical Rules

- **ESM Modules**: All local imports **MUST** use the `.js` extension (e.g., `import { ... } from './user.service.js'`).
- **Auth**: Only use **Better Auth** for session management.
- **Database**: The `prisma/schema.prisma` is the single source of truth for the data model.

## 🚀 Getting Started

1. **Environment Config**:

   Create a `.env` file in this directory with the following variables:

   ```env
   DATABASE_URL=postgresql://...
   BETTER_AUTH_SECRET=...
   BETTER_AUTH_URL=http://localhost:5000
   FRONTEND_URL=http://localhost:3001
   ```

2. **Database Migration**:

   ```bash
   pnpm prisma migrate dev
   ```

3. **Run Server**:

   ```bash
   pnpm dev
   ```

## 🛠️ Internal Tooling

- `pnpm codegen`: Generates GraphQL hooks and types.
- `pnpm test`: Runs unit and integration tests.
- `pnpm test:coverage`: Generates a test coverage report.

---

*Refer to the root [README.md](../../README.md) for monorepo-wide information.*
