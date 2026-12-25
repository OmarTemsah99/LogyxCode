'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isTauriRuntime } from '@/lib/desktop-runtime';

export function DesktopDocsGuard(): null {
  const router = useRouter();

  useEffect(() => {
    if (isTauriRuntime()) {
      router.replace('/workspace');
    }
  }, [router]);

  return null;
}
