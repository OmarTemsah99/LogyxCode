# `@logyx/canvas-core`

Framework-agnostic, zero-runtime-dependency TypeScript canvas engine core powering hand-drawn spatial ideation, nested collapsible containers, 4-side bound connectors, local-only undo/redo, and deterministic Last-Write-Wins (LWW) real-time collaboration.

## Features

- **Zero Runtime Dependencies**: Pure TypeScript ES modules (`"sideEffects": false`).
- **Deterministic Hand-Drawn Sketch Generator (`render/rough.ts`)**: Seeded multi-pass sketchy SVG paths, hachure fills, and arrowheads that never jitter during pan/zoom.
- **Nested Collapsible Containers (`hierarchy/`)**: Arbitrary-depth container hierarchy with automatic containment adoption, subtree projection when collapsed, and proxy arrow endpoints to collapsed parent borders.
- **4-Side Bound Connectors (`render/arrowPaths.ts`)**: Straight, curved (Bezier), and orthogonal elbow routing with multi-waypoint handles and arrowhead styles.
- **Collab-Safe History & Ordering (`history/`, `ordering/`, `sync/`)**: Fractional z-index keys, local-only undo/redo stack (unaffected by remote operations), and deterministic `(version, versionNonce)` LWW reconciliation.
- **Scene Export & Spatial Culling (`export/`, `spatial/`)**: Standalone SVG and versioned JSON scene export (automatically expanding collapsed containers per Decision D6) and camera frustum culling.

## Quick Start

```ts
import {
  SceneStore,
  createCardElement,
  createContainerElement,
  exportSceneToSvg,
} from '@logyx/canvas-core';

const store = new SceneStore([
  createContainerElement({
    id: 'bubble-1',
    x: 40,
    y: 40,
    label: 'Architecture',
  }),
  createCardElement({
    id: 'card-1',
    x: 80,
    y: 100,
    parentId: 'bubble-1',
    title: 'API Layer',
    text: 'GraphQL + Subscriptions',
  }),
]);

// Collapse container (hides descendants in visibleElements projection)
store.toggleContainerCollapse('bubble-1');

// Export to SVG (automatically expands collapsed containers so all children render)
const svgMarkup = exportSceneToSvg(
  Array.from(store.getState().elements.values()),
);
```

## Standalone Extraction Guide

1. Copy `packages/canvas-core` into an independent repository.
2. Replace `@repo/typescript-config` and `@repo/eslint-config` devDependencies in `package.json` with standard inline `tsconfig.json` and `eslint.config.mjs`.
3. Run `pnpm build && pnpm test`.
