'use client';

import { useEffect, useState } from 'react';
import { HardDrive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  getSyncDotClass,
  getSyncPillLabel,
} from '@/components/settings/tabs/shared';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
  type DesktopSyncState,
} from '@/lib/desktop-runtime';
import { useUIStore } from '@/store/useUIStore';

export interface DesktopSyncDialogProps {
  readonly openTarget?: 'sync' | 'storage' | 'auto';
}

export function DesktopSyncDialog({
  openTarget = 'sync',
}: DesktopSyncDialogProps): React.ReactElement | null {
  const [mounted, setMounted] = useState(false);
  const [syncState, setSyncState] = useState<DesktopSyncState | null>(null);
  const [isLinked, setIsLinked] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDesktop = mounted && isTauriRuntime();

  useEffect(() => {
    if (!isDesktop) return;

    let active = true;
    let unsubscribeSync: (() => void) | null = null;

    acquireSharedDesktopRuntime()
      .then(async (rt) => {
        if (!active) return;
        unsubscribeSync = rt.syncController.subscribe((next) => {
          if (active) setSyncState(next);
        });
        const config = await rt.getSyncConfig();
        if (active) {
          setIsLinked(Boolean(config.cloudWorkspaceId));
        }
      })
      .catch((error: unknown) => {
        console.error('Failed to initialize desktop sync status pill', error);
      });

    return () => {
      active = false;
      unsubscribeSync?.();
    };
  }, [isDesktop]);

  if (!isDesktop) {
    return null;
  }

  const label = getSyncPillLabel(syncState, isLinked);

  const handleClick = (): void => {
    if (openTarget === 'storage') {
      useUIStore.getState().openSettings('storage');
      return;
    }
    if (openTarget === 'auto') {
      const needsSyncView =
        isLinked ||
        syncState?.status === 'error' ||
        syncState?.status === 'syncing';
      useUIStore.getState().openSettings(needsSyncView ? 'sync' : 'storage');
      return;
    }
    useUIStore.getState().openSettings('sync');
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-testid="desktop-sync-trigger"
      className="h-8 gap-1.5 px-2.5 text-xs font-medium"
      aria-label={`Desktop status: ${label}. Open settings.`}
      onClick={handleClick}
    >
      <span
        className={`h-2 w-2 rounded-full shrink-0 ${getSyncDotClass(syncState, isLinked)}`}
      />
      <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="hidden md:inline">{label}</span>
    </Button>
  );
}
