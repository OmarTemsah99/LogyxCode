'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import {
  checkDesktopAppUpdate,
  installDesktopAppUpdate,
  isTauriRuntime,
} from '@/lib/desktop-runtime';

const UPDATE_CHECK_DELAY_MS = 5000;

export function DesktopUpdateNotifier(): null {
  const checkedRef = useRef(false);

  useEffect(() => {
    if (checkedRef.current || !isTauriRuntime()) {
      return;
    }
    checkedRef.current = true;

    const timer = setTimeout(() => {
      void checkDesktopAppUpdate()
        .then((info) => {
          if (!info?.updateAvailable || !info.version) {
            return;
          }
          toast.info(`LogyxCode v${info.version} is available`, {
            description: 'Update in place without losing local workspace data.',
            duration: 12_000,
            action: {
              label: 'Update & Restart',
              onClick: () => {
                const progressToast = toast.loading(
                  `Downloading LogyxCode v${info.version}…`,
                );
                void installDesktopAppUpdate()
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
          });
        })
        .catch(() => {
          // Silently skip startup update checks when offline or no release exists
        });
    }, UPDATE_CHECK_DELAY_MS);

    return () => clearTimeout(timer);
  }, []);

  return null;
}
