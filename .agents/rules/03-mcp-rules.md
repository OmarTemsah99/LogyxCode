---
trigger: glob
globs: "**/apps/mcp/**, **/packages/mcp-tools/**, **/apps/desktop/src-tauri/src/mcp_server.rs"
---

# LogyxCode – Model Context Protocol (MCP) Server Rules (`apps/mcp`, `@logyx/mcp-tools`, Desktop Local MCP)

## 1. Technology Boundaries & Scope

- **SDK**: `@modelcontextprotocol/sdk` (TypeScript).
- **Shared Tool Package**: `@logyx/mcp-tools` (`packages/mcp-tools/`) — browser-safe shared tool definitions (**51 tools**), resource resolvers, and `createLogyxMcpServer` / `createLogyxMcpTools` factories consumed by both `apps/mcp` and the desktop local MCP bridge. **ZERO `node:*` imports** are permitted in non-test source files of `packages/mcp-tools/src/**`.
- **Cloud/CLI Host (`apps/mcp`)**: Node.js ES Modules with Express 5.x.
- **Validation**: Zod 4.x (`^4.6.5`).
- **Authentication**: `jose` (JWT verification) against Better Auth public keys / sessions, SHA-256 hashed API Keys (`lyx_live_...`), and OS-keychain local bearer tokens on desktop.
- **Protection**: `express-rate-limit` on all exposed `apps/mcp` endpoints; loopback `Host`/`Origin` enforcement on the desktop local MCP server.

---

## 2. MCP Server Responsibilities

The MCP server provides an interface for AI agents, external IDEs (Claude Code, Antigravity, Cursor), and tooling to safely interact with LogyxCode workspaces, documents, boards, and tickets.

### Core Exposed Capabilities (51 Shared Tools in `@logyx/mcp-tools`)

1. **Workspaces, Projects & Folders**: List workspaces, list/create/rename/delete projects and folders, move folders.
2. **Documents**: Read, create, update, delete, and inspect links across workspace documents.
3. **Thoughts Board & Fokeras**: Get project/personal boards, update board strings, upsert board elements, toggle bubble collapse, and create/update/rename/delete fokeras.
4. **Kanban & Tickets**: List/get/create/update/move/delete tickets and add/delete ticket comments.
5. **Discovery & Lifecycle**: Workspace search, bookmarks, notifications, and Trash (`list_trash`, restore document/folder/project, `empty_trash`).

Define or modify tools in `packages/mcp-tools/src/tools/` rather than duplicating definitions inside `apps/mcp` or `apps/desktop`.

---

## 3. Tool & Resource Definition Standards

1. **Explicit Zod Schemas**:
   - Every MCP tool MUST define its input parameters with explicit Zod types and clear descriptions:
     ```typescript
     server.tool(
       'create_document',
       {
         projectId: z
           .string()
           .describe('ID of the project to create the document in'),
         name: z.string().min(1).describe('Title of the document'),
         content: z
           .string()
           .optional()
           .describe('Initial markdown or plain text content'),
       },
       async ({ projectId, name, content }, extra) => {
         // Tool execution logic
       },
     );
     ```
2. **Error Handling & Protocol Compliance**:
   - Never let unhandled exceptions crash the MCP process. Catch errors and return valid protocol error blocks:
     ```typescript
     return {
       isError: true,
       content: [
         { type: 'text', text: `Failed to create document: ${error.message}` },
       ],
     };
     ```
3. **Transport Integrity**:
   - Support both stdio transport (for local CLI integration) and SSE (Server-Sent Events) for networked/remote agent connections.

---

## 4. Security & Authorization

- **Bearer Token / API Key Validation**:
  - All non-stdio requests MUST authenticate using either a valid Better Auth bearer token or an API key prefixed with `lyx_live_`.
  - API keys must be looked up by their SHA-256 hash. Plaintext keys must NEVER be logged or stored.
- **Desktop Built-In Local MCP Server (`127.0.0.1:47321/mcp`)**:
  - Implemented as a loopback-only Rust HTTP listener in `apps/desktop/src-tauri/src/mcp_server.rs` (default port `47321`, endpoint `http://127.0.0.1:47321/mcp`) bridged over IPC to `DesktopMcpBridge` (`packages/desktop-runtime/src/mcp/desktop-mcp.bridge.ts`).
  - **Host Header Guard**: Reject any request whose `Host` header is not loopback (`127.0.0.1`, `localhost`, or `[::1]`) to mitigate DNS rebinding attacks.
  - **Origin Header Guard**: Enforce the loopback `Origin` allow-list and return `Vary: Origin`; reject untrusted browser origins (`403 Forbidden`).
  - **Bearer Auth**: Require `Authorization: Bearer <token>` matching either the local MCP bearer token (stored in OS keychain under `local-mcp-bearer-token`) or a valid `lyx_live_` API key; block mutations when the verified token is marked `readOnly`.
  - **Endpoint Restriction**: Only serve `/mcp` (plus local `/health` probe); never bind the local MCP server to `0.0.0.0` or expose it off-loopback.
- **Tenant Isolation**:
  - Tool handlers must enforce that operations only access data within the caller's authorized organization and project scope.

---

## 5. Execution Commands

> [!WARNING]
> Always execute MCP commands with working directory set to `apps/mcp`.

| Action                     | Command                   |
| :------------------------- | :------------------------ |
| Development Server         | `pnpm dev` (`apps/mcp`)   |
| Build (TypeScript compile) | `pnpm build` (`apps/mcp`) |
| Type Check                 | `pnpm check-types`        |
| Run Linter                 | `pnpm lint`               |

For shared tool changes, also run `cd packages/mcp-tools && pnpm check-types && pnpm lint && pnpm test && pnpm build`.
