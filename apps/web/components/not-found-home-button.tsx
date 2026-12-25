'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isTauriRuntime } from '@/lib/desktop-runtime';

export function NotFoundHomeButton(): React.ReactElement | null {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (mounted && isTauriRuntime()) {
    return null;
  }

  return (
    <Button
      asChild
      variant="ghost"
      size="lg"
      className="w-full h-11 flex items-center justify-center gap-2 border border-border/50"
    >
      <Link href="/">
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </Link>
    </Button>
  );
}
