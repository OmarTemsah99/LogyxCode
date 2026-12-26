# LogyxCode Plugins & Marketplace Guide

This guide covers building, sideloading, submitting, and reviewing third-party plugins for LogyxCode across Desktop and Web runtimes.

## 1. Plugin Package Layout

A plugin folder contains a `manifest.json` and a relative ESM JavaScript entry file (`.js` or `.mjs`):

```text
my-plugin/
├── manifest.json   # Max 64 KiB
└── entry.js        # Max 2 MiB, self-contained ES module
```

On LogyxCode Desktop, installed plugins live under `<dataDir>/.logyx/plugins/<plugin-id>/` alongside `.logyx/plugins/plugins-state.json`. On the API server, dynamic plugins are loaded from `.logyx-data/plugins/`.

---

## 2. `manifest.json` Schema

Manifests are validated with Zod (`@logyx/plugin-sdk` `pluginManifestSchema`) and re-validated in Rust on Desktop (`apps/desktop/src-tauri/src/plugins.rs`).

| Field | Rules & Notes |
| :--- | :--- |
| `id` | Required. 3–64 chars matching `/^[a-z0-9][a-z0-9._-]{2,63}$/`. Must not contain `..`. **Reserved prefixes `core.*` and `logyx.core.*` are blocked.** Must match the directory name on disk and the exported plugin `id`. |
| `name` | Required. 1–80 characters. |
| `version` | Required. Valid semver string (e.g. `1.0.0`). Must match the exported plugin `version`. |
| `description` | Required. 1–280 characters. |
| `author` | Required. 1–80 characters. |
| `category` | Required. One of: `productivity`, `automation`, `knowledge`, `canvas`, `integrations`, `utilities`. |
| `homepage` | Optional. Must start with `https://`. |
| `entry` | Required. Safe relative `.js` or `.mjs` path (e.g. `./entry.js`). No absolute paths, `..`, backslashes, null bytes, or symlinks escaping the plugin folder. |
| `permissions` | Required array of capability IDs from the 30-capability catalog below (deduplicated automatically). |
| `commands` | Optional array (max 24) of write action descriptors (`name`, `label`, `description`, `kind: 'command'`, optional `fields` up to 12). |
| `queries` | Optional array (max 24) of read action descriptors (`name`, `label`, `description`, `kind: 'query'`, optional `fields` up to 12). |
| `uiContributions` | Optional array of workspace UI slot declarations rendered natively by LogyxCode. |

### Minimal Example

```json
{
  "id": "community.sprint-summary",
  "name": "Sprint Summary",
  "version": "1.0.0",
  "description": "Adds a one-click sprint metrics summary to Kanban and Command Palette.",
  "author": "Your Name",
  "category": "productivity",
  "homepage": "https://example.com/sprint-summary",
  "permissions": ["persistence:kanban", "persistence:projects", "storage"],
  "entry": "./entry.js",
  "queries": [
    {
      "name": "sprint.summary",
      "label": "Sprint Summary",
      "description": "Summarize active column counts for the current project.",
      "kind": "query",
      "fields": [
        { "key": "projectId", "label": "Project", "type": "projectId", "required": true }
      ]
    }
  ],
  "uiContributions": [
    {
      "id": "kanban-summary-btn",
      "slot": "kanban-header",
      "label": "Sprint Summary",
      "icon": "clipboard-list",
      "actionKind": "query",
      "actionName": "sprint.summary",
      "requiresProject": true
    }
  ]
}
```

Supported `fields[].type` values are `string`, `boolean`, and `projectId`.

---

## 3. Entry Point (`defineLogyxPlugin`)

Export a default factory function `(sdk) => LogyxPlugin`, a named `createPlugin(sdk)` factory, or a default `LogyxPlugin` object. At load time, `assertManifestMatchesPlugin()` verifies that `id` and `version` match the manifest and blocks any capability request not declared in `manifest.json` and explicitly approved by the user.

```js
export default function createPlugin(sdk) {
  const { z, defineLogyxPlugin } = sdk;

  return defineLogyxPlugin({
    id: 'community.sprint-summary',
    name: 'Sprint Summary',
    version: '1.0.0',
    permissions: ['persistence:kanban', 'persistence:projects', 'storage'],
    setup(ctx) {
      ctx.registerQuery({
        name: 'sprint.summary',
        inputSchema: z.object({ projectId: z.string().min(1) }),
        handler: async (input) => {
          const tickets = await ctx.adapters.repos.kanbanTickets.listByProject(
            input.projectId,
          );
          return {
            kind: 'logyx.ui.view.v1',
            title: 'Sprint Summary',
            metrics: [{ label: 'Total Tickets', value: String(tickets.length) }],
            markdown: `Found **${tickets.length}** tickets in this project.`,
            items: tickets.slice(0, 10).map((t) => ({
              id: t.id,
              title: t.title,
              subtitle: t.priority,
            })),
            actions: [],
          };
        },
      });
    },
  });
}
```

Note: Desktop CSP allows `script-src 'self' 'unsafe-inline' blob:` (no `'unsafe-eval'`). Bundles must be self-contained standard ESM with no Node.js built-ins.

---

## 4. `uiContributions` Workspace Slots

Plugins declare entry points declaratively instead of injecting arbitrary DOM or React trees. LogyxCode renders these buttons/commands using native ShadCN primitives:

| Slot | Location | Typical Use Case |
| :--- | :--- | :--- |
| `kanban-header` | Kanban board toolbar | Sprint reports, ticket audits, standup digests |
| `workspace-header` | Top workspace chrome | Workspace-wide health checks, stats, quick exports |
| `document-toolbar` | Active document header | Word/RFC checks, formatting, citation helpers |
| `command-palette` | Global command palette (`Cmd/Ctrl + K`) | Keyboard-first queries and automations |

---

## 5. `PluginUiView` Structured Output

Queries or commands can return a structured `PluginUiView` payload so LogyxCode displays rich, safe, theme-aware UI without executing plugin markup:

```ts
interface PluginUiView {
  kind: 'logyx.ui.view.v1';
  title: string;
  subtitle?: string;
  metrics?: Array<{
    label: string;
    value: string | number;
    hint?: string;
    tone?: 'default' | 'success' | 'warning' | 'danger';
  }>;
  markdown?: string;
  items?: Array<{
    id: string;
    title: string;
    subtitle?: string;
    badge?: string;
    documentId?: string;
  }>;
  actions?: Array<{
    id: string;
    label: string;
    actionKind: 'command' | 'query';
    actionName: string;
    input?: Record<string, unknown>;
    variant?: 'solid' | 'outline' | 'secondary' | 'destructive';
    requiresProject?: boolean;
    requiresDocument?: boolean;
  }>;
  openDocumentId?: string;
  emptyMessage?: string;
}
```

- `kind`: Must equal `'logyx.ui.view.v1'`.
- `title`: Required heading (1–160 chars).
- `metrics`: Compact KPI stat cards (max 24).
- `markdown`: Rendered safely as Markdown inside the plugin result view.
- `items`: Structured list rows (max 100); each item requires a unique `id` and `title`.
- `actions`: Follow-up plugin commands or queries (max 12) using flat `actionKind` and `actionName`.
- `openDocumentId`: Prompts or navigates directly to a created/referenced document ID inside the workspace.

---

## 6. `CapabilityGuard` & 30 Capabilities

Every plugin receives guarded adapters created by `createGuardedAdapters(pluginId, permissions, adapters)` in `packages/core/src/kernel/capability-guard.ts`. Accessing any undeclared repository or platform port throws `CapabilityDeniedError`. Database transactions (`unitOfWork.run`) re-wrap `txRepos` with the same guard so transactions cannot escalate scope.

If an installed plugin's `manifest.json` changes on disk to request any new capability, Desktop sets `needsReapproval: true` and keeps it disabled until the user explicitly re-approves.

### Low Risk (3)

| Capability | Category | Scope |
| :--- | :--- | :--- |
| `docFormat` | Platform | Convert between Markdown and BlockNote structures |
| `storage` | Platform | Isolated key-value storage scoped strictly to `{ workspaceId, pluginId, namespace }` |
| `search` | Platform | Query the active search index adapter |

### Medium Risk (19)

| Capability | Category | Scope |
| :--- | :--- | :--- |
| `persistence:uploads` | Data | Read/modify attachment metadata records |
| `persistence:bookmarks` | Data | Read/toggle bookmarked documents |
| `persistence:documents` | Data | Read/create/update project documents and document graph links |
| `persistence:projects` | Data | Read/manage workspace projects |
| `persistence:folders` | Data | Read/manage document folder hierarchies |
| `persistence:thoughts-boards` | Data | Read/update canvas board records |
| `persistence:board-elements` | Data | Read/mutate canvas shapes, arrows, and cards |
| `persistence:fokeras` | Data | Read/modify legacy Fokera canvas nodes |
| `persistence:thought-bubbles` | Data | Read/modify canvas thought bubble clusters |
| `persistence:kanban` | Data | Read/update Kanban columns, tickets, comments, and links |
| `persistence:notifications` | Data | Read/update notification records |
| `persistence:search` | Data | Query full-text search indexes and entity batches |
| `persistence:workspace` | Data | Legacy broad access to projects, folders, orgs, and users |
| `persistence:uow` | Data | Run atomic multi-repository transactions (still guard-scoped) |
| `events` | Platform | Publish and subscribe to runtime domain events |
| `outbox` | Platform | Append outbound sync mutations to the local outbox |
| `notifications` | Platform | Send in-app notifications to workspace members |
| `hooks` | Platform | Observe commands/queries (`before`, `after`, `onError`) |
| `queries:invoke` | Platform | Execute registered read queries from other plugins |

### High Risk (8)

| Capability | Category | Scope |
| :--- | :--- | :--- |
| `persistence:users` | Security | Read or update user account records |
| `persistence:api-keys` | Security | Read or manage workspace API keys |
| `persistence:organizations` | Security | Read or manage workspace organizations and memberships |
| `persistence:sync` | Security | Access sync cursors, changes, and raw plugin record tables |
| `blobs` | Security | Read, write, and delete raw binary attachment files |
| `mail` | Security | Send outbound transactional emails via the mail port |
| `crypto` | Security | Encrypt or decrypt tenant data using the workspace crypto port |
| `commands:invoke` | Security | Execute registered write commands from other plugins |

---

## 7. Isolated `PluginStoragePort` Scoping

Plugins with the `storage` capability store JSON state via `ctx.adapters.storage` using a mandatory scope object:

```ts
await ctx.adapters.storage.set(
  {
    workspaceId,
    pluginId: 'community.sprint-summary',
    namespace: 'runs',
  },
  'latest',
  { count: 12 },
);
```

`CapabilityGuard` enforces `scope.pluginId === pluginId` on `get`, `set`, `delete`, and `list`. Any attempt to read or write another plugin's namespace throws `CapabilityDeniedError`.

---

## 8. Local Folder Sideloading on Desktop

1. Place `manifest.json` and your built `entry.js` (or `.mjs`) in a local folder.
2. Open **Settings → Extensions → Plugins & Marketplace** in the LogyxCode Desktop app.
3. Choose **Install from Local Folder** and select the directory.
4. Review the parsed manifest, declared capabilities, and risk levels in the approval dialog.
5. On confirmation, Desktop copies validated files into `<dataDir>/.logyx/plugins/<id>/`, records approved permissions in `plugins-state.json`, and loads the plugin.

Desktop enforces these filesystem constraints:
- `manifest.json` ≤ 64 KiB, entry file ≤ 2 MiB
- `id` cannot start with `core.` or `logyx.core.` or contain `..`
- Canonicalized entry paths must stay inside the plugin directory (symlinks escaping the folder are rejected)
- Changing `manifest.json` permissions later triggers `needsReapproval` and disables the plugin until re-approved

---

## 9. Marketplace Submission Process

To publish a plugin to the LogyxCode Marketplace:

1. Verify your plugin locally on Desktop using folder sideloading and confirm all declared permissions are strictly minimal.
2. Prepare a release bundle containing:
   - Valid `manifest.json` with an `https://` `homepage`
   - Reproducible, self-contained `entry.js` / `entry.mjs` (no minified obfuscation or remote dynamic code loading)
   - Plain-English explanation of why each declared capability is needed
   - Source repository link and version tag matching `manifest.version`
   - SHA-256 checksum of the exact entry bundle
3. Submit a pull request or Marketplace listing request to LogyxCode with the manifest, bundle, source link, and test notes.
4. Respond to any scope-reduction or review feedback from the LogyxCode Security Review Team.

---

## 10. Trust Tiers & Security Review Team Checklist

LogyxCode uses a 3-tier trust model:

| Tier | Meaning | Runtime Behavior |
| :--- | :--- | :--- |
| **`verified`** | Reviewed and approved by the LogyxCode Security Review Team, with bundle integrity pinned by SHA-256. | Installs after standard capability approval; hash mismatch blocks load/update. |
| **`unverified`** | Community catalog entry or local sideload not pinned by a LogyxCode verification review. | Requires explicit user risk acknowledgement (`unverifiedRiskAccepted`) plus capability approval before install or enable. |
| **`unsafe`** | Flagged by a security advisory or revoked by LogyxCode. | Automatically disabled, unregistered, deleted from `.logyx/plugins/`, removal notice persisted, and re-install blocked. |

### Security Review Team Verification Checklist (`verified` Status)

Reviewers complete every check before granting `verified` and pinning the bundle SHA-256:

- [ ] **ID & Manifest Integrity**: `id` does not impersonate official or `core.*` namespaces; `homepage` uses `https://`; `commands`/`queries`/`uiContributions` match actual registered handlers.
- [ ] **Least-Privilege Permissions**: Every capability in `permissions` is strictly required by documented behavior; legacy broad `persistence:workspace` and high-risk capabilities receive extra scrutiny and written justification.
- [ ] **Reproducible Build & SHA-256 Pinning**: Built bundle matches tagged source code without obfuscation; SHA-256 digest of the entry file is recorded and pinned in the Marketplace catalog.
- [ ] **No Dynamic Code / Exfiltration**: No `eval`, `new Function`, remote script imports, undeclared network exfiltration, or attempts to read sibling plugin storage or credentials.
- [ ] **Graceful Hook & UI Behavior**: Lifecycle hooks (`after:*`, `before:*`, `onError:*`) fail safely without breaking core Workspace mutations; UI outputs return valid `logyx.ui.view.v1` structures.
- [ ] **Storage Hygiene**: Plugin writes only inside `{ workspaceId, pluginId, namespace }` via `PluginStoragePort`.

---

## 11. Automatic `unsafe` Advisory Revocation & Disk Removal Policy

If a previously published plugin is compromised, malicious, or found to violate security requirements, LogyxCode issues an `unsafe` advisory. On clients that check Marketplace advisories:

1. **Auto-Disable & Unregister**: The plugin is immediately disabled and unregistered from the active `LogyxKernel` runtime so its commands, queries, hooks, and UI slots stop executing.
2. **Disk Removal**: Its directory under `.logyx/plugins/<id>/` is purged from disk via `plugins_purge_unsafe` and its active entry is removed from `plugins-state.json`.
3. **Persistent Removal Notice**: A `RemovedUnsafeNoticeRecord` is recorded in `plugins-state.json` (`removedUnsafe`) and surfaced in Settings until the user explicitly dismisses it (`plugins_dismiss_removed_notice`).
4. **Re-Install Blocked**: Attempts to re-install an `unsafe`-advised plugin ID or blocked version from the Marketplace or local sideload UI are blocked until a clean, reviewed release clears the advisory.

> [!NOTE]
> Uninstalling or purging a plugin removes the plugin code and state entry. It does not delete workspace documents, Kanban tickets, or boards that the user created or kept.

---

## 12. Planned: Remote Community Plugin Registry (Wave 4E-4)

A hosted static `index.json` catalog and `advisories.json` kill-switch feed are planned to decouple community plugin updates and safety revocations from Desktop app releases. Updates will verify entry SHA-256 digests before writing to `.logyx/plugins/<id>/`, preserve scoped `PluginStoragePort` data, and require explicit re-approval (`needsReapproval`) whenever a new version widens declared capabilities.
