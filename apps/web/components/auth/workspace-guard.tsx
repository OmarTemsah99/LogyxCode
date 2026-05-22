'use client';

import { useSession } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import LogyxLoader from '@/components/Loaders/LogyxLoader';

export function WorkspaceGuard({ children }: { children: ReactNode }) {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [showLoader, setShowLoader] = useState(true);

  useEffect(() => {
    if (!isPending && !session) {
      router.push('/login');
    }
  }, [session, isPending, router]);

  if (showLoader) {
    return (
      <LogyxLoader
        isLoading={isPending}
        onDone={() => setShowLoader(false)}
      />
    );
  }

  if (!session) {
    return null;
  }

  return <>{children}</>;
}
