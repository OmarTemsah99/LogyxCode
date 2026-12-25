import React from 'react';
import { WorkspaceGuard } from '@/components/auth/workspace-guard';
import { WorkspaceShell } from './workspace-shell';

export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceGuard>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceGuard>
  );
}
