'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import {
  APP_VERSION,
  APP_VERSION_TAG,
  LAST_SEEN_VERSION_STORAGE_KEY,
} from '@/lib/app-version';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { DOCS_PATHS, openDocumentationLink } from '@/lib/external-docs';

export function WhatsNewNotice(): null {
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    let lastSeen: string | null = null;
    try {
      lastSeen = window.localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY);
      window.localStorage.setItem(LAST_SEEN_VERSION_STORAGE_KEY, APP_VERSION);
    } catch {
      return;
    }
    if (!lastSeen || lastSeen === APP_VERSION) {
      return;
    }
    toast.info(`Updated to LogyxCode ${APP_VERSION_TAG}`, {
      id: `whats-new-${APP_VERSION}`,
      description: 'New features, performance improvements, and fixes are live.',
      action: {
        label: "What's New",
        onClick: () => {
          void openDocumentationLink(
            DOCS_PATHS.changelog,
            isTauriRuntime(),
          ).catch(() => undefined);
        },
      },
    });
  }, []);

  return null;
}
