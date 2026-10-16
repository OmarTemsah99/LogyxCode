import type {
  Camera,
  CanvasElement,
  SceneStore,
  SceneStoreState,
} from '@logyx/canvas-core';
import { useCallback, useSyncExternalStore } from 'react';

export function useSceneState(store: SceneStore): SceneStoreState {
  const subscribe = useCallback(
    (onStoreChange: () => void) => store.subscribe(onStoreChange),
    [store],
  );
  const getSnapshot = useCallback(() => store.getState(), [store]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useVisibleElements(store: SceneStore): readonly CanvasElement[] {
  return useSceneState(store).visibleElements;
}

export function useSelectedIds(store: SceneStore): ReadonlySet<string> {
  return useSceneState(store).selectedIds;
}

export function useCamera(store: SceneStore): Camera {
  return useSceneState(store).camera;
}

export interface HistoryControls {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undo: () => boolean;
  readonly redo: () => boolean;
}

export function useHistoryControls(store: SceneStore): HistoryControls {
  const state = useSceneState(store);
  const undo = useCallback(() => store.stepHistory('undo'), [store]);
  const redo = useCallback(() => store.stepHistory('redo'), [store]);

  return {
    canUndo: state.canUndo,
    canRedo: state.canRedo,
    undo,
    redo,
  };
}
