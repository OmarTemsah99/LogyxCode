'use client';

import * as React from 'react';
import { useSession } from '@/lib/auth-client';
import { useSettingsStore } from '@/store/useSettingsStore';

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const hydrate = useSettingsStore((s) => s.hydrate);

  const lastHydratedRaw = React.useRef<string | null>(null);

  React.useEffect(() => {
    const user = session?.user as unknown as { settings?: string };
    const raw = user?.settings;

    if (raw && raw !== lastHydratedRaw.current) {
      lastHydratedRaw.current = raw;
      hydrate(raw);
    }
  }, [session, hydrate]);

  return <>{children}</>;
}
