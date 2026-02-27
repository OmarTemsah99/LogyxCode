import { ActiveDocumentProvider } from '@/components/active-document-context';
import { AppSidebar } from '@/components/sideBar/app-sidebar';
import { SiteHeader } from '@/components/sideBar/site-header';
import { SidebarProvider } from '@/components/ui/sidebar';

export default function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="h-svh overflow-hidden flex flex-col [--header-height:calc(--spacing(14))]">
      <ActiveDocumentProvider>
        <SidebarProvider className="flex flex-col">
          <SiteHeader />
          <div className="flex flex-1">
            <AppSidebar />
            <main className="flex-1 flex flex-col min-w-0 h-[calc(100svh-var(--header-height))] ">
              {children}
            </main>
          </div>
        </SidebarProvider>
      </ActiveDocumentProvider>
    </div>
  );
}
