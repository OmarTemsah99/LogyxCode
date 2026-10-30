'use client';

import {
  bumpElementVersion,
  copyScenePngToClipboard,
  createArrowElement,
  createCardElement,
  createContainerElement,
  createShapeElement,
  exportSceneToJson,
  exportSceneToPng,
  exportSceneToSvg,
  parseSceneFromJson,
  SceneStore,
  type CanvasElement,
  type CanvasTheme,
  type ToolType,
} from '@logyx/canvas-core';
import {
  CanvasView,
  ToolboxIsland,
  useCamera,
  useHistoryControls,
  useSelectedIds,
  useVisibleElements,
  type CanvasMenuActionItem,
} from '@logyx/canvas-react';
import {
  createEncryptedShareHash,
  decryptShareHashScene,
  loadPlaygroundSceneLocally,
  markPlaygroundPendingWorkspaceImport,
  savePlaygroundSceneLocally,
} from '@/lib/client-e2ee';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BoardStatusPill } from './BoardDomainActionsBar';

function buildInitialDemoElements(): CanvasElement[] {
  const parentBubble = createContainerElement({
    id: 'bubble-parent',
    x: 90,
    y: 110,
    width: 700,
    height: 490,
    label: 'System Architecture Bubble (Parent)',
    index: 'a0',
  });
  const subBubble = createContainerElement({
    id: 'bubble-sub',
    x: 130,
    y: 185,
    width: 350,
    height: 270,
    parentId: 'bubble-parent',
    label: 'Storage Sub-Bubble',
    index: 'a1',
  });
  const fokeraInsideSub = createCardElement({
    id: 'fokera-inside',
    x: 160,
    y: 250,
    width: 280,
    height: 160,
    parentId: 'bubble-sub',
    title: 'BoardElement Table',
    text: 'Per-element LWW sync + fractional z-index ordering',
    index: 'a2',
  });
  const diamondShape = createShapeElement('diamond', {
    id: 'shape-diamond',
    x: 530,
    y: 210,
    width: 210,
    height: 140,
    parentId: 'bubble-parent',
    label: 'Collapsed?',
    index: 'a3',
  });
  const ellipseShape = createShapeElement('ellipse', {
    id: 'shape-ellipse',
    x: 545,
    y: 400,
    width: 190,
    height: 120,
    parentId: 'bubble-parent',
    label: 'Proxy Edge',
    index: 'a4',
  });
  const externalFokera = createCardElement({
    id: 'fokera-external',
    x: 920,
    y: 220,
    width: 290,
    height: 175,
    title: 'Kanban Ticket Link',
    text: 'Drag the red dot on the arrow curve to bend the tail!',
    index: 'a5',
  });
  const redString = createArrowElement({
    id: 'red-string-1',
    x: 0,
    y: 0,
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    startBinding: { elementId: 'fokera-inside', focus: 0, gap: 4 },
    endBinding: { elementId: 'fokera-external', focus: 0, gap: 4 },
    controlPoint: { x: 0, y: -65 },
    index: 'a6',
  });

  return [
    parentBubble,
    subBubble,
    fokeraInsideSub,
    diamondShape,
    ellipseShape,
    externalFokera,
    redString,
  ];
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function replaceSceneElements(
  store: SceneStore,
  nextElements: readonly CanvasElement[],
): void {
  const existingIds = Array.from(store.getState().elements.keys());
  if (existingIds.length > 0) {
    store.deleteElements(existingIds);
  }
  const bumped = nextElements.map((el) => bumpElementVersion(el, {}));
  store.upsertElements(bumped, { recordHistory: false, label: 'Load scene' });
}

export default function CanvasPlaygroundSurface(): React.ReactElement {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const store = useMemo(() => new SceneStore(buildInitialDemoElements()), []);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  const [toolLocked, setToolLocked] = useState(false);
  const [theme, setTheme] = useState<CanvasTheme>(
    resolvedTheme === 'light' ? 'light' : 'dark',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleElements = useVisibleElements(store);
  const selectedIds = useSelectedIds(store);
  const camera = useCamera(store);
  const history = useHistoryControls(store);

  // Hydrate from URL #hash E2EE share link or local browser storage without login
  useEffect(() => {
    let cancelled = false;
    const hydrate = async (): Promise<void> => {
      if (typeof window === 'undefined') return;
      if (window.location.hash.includes('scene=')) {
        const decryptedJson = await decryptShareHashScene(window.location.hash);
        if (!cancelled && decryptedJson) {
          try {
            const snapshot = parseSceneFromJson(decryptedJson);
            replaceSceneElements(store, snapshot.elements);
            store.setCamera(snapshot.camera);
            toast.success('Decrypted end-to-end encrypted shared canvas in browser');
            return;
          } catch {
            // Fall through to local storage
          }
        }
      }

      const local = loadPlaygroundSceneLocally();
      if (!cancelled && local) {
        try {
          const snapshot = parseSceneFromJson(local.sceneJson);
          if (snapshot.elements.length > 0) {
            replaceSceneElements(store, snapshot.elements);
            store.setCamera(snapshot.camera);
            setTheme(local.theme);
          }
        } catch {
          // Keep demo elements
        }
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [store]);

  // Debounced auto-save to localStorage so user never loses work without login
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = store.subscribe(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const state = store.getState();
        const json = exportSceneToJson(Array.from(state.elements.values()), {
          camera: state.camera,
        });
        savePlaygroundSceneLocally(json, theme);
      }, 250);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [store, theme]);

  const handleDeleteSelected = (): void => {
    if (selectedIds.size === 0) return;
    store.deleteElements(Array.from(selectedIds));
  };

  const handleShareE2eeLink = async (): Promise<void> => {
    try {
      const state = store.getState();
      const json = exportSceneToJson(Array.from(state.elements.values()), {
        camera: state.camera,
        selectedIds: selectedIds.size > 0 ? selectedIds : undefined,
      });
      const hash = await createEncryptedShareHash(json);
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', hash);
        const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
        await navigator.clipboard.writeText(fullUrl);
      }
      toast.success('Zero-knowledge E2EE share link copied to clipboard');
    } catch {
      toast.error('Failed to generate encrypted share link');
    }
  };

  const handleExportPng = async (): Promise<void> => {
    try {
      const all = Array.from(store.getState().elements.values());
      const blob = await exportSceneToPng(all, {
        theme,
        scale: 2,
        selectedIds: selectedIds.size > 0 ? selectedIds : undefined,
      });
      downloadBlob(blob, 'logyxcode-canvas-2x.png');
      toast.success('Exported canvas as 2x Retina PNG');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export PNG');
    }
  };

  const handleCopyPng = async (): Promise<void> => {
    try {
      const all = Array.from(store.getState().elements.values());
      const ok = await copyScenePngToClipboard(all, {
        theme,
        scale: 2,
        selectedIds: selectedIds.size > 0 ? selectedIds : undefined,
      });
      if (ok) {
        toast.success('Copied 2x PNG to clipboard');
      } else {
        toast.error('Clipboard image write is not supported in this browser');
      }
    } catch {
      toast.error('Failed to copy PNG to clipboard');
    }
  };

  const handleExportSvg = (): void => {
    const all = Array.from(store.getState().elements.values());
    const svg = exportSceneToSvg(all, {
      theme,
      selectedIds: selectedIds.size > 0 ? selectedIds : undefined,
    });
    downloadBlob(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      'logyxcode-canvas.svg',
    );
    toast.success('Exported canvas as SVG');
  };

  const handleExportJson = (): void => {
    const state = store.getState();
    const json = exportSceneToJson(Array.from(state.elements.values()), {
      camera: state.camera,
      selectedIds: selectedIds.size > 0 ? selectedIds : undefined,
    });
    downloadBlob(
      new Blob([json], { type: 'application/json' }),
      'logyxcode-canvas.json',
    );
    toast.success('Exported canvas scene as JSON');
  };

  const handleImportJson = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot = parseSceneFromJson(text);
      const bumped = snapshot.elements.map((el) => bumpElementVersion(el, {}));
      store.upsertElements(bumped, { label: 'Import JSON scene' });
      toast.success(`Imported ${bumped.length} canvas elements`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid JSON scene file');
    }
  };

  const handleResetDemo = (): void => {
    const demo = buildInitialDemoElements();
    replaceSceneElements(store, demo);
    store.setCamera({ scrollX: 0, scrollY: 0, zoom: 1 });
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    toast.success('Reset canvas to demo template');
  };

  const handleSaveToWorkspace = (): void => {
    const state = store.getState();
    const json = exportSceneToJson(Array.from(state.elements.values()), {
      camera: state.camera,
    });
    savePlaygroundSceneLocally(json, theme);
    markPlaygroundPendingWorkspaceImport(json);
    router.push('/workspace');
  };

  const menuActions: readonly CanvasMenuActionItem[] = [
    {
      id: 'share-e2ee-link',
      label:
        selectedIds.size > 0
          ? `Share Selection as E2EE Link (${selectedIds.size})`
          : 'Copy E2EE Share Link (#hash)',
      onSelect: () => void handleShareE2eeLink(),
    },
    {
      id: 'save-to-workspace',
      label: 'Save & Open in Workspace',
      onSelect: handleSaveToWorkspace,
    },
    {
      id: 'export-png',
      label:
        selectedIds.size > 0
          ? `Export Selection as PNG (${selectedIds.size})`
          : 'Export as PNG (2x Retina)',
      disabled: visibleElements.length === 0,
      onSelect: () => void handleExportPng(),
    },
    {
      id: 'copy-png',
      label:
        selectedIds.size > 0
          ? `Copy Selection as PNG (${selectedIds.size})`
          : 'Copy PNG to Clipboard',
      disabled: visibleElements.length === 0,
      onSelect: () => void handleCopyPng(),
    },
    {
      id: 'export-svg',
      label:
        selectedIds.size > 0
          ? `Export Selection as SVG (${selectedIds.size})`
          : 'Export as SVG',
      disabled: visibleElements.length === 0,
      onSelect: handleExportSvg,
    },
    {
      id: 'export-json',
      label:
        selectedIds.size > 0
          ? `Export Selection as JSON (${selectedIds.size})`
          : 'Export as JSON',
      disabled: visibleElements.length === 0,
      onSelect: handleExportJson,
    },
    {
      id: 'import-json',
      label: 'Import Scene from JSON...',
      onSelect: () => fileInputRef.current?.click(),
    },
    {
      id: 'reset-demo',
      label: 'Reset to Demo Template',
      destructive: true,
      onSelect: handleResetDemo,
    },
  ];

  return (
    <div className="relative h-svh w-full overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Import canvas scene JSON file"
        onChange={(e) => void handleImportJson(e)}
      />

      <CanvasView
        store={store}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        toolLocked={toolLocked}
        theme={theme}
        onThemeChange={setTheme}
        contextMenuActions={menuActions}
        className="h-full w-full"
      />

      <div className="pointer-events-auto absolute top-4 left-1/2 z-20 -translate-x-1/2">
        <ToolboxIsland
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          toolLocked={toolLocked}
          onToggleToolLock={() => setToolLocked((prev) => !prev)}
          onUndo={() => history.undo()}
          onRedo={() => history.redo()}
          onDeleteSelected={handleDeleteSelected}
          extraActions={menuActions}
          theme={theme}
        />
      </div>

      <BoardStatusPill
        store={store}
        theme={theme}
        camera={camera}
        visibleCount={visibleElements.length}
        isReadOnly={false}
        syncState="idle"
      />
    </div>
  );
}
