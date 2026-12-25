'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import NeuralLogoHero from '@/components/home/NeuralLogoHero';
import { useSession } from '@/lib/auth-client';
import { isTauriRuntime } from '@/lib/desktop-runtime';

const HomePageClient = () => {
  const { data: session } = useSession();
  const router = useRouter();
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (isTauriRuntime()) {
      setIsDesktop(true);
      router.replace('/workspace');
    }
  }, [router]);

  if (isDesktop) {
    return null;
  }

  return (
    <main className="h-dvh w-full overflow-clip pt-14">
      <NeuralLogoHero isAuthenticated={Boolean(session)} />
    </main>
  );
};

export default HomePageClient;
