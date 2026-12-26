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
  readonly isLoading: boolean;
  readonly serverUrl: string | null;
  readonly cloudWorkspaceId: string | null;
  readonly cloudUserId: string | null;
}

interface CachedDesktopMode {
  readonly isRemoteLinked: boolean;
  readonly serverUrl: string | null;
  readonly cloudWorkspaceId: string | null;
  readonly cloudUserId: string | null;
}

let cachedDesktopMode: CachedDesktopMode | null = null;

export function resetWorkspaceModeCacheForTests(): void {
  cachedDesktopMode = null;
}

export function useWorkspaceMode(): WorkspaceModeState {
  const [mounted, setMounted] = useState(false);
  const [isRemoteLinked, setIsRemoteLinked] = useState(
    () => cachedDesktopMode?.isRemoteLinked ?? false,
  );
  const [serverUrl, setServerUrl] = useState<string | null>(
    () => cachedDesktopMode?.serverUrl ?? null,
  );
  const [cloudWorkspaceId, setCloudWorkspaceId] = useState<string | null>(
    () => cachedDesktopMode?.cloudWorkspaceId ?? null,
  );
  const [cloudUserId, setCloudUserId] = useState<string | null>(
    () => cachedDesktopMode?.cloudUserId ?? null,
  );
  const [isLoading, setIsLoading] = useState(() => cachedDesktopMode === null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDesktop = mounted && isTauriRuntime();

  useEffect(() => {
    if (!isDesktop) {
      return;
    }

    let active = true;

    const refresh = (invalidate = false): void => {
      if (invalidate) {
        cachedDesktopMode = null;
      }
      if (cachedDesktopMode === null) {
        setIsLoading(true);
      }
      acquireSharedDesktopRuntime()
        .then(async (rt) => {
          const config = await rt.getSyncConfig();
          const hasCloudWorkspace = Boolean(config.cloudWorkspaceId);
          let resolvedUserId = config.accountUserId ?? null;
          if (hasCloudWorkspace && !resolvedUserId) {
            resolvedUserId = await rt.ensureRemoteAccountIdentity();
          }
          const next: CachedDesktopMode = {
            isRemoteLinked: hasCloudWorkspace,
            cloudWorkspaceId: config.cloudWorkspaceId ?? null,
            cloudUserId: resolvedUserId,
            serverUrl: config.serverUrl || null,
          };
          cachedDesktopMode = next;
          if (!active) return;
          setIsRemoteLinked(next.isRemoteLinked);
          setCloudWorkspaceId(next.cloudWorkspaceId);
          setCloudUserId(next.cloudUserId);
          setServerUrl(next.serverUrl);
          setIsLoading(false);
        })
        .catch(() => {
          const fallback: CachedDesktopMode = {
            isRemoteLinked: false,
            cloudWorkspaceId: null,
            cloudUserId: null,
            serverUrl: null,
          };
          cachedDesktopMode = fallback;
          if (!active) return;
          setIsRemoteLinked(false);
          setCloudWorkspaceId(null);
          setCloudUserId(null);
          setServerUrl(null);
          setIsLoading(false);
        });
    };

    refresh(false);
    const handleConfigChange = (): void => refresh(true);
    window.addEventListener(SYNC_CONFIG_CHANGED_EVENT, handleConfigChange);
    return () => {
      active = false;
      window.removeEventListener(SYNC_CONFIG_CHANGED_EVENT, handleConfigChange);
    };
  }, [isDesktop]);

  if (!isDesktop) {
    return {
      isDesktop: false,
      isRemoteLinked: true,
      isCollaborative: true,
      isLoading: false,
      serverUrl: null,
      cloudWorkspaceId: null,
      cloudUserId: null,
    };
  }

  return {
    isDesktop: true,
    isRemoteLinked,
    isCollaborative: isRemoteLinked,
    isLoading,
    serverUrl,
    cloudWorkspaceId,
    cloudUserId,
  };
}
