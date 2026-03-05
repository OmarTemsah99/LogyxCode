'use client';

import { useCallback } from 'react';

interface ProjectState {
  documentId?: string;
  splitDocumentId?: string;
  attachmentId?: string;
  splitAttachmentId?: string;
}

const STORAGE_KEY_PREFIX = 'logyxcode_project_state_';

function getStorageKey(projectId: string): string {
  return `${STORAGE_KEY_PREFIX}${projectId}`;
}

/**
 * Saves and restores the last-viewed state (documentId, splitDocumentId,
 * attachmentId) per project using localStorage.
 *
 * `save` always saves to `currentProjectId`.
 * `restore` accepts an explicit `targetProjectId` so the caller can
 * look up state for a project OTHER than the current one (e.g. the
 * project the user is switching TO).
 */
export function useProjectState(currentProjectId: string | null) {
  const save = useCallback(
    (state: ProjectState) => {
      if (!currentProjectId) return;
      try {
        localStorage.setItem(
          getStorageKey(currentProjectId),
          JSON.stringify(state),
        );
      } catch {
        // Ignore localStorage failures (e.g. quota exceeded)
      }
    },
    [currentProjectId],
  );

  const restore = useCallback(
    (targetProjectId: string): ProjectState | null => {
      try {
        const raw = localStorage.getItem(getStorageKey(targetProjectId));
        if (!raw) return null;
        return JSON.parse(raw) as ProjectState;
      } catch {
        return null;
      }
    },
    [],
  );

  return { save, restore };
}
