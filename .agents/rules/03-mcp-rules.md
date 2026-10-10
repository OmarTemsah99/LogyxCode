---
trigger: always_on
---

# LogyxCode – Model Context Protocol (MCP) Server Rules (`apps/mcp`)

## 1. Technology Boundaries & Scope

- **SDK**: `@modelcontextprotocol/sdk` (TypeScript).
- **Runtime**: Node.js ES Modules with Express 5.x.
- **Validation**: Zod 4.x (`^4.6.5`).
- **Authentication**: `jose` (JWT verification) against Better Auth public keys / sessions, and SHA-256 hashed API Keys (`lyx_live_...`).
- **Protection**: `express-rate-limit` on all exposed endpoints.

---

## 2. MCP Server Responsibilities

The MCP server provides an interface for AI agents, external IDEs (Claude Code, Antigravity, Cursor), and tooling to safely interact with LogyxCode workspaces, documents, boards, and tickets.

### Core Exposed Capabilities

1. **Documents**: Read, create, update, delete, search, link graph inspection.
2. **Thoughts Board & Fokeras**: Read boards, query nodes/fokeras, create canvas ideas.
3. **Kanban & Tickets**: Query tickets by column/priority, create work items, add comments.
4. **Workspaces & Projects**: List available organizations, projects, and folder hierarchies.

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
- **Tenant Isolation**:
  - Tool handlers must enforce that operations only access data within the caller's authorized organization and project scope.

---

## 5. Execution Commands

> [!WARNING]
> Always execute MCP commands with working directory set to `apps/mcp`.

| Action                     | Command (Cwd: `apps/mcp`) |
| :------------------------- | :------------------------ |
| Development Server         | `pnpm dev`                |
| Build (TypeScript compile) | `pnpm build`              |
| Type Check                 | `pnpm check-types`        |
| Run Linter                 | `pnpm lint`               |
