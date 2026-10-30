'use client';

import React from 'react';
import NeuralLogoHero from '@/components/home/NeuralLogoHero';
import { useSession } from '@/lib/auth-client';

const HomePageClient = () => {
  const { data: session } = useSession();

  return (
    <main className="h-dvh w-full overflow-clip pt-14">
      <NeuralLogoHero isAuthenticated={Boolean(session)} />
    </main>
  );
};

export default HomePageClient;
