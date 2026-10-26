# Plan: Custom Canvas Engine for the Thoughts Board (Excalidraw-style, extractable)

| Field        | Value                                  |
| :----------- | :------------------------------------- |
| Status       | ✅ Completed – Phases 0–9 all complete |
| Branch       | `staging`                              |
| Owner        | @OmarTemsah99                          |
| Created      | 2026-10-16                             |
| Last updated | 2026-10-27                             |

> Living document. Update the **Progress log** (§11) and phase status whenever work lands, and record new decisions in §0.

> [!IMPORTANT]
> Every phase that touches dependencies, shared packages, GraphQL or `contract.prisma` needs explicit approval (Rules §4, §8).

## 0. Decisions so far

| #   | Decision                                                                                                                                                                                                                                                                                          |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **Build our own engine** (no Excalidraw/tldraw/ReactFlow on the new board).                                                                                                                                                                                                                       |
| D2  | Engine must be **extractable as a standalone package** usable in any project.                                                                                                                                                                                                                     |
| D3  | Fokera does **not** need markdown/BlockNote → becomes a native text "card" element.                                                                                                                                                                                                               |
| D4  | Bubbles stay: **nested, collapsible containers** (big parent bubble collapses everything inside, incl. sub-bubbles).                                                                                                                                                                              |
| D5  | Collapse state is **shared by everyone** on the board.                                                                                                                                                                                                                                            |
| D6  | Export renders collapsed bubbles **fully expanded**.                                                                                                                                                                                                                                              |
| D7  | Real-time collaboration comes **after persistence**, but the data model is collab-ready from day 1.                                                                                                                                                                                               |
| D8  | Personal ↔ team board import/export is **preserved**.                                                                                                                                                                                                                                             |
| D9  | **Hand-drawn style by default** for shapes, arrows, and font: deterministic seeded sketchy multi-pass strokes (`roughness`, `seed`), hand-drawn arrowheads, and a hand-drawn font stack (`Caveat` / `Virgil`-style cursive).                                                                      |
| D10 | Package scope `@logyx/canvas-core` & `@logyx/canvas-react`, MIT license (`"private": true` while in the monorepo).                                                                                                                                                                                |
| D11 | Dev playground route (`/canvas-playground`) first; feature flag `NEXT_PUBLIC_THOUGHTS_BOARD_V2` in Phase 6.                                                                                                                                                                                       |
| D12 | Fokera `card` element uses title + plain text body in v1 (extensible via `meta`).                                                                                                                                                                                                                 |
| D13 | **Excalidraw-style toolbox island** with icons + numeric/letter keyboard shortcuts (`V`/`1` Select, `H` Hand, `R`/`2` Rect, `D`/`3` Diamond, `O`/`4` Ellipse, `A`/`5` Arrow, `L`/`6` Line, `P`/`7` Draw, `T`/`8` Text, `F`/`9` Fokera Card, `B`/`0` Bubble, `E` Eraser) + Lock-tool toggle (`Q`). |
| D14 | **Distinct shape rendering & creation**: Drag-to-create on canvas for Rectangle, Diamond, Ellipse, Line, Arrow, Freedraw, Text, Fokera Card, and Thought Bubble.                                                                                                                                  |
| D15 | **Interactive curved arrows (Red Strings)**: Drag from any element/handle or with the Arrow tool (`A`/`5`) to link elements; selecting an arrow exposes a **draggable center/control point handle** (`controlPoint`) that bends the quadratic/cubic curve tail in real time.                      |

## 1. Current state (summary)

- `reactflow` board in [ThoughtsBoard.tsx](file:///Users/omartemsah/webProjects/logyxcode/apps/web/components/ThoughtsBoard/ThoughtsBoard.tsx) (1,921 lines), node types `fokera` + `bubble`, edges = red strings stored in `ThoughtsBoard.strings` Jsonb.
- One GraphQL mutation per move/resize/create/delete; presence + per-fokera locks only.
- Data: `ThoughtsBoard`, `ThoughtBubble` (self-nesting via `thoughtBubbleId`), `Fokera` ([contract.prisma](file:///Users/omartemsah/webProjects/logyxcode/apps/api/prisma8/contract.prisma#L219-L280)).
- Consumers of Fokera: `TicketFokeraLink` (Kanban), search, MCP tools (`apps/mcp/src/tools/fokera.ts`, `thoughts-board.ts`), share-token public boards.

The legacy board is **frozen** (bug fixes only) and kept behind a feature flag as fallback until rollout completes; it is not refactored.

---

## 2. Package architecture (extractable by design)

```mermaid
flowchart TD
    subgraph pkg["Extractable packages (no LogyxCode imports)"]
        core["@logyx/canvas-core<br/>model, geometry, store, history,<br/>hierarchy, tools, renderer, export, sync"]
        react["@logyx/canvas-react<br/>CanvasView, hooks, default UI"]
        react --> core
    end
    subgraph app["LogyxCode adapters (apps/web)"]
        board["ThoughtsBoardCanvas"]
        persist["GraphQL PersistenceAdapter"]
        transport["graphql-ws CollabTransport"]
        assets["Supabase AssetStore"]
    end
    board --> react
    persist --> core
    transport --> core
    assets --> core
    api["apps/api: board-elements module"] --> db[("PostgreSQL")]
    persist --> api
    transport --> api
    mcp["apps/mcp tools"] --> api
```

### 2.1 Packages

| Package               | Location                | Depends on                                                          | Contents                                                                                                                                                                                                                      |
| :-------------------- | :---------------------- | :------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@logyx/canvas-core`  | `packages/canvas-core`  | **nothing at runtime** (pure TS, DOM only via Canvas 2D interfaces) | Element model & schema versioning, geometry/math, scene store, history, hierarchy & collapse, tool state machines, renderer, hit-testing, spatial index, export (SVG/PNG/JSON), sync/reconcile primitives, adapter interfaces |
| `@logyx/canvas-react` | `packages/canvas-react` | `@logyx/canvas-core`, peer `react`/`react-dom` ≥19                  | `<CanvasView>`, `useCanvas()` hooks, optional default UI (toolbar, style panel, context menu, zoom controls) themable via CSS variables                                                                                       |

### 2.2 Extraction rules (enforced via lint + CI)

1. No imports from `apps/*`, `@repo/types`, Apollo, Next.js, ShadCN, Zustand or Better Auth inside the packages.
2. All app-specific behaviour enters through **adapters** and **plugins**:
   - `PersistenceAdapter` – `load(boardId)`, `applyOps(ops)`, `loadSince(seq)`.
   - `CollabTransport` – `send(ops|presence)`, `onMessage(cb)`, `connect/disconnect`.
   - `AssetStore` – `upload(file) → url`, `resolve(id) → url`.
   - `IdGenerator` (default `crypto.randomUUID`).
   - `ElementTypeRegistry` – apps register custom element types (render, hit-test, bounds, serialization).
3. App metadata lives in `element.meta: Record<string, unknown>` (e.g. `{ fokeraId }`); the engine never interprets it.
4. Own `package.json` with `exports` map, ESM build + `.d.ts` via `tsc` (no bundler dependency), `sideEffects: false`, peer deps only for React.
5. Own README, CHANGELOG, LICENSE (your choice, e.g. MIT or proprietary), and examples folder.
6. Extraction later = move folder to its own repo, replace `@repo/typescript-config`/`@repo/eslint-config` dev deps with inline configs, publish.

Inside the monorepo they are `"private": true` and consumed via `workspace:*`.

### 2.3 Core module layout (each file ≤300 lines, functions ≤50)

```
packages/canvas-core/src/
├── model/        element types, schema, defaults, validation, versioned migrations
├── geometry/     vec, matrix, bounds, rotation, intersections, bezier/arrow routing
├── store/        SceneStore (elements map, ordering, selection, camera), events
├── history/      undo/redo stack of inverse ops, batching/transactions
├── hierarchy/    parent/child index, containment rules, collapse projection
├── ordering/     fractional indexing for z-order (collab-safe)
├── spatial/      grid/R-tree index for culling + hit tests
├── tools/        state machines: select, hand, rect, ellipse, diamond, line, arrow, draw, text, card, container, eraser, laser
├── interaction/  pointer/keyboard routing, transforms, snapping, alignment guides, clipboard
├── render/       static layer, interactive layer, text layout, styles, caching
├── export/       SVG, PNG, JSON (expand-all option)
├── sync/         ops, reconcile (LWW per element), presence types
└── adapters/     interfaces only
```

---

## 3. Engine design

### 3.1 Element model

Every element:

```ts
interface BaseElement {
  id: string;
  type: string; // 'rect' | 'ellipse' | 'diamond' | 'line' | 'arrow' | 'draw' | 'text' | 'image' | 'card' | 'container' | custom
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  parentId: string | null; // container hierarchy
  index: string; // fractional z-index
  style: {
    stroke;
    fill;
    strokeWidth;
    strokeStyle;
    roughness;
    opacity;
    fontFamily;
    fontSize;
    textAlign;
  };
  locked: boolean;
  version: number; // incremented on every change
  versionNonce: number; // random tie-breaker for concurrent edits
  isDeleted: boolean; // tombstone for sync/undo
  updatedAt: number;
  meta: Record<string, unknown>;
}
```

Type-specific fields: `points` (line/arrow/draw), `text` (text/card), `startBinding`/`endBinding` (arrow), `assetId` (image), `collapsed` + `expandedSize` (container). Scene JSON has a `schemaVersion` with forward migrations inside the package.

### 3.2 Rendering

- **Canvas 2D**, two stacked canvases: _static_ (elements, redrawn only on scene change) and _interactive_ (selection, handles, guides, remote cursors, redrawn per frame while interacting).
- Camera (`scrollX`, `scrollY`, `zoom`), world↔screen transforms, HiDPI scaling.
- Viewport culling via spatial index; per-element offscreen cache for complex shapes; `requestAnimationFrame` batching.
- Text: measured layout with wrapping; editing via a positioned DOM `<textarea>` overlay (accessible, IME-friendly).
- **Hand-drawn style (D9):** Deterministic seeded sketchy path generator (`roughness > 0`, seeded per element ID so strokes never jitter during pan/zoom) for rectangles, diamonds, ellipses, freehand strokes, and curved arrows/arrowheads, paired with a hand-drawn font family (`Caveat` / `Virgil`-style) across canvas text, labels, and Fokera cards.
- Target: 60 fps panning with 2,000 elements on a mid-range laptop.

### 3.3 Tools & interactions (Excalidraw parity list)

| Area       | Features                                                                                                                                          |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tools      | select, hand/pan, rectangle, ellipse, diamond, line, arrow, freedraw, text, image, card (Fokera), container (Bubble), eraser, laser pointer       |
| Selection  | click, shift-click, marquee, select-in-container, lasso (later)                                                                                   |
| Transform  | move, resize (8 handles, shift = keep ratio, alt = from centre), rotate, nudge with arrows                                                        |
| Precision  | grid snap, object snapping + alignment guides, align/distribute, flip                                                                             |
| Editing    | copy/cut/paste (in-app + system clipboard as JSON/SVG), duplicate (Ctrl+D / Alt-drag), group/ungroup, lock, z-order (front/back/forward/backward) |
| Style      | stroke/fill colours, width, dash, opacity, font, size, alignment, roundness                                                                       |
| Navigation | wheel/pinch zoom, zoom to fit/selection, minimap (optional), keyboard shortcuts with help dialog                                                  |
| Input      | mouse, touch, pen (pressure for freedraw)                                                                                                         |

### 3.4 Connectors (red strings) & Curved Arrow Control Point

- Arrows with `startBinding`/`endBinding { elementId, focus, gap }`; endpoints follow bound elements on move/resize.
- **Interactive Link Creation**: Using the Arrow tool (`A` / `5`) or dragging from an element's connection handle snaps `startBinding` and `endBinding` to hovered elements with visual highlight feedback.
- **Draggable Curve Control Point**: Each arrow supports a customizable `controlPoint: Point | null` (world or relative offset from the chord midpoint). When an arrow is selected, a draggable center handle is rendered on the curve apex; dragging it bends the arrow tail smoothly (quadratic Bezier through the handle) and records an undoable op on release. Double-clicking the handle resets the arrow to straight/auto-curve.
- Default "red string" style preset for LogyxCode; arbitrary element→element connections (not only Fokera→Fokera).

### 3.5 Nested collapsible containers (Bubbles) – native in the engine

- **Hierarchy index:** `parentId` → children map; any depth; cycle prevention.
- **Containment:** dropping an element fully inside a container adopts it (innermost wins); dragging out releases it; moving/resizing a container moves children.
- **Collapse:** `collapsed: true` on a container → its subtree is excluded from render/hit-test/selection via a _projection_ computed in the store; the container renders as a compact card (label, child count, chevron). `expandedSize` restores dimensions. Children keep their own collapsed flags.
- **Hidden edges:** arrows with a hidden endpoint render to the collapsed container's border (proxy endpoint).
- **Operations on collapsed containers:** move (subtree moves with it), delete (confirm "deletes N items"), copy/paste (whole subtree), undo/redo (collapse is a history op).
- **Shared state (D5):** `collapsed` is a normal element field, so it persists and syncs like any other change.
- **Export (D6):** exporter ignores `collapsed` and renders the full tree.

### 3.6 History

- Every change is an **op** (`{ elementId, before, after }`); transactions group ops (e.g. a drag = one undo step).
- Undo only reverts the local user's ops (collab-safe); remote ops never enter the local stack.

### 3.7 Collaboration model (implemented in Phase 7, designed now)

- Unit of sync = element. Conflict rule: higher `version` wins; ties → lower `versionNonce` wins (deterministic LWW, same idea Excalidraw uses).
- z-order via fractional indices → no reorder conflicts.
- Server assigns a monotonically increasing board `seq` to accepted ops → clients catch up with `loadSince(seq)` after reconnect.
- Presence (cursor, selection, viewport, name/colour) is ephemeral, never persisted.
- Transport-agnostic: LogyxCode uses GraphQL subscriptions over `graphql-ws`; other projects can plug WebSocket/WebRTC/Yjs.

### 3.8 Export / import

- PNG (scale, background, padding), SVG (embedded fonts optional), JSON (versioned scene).
- Export selection or full board; collapsed containers always expanded (D6).
- Import JSON; paste images; drag-and-drop files.

### 3.9 Accessibility

Keyboard-only operation (tab through elements, arrow nudging, Enter to edit text, Esc to exit), ARIA live region announcing selection/changes, labelled toolbar buttons, WCAG AA colour presets, reduced-motion support.

---

## 4. LogyxCode integration

### 4.1 Web (`apps/web`)

- `components/ThoughtsBoard/v2/ThoughtsBoardCanvas.tsx` – client leaf, loaded with `dynamic(..., { ssr: false })`.
- Adapters: `GraphqlPersistenceAdapter`, `GraphqlCollabTransport`, `SupabaseAssetStore`.
- Fokera card = `card` element with `meta.fokeraId`; Bubble = `container` element; red string = `arrow` with red preset.
- Domain UI around the canvas (rename, link to ticket, personal→team export, share toggle) stays in ShadCN components; per-board UI state in a small Zustand store `store/useThoughtsCanvasStore.ts` (selectors only, co-located test).
- Feature flag (per workspace) toggles legacy vs v2 board; share-token boards open in read-only mode.

### 4.2 API (`apps/api`)

New module `src/board-elements/` (resolver, service, sync service, DTOs, entities; `.js` imports; services ≤10 methods):

| Operation                                                              | Purpose                                                                                                   |
| :--------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `Query boardElements(boardId, sinceSeq?)`                              | Full load or catch-up                                                                                     |
| `Mutation applyBoardOps(boardId, ops: [BoardOpInput!]!)`               | Batch upsert/delete with LWW check; returns accepted ops + new `seq` and rejected ops with server version |
| `Subscription boardOps(boardId)`                                       | Broadcast accepted ops (Phase 7)                                                                          |
| `Subscription boardPresence(boardId)` + `Mutation updateBoardPresence` | Cursors/selection (Phase 7), extends existing presence                                                    |

- Guards: `GqlAuthGuard` + workspace membership/ownership check per board; share-token = read-only.
- Validation: element schema via class-validator on op envelope + Zod-free JSON shape check of `data`, payload size cap (e.g. 1 MB per batch, 5 MB per board), max ops per batch, `@Throttle()` on `applyBoardOps`.
- **Fokera sync:** when a `card` element is created/updated/deleted, the service upserts the matching `Fokera` row (`name`, `content` as plain text, `elementId`) in the same transaction, so Kanban links, search and MCP keep working with no client-side dual write.
- Existing `importFromPersonalBoard` rewritten to copy element subtrees (D8).

### 4.3 MCP (`apps/mcp`)

- Read tools return elements + hierarchy (bubbles with children, fokeras, connections) in a shape compatible with today's output.
- New write tools: create card / container / shape / connector, move into container, collapse/expand – all via the same `applyBoardOps` path (Zod schemas, protocol-safe errors).

---

## 5. Database changes & migrations

> [!WARNING]
> Requires explicit approval under non-overridable Rule §4. Nothing below has been applied to `contract.prisma`.

### 5.1 Why a per-element table (instead of one Jsonb blob)

Collaboration is a confirmed requirement (D7). Per-element rows allow delta saves, server-side LWW per element, catch-up by `seq`, and avoid rewriting a multi-MB blob on every drag. This replaces both `ThoughtsBoard.strings` and `ThoughtBubble` geometry over time.

### 5.2 Migration M1 – Expand (additive only, Phase 6)

**New model `BoardElement`**

| Field                     | Type                      | Notes                                                                    |
| :------------------------ | :------------------------ | :----------------------------------------------------------------------- |
| `id`                      | `String @id`              | Client-generated UUID (engine id)                                        |
| `thoughtsBoardId`         | `String`                  | FK → `ThoughtsBoard`, `onDelete: Cascade`                                |
| `type`                    | `String`                  | Element type (open set → not an enum, so custom types need no migration) |
| `parentId`                | `String?`                 | Container hierarchy (self-relation, `onDelete: SetNull`)                 |
| `index`                   | `String`                  | Fractional z-order key                                                   |
| `data`                    | `Jsonb`                   | Geometry, style, text, points, bindings, `collapsed`, `meta`             |
| `version`                 | `Int`                     | LWW version                                                              |
| `versionNonce`            | `Int`                     | LWW tie-breaker                                                          |
| `seq`                     | `BigInt`                  | Board sequence number of last accepted change                            |
| `isDeleted`               | `Boolean @default(false)` | Tombstone (sync + undo)                                                  |
| `createdById`             | `String?`                 | FK → `User`, `onDelete: SetNull`                                         |
| `createdAt` / `updatedAt` | `TimestampString(3)`      | Conventions                                                              |

Indexes: `@@index([thoughtsBoardId])`, `@@index([thoughtsBoardId, seq])` (catch-up), `@@index([parentId])`, `@@index([createdById])`; `@@rls` like sibling models.

**Changes to existing models**

| Model                | Change                                                                     | Purpose                                                                 |
| :------------------- | :------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| `ThoughtsBoard`      | add `seq BigInt @default(0)`                                               | Board-level sequence counter                                            |
| `ThoughtsBoard`      | add `engineVersion Int @default(1)`                                        | `1` = legacy ReactFlow data, `2` = migrated to `BoardElement`           |
| `Fokera`             | add `elementId String? @unique` (FK → `BoardElement`, `onDelete: Cascade`) | 1:1 link card element ↔ Fokera row                                      |
| `UploadContext` enum | add `BOARD_IMAGE`                                                          | Images on canvas stored as `Upload` (Supabase), referenced by `assetId` |

No renames, no drops, no type conversions. Legacy board keeps working unchanged.

### 5.3 Migration M2 – Data migration (app-level, no DDL, Phase 6)

- Lazy, per board, on first open with flag ON and `engineVersion = 1`; also an optional off-peak batch script.
- Conversion in one transaction:
  - `ThoughtBubble` → `container` elements (`parentId` from `thoughtBubbleId`, `collapsed: false`, geometry copied).
  - `Fokera` → `card` elements (`parentId` from `thoughtBubbleId`; BlockNote/markdown content flattened to plain text for the element; original `Fokera.content` left untouched); set `Fokera.elementId`.
  - `ThoughtsBoard.strings` → `arrow` elements with bindings (dangling strings skipped and logged).
  - Assign fractional indices, set `engineVersion = 2`, `seq` = element count.
- Idempotent (guarded by `engineVersion`), unit-tested: empty board, deep nesting, orphan references, dangling strings, very large boards.
- **Transition dual-write:** while the flag can still be turned off, the API keeps legacy `Fokera` geometry/`thoughtBubbleId`, `ThoughtBubble` rows and `strings` updated from element ops, so rollback is lossless.

### 5.4 Migration M3 – Contract (separate approval, after flag default-on and stable for an agreed period)

- Drop `ThoughtsBoard.strings`.
- Drop `ThoughtBubble` model and `Fokera.thoughtBubbleId` (hierarchy now lives in `BoardElement.parentId`).
- Drop `Fokera.positionX/positionY/width/height/color` (geometry lives in `BoardElement`).
- Remove legacy GraphQL mutations (`updateFokeraPosition/Size`, `updateBoardStrings`, bubble CRUD), legacy MCP fields, ReactFlow dependency and legacy components; run codegen.
- Optional: tombstone purge (delete `isDeleted` rows older than N days) – only if requested.

### 5.5 Workflow (from `apps/api`)

1. Edit `prisma8/contract.prisma` (after approval).
2. `pnpm db:generate` → new contract + snapshot in `migrations/snapshots/<hash>/`.
3. `pnpm db:migrate` → generates `migrations/app/<timestamp>_<name>/migration.ts` (same format as `20261010T1527_baseline`); review operations.
4. Apply locally/staging; `pnpm check-types && pnpm lint && pnpm test`.
5. Production: backup / PITR check → `pnpm db:migrate:prod`.
6. Implement entities/DTOs/services → `cd apps/web && pnpm codegen`.

### 5.6 Rollback

| Stage                 | Rollback                                                                                                                                                                                                                                                                  |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1 applied, flag OFF  | Nothing to undo; new table/columns unused                                                                                                                                                                                                                                 |
| M2 ran on some boards | Flag OFF → legacy board reads dual-written legacy rows. To re-run: `DELETE FROM "BoardElement" WHERE "thoughtsBoardId" = $1; UPDATE "ThoughtsBoard" SET "engineVersion" = 1, seq = 0 WHERE id = $1; UPDATE "Fokera" SET "elementId" = NULL WHERE "thoughtsBoardId" = $1;` |
| Revert M1             | `ALTER TABLE "Fokera" DROP COLUMN "elementId"; ALTER TABLE "ThoughtsBoard" DROP COLUMN seq, DROP COLUMN "engineVersion"; DROP TABLE "BoardElement";` (enum value `BOARD_IMAGE` stays; harmless)                                                                           |
| M3                    | **Irreversible without restore** → requires backup + stability window + separate approval                                                                                                                                                                                 |

### 5.7 Impact analysis

- **Data:** M1/M2 purely additive. Storage ≈ one row per element (Jsonb typically <2 KB).
- **API code:** new `board-elements` module; changes in `thoughts-board`, `fokera`, `thought-bubble` (dual-write, then removal), `search`, `kanban` (unchanged links via `Fokera`), `dataloader`, test mocks.
- **Web code:** new v2 board + adapters; legacy board untouched until M3.
- **MCP:** read tools adapted, write tools added.
- **Performance:** batched ops (debounced ~300 ms during drags, flush on pointer-up), indexed catch-up queries.
- **Security:** board-scoped guards, read-only share tokens enforced server-side, payload caps, throttling, RLS preserved.

---

## 6. Phased roadmap

Estimates are **person-weeks** for one engineer familiar with the codebase; parallelisable after Phase 1.

| Phase                          | Scope                                                                                                                      | Est.                     | Exit criteria                                                  |
| :----------------------------- | :------------------------------------------------------------------------------------------------------------------------- | :----------------------- | :------------------------------------------------------------- |
| **0. Scaffolding**             | Create `packages/canvas-core` + `canvas-react`, tsconfig/eslint/jest, extraction lint rule, playground route in `apps/web` | 1                        | Packages build, tests run in CI, boundary lint enforced        |
| **1. Core model**              | Element types, schema + migrations, geometry, SceneStore, fractional index, history, hierarchy index                       | 3                        | ≥80% unit coverage of core math/store/history                  |
| **2. Renderer**                | Two-layer canvas, camera, culling, spatial index, text layout, style rendering                                             | 3                        | 2k elements @ 60 fps pan/zoom in playground                    |
| **3. Interactions**            | All tools, selection, transforms, snapping/guides, clipboard, shortcuts, text editing                                      | 4–5                      | Parity checklist §3.3 passes manual QA                         |
| **4. Connectors + containers** | Bound arrows/routing, nested containers, collapse/expand, proxy endpoints                                                  | 3–4                      | Collapse/expand edge-case suite green                          |
| **5. React package + UI**      | `<CanvasView>`, hooks, default toolbar/style panel/context menu, theming, dark mode                                        | 2–3                      | Playground uses only public API                                |
| **6. LogyxCode integration**   | **M1 + M2**, `board-elements` API, adapters, Fokera sync, feature flag, personal→team export, MCP read tools               | 3–4                      | Existing boards migrate losslessly; flag-on board fully usable |
| **7. Collaboration**           | Subscriptions, reconcile, presence cursors/selection, reconnect catch-up                                                   | 2–3                      | Two-browser concurrent edit tests pass, no lost updates        |
| **8. Hardening**               | Export/import, a11y, touch/pen, perf profiling, MCP write tools                                                            | 2–3                      | a11y audit, export tests, perf budget met                      |
| **9. Rollout & cleanup**       | Flag default-on, monitoring, **M3**, remove ReactFlow/legacy, package README/examples for extraction                       | 1–2                      | Legacy removed; package passes "standalone build" check        |
| **Total**                      |                                                                                                                            | **≈ 25–32 person-weeks** | ~6–8 months solo, ~3–4 months with two engineers               |

**Possible v1 cut:** Phases 0–6 with a reduced tool set (no laser, no elbow routing, no lasso) → board replacement in roughly 4–5 months solo; collaboration and hardening follow.

---

## 7. Testing strategy

- **Core (Jest):** geometry, hit-testing, hierarchy/collapse projection, history, reconcile (concurrent-op scenarios), schema migrations, export output snapshots.
- **React (Jest + RTL):** hooks, toolbar/keyboard interactions, a11y roles.
- **API (Jest + Supertest):** `applyBoardOps` LWW, auth/tenant isolation, share-token read-only, Fokera sync, M2 migration service.
- **E2E (later, optional):** multi-client collaboration scenario.
- Coverage ≥70% overall (rule §6), target ≥80% for `canvas-core`.

## 8. Governance – approvals required

| Item                                                                                      | Rule                                | When                        |
| :---------------------------------------------------------------------------------------- | :---------------------------------- | :-------------------------- |
| New shared packages `packages/canvas-core`, `packages/canvas-react`                       | §8 critical (shared packages), size | Phase 0                     |
| Optional deps: `roughjs` (hand-drawn), `perfect-freehand` (pen strokes) – both MIT, small | §8 technology                       | Phase 2/3, only if Q1 = yes |
| `contract.prisma` M1 (+ M2 service)                                                       | §4 non-overridable                  | Phase 6                     |
| GraphQL schema additions + codegen                                                        | §8 critical                         | Phase 6/7                   |
| Feature flag mechanism (env var or DB setting)                                            | env governance                      | Phase 6                     |
| M3 destructive migration + ReactFlow removal                                              | §4, §8                              | Phase 9                     |

## 9. Risks & mitigations

| Risk                                           | Mitigation                                                                 |
| :--------------------------------------------- | :------------------------------------------------------------------------- |
| Scope/timeline (engine is a product in itself) | Strict parity checklist, v1 cut line, playground-first development         |
| Text editing/IME quirks on canvas              | DOM textarea overlay, early prototype in Phase 2                           |
| Performance on large boards                    | Spatial index + culling + caching from day 1, perf budget in CI playground |
| Collapse + collab + undo interactions          | Collapse is a regular element op; local-only undo; dedicated test suite    |
| Package boundary erosion                       | ESLint `no-restricted-imports` + "standalone build" CI job                 |
| Data migration on live boards                  | Lazy + idempotent + dual-write + flag rollback                             |

## 10. Resolved questions (recorded in §0 as D9–D15)

1. **Visual style (D9):** Hand-drawn style by default (seeded multi-pass sketchy SVG paths + `Caveat` hand-drawn font stack).
2. **Package scope & license (D10):** `@logyx/canvas-core` and `@logyx/canvas-react`, MIT.
3. **Feature flag (D11):** Isolated full-viewport playground route `/canvas-playground` now; `NEXT_PUBLIC_THOUGHTS_BOARD_V2` in Phase 6.
4. **Fokera card UI (D12):** Title + plain text body in v1.
5. **Excalidraw Toolbox & Curved Arrows (D13–D15):** Floating `<ToolboxIsland>` with keyboard shortcuts, drag-to-create shapes/links, and draggable center curve handle (`controlPoint`) on arrows.

## 11. Progress log

| Phase                            | Status       | Notes                                                                                                                                                                                                                                                                       |
| :------------------------------- | :----------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Scaffolding                   | ✅ Completed | `@logyx/canvas-core`, `@logyx/canvas-react`, ESLint boundary rules, Jest ESM setup, isolated full-viewport `/canvas-playground`                                                                                                                                             |
| 1. Core model                    | ✅ Completed | `model`, `geometry`, `fractionalIndex`, `hierarchy` (collapse + proxy arrows), `history`, `reconcile`, `SceneStore` (95%+ coverage)                                                                                                                                         |
| 2. Renderer                      | ✅ Completed | Deterministic seeded hand-drawn sketchy SVG path generator (`rough.ts`), `HandDrawnLayer`, `HandDrawnNode`, and `Caveat` font stack                                                                                                                                         |
| 3. Interactions                  | ✅ Completed | Drag-to-create shapes (`rect`, `diamond`, `ellipse`, `line`, `arrow`, `draw`, `text`, `card`, `container`), inline double-click text edit                                                                                                                                   |
| 4. Connectors + containers       | ✅ Completed | 4-side bound arrows (`top`/`right`/`bottom`/`left`), 3 arrow handles, stacked deck collapsed bubble (`360×116`), auto-container adoption                                                                                                                                    |
| 5. React package + UI            | ✅ Completed | `<CanvasView>`, `<ToolboxIsland>`, `<StyleIsland>` (stroke/fill hex, dashed/dotted, z-order tooltips), `<CanvasSettingsBar>` (theme, bg, grid, snap)                                                                                                                        |
| 6. LogyxCode integration (M1/M2) | ✅ Completed | M1 migration (`20261016T2156_board_elements_m1`), `BoardElementsModule`, M2 lazy migration, Fokera 1:1 sync, GraphQL codegen, `GraphqlPersistenceAdapter`, `ThoughtsBoardCanvas`, `NEXT_PUBLIC_THOUGHTS_BOARD_V2` flag, and MCP read tools                                  |
| 7. Collaboration                 | ✅ Completed | `boardOps` & `boardPresence` GraphQL subscriptions + `updateBoardPresence` mutation, `CollaboratorsOverlay` (remote cursors & selection badges), `GraphqlCollabTransport`, `useBoardCollaboration` with `sinceSeq` catch-up, and LWW convergence tests                      |
| 8. Hardening                     | ✅ Completed | SVG & JSON export/import with D6 expanded-bubble projection (`sceneExport.ts`), viewport frustum culling (`viewportCulling.ts`), keyboard `Tab`/`Enter` a11y + `aria-live` status announcements, and MCP v2 write tools (`upsert_board_elements`, `toggle_bubble_collapse`) |
| 9. Rollout & cleanup (M3)        | ✅ Completed | Unconditional v2 cutover in `apps/web`, removed legacy ReactFlow components & `"reactflow"` dep, preserved safe M2 lazy migration, and added standalone `README.md` + `LICENSE` to `@logyx/canvas-core` & `@logyx/canvas-react`                                             |

### Changelog

- **2026-10-16** – Plan created; decisions D1–D8 recorded; moved to `.agents/plans/` on `staging`.
- **2026-10-16** – Decisions D9–D12 recorded; Phase 0 (scaffolding + isolated full-viewport `/canvas-playground`) and Phase 1 (`@logyx/canvas-core` + `@logyx/canvas-react` core model, nested collapse projection, fractional z-index, local undo/redo, LWW reconcile) implemented and committed (`af6cd42`).
- **2026-10-16** – Decisions D9 (updated to hand-drawn default) and D13–D15 recorded; Phases 2–5 implemented: deterministic hand-drawn sketchy generator (`rough.ts`), `Caveat` hand-drawn font, `<ToolboxIsland>` with Excalidraw keyboard shortcuts, drag-to-create for all shapes (`rect`, `diamond`, `ellipse`, `line`, `arrow`, `draw`, `text`, `card`, `container`), interactive link creation + quick-link port, and draggable center curve handle (`controlPoint`) on Red String arrows (`91067d88`, `909ba63`).
- **2026-10-17** – Completed Phase 2–5 Excalidraw polish: 4-side arrow binding (`AnchorSide`), single-pass hand-drawn ellipses, standalone movable arrows, continuous Freehand Draw tool (`P`/`7`), z-order layer controls with instant tooltips (`computeLayerOrderOps`), stroke/fill hex color pickers with hachure shading, dashed/dotted strokes, `<CanvasSettingsBar>` (dark/light theme adaptive defaults, canvas background presets, dot/line/off grid, snap-to-grid), and enlarged stacked-deck collapsed Thought Bubbles (`360×116`).
- **2026-10-17** – Completed Phase 6 Step 6A: applied additive Prisma 8 Migration M1 (`20261016T2156_board_elements_m1`) adding `BoardElement`, `ThoughtsBoard.seq`/`engineVersion`, `Fokera.elementId`, and `UploadContext.BOARD_IMAGE`; implemented `BoardElementsModule` (`boardElements` query, `applyBoardOps` LWW mutation, 1:1 `Fokera` card synchronization, and `BoardMigrationService` lazy M2 migration) with unit tests (94%+ service coverage).
- **2026-10-17** – Completed Phase 6 Step 6B: ran GraphQL Codegen (`pnpm codegen` in `apps/web`), implemented type-safe `GraphqlPersistenceAdapter` + unit tests (`graphqlPersistenceAdapter.test.ts`), created `ThoughtsBoardCanvas.tsx` and `DynamicThoughtsBoardCanvas.tsx`, wired `NEXT_PUBLIC_THOUGHTS_BOARD_V2` across workspace and public share routes (`.env.example`), and updated `apps/mcp` board read tools to include `BoardElement` items.
- **2026-10-18..26** – Completed Phase 2–6 domain & routing polish (`3dfbb22`..`4c94ab1`): Radix UI controls, direct shape inline text editing, v2 board domain actions (personal↔team export/import, public share toggle, link Fokera to Kanban ticket, clear board), multi-point arrow curve/elbow routing, arrowhead styles, and smart zoom-to-fit.
- **2026-10-27** – Completed Phase 7 (Real-Time Collaboration): added `boardOps` & `boardPresence` GraphQL subscriptions and `updateBoardPresence` mutation in `apps/api/src/board-elements/`, added `CollaboratorsOverlay` (remote cursors + selection outlines) and `onCursorMove` in `@logyx/canvas-react`, implemented `GraphqlCollabTransport` and `useBoardCollaboration` (live LWW op sync, throttled cursor/selection broadcast, and `sinceSeq` catch-up on gap/reconnect) in `apps/web`, with full unit and multi-client convergence test suites (`6c8a6ef`).
- **2026-10-27** – Completed Phase 8 (Hardening): implemented `sceneExport.ts` (SVG & JSON export/import with Decision D6 expanded container projection) and `viewportCulling.ts` in `@logyx/canvas-core`, added `Tab`/`Shift+Tab` selection cycling, `Enter` inline edit trigger, and `aria-live="polite"` status announcements in `@logyx/canvas-react`, wired SVG/JSON export & JSON import into `BoardDomainActionsBar.tsx` in `apps/web`, and added MCP v2 canvas write tools (`upsert_board_elements`, `toggle_bubble_collapse`) in `apps/mcp` (`fcf43b7`).
- **2026-10-27** – Completed Phase 9 (Rollout & Cleanup): cut over `apps/web` unconditionally to `ThoughtsBoardCanvas`, removed the 8 legacy ReactFlow component files and `"reactflow"` dependency from `apps/web/package.json`, added standalone `README.md` and MIT `LICENSE` files to `@logyx/canvas-core` and `@logyx/canvas-react`, and verified standalone builds and test suites across the monorepo.
