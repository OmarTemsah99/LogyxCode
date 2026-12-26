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
  readonly cloudWorkspaceId: string | null;
  readonly cloudUserId: string | null;
}

export function useWorkspaceMode(): WorkspaceModeState {
  const [mounted, setMounted] = useState(false);
  const [isRemoteLinked, setIsRemoteLinked] = useState(false);
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [cloudWorkspaceId, setCloudWorkspaceId] = useState<string | null>(null);
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);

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
        .then(async (rt) => {
          const config = await rt.getSyncConfig();
          const hasCloudWorkspace = Boolean(config.cloudWorkspaceId);
          let resolvedUserId = config.accountUserId ?? null;
          if (hasCloudWorkspace && !resolvedUserId) {
            resolvedUserId = await rt.ensureRemoteAccountIdentity();
          }
          if (!active) return;
          setIsRemoteLinked(hasCloudWorkspace);
          setCloudWorkspaceId(config.cloudWorkspaceId ?? null);
          setCloudUserId(resolvedUserId);
          setServerUrl(config.serverUrl || null);
        })
        .catch(() => {
          if (!active) return;
          setIsRemoteLinked(false);
          setCloudWorkspaceId(null);
          setCloudUserId(null);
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
      cloudWorkspaceId: null,
      cloudUserId: null,
    };
  }

  return {
    isDesktop: true,
    isRemoteLinked,
    isCollaborative: isRemoteLinked,
    serverUrl,
    cloudWorkspaceId,
    cloudUserId,
  };
}
