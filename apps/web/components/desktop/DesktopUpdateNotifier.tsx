'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { useDesktopUpdateStore } from '@/store/useDesktopUpdateStore';
import { useUIStore } from '@/store/useUIStore';

const STARTUP_CHECK_DELAY_MS = 5_000;
const PERIODIC_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1_000;
const RESUME_THROTTLE_MS = 30 * 60 * 1_000;

export function DesktopUpdateNotifier(): null {
  const startedRef = useRef(false);
  const status = useDesktopUpdateStore((s) => s.status);
  const updateVersion = useDesktopUpdateStore((s) => s.updateInfo?.version ?? null);
  const notifiedVersion = useDesktopUpdateStore((s) => s.notifiedVersion);
  const markVersionNotified = useDesktopUpdateStore((s) => s.markVersionNotified);
  const installUpdate = useDesktopUpdateStore((s) => s.installUpdate);

  useEffect(() => {
    if (startedRef.current || !isTauriRuntime()) {
      return undefined;
    }
    startedRef.current = true;

    const store = useDesktopUpdateStore.getState();
    void store.loadVersion();

    const startupTimer = setTimeout(() => {
      void useDesktopUpdateStore.getState().checkForUpdates({ silent: true });
    }, STARTUP_CHECK_DELAY_MS);

    const periodicInterval = setInterval(() => {
      void useDesktopUpdateStore.getState().checkForUpdates({ silent: true });
    }, PERIODIC_CHECK_INTERVAL_MS);

    const checkIfStale = () => {
      const { lastCheckedAt } = useDesktopUpdateStore.getState();
      if (!lastCheckedAt || Date.now() - lastCheckedAt >= RESUME_THROTTLE_MS) {
        void useDesktopUpdateStore.getState().checkForUpdates({ silent: true });
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkIfStale();
      }
    };

    window.addEventListener('online', checkIfStale);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(startupTimer);
      clearInterval(periodicInterval);
      window.removeEventListener('online', checkIfStale);
      document.removeEventListener('visibilitychange', handleVisibility);
      startedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (
      status !== 'available' ||
      !updateVersion ||
      notifiedVersion === updateVersion ||
      !isTauriRuntime()
    ) {
      return;
    }

    markVersionNotified(updateVersion);
    toast.info(`LogyxCode v${updateVersion} is available`, {
      description: 'Install now or view release notes in Settings → Updates & About.',
      duration: 15_000,
      action: {
        label: 'Update & Restart',
        onClick: () => {
          const progressToast = toast.loading(
            `Downloading LogyxCode v${updateVersion}…`,
          );
          void installUpdate()
            .then(() => {
              toast.success('Restarting to finish update…', {
                id: progressToast,
              });
            })
            .catch((err) => {
              toast.error(
                err instanceof Error
                  ? `Update failed: ${err.message}`
                  : 'Update failed',
                { id: progressToast },
              );
            });
        },
      },
      cancel: {
        label: 'View',
        onClick: () => {
          useUIStore.getState().openSettings('updates');
        },
      },
    });
  }, [installUpdate, markVersionNotified, notifiedVersion, status, updateVersion]);

  return null;
}
