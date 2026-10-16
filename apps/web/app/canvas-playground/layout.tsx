import { Caveat } from 'next/font/google';
import React from 'react';

const caveat = Caveat({
  subsets: ['latin'],
  variable: '--font-hand-drawn',
  display: 'swap',
});

export default function CanvasPlaygroundLayout({
  children,
}: {
  readonly children: React.ReactNode;
}): React.ReactElement {
  return (
    <main
      className={`${caveat.variable} fixed inset-0 h-svh w-screen overflow-hidden bg-background text-foreground`}
    >
      {children}
    </main>
  );
}
