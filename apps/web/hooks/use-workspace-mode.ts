'use client';

import { useEffect, useState } from 'react';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
} from '@/lib/desktop-runtime';

export const SYNC_CONFIG_CHANGED_EVENT = 'logyx:sync-config-changed';

export function notifySyncConfigChanged(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.dispatchEvent(new Event(SYNC_CONFIG_CHANGED_EVENT));
}

export interface WorkspaceModeState {
  readonly isDesktop: boolean;
  readonly isRemoteLinked: boolean;
  readonly isCollaborative: boolean;
  readonly serverUrl: string | null;
}

export function useWorkspaceMode(): WorkspaceModeState {
  const [mounted, setMounted] = useState(false);
  const [isRemoteLinked, setIsRemoteLinked] = useState(false);
  const [serverUrl, setServerUrl] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDesktop = mounted && isTauriRuntime();

  useEffect(() => {
    if (!isDesktop) {
      return;
    }

    let active = true;

    const refresh = (): void => {
      acquireSharedDesktopRuntime()
        .then((rt) => rt.getSyncConfig())
        .then((config) => {
          if (!active) return;
          setIsRemoteLinked(Boolean(config.cloudWorkspaceId));
          setServerUrl(config.serverUrl || null);
        })
        .catch(() => {
          if (!active) return;
          setIsRemoteLinked(false);
          setServerUrl(null);
        });
    };

    refresh();
    window.addEventListener(SYNC_CONFIG_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(SYNC_CONFIG_CHANGED_EVENT, refresh);
    };
  }, [isDesktop]);

  if (!isDesktop) {
    return {
      isDesktop: false,
      isRemoteLinked: true,
      isCollaborative: true,
      serverUrl: null,
    };
  }

  return {
    isDesktop: true,
    isRemoteLinked,
    isCollaborative: isRemoteLinked,
    serverUrl,
  };
}
