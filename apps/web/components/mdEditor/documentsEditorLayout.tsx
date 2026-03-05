'use client';

import BacklinksPanel from '@/components/GraphView/backlinks-panel';
import DocumentGraphView from '@/components/GraphView/document-graph';
import DocumentsEditor from '@/components/mdEditor/documentsEditor';
import { FilePreview } from '@/components/file-preview';
import { Button } from '@/components/ui/button';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import { Network, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

interface DocumentsEditorLayoutProps {
  projectId?: string;
  folderId?: string;
  documentId?: string;
  splitDocumentId?: string;
  attachmentId?: string;
}

const DocumentsEditorLayout = ({
  projectId,
  folderId,
  documentId,
  splitDocumentId,
  attachmentId,
}: DocumentsEditorLayoutProps) => {
  return (
    <Suspense fallback={null}>
      <DocumentsEditorLayoutInner
        projectId={projectId}
        folderId={folderId}
        documentId={documentId}
        splitDocumentId={splitDocumentId}
        attachmentId={attachmentId}
      />
    </Suspense>
  );
};

const DocumentsEditorLayoutInner = ({
  projectId,
  folderId,
  documentId,
  splitDocumentId,
  attachmentId,
}: DocumentsEditorLayoutProps) => {
  const router = useRouter();
  const currentParams = useSearchParams();
  const view = currentParams.get('view');

  const handleCloseLeft = () => {
    const params = new URLSearchParams(currentParams.toString());
    const splitId = params.get('splitDocumentId');
    if (splitId) {
      params.set('documentId', splitId);
      params.delete('splitDocumentId');
    } else {
      params.delete('documentId');
    }
    router.push(`?${params.toString()}`);
  };

  const handleCloseRight = () => {
    const params = new URLSearchParams(currentParams.toString());
    params.delete('splitDocumentId');
    router.push(`?${params.toString()}`);
  };

  const handleCloseGraph = () => {
    const params = new URLSearchParams(currentParams.toString());
    params.delete('view');
    router.push(`?${params.toString()}`);
  };

  const handleCloseAttachment = () => {
    const params = new URLSearchParams(currentParams.toString());
    params.delete('attachmentId');
    router.push(`?${params.toString()}`);
  };

  if (view === 'graph') {
    return (
      <div className="w-full h-full relative flex flex-col bg-background overflow-hidden">
        {/* Immersive Background Decor - Theme-aware pulse effects */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/10 blur-[120px] rounded-full animate-pulse dark:bg-indigo-500/5" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full animate-pulse delay-700 dark:bg-blue-500/5" />
        </div>

        {/* Floating Controls */}
        <div className="absolute top-6 left-6 flex items-center gap-3 z-10">
          <div className="glass-card px-4 py-2 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl">
            <h2 className="text-sm font-semibold text-foreground tracking-tight flex items-center gap-2">
              <Network size={16} className="text-primary" />
              Project Knowledge Graph
            </h2>
          </div>
        </div>

        <div className="absolute top-6 right-6 z-10">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 rounded-full border border-border bg-background/80 backdrop-blur-md hover:bg-accent text-muted-foreground hover:text-foreground shadow-xl transition-all"
            onClick={handleCloseGraph}
          >
            <X size={18} />
          </Button>
        </div>

        <div className="flex-1 min-h-0 relative cursor-crosshair">
          <DocumentGraphView
            projectId={projectId}
            onSelectDocument={(id) => {
              const params = new URLSearchParams(currentParams.toString());
              params.delete('view');
              params.set('documentId', id);
              router.push(`?${params.toString()}`);
            }}
          />
        </div>

        {/* Interactive Hint */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl">
            Drag to pan • Scroll to zoom • Click node to open
          </div>
        </div>
      </div>
    );
  }

  const hasAttachment = !!(attachmentId && projectId);
  const hasDocument = !!documentId;
  const hasSplit = !!(documentId && splitDocumentId);

  // Attachment + Document = split view (attachment left, document right)
  if (hasAttachment && hasDocument) {
    return (
      <div className="w-full h-full flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 h-full">
          <ResizablePanelGroup
            orientation="horizontal"
            className="flex w-full h-full"
          >
            <ResizablePanel defaultSize={50} minSize={20}>
              <FilePreview
                attachmentId={attachmentId}
                projectId={projectId}
                onClose={handleCloseAttachment}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={50} minSize={20}>
              <DocumentsEditor
                projectId={projectId}
                folderId={folderId}
                documentId={documentId}
                isSplitView={true}
                onClose={handleCloseLeft}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>
    );
  }

  // Attachment only (no document open)
  if (hasAttachment) {
    return (
      <div className="w-full h-full flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 h-full">
          <FilePreview
            attachmentId={attachmentId}
            projectId={projectId}
            onClose={handleCloseAttachment}
          />
        </div>
      </div>
    );
  }

  // Two documents split view
  if (hasSplit) {
    return (
      <div className="w-full h-full flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 h-full">
          <ResizablePanelGroup
            orientation="horizontal"
            className="flex w-full h-full"
          >
            <ResizablePanel defaultSize={50} minSize={20}>
              <DocumentsEditor
                projectId={projectId}
                folderId={folderId}
                documentId={documentId}
                isSplitView={true}
                onClose={handleCloseLeft}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={50} minSize={20}>
              <DocumentsEditor
                projectId={projectId}
                folderId={folderId}
                documentId={splitDocumentId}
                isSplitView={true}
                onClose={handleCloseRight}
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>
    );
  }

  // Default: single document
  return (
    <div className="w-full h-full flex min-h-0 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <DocumentsEditor
          projectId={projectId}
          folderId={folderId}
          documentId={documentId}
          isSplitView={false}
        />
      </div>

      {view === 'backlinks' && documentId && <BacklinksPanel />}
    </div>
  );
};

export default DocumentsEditorLayout;
