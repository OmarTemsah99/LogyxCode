'use client';

import * as React from 'react';
import {
  applyAppearanceToDocument,
  readCachedAppearance,
} from '@/lib/appearance';
import { useSession } from '@/lib/auth-client';
import { useSettingsStore } from '@/store/useSettingsStore';

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const hydrate = useSettingsStore((s) => s.hydrate);
  const isHydrated = useSettingsStore((s) => s.isHydrated);
  const accentColor = useSettingsStore((s) => s.settings.accentColor);
  const uiFont = useSettingsStore((s) => s.settings.uiFont);
  const monoFont = useSettingsStore((s) => s.settings.monoFont);

  const lastHydratedRaw = React.useRef<string | null>(null);

  React.useEffect(() => {
    const cached = readCachedAppearance();
    if (cached) {
      applyAppearanceToDocument(cached, false);
    }
  }, []);

  React.useEffect(() => {
    const user = session?.user as unknown as { settings?: string };
    const raw = user?.settings;

    if (raw && raw !== lastHydratedRaw.current) {
      lastHydratedRaw.current = raw;
      hydrate(raw);
    }
  }, [session, hydrate]);

  React.useEffect(() => {
    if (!isHydrated) {
      return;
    }
    applyAppearanceToDocument({ accentColor, uiFont, monoFont }, true);
  }, [isHydrated, accentColor, uiFont, monoFont]);

  return <>{children}</>;
}
