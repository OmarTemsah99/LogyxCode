import { AppSidebar } from '@/components/sideBar/app-sidebar';
import { SiteHeader } from '@/components/sideBar/site-header';
import { SidebarProvider } from '@/components/ui/sidebar';
import { WorkspaceGuard } from '@/components/auth/workspace-guard';
import { cookies } from 'next/headers';
import React from 'react';

export default async function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sidebarCookie = cookieStore.get('sidebar_state')?.value;
  const defaultOpen = sidebarCookie ? sidebarCookie === 'true' : true;

  return (
    <WorkspaceGuard>
      <div className="h-svh overflow-hidden flex flex-col [--header-height:calc(--spacing(14))]">
        <SidebarProvider defaultOpen={defaultOpen} className="flex flex-col">
          <SiteHeader />
          <div className="flex flex-1">
            <AppSidebar />
            <main className="flex-1 flex flex-col min-w-0 h-[calc(100svh-var(--header-height))] ">
              {children}
            </main>
          </div>
        </SidebarProvider>
      </div>
    </WorkspaceGuard>
  );
}
