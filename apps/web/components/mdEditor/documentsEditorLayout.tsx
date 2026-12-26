'use client';

import BacklinksPanel from '@/components/GraphView/backlinks-panel';
import LogyxLoader from '@/components/Loaders/LogyxLoader';
import { FilePreview } from '@/components/file-preview';
import DocumentsEditor from '@/components/mdEditor/documentsEditor';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useWorkspace } from '@/components/workspace-context';
import { WorkspaceOnboardingWizard } from '@/components/workspace-onboarding-wizard';
import { WorkspaceWelcomeDashboard } from '@/components/workspace-welcome-dashboard';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  GetMyDocumentsDocument,
  GetMyProjectsDocument,
  ProjectAttachmentsDocument,
} from '@/src/gql/graphql';
import { useActiveDocumentStore } from '@/store/useActiveDocumentStore';
import { useQuery } from '@apollo/client/react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { KanbanSkeleton } from '../KanbanBoard/KanbanSkeleton';
import { ThoughtsSkeleton } from '../ThoughtsBoard/ThoughtsSkeleton';
import { TrashBoard } from '../TrashBoard/TrashBoard';
import { AttachmentsGalleryView } from '../AttachmentsGallery/AttachmentsGalleryView';

const DocumentGraphView = dynamic(
  () => import('@/components/GraphView/document-graph'),
  {
    ssr: false,
    // Quiet placeholder matching the graph's dotted canvas so opening the view never flashes a loader
    loading: () => (
      <div
        className="w-full h-full opacity-50"
        style={{
          backgroundImage: `radial-gradient(#6155f5 1.5px, transparent 1.5px)`,
          backgroundSize: '25px 25px',
        }}
      />
    ),
  },
);

const ThoughtsBoard = dynamic(
  () =>
    import('../ThoughtsBoard/v2/ThoughtsBoardCanvas').then(
      (mod) => mod.ThoughtsBoardCanvas,
    ),
  {
    ssr: false,
    loading: () => <ThoughtsSkeleton />,
  },
);

const KanbanBoard = dynamic(
  () => import('../KanbanBoard/KanbanBoard').then((mod) => mod.KanbanBoard),
  {
    ssr: false,
    loading: () => <KanbanSkeleton />,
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
    (projectId && docsLoading && !docsData) ||
    (projectId && attsLoading && !attsData);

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

  // Render full page loader during initial state resolution and project switching without cached data
  if (
    (!workspaceId && workspaceLoading) ||
    (workspaceId && projectsLoading && !projectsData) ||
    isLoadingContent
  ) {
    return <LogyxLoader fullScreen={false} />;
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
      if (params.get('view') === 'backlinks') {
        params.delete('view');
      }
    } else if (params.get('view') === 'backlinks') {
      params.delete('view');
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
        <div className="flex-1 min-h-0 relative">
          <DocumentGraphView
            projectId={projectId}
            onSelectDocument={(id) => {
              const params = new URLSearchParams(currentParams.toString());
              params.delete('view');
              params.delete('ticketId');
              params.delete('elementId');
              const store = useActiveDocumentStore.getState();
              const slotToUse =
                store.activeSlot === 'split' ? 'splitDocumentId' : 'documentId';
              params.set(slotToUse, id);
              router.push(`?${params.toString()}`);
            }}
            onSelectTicket={(ticketId) => {
              const params = new URLSearchParams(currentParams.toString());
              params.set('view', 'kanban');
              params.set('ticketId', ticketId);
              params.delete('elementId');
              router.push(`?${params.toString()}`);
            }}
            onSelectCanvasNode={(elementId) => {
              const params = new URLSearchParams(currentParams.toString());
              params.set('view', 'thoughts');
              params.set('elementId', elementId);
              params.delete('ticketId');
              router.push(`?${params.toString()}`);
            }}
          />
        </div>
        {/* Interactive Hint - Restoration */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="glass-card px-4 py-1.5 rounded-md border border-border bg-background/80 backdrop-blur-md text-[10px] uppercase tracking-widest text-muted-foreground font-medium whitespace-nowrap shadow-xl">
            Drag to pan • Scroll to zoom • Click any node to open
          </div>
        </div>
      </div>
    );
  }

  if (view === 'trash') {
    return <TrashBoard onClose={handleCloseView} />;
  }

  if (view === 'attachments') {
    return (
      <AttachmentsGalleryView
        projectId={projectId || ''}
        onClose={handleCloseView}
      />
    );
  }

  if (view === 'kanban') {
    const initialTicketId = currentParams.get('ticketId') || undefined;
    return (
      <KanbanBoard
        projectId={projectId || ''}
        onClose={handleCloseView}
        initialTicketId={initialTicketId}
        onClearInitialTicket={() => {
          const params = new URLSearchParams(currentParams.toString());
          if (!params.has('ticketId')) return;
          params.delete('ticketId');
          router.replace(`?${params.toString()}`);
        }}
      />
    );
  }

  if (
    view === 'thoughts' ||
    view === 'personal-thoughts' ||
    view === 'shared-thoughts'
  ) {
    const isPersonal = view === 'personal-thoughts';
    const shareToken = currentParams.get('token') || undefined;
    const focusElementId = currentParams.get('elementId') || undefined;

    return (
      <div className="w-full h-full relative flex flex-col bg-background overflow-hidden animate-in fade-in duration-500">
        <div className="flex-1 min-h-0 relative">
          <ThoughtsBoard
            projectId={isPersonal ? undefined : projectId || undefined}
            shareToken={shareToken}
            focusElementId={focusElementId}
            onFocusElementHandled={() => {
              const params = new URLSearchParams(currentParams.toString());
              if (!params.has('elementId')) return;
              params.delete('elementId');
              router.replace(`?${params.toString()}`);
            }}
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

// Wrap inner to handle common elements like BacklinksPanel in a slide-over Sheet
const DocumentsEditorLayoutOuter = (props: DocumentsEditorLayoutProps) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const view = searchParams.get('view');
  const hasOpenDocument = Boolean(
    searchParams.get('documentId') ||
      searchParams.get('splitDocumentId') ||
      props.documentId ||
      props.splitDocumentId,
  );
  const isBacklinksOpen = view === 'backlinks' && hasOpenDocument;

  useEffect(() => {
    if (view === 'backlinks' && !hasOpenDocument) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('view');
      router.replace(`?${params.toString()}`);
    }
  }, [view, hasOpenDocument, searchParams, router]);

  const handleBacklinksOpenChange = (open: boolean) => {
    if (!open) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('view');
      router.push(`?${params.toString()}`);
    }
  };

  return (
    <div className="w-full h-full flex min-h-0 overflow-hidden">
      <DocumentsEditorLayoutInner {...props} />
      <Sheet open={isBacklinksOpen} onOpenChange={handleBacklinksOpenChange}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-80 sm:max-w-xs p-0 gap-0"
        >
          <SheetTitle className="sr-only">
            Document References &amp; Backlinks
          </SheetTitle>
          <SheetDescription className="sr-only">
            Outgoing links and inbound backlinks for the active document
          </SheetDescription>
          <BacklinksPanel />
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default DocumentsEditorLayout;
