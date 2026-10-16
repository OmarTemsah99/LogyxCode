# `@logyx/canvas-core`

Framework-agnostic 2D infinite canvas engine designed for standalone extraction.

## Features

- **Element Model & Schema Versioning**: Shapes (`rect`, `ellipse`, `diamond`), lines, bound arrows (`red-string` presets), freehand paths, text, cards (`Fokera`), images, and hierarchical collapsible containers (`Bubble`).
- **Fractional Z-Index Ordering**: Conflict-free z-ordering (`index`) for real-time collaboration.
- **Nested Collapsible Containers**: Arbitrary nesting depth with cycle prevention, automatic subtree projection, collapsed size swapping, subtree dragging, and proxy arrow endpoint resolution.
- **Local-Only Undo/Redo History**: Transactional inverse operation stacks that never revert remote collaborator edits.
- **Deterministic LWW Reconciliation**: Per-element `(version, versionNonce)` conflict resolution.
- **Zero Runtime Dependencies**: Pure TypeScript (`strict: true`).
