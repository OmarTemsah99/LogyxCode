'use client';

import { useSession } from '@/lib/auth-client';
import { isTauriRuntime } from '@/lib/desktop-runtime';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import LogyxLoader from '@/components/Loaders/LogyxLoader';

export function WorkspaceGuard({ children }: { children: ReactNode }) {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [showLoader, setShowLoader] = useState(true);
  const [isDesktop, setIsDesktop] = useState(false);

  // Set mounted on client and check localStorage optimistically to avoid hydration mismatch
  useEffect(() => {
    const desktop = isTauriRuntime();
    setIsDesktop(desktop);
    setMounted(true);
    if (desktop) {
      setShowLoader(false);
      return;
    }
    const hasSession = localStorage.getItem('logyxcode_has_session') === 'true';
    setShowLoader(!hasSession);
  }, []);

  useEffect(() => {
    if (isDesktop) {
      return;
    }
    if (!isPending) {
      if (session) {
        localStorage.setItem('logyxcode_has_session', 'true');
        if (!session.user.emailVerified) {
          router.push('/verify-email');
        }
      } else {
        localStorage.removeItem('logyxcode_has_session');
        router.push('/login');
      }
    }
  }, [isDesktop, session, isPending, router]);

  // Prevent hydration mismatch: SSR outputs null, first client render outputs null.
  // Immediately after mounting, we read localStorage and decide whether to show children or loader.
  if (!mounted) {
    return null;
  }

  if (isDesktop) {
    if (isPending) {
      return <LogyxLoader isLoading onDone={() => setShowLoader(false)} />;
    }
    if (!session) {
      return (
        <div className="flex h-svh items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Failed to initialize local workspace. Please restart LogyxCode.
        </div>
      );
    }
    return <>{children}</>;
  }

  if (showLoader) {
    return (
      <LogyxLoader isLoading={isPending} onDone={() => setShowLoader(false)} />
    );
  }

  // If we optimistically skipped the loader but the session is still validating,
  // we render the children immediately. If session resolves to null, useEffect will redirect.
  // If we have resolved session as null or unverified (and isPending is false), we return null to avoid flash of content.
  if ((!session || !session.user.emailVerified) && !isPending) {
    return null;
  }

  return <>{children}</>;
}
