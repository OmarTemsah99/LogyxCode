import type { ReactNode } from 'react';
import { DocsShell } from '@/components/docs/DocsShell';
import { DesktopDocsGuard } from './DesktopDocsGuard';

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <DesktopDocsGuard />
      <DocsShell>{children}</DocsShell>
    </>
  );
}
