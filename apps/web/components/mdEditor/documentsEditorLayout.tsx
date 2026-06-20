'use client';

import BacklinksPanel from '@/components/GraphView/backlinks-panel';
import DocumentsEditor from '@/components/mdEditor/documentsEditor';
import { FilePreview } from '@/components/file-preview';
import { Button } from '@/components/ui/button';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import { Network, X, Brain, Loader2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useIsMobile } from '@/hooks/use-mobile';
import { useWorkspace } from '@/components/workspace-context';
import { useQuery } from '@apollo/client/react';
import {
  GetMyProjectsDocument,
  GetMyDocumentsDocument,
  ProjectAttachmentsDocument,
} from '@/src/gql/graphql';
import { WorkspaceOnboardingWizard } from '@/components/workspace-onboarding-wizard';
import { WorkspaceWelcomeDashboard } from '@/components/workspace-welcome-dashboard';
import { TrashBoard } from '../TrashBoard/TrashBoard';
import dynamic from 'next/dynamic';

const DocumentGraphView = dynamic(
  () => import('@/components/GraphView/document-graph'),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    ),
  },
);

const ThoughtsBoard = dynamic(
  () =>
    import('../ThoughtsBoard/ThoughtsBoard').then((mod) => mod.ThoughtsBoard),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    ),
  },
);

const KanbanBoard = dynamic(
  () => import('../KanbanBoard/KanbanBoard').then((mod) => mod.KanbanBoard),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    ),
  },
);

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
  projectId: propProjectId,
  folderId: propFolderId,
  documentId: propDocumentId,
  splitDocumentId: propSplitDocumentId,
  attachmentId: propAttachmentId,
  splitAttachmentId: propSplitAttachmentId,
}: DocumentsEditorLayoutProps) => {
  const router = useRouter();
  const currentParams = useSearchParams();
  const view = currentParams.get('view');
  const isMobile = useIsMobile();

  // Prioritize URL parameters for reactivity
  const documentId = currentParams.get('documentId') || propDocumentId;
  const splitDocumentId =
    currentParams.get('splitDocumentId') || propSplitDocumentId;
  const attachmentId = currentParams.get('attachmentId') || propAttachmentId;
  const splitAttachmentId =
    currentParams.get('splitAttachmentId') || propSplitAttachmentId;
  const projectId = currentParams.get('projectId') || propProjectId;
  const folderId = currentParams.get('folderId') || propFolderId;

  // Workspace and project details
  const {
    workspaceId,
    loading: workspaceLoading,
    organizations,
  } = useWorkspace();

  const { data: projectsData, loading: projectsLoading } = useQuery(
    GetMyProjectsDocument,
    {
      variables: { workspaceId: workspaceId ?? '' },
      skip: !workspaceId,
    },
  );
  const projects = projectsData?.myProjects ?? [];

  // Project contents for welcome empty-state logic
  const { data: docsData, loading: docsLoading } = useQuery(
    GetMyDocumentsDocument,
    {
      variables: { workspaceId: workspaceId ?? '', projectId: projectId ?? '' },
      skip: !projectId || !workspaceId,
    },
  );

  const { data: attsData, loading: attsLoading } = useQuery(
    ProjectAttachmentsDocument,
    {
      variables: { projectId: projectId ?? '' },
      skip: !projectId,
    },
  );

  const hasDocuments = (docsData?.myDocuments?.length ?? 0) > 0;
  const hasAttachments = (attsData?.projectAttachments?.length ?? 0) > 0;
  const isProjectEmpty = !hasDocuments && !hasAttachments;
  const isLoadingContent =
    (projectId && docsLoading) || (projectId && attsLoading);

  // Local-first onboarding status tracking
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);

  useEffect(() => {
    if (projectId && typeof window !== 'undefined') {
      const completed =
        localStorage.getItem(`logyxcode_onboarding_completed_${projectId}`) ===
        'true';
      setOnboardingCompleted(completed);
    }
  }, [projectId]);

  const handleDismissWelcome = () => {
    if (projectId) {
      localStorage.setItem(
        `logyxcode_onboarding_completed_${projectId}`,
        'true',
      );
      setOnboardingCompleted(true);
    }
  };

  // Render full page loader during state resolution
  if (workspaceLoading || (workspaceId && projectsLoading)) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    );
  }

  // Step 1 & 2: Show Wizard if no workspaces or projects exist
  if (!workspaceId || organizations.length === 0 || projects.length === 0) {
    return <WorkspaceOnboardingWizard />;
  }

  // Step 3: Show Welcome Dashboard if project is new and empty
  if (
    projectId &&
    isProjectEmpty &&
    !isLoadingContent &&
    !onboardingCompleted
  ) {
    return (
      <WorkspaceWelcomeDashboard
        projectId={projectId}
        onDismiss={handleDismissWelcome}
      />
    );
  }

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
              const store = useActiveDocumentStore.getState();
              const slotToUse =
                store.activeSlot === 'split' ? 'splitDocumentId' : 'documentId';
              params.set(slotToUse, id);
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

  if (view === 'trash') {
    return <TrashBoard onClose={handleCloseView} />;
  }

  if (view === 'kanban') {
    return (
      <KanbanBoard projectId={projectId || ''} onClose={handleCloseView} />
    );
  }

  if (
    view === 'thoughts' ||
    view === 'personal-thoughts' ||
    view === 'shared-thoughts'
  ) {
    const isPersonal = view === 'personal-thoughts';
    const isShared = view === 'shared-thoughts';
    const shareToken = currentParams.get('token') || undefined;

    return (
      <div className="w-full h-full relative flex flex-col bg-background overflow-hidden animate-in fade-in duration-500">
        <div className="absolute top-6 left-6 flex items-center gap-3 z-10">
          <div className="glass-card px-4 py-2 rounded-full border border-border bg-background/80 backdrop-blur-md shadow-xl flex items-center gap-2">
            <Brain size={16} className="text-primary" />
            <h2 className="text-sm font-semibold text-foreground tracking-tight">
              {isPersonal
                ? 'Personal Thoughts'
                : isShared
                  ? 'Shared Board'
                  : 'Team Thoughts'}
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
          <ThoughtsBoard
            projectId={isPersonal ? undefined : projectId || undefined}
            shareToken={shareToken}
          />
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

  const hasSplit = leftType !== null && rightType !== null && !isMobile;

  // Helper to render a panel's content
  const renderPanel = (
    type: 'doc' | 'attachment',
    panelDocId: string | undefined,
    panelAttId: string | undefined,
    onClose: () => void,
    isSplit: boolean,
    slot: 'main' | 'split',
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
        slot={slot}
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
              'main',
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
              'split',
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
