'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

export const DynamicTicketRichEditor = dynamic(
  () => import('./TicketRichEditor'),
  {
    ssr: false,
    loading: () => (
      <Skeleton
        aria-label="Loading rich text editor"
        className="h-[148px] w-full rounded-md"
      />
    ),
  },
);
