---
trigger: glob
globs: "**/apps/desktop/**, **/packages/desktop-runtime/**"
---

# LogyxCode – Desktop, Rust & Tauri v2 Rules (`apps/desktop`)

## 1. Technology Boundaries & 12-Module Rust Host

- **Shell**: Tauri v2 (`apps/desktop/src-tauri/`), Rust 2021 edition, crate `logyx-desktop` (`logyx_desktop_lib`).
- **Frontend Host**: Static export from `apps/web/out` (`pnpm --filter web build:desktop` / `dev:desktop` on port `3010`), plus workspace packages `@logyx/desktop-runtime`, `@logyx/core`, `@logyx/adapter-sqlite`, and `@logyx/adapters-infra`.
- **Rust Module Layout** (`apps/desktop/src-tauri/src/` — 12 modules, one responsibility per file):
  - `lib.rs`: Tauri builder, plugin registration, `logyx-blob://` URI scheme handler, startup state wiring, and `invoke_handler` registration.
  - `main.rs`: Minimal binary entrypoint delegating to `logyx_desktop_lib::run()` (preserves `windows_subsystem = "windows"` release attribute).
  - `sqlite.rs`: Bundled `rusqlite` connection state, WAL setup, transaction commands, and mutex-guarded `swap_with_checkpoint`.
  - `blobs.rs`: Content/key-addressed blob store under `.logyx/blobs/`, range-aware HTTP response builder, and symlink/traversal guards.
  - `keychain.rs`: OS keychain (`keyring` crate, service `dev.logyxcode.desktop`) with `0o600` file fallback and master-key generation/migration.
  - `http_client.rs`: Rust-side HTTP client (`ureq` + `rustls`) for CORS-free downloads, blob uploads, and save-to-disk actions.
  - `vault.rs`: Obsidian-compatible Markdown vault mirror, `notify` v7 file watcher, self-write suppression, and `path_to_doc_id` tracking.
  - `storage_config.rs`: Persistent storage config, `.logyx/` layout initialization, in-place migration with rollback, and directory relocation.
  - `mcp_server.rs`: Loopback HTTP server (`127.0.0.1:47321/mcp`) forwarding validated requests over IPC to `DesktopMcpBridge`.
  - `plugins.rs`: `.logyx/plugins/` installer, manifest validator, enable/disable state (`plugins-state.json`), and unsafe-plugin purge notices.
  - `updater.rs`: Signed auto-updater commands backed by `tauri-plugin-updater`.
  - `external_url.rs`: Strict HTTPS external URL validator and OS launcher (`open` / `cmd` / `xdg-open`).

---

## 2. Async IPC Discipline

- **Never block Tauri's main/UI thread.**
- Wrap SQLite queries/executes/transactions, blob filesystem I/O, and storage migration work in `tauri::async_runtime::spawn_blocking` (Tokio's `spawn_blocking` pool).
- Keep `Mutex` lock scopes minimal and never hold a Rust state lock across awaited IPC calls or UI callbacks.
- Convert Rust errors to clear serializable strings/typed errors at the IPC boundary; never panic inside `#[tauri::command]` handlers.

---

## 3. Custom Protocol (`logyx-blob://`)

- Serve local blobs via `register_uri_scheme_protocol("logyx-blob", ...)` routed through `BlobState::handle_uri_request_with_range`.
- **Byte-Range Support**: Return `206 Partial Content` with `Content-Range` for valid `Range` requests, `416 Range Not Satisfiable` for out-of-bounds ranges, and always include `Accept-Ranges: bytes` when range requests are supported.
- **Required Response Headers**:
  - `Cache-Control: private, no-cache`
  - `Access-Control-Allow-Origin: *`
  - `Cross-Origin-Resource-Policy: cross-origin`
  - `Access-Control-Expose-Headers: Content-Range, Accept-Ranges, Content-Length`
- **Path Traversal & Symlink Escape Rejection**:
  - Reject empty keys, null bytes, backslashes, and `..` path traversal segments (`400`).
  - Canonicalize root directory, existing ancestor/parent directories before `create_dir_all`, and final target files; reject any path or symlink (including dangling symlinks) that resolves outside the canonical blob root.

---

## 4. Security, CSP & Secret Handling

- **Strict CSP (`apps/desktop/src-tauri/tauri.conf.json`)**:
  - Never re-introduce `unsafe-eval` in `script-src`.
  - Keep `default-src`, `img-src`, `media-src`, `font-src`, and `connect-src` tightly scoped to `'self'`, `logyx-blob:` (`http(s)://logyx-blob.localhost`), approved API/storage origins, and `ipc:`/`http://ipc.localhost`.
  - Keep `assetProtocol.scope` restricted (`["$APPDATA/blobs/**"]`).
- **External URL Guards (`external_url.rs`)**:
  - Allow only `https://` URLs up to `2048` bytes with a non-empty host.
  - Reject whitespace, control characters, and shell metacharacters (`"`, `'`, `` ` ``, `$`, `;`, `|`, `&`, `<`, `>`, `\n`, `\r`, `\0`).
- **Secrets & Master Keys (`keychain.rs`)**:
  - Store cloud sync bearer tokens, local MCP bearer tokens, and the 32-byte hex AES-GCM master key in the OS keychain (`dev.logyxcode.desktop`).
  - On headless/unavailable keychain environments, fall back exclusively to an owner-only `0o600` (`0600`) secret file inside the app config dir (written atomically via temp file + rename).
  - Never log, print, or commit `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, bearer tokens, master keys, or `.env` files.

---

## 5. Cross-Platform CI Invariants

- **Windows (`PermissionDenied` safety)**:
  - Before renaming, replacing, or removing a SQLite database file or directory, execute `PRAGMA wal_checkpoint(TRUNCATE);` and explicitly `drop`/close all active `rusqlite::Connection` handles (use `SqliteState::swap_with_checkpoint` for live data-dir swaps).
  - Explicitly `drop` file readers/writers before atomic `fs::rename` over target files.
- **Linux (`notify` watcher)**:
  - Maintain debounce / self-write suppression (`suppressed` timestamp map) and canonicalized `path_to_doc_id` tracking in `vault.rs` so mirrored writes and rename events do not trigger feedback loops or duplicate documents.
- **macOS (`x86_64` / `aarch64`)**:
  - In CI and release scripts (`.github/workflows/desktop-release.yml`), invoke `tauri build --target <triple>` directly without inserting an extra `--` separator before `--target`.

---

## 6. Storage Layout, Vault Mirror & Plugins

- **`.logyx/` Engine Layout** (`storage_config.rs`):
  - `<data_dir>/.logyx/logyxcode.sqlite` — primary local SQLite database (WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`, `synchronous = NORMAL`).
  - `<data_dir>/.logyx/blobs/` — local attachment/media blob store served via `logyx-blob://`.
  - `<data_dir>/.logyx/plugins/` — installed external plugin directories.
  - `<data_dir>/.logyx/plugins-state.json` — persisted enablement, approved permissions, and unsafe-removal notices.
- **Obsidian Markdown Vault Mirror (`vault.rs`)**:
  - Mirror notes and referenced assets into the configured vault directory (or `<data_dir>` when workspace mirror is enabled) while suppressing self-triggered watcher events and cleaning up stale files safely.
- **Plugin Manifest Verification (`plugins.rs`)**:
  - Enforce `manifest.json` max size (`64 KiB`), valid plugin ID, bounded metadata lengths, and relative entry paths ending in `.js` or `.mjs` that cannot escape the plugin directory.
  - Deduplicate declared permissions and flag `needs_reapproval` whenever a plugin update introduces unapproved permissions.

---

## 7. Browser-Safety Invariant (`@logyx/desktop-runtime` & `@logyx/mcp-tools`)

- **ZERO `node:*` imports** in non-test source files inside `packages/desktop-runtime/src/**` and `packages/mcp-tools/src/**`.
- Both packages MUST bundle cleanly inside Next.js Turbopack static export (`cd apps/web && pnpm build:desktop`) without Node.js polyfills.

---

## 8. Execution Commands

> [!WARNING]
> Always execute desktop and Rust commands with working directory set to `apps/desktop`. Never run them from the monorepo root.

| Action                  | Command (Cwd: `apps/desktop`) |
| :---------------------- | :---------------------------- |
| Rust Compile Check      | `pnpm rust:check`             |
| Rust Unit Tests         | `pnpm rust:test`              |
| Rust Clippy (`-D warn`) | `pnpm rust:clippy`            |
| JS/TS Unit Tests        | `pnpm test`                   |
| Type Check              | `pnpm check-types`            |
| Run Linter              | `pnpm lint`                   |
| Build Host UI           | `pnpm build`                  |
| Tauri Dev App           | `pnpm tauri:dev`              |
| Tauri Release Build     | `pnpm tauri:build`            |
