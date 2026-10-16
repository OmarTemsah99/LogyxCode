import React from 'react';

export default function CanvasPlaygroundLayout({
  children,
}: {
  readonly children: React.ReactNode;
}): React.ReactElement {
  return (
    <main className="fixed inset-0 h-svh w-screen overflow-hidden bg-background text-foreground">
      {children}
    </main>
  );
}
