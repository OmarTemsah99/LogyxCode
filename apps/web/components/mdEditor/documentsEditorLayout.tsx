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
import { Network, X, Brain } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ThoughtsBoard } from '../ThoughtsBoard/ThoughtsBoard';

interface DocumentsEditorLayoutProps {
  projectId?: string;
  folderId?: string;
  documentId?: string;
  splitDocumentId?: string;
  attachmentId?: string;
  splitAttachmentId?: string;
}

const DocumentsEditorLayout = ({
  projectId,
  folderId,
  documentId,
  splitDocumentId,
  attachmentId,
  splitAttachmentId,
}: DocumentsEditorLayoutProps) => {
  return (
    <Suspense fallback={null}>
      <DocumentsEditorLayoutOuter
        projectId={projectId}
        folderId={folderId}
        documentId={documentId}
        splitDocumentId={splitDocumentId}
        attachmentId={attachmentId}
        splitAttachmentId={splitAttachmentId}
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
  splitAttachmentId,
}: DocumentsEditorLayoutProps) => {
  const router = useRouter();
  const currentParams = useSearchParams();
  const view = currentParams.get('view');

  // ── Unified close handlers ────────────────────────────────────────────────

  const handleCloseLeft = () => {
    const params = new URLSearchParams(currentParams.toString());
    const splitDocId = params.get('splitDocumentId');
    const splitAttId = params.get('splitAttachmentId');

    // Clear the left slot
    params.delete('documentId');
    params.delete('attachmentId');

    // Promote right → left (if exists)
    if (splitDocId) {
      params.set('documentId', splitDocId);
      params.delete('splitDocumentId');
    } else if (splitAttId) {
      params.set('attachmentId', splitAttId);
      params.delete('splitAttachmentId');
    }

    router.push(`?${params.toString()}`);
  };

  const handleCloseRight = () => {
    const params = new URLSearchParams(currentParams.toString());
    params.delete('splitDocumentId');
    params.delete('splitAttachmentId');
    router.push(`?${params.toString()}`);
  };

  const handleCloseView = () => {
    const params = new URLSearchParams(currentParams.toString());
    params.delete('view');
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
            onClick={handleCloseView}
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
        {/* Interactive Hint - Restoration */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl">
            Drag to pan • Scroll to zoom • Click node to open
          </div>
        </div>
      </div>
    );
  }

  if (view === 'thoughts') {
    return (
      <div className="w-full h-full relative flex flex-col bg-background overflow-hidden animate-in fade-in duration-500">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-pink-500/10 blur-[120px] rounded-full animate-pulse dark:bg-pink-500/5" />
          <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-500/10 blur-[120px] rounded-full animate-pulse delay-700 dark:bg-purple-500/5" />
        </div>

        <div className="absolute top-6 left-6 flex items-center gap-3 z-10">
          <div className="glass-card px-4 py-2 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl flex items-center gap-2">
            <Brain size={16} className="text-pink-500" />
            <h2 className="text-sm font-semibold text-foreground tracking-tight">
              Thoughts Board
            </h2>
          </div>
        </div>

        <div className="absolute top-6 right-6 z-10">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 rounded-full border border-border bg-background/80 backdrop-blur-md hover:bg-accent text-muted-foreground hover:text-foreground shadow-xl transition-all"
            onClick={handleCloseView}
          >
            <X size={18} />
          </Button>
        </div>

        <div className="flex-1 min-h-0 relative">
          {projectId && <ThoughtsBoard projectId={projectId} />}
        </div>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none z-10">
          <div className="glass-card px-4 py-1.5 rounded-full border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl">
            Drag Fokeras • Group in Bubbles • Connect with Strings
          </div>
        </div>
      </div>
    );
  }

  // ── Determine left / right panel content ─────────────────────────────────

  // Left slot: documentId XOR attachmentId (doc takes priority if both present)
  const leftType: 'doc' | 'attachment' | null = documentId
    ? 'doc'
    : attachmentId && projectId
      ? 'attachment'
      : null;

  // Right slot: splitDocumentId XOR splitAttachmentId
  const rightType: 'doc' | 'attachment' | null = splitDocumentId
    ? 'doc'
    : splitAttachmentId && projectId
      ? 'attachment'
      : null;

  const hasSplit = leftType !== null && rightType !== null;

  // Helper to render a panel's content
  const renderPanel = (
    type: 'doc' | 'attachment',
    panelDocId: string | undefined,
    panelAttId: string | undefined,
    onClose: () => void,
    isSplit: boolean,
  ) => {
    if (type === 'attachment' && panelAttId && projectId) {
      return (
        <FilePreview
          attachmentId={panelAttId}
          projectId={projectId}
          onClose={onClose}
        />
      );
    }
    return (
      <DocumentsEditor
        projectId={projectId}
        folderId={folderId}
        documentId={panelDocId}
        isSplitView={isSplit}
        onClose={onClose}
      />
    );
  };

  // ── Split view (any left + right combo) ──────────────────────────────────

  if (hasSplit) {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <ResizablePanelGroup
          orientation="horizontal"
          className="flex w-full h-full"
        >
          <ResizablePanel defaultSize={50} minSize={20}>
            {renderPanel(
              leftType,
              documentId,
              attachmentId,
              handleCloseLeft,
              true,
            )}
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={50} minSize={20}>
            {renderPanel(
              rightType,
              splitDocumentId,
              splitAttachmentId,
              handleCloseRight,
              true,
            )}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    );
  }

  // ── Single attachment ────────────────────────────────────────────────────

  if (leftType === 'attachment' && attachmentId && projectId) {
    return (
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <FilePreview
          attachmentId={attachmentId}
          projectId={projectId}
          onClose={handleCloseLeft}
        />
      </div>
    );
  }

  // ── Default: single document ─────────────────────────────────────────────

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full">
      <DocumentsEditor
        projectId={projectId}
        folderId={folderId}
        documentId={documentId}
        isSplitView={false}
      />
    </div>
  );
};

// Wrap inner to handle common elements like BacklinksPanel
const DocumentsEditorLayoutOuter = (props: DocumentsEditorLayoutProps) => {
  const searchParams = useSearchParams();
  const view = searchParams.get('view');
  const isBacklinksOpen = view === 'backlinks' && !!props.documentId;

  return (
    <div className="w-full h-full flex min-h-0 overflow-hidden">
      <DocumentsEditorLayoutInner {...props} />
      <AnimatePresence>
        {isBacklinksOpen && (
          <motion.div
            key="backlinks-panel"
            initial={{ width: 0 }}
            animate={{ width: 256 }}
            exit={{ width: 0 }}
            transition={{
              type: 'spring',
              damping: 25,
              stiffness: 200,
              bounce: 0,
            }}
            className="h-full flex shrink-0 overflow-hidden border-l border-border"
          >
            <div className="w-64 h-full shrink-0">
              <BacklinksPanel />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DocumentsEditorLayout;
