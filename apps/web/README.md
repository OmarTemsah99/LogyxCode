# LogyxCode Frontend (Web)

The frontend is a [Next.js 16](https://nextjs.org/) (App Router, Turbopack) and React 19 application running on port `3001`.

## Architecture

- **App Router**: Uses file-based routing with React Server Components (RSC) as the default; client boundaries are pushed to interactive leaves.
- **Apollo Client 4 + `graphql-ws`**: Manages GraphQL queries, mutations, and real-time subscriptions against `apps/api`.
- **Zustand 5**: Global client state stores in `store/`.
- **TailwindCSS v4 + ShadCN UI**: Utility-first styling, Radix UI primitives in `components/ui/`, and Motion animations.
- **Rich Text & Spatial Canvas**: BlockNote (`@blocknote/*`) for collaborative block documents, `react-force-graph-2d` for the knowledge graph, and `@logyx/canvas-core` + `@logyx/canvas-react` for the Thoughts Board.

## Key Technical Rules

- **Server Components**: Keep layouts and wrappers as RSCs; add `'use client'` only when hooks, browser APIs, or DOM events are needed.
- **Dynamic Client Imports**: Heavy interactive views (BlockNote, force graph, canvas engine) must be loaded dynamically with `{ ssr: false }`.
- **State**: Use Zustand atomic selectors for cross-component client state; prefer URL state where applicable.
- **GraphQL Only**: Fetch backend data via Apollo Client; REST data calls are prohibited.

## Getting Started

1. **Environment Config**:

   Copy `.env.example` to `.env` inside `apps/web/`:

   ```bash
   cp .env.example .env
   ```

   Default local configuration:

   ```env
   # Base API URL only — do NOT append /graphql here
   NEXT_PUBLIC_API_URL="http://localhost:8000"
   NEXT_PUBLIC_GRAPHQL_URL="http://localhost:8000/graphql"
   NEXT_PUBLIC_BETTER_AUTH_URL="http://localhost:8000"
   ```

2. **Build Workspace Packages (if running `apps/web` standalone on a fresh clone)**:

   ```bash
   pnpm --filter @logyx/canvas-core --filter @logyx/canvas-react build
   ```

3. **Run Development Server**:

   ```bash
   pnpm dev
   ```

   Web app: [http://localhost:3001](http://localhost:3001)

4. **GraphQL Codegen**:

   Run `pnpm codegen` (or `pnpm codegen:watch`) **inside `apps/web/`** whenever the backend GraphQL schema (`../api/src/schema.gql`) changes:

   ```bash
   pnpm codegen
   ```

## Internal Tooling

- `pnpm dev`: Starts Next.js with Turbopack on port `3001`.
- `pnpm build`: Creates a production Next.js build.
- `pnpm check-types`: Runs `tsc --noEmit`.
- `pnpm lint`: Runs ESLint (`--max-warnings 0`).
- `pnpm codegen`: Generates typed GraphQL artifacts in `src/gql/` and `graphql.schema.json`.
- `pnpm codegen:watch`: Watches GraphQL documents and regenerates types on change.
- `pnpm test`: Runs Jest + React Testing Library unit tests.
- `pnpm test:watch`: Runs Jest in watch mode.

---

_Refer to the root [README.md](../../README.md) for full monorepo setup instructions._
