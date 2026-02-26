import DocumentsEditor from '@/components/mdEditor/documentsEditor';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import React from 'react';
import BacklinksPanel from '@/components/backlinks-panel';

interface PageProps {
  searchParams: Promise<{
    projectId?: string;
    folderId?: string;
    documentId?: string;
    splitDocumentId?: string;
  }>;
}

const Page = async ({ searchParams }: PageProps) => {
  const params = await searchParams;

  return (
    <div className="w-full h-full flex min-h-0 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {params.documentId && params.splitDocumentId ? (
          <ResizablePanelGroup
            orientation="horizontal"
            className="flex w-full h-full"
          >
            <ResizablePanel defaultSize={50} minSize={20}>
              <DocumentsEditor
                projectId={params.projectId}
                folderId={params.folderId}
                documentId={params.documentId}
                isSplitView={true}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={50} minSize={20}>
              <DocumentsEditor
                projectId={params.projectId}
                folderId={params.folderId}
                documentId={params.splitDocumentId}
                isSplitView={true}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          <DocumentsEditor
            projectId={params.projectId}
            folderId={params.folderId}
            documentId={params.documentId}
            isSplitView={false}
          />
        )}
      </div>
      <BacklinksPanel />
    </div>
  );
};

export default Page;
