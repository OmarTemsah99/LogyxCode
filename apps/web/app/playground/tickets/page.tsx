import type { Metadata } from 'next';
import React from 'react';
import { TicketDesignPlayground } from '@/components/playground/TicketDesignPlayground';

export const metadata: Metadata = {
  title: 'Ticket Views Design Lab',
  description:
    'Interactive side-by-side comparison of Ticket Create and Detail/Edit UX directions (Linear Split, Notion/Plane Side Peek, and Hybrid).',
};

export default function TicketPlaygroundPage(): React.ReactElement {
  return <TicketDesignPlayground />;
}
