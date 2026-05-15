# Palette Journal

## 2024-05-15 — Accessible Icon-Only Edge Buttons in ReactFlow

**Type**: pattern
**File(s)**: apps/web/components/ThoughtsBoard/RedStringEdge.tsx
**Learning**: Custom interactive components rendered within ReactFlow (like `EdgeLabelRenderer`) often contain icon-only buttons that developers forget to label properly, breaking accessibility. Focus states (`focus-visible:ring-2`) must also be explicitly provided since they are removed from normal document flow.
**Action**: When inspecting custom nodes or edges in canvas/graph views, prioritize adding `aria-label` and `focus-visible` styles to interactive buttons, and `aria-hidden="true"` to their internal icons.
