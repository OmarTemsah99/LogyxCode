'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { DesktopUpdateNotifier } from '@/components/desktop/DesktopUpdateNotifier';
import { PluginViewDialog } from '@/components/plugins/PluginViewDialog';
import { WorkspacePluginsProvider } from '@/components/plugins/WorkspacePluginsProvider';
import { AppSidebar } from '@/components/sideBar/app-sidebar';
import { SiteHeader } from '@/components/sideBar/site-header';
import { SidebarProvider } from '@/components/ui/sidebar';

function readSidebarOpenCookie(): boolean | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('sidebar_state='));
  if (!match) {
    return null;
  }
  return match.slice('sidebar_state='.length) === 'true';
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const cookieValue = readSidebarOpenCookie();
    if (cookieValue !== null) {
      setOpen(cookieValue);
    }
  }, []);

  useEffect(() => {
    const preventFileNavigation = (e: DragEvent) => {
      if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    return () => {
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
    };
  }, []);

  return (
    <div className="h-svh overflow-hidden flex flex-col [--header-height:calc(--spacing(14))]">
      <WorkspacePluginsProvider>
        <SidebarProvider
          open={open}
          onOpenChange={setOpen}
          className="flex flex-col"
        >
          <SiteHeader />
          <div className="flex flex-1">
            <AppSidebar />
            <main className="flex-1 flex flex-col min-w-0 h-[calc(100svh-var(--header-height))] ">
              {children}
            </main>
          </div>
        </SidebarProvider>
        <Suspense fallback={null}>
          <PluginViewDialog />
        </Suspense>
        <DesktopUpdateNotifier />
      </WorkspacePluginsProvider>
    </div>
  );
}
