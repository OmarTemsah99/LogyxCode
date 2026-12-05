# LogyxCode MCP Server (`@repo/mcp-server`)

Model Context Protocol (MCP) server built with `@modelcontextprotocol/sdk`, Express 5, Zod 4, and Jose, enabling AI assistants and external IDEs to interact securely with LogyxCode workspaces.

## Transports & Endpoints

- **Streamable HTTP (default)**:
  - MCP endpoint: `http://localhost:3002/mcp` (`POST`, `GET`, `DELETE`)
  - Health check: `GET http://localhost:3002/health`
- **Stdio (`--stdio` flag)**:
  - Local CLI / IDE integration reading `MCP_TOKEN` from environment variables.

## Authentication & Security

- **HTTP requests**: Authenticated via Better Auth Bearer JWTs (verified via `jose` against `BETTER_AUTH_URL`) or self-service LogyxCode API keys (`lyx_live_...`).
- **Stdio mode**: Uses `MCP_TOKEN` from `.env` or process environment.
- **Rate Limiting**: `express-rate-limit` protects HTTP endpoints (configurable via `RATE_LIMIT_MAX`, default `100` requests per 15-minute window per IP).

## Exposed Capabilities

- **Workspaces & Users**: List organizations, workspace members, and current user profile.
- **Projects & Folders**: List, create, rename, move, and soft-delete projects and folder hierarchies.
- **Documents & Links**: Create, read, update, delete, move, search documents, and inspect backlinks / outgoing links.
- **Thoughts Board & Fokeras**: Inspect personal/team boards, upsert board elements, toggle bubble collapse, update red strings, and manage Fokera cards.
- **Kanban**: List, inspect, create, update, move, and delete tickets and ticket comments.
- **Bookmarks, Notifications & Trash**: Manage bookmarks, notifications, and soft-deleted item recovery.
- **GraphQL & Health**: Execute arbitrary GraphQL operations (`graphql_query`), check API/Web/MCP health, and read schema resources.

## Getting Started

1. **Ensure the Backend API is running** on `http://localhost:8000` (see [`apps/api/README.md`](../api/README.md)).

2. **Environment Config**:

   Copy `.env.example` to `.env` inside `apps/mcp/`:

   ```bash
   cp .env.example .env
   ```

   `.env.example` is pre-configured for local development (`PORT=3002`, `API_URL="http://localhost:8000/graphql"`, `BETTER_AUTH_URL="http://localhost:8000"`, `WEB_URL="http://localhost:3001"`).

3. **Run in HTTP Mode (Development)**:

   ```bash
   pnpm dev
   ```

4. **Run in Stdio Mode (Local AI Client / CLI)**:

   Set `MCP_TOKEN="Bearer lyx_live_..."` in `apps/mcp/.env`, build, and launch with `--stdio`:

   ```bash
   pnpm build
   node dist/index.js --stdio
   ```

## Internal Tooling

- `pnpm dev`: Starts the MCP server with `tsx watch` on port `3002`.
- `pnpm build`: Compiles TypeScript into `dist/`.
- `pnpm start`: Runs the compiled server (`node dist/index.js`).
- `pnpm check-types`: Runs `tsc --noEmit`.
- `pnpm lint`: Runs ESLint across `src/**/*.ts`.

---

_Refer to the root [README.md](../../README.md) for full monorepo setup instructions._
