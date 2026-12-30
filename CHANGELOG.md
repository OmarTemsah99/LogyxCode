# Changelog

All notable user-facing changes to **LogyxCode** (Web, Desktop, API, MCP Server, Canvas, and Plugins) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and all LogyxCode apps share one unified [Semantic Versioning](https://semver.org/spec/v2.0.0.html) number.

## [Unreleased]

## [0.1.8] - 2026-12-30

### Added


- **[Web]** Public `/changelog` release timeline with category filters, scope chips, keyword search, copyable version anchor links, and offline-compatible Desktop static export.
- **[Web]** Clickable unified version badge in Settings and Footer, plus a one-time `"What's New"` notification toast in `/workspace` when returning users load a newer version.
- **[Desktop]** Automated GitHub Release body notes and signed in-app updater `latest.json` notes sourced directly from `CHANGELOG.md`.
- **[Web]** Unified version synchronization script (`pnpm version:sync`) across root, Web, Desktop, API, and MCP manifests.
- **[Web]** Open Beta early-access banner on `/#pricing` and direct **Feedback & Issues** links in the Footer and workspace profile menu.
- **[Web]** **[API]** Integrated Sentry error monitoring, distributed tracing, structured warning/error logs, Web Session Replay, and optional production source-map upload (`@sentry/nextjs`, `@sentry/nestjs`).
- **[Web]** **[Desktop]** Added 3 interactive one-click starter workspace templates (**Engineering Architecture**, **Product Launch Hub**, and **Personal Second Brain**) in the welcome dashboard and onboarding wizard, seeding folders, cross-linked BlockNote docs, Thoughts Board diagrams, and Kanban sprint tickets.

### Changed
- **[Web]** Updated stale MCP tool counts in site metadata, landing highlights, and Plan settings from `34` to `51`.
- **[Web]** Added `/changelog` to `sitemap.xml`, `robots.txt`, and `llms.txt`, and excluded internal `/playground/` routes from search indexing.

### Fixed
- **[Web]** **[Desktop]** Fixed starter Thoughts Board seeding to emit valid Canvas v2 `container`, `card`, shape, and bound `arrow` elements, and embedded clickable inline `documentMention` pills so Knowledge Graph links persist across edits.

## [0.1.7] - 2026-12-29

### Performance
- **[Canvas]** Switched local element dragging to zero-React-render direct-DOM `translate3d` updates with cached SVG bound-arrow refs, committing once cleanly on pointer release.
- **[Canvas]** Replaced stacked double smoothing with a single-stage adaptive jitter buffer (`28–65ms`) for remote live element transforms.
- **[Desktop]** Skipped redundant `BoardElements` SQLite decrypt and Apollo refetches when live board WebSocket subscriptions are active.

### Added
- **[Desktop]** Built-in Collaboration Flight Recorder (`Cmd/Ctrl+Shift+Alt+D` and **Settings → Updates & About**) with live drag, presence, and sync telemetry plus one-click JSON trace export.

### Fixed
- **[Canvas]** Sent cursor position and `liveTransforms` atomically on drag frames to eliminate stale duplicate coordinates and 66ms stutter holes.

## [0.1.6] - 2026-12-29

### Fixed
- **[API]** Hardened multiplayer board room flushes, presence sequence ordering, and server-side `clientId` self-echo suppression.
- **[Desktop]** Hardened OS keychain and local `keystore.json` credential persistence alongside live canvas WebSocket sync.

## [0.1.5] - 2026-12-28

### Fixed
- **[Canvas]** Eliminated drag snap-back and sync storms across simultaneous multi-device edits.
- **[Canvas]** Auto-expanding multiline cursor chat input clamped safely inside viewport bounds.
- **[Web]** Redesigned notification toaster with crisp opaque surfaces and improved contrast.

## [0.1.4] - 2026-12-27

### Added
- **[Canvas]** Serialized multiplayer board rooms, live drag/resize transforms, field-clock LWW conflict merging, and active-edit protection across Web and Desktop.

## [0.1.3] - 2026-12-27

### Added
- **[Desktop]** Inline blob attachment previews inside the app without requiring manual download.
- **[Web]** Unified Attachments Gallery view and cross-location Trash management across docs and tickets.
- **[Desktop]** Automatic update detection banner and dedicated **Settings → Updates & About** section.

### Performance
- **[Desktop]** Smoother real-time board synchronization across linked Desktop and Cloud devices.

## [0.1.2] - 2026-12-26

### Added
- **[Canvas]** Live Figma-style cursor chat (`/` shortcut) for real-time board callouts.
- **[Web]** Ticket attachment viewer modal supporting images, PDFs, videos, audio, and strictly sandboxed HTML previews.

### Fixed
- **[Canvas]** Coalesced undo history so `Ctrl/Cmd+Z` reverts complete edit strokes cleanly instead of individual keystrokes.
- **[Desktop]** Fixed Windows blob preview/download flows and false document self-locking.

## [0.1.1] - 2026-12-26

### Added
- **[Web]** 2-second cancelable auto-download banner and automatic platform installer detection on `/download`.
- **[Desktop]** Enabled live cloud collaboration over WebSockets for linked Desktop workspaces.

### Fixed
- **[Desktop]** Resolved `Fokera` `elementId` claim collisions during cloud synchronization.

## [0.1.0] - 2026-12-26

### Added
- **[Desktop]** Initial public release of LogyxCode Desktop (Tauri v2 + Rust SQLite WAL, optional two-way Markdown vault mirroring, signed in-app auto-updater, local loopback MCP server on `127.0.0.1:47321/mcp`, and optional Cloud Sync) for macOS (Apple Silicon & Intel), Windows, and Linux.
- **[Plugins]** Capability-guarded Plugin SDK (`@logyx/plugin-sdk`) and 3-tier Marketplace verification model.
- **[MCP]** 51-tool MCP server spanning Documents, Knowledge Graph, Thoughts Board, Fokeras, Kanban, Attachments, Trash, Notifications, and Workspace Search.
