# `@logyx/canvas-react`

React 19 bindings, interactive `<CanvasView>` surface, floating `<ToolboxIsland>`, `<StyleIsland>`, `<CanvasSettingsBar>`, `<CanvasContextMenu>`, and `<CollaboratorsOverlay>` for `@logyx/canvas-core`.

## Features

- **Zero Host-App Coupling**: Depends only on `@logyx/canvas-core`, `radix-ui`, and `react` / `react-dom` (`>=19.0.0` peer dependencies).
- **Excalidraw-Style `<ToolboxIsland>`**: Keyboard shortcuts (`V`/`1` Select, `H` Hand, `R`/`2` Rect, `D`/`3` Diamond, `O`/`4` Ellipse, `A`/`5` Arrow, `L`/`6` Line, `P`/`7` Draw, `T`/`8` Text, `F`/`9` Card, `B`/`0` Bubble, `E` Eraser, `Q` Tool Lock).
- **Real-Time `<CollaboratorsOverlay>`**: Renders remote collaborator cursors, name pills, and dashed selection outlines in world coordinates.
- **Accessible Keyboard Navigation**: `Tab` / `Shift+Tab` element cycling, `Enter` inline text editing, arrow-key nudging, `Shift+1` / `Shift+2` zoom-to-fit, and an `aria-live="polite"` status region.

## Usage

```tsx
import { useMemo, useState } from 'react';
import { SceneStore, type ToolType } from '@logyx/canvas-core';
import { CanvasView, ToolboxIsland } from '@logyx/canvas-react';

export function Whiteboard() {
  const store = useMemo(() => new SceneStore(), []);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <ToolboxIsland
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        toolLocked={toolLocked}
        onToggleToolLock={() => setToolLocked((v) => !v)}
        onUndo={() => store.stepHistory('undo')}
        onRedo={() => store.stepHistory('redo')}
        onDeleteSelected={() =>
          store.deleteElements(Array.from(store.getState().selectedIds))
        }
      />
      <CanvasView
        store={store}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
      />
    </div>
  );
}
```
