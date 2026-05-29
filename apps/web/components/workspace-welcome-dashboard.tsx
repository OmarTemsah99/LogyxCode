'use client';

import * as React from 'react';
import { useMutation } from '@apollo/client/react';
import {
  CreateDocumentDocument,
  GetMyDocumentsDocument,
} from '@/src/gql/graphql';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  FileText,
  Network,
  Kanban,
  Brain,
  ArrowRight,
  X,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useWorkspace } from '@/components/workspace-context';

interface WorkspaceWelcomeDashboardProps {
  projectId: string;
  onDismiss: () => void;
}

export function WorkspaceWelcomeDashboard({
  projectId,
  onDismiss,
}: WorkspaceWelcomeDashboardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { workspaceId } = useWorkspace();

  const [createDocument, { loading: docCreating }] = useMutation(
    CreateDocumentDocument,
    {
      refetchQueries: [
        {
          query: GetMyDocumentsDocument,
          variables: {
            workspaceId: workspaceId ?? '',
            projectId: projectId,
          },
        },
      ],
    },
  );

  // Track telemetry
  const logTelemetryEvent = (
    name: string,
    metadata: Record<string, unknown>,
  ) => {
    if (typeof window !== 'undefined') {
      try {
        const events = JSON.parse(
          localStorage.getItem('logyxcode_analytics_events') || '[]',
        );
        events.push({
          event: name,
          timestamp: new Date().toISOString(),
          ...metadata,
        });
        localStorage.setItem(
          'logyxcode_analytics_events',
          JSON.stringify(events),
        );
        console.warn(`[Onboarding Analytics] Event logged: ${name}`, metadata);
      } catch (e) {
        console.error('Failed to log telemetry', e);
      }
    }
  };

  React.useEffect(() => {
    logTelemetryEvent('welcome_dashboard_viewed', { projectId });
  }, [projectId]);

  // Document creation helper
  const handleCreateFirstPage = async () => {
    logTelemetryEvent('welcome_card_clicked', {
      feature: 'block_editor',
      action: 'create_doc',
    });
    try {
      const defaultContent = '# New Document';
      const result = await createDocument({
        variables: {
          createDocumentInput: {
            name: 'Getting Started',
            rawContent: defaultContent,
            content: { rawContent: defaultContent },
            projectId: projectId,
            folderId: null,
          },
        },
      });

      if (result.data?.createDocument) {
        const newDocId = result.data.createDocument.id;
        toast.success('Your first document has been created!');

        // Complete onboarding local state
        localStorage.setItem(
          `logyxcode_onboarding_completed_${projectId}`,
          'true',
        );

        // Route to the new document
        const params = new URLSearchParams(searchParams.toString());
        params.set('documentId', newDocId);
        router.push(`?${params.toString()}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to create page: ' + msg);
    }
  };

  // Route helpers
  const handleNavigateView = (view: 'graph' | 'kanban' | 'thoughts') => {
    logTelemetryEvent('welcome_card_clicked', {
      feature: view,
      action: 'open_view',
    });
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', view);
    router.push(`?${params.toString()}`);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-background text-foreground overflow-y-auto px-6 py-12 md:p-16 relative">
      {/* Decorative Blur Spheres */}
      <div className="absolute top-10 left-10 w-72 h-72 rounded-full bg-primary/5 blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-72 h-72 rounded-full bg-blue-500/5 blur-3xl pointer-events-none" />

      {/* Header section with Skip option */}
      <div className="max-w-4xl mx-auto w-full flex items-center justify-between border-b border-border pb-6 mb-10 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles
            className="h-5 w-5 text-primary animate-pulse"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Onboarding Playground
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 rounded-full"
          onClick={onDismiss}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Skip Onboarding
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="max-w-4xl mx-auto w-full space-y-12 flex-1">
        {/* Welcome Headline */}
        <div className="space-y-4 text-center md:text-left">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-foreground">
            Welcome to your new <span className="text-primary">workspace_</span>
          </h1>
          <p className="text-base md:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            Your project is ready to go. Select one of the interactive tools
            below to explore your system of knowledge and start building.
          </p>
        </div>

        {/* Feature Grid: 1-col on mobile, 2-col on desktop */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Notion Editor */}
          <motion.div
            whileHover={{ scale: 1.01, y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            <Card className="h-full border-primary/10 bg-white/5 dark:bg-zinc-950/30 backdrop-blur-xs flex flex-col justify-between hover:border-primary/45 transition-all">
              <CardHeader className="pb-3">
                <div className="h-10 w-10 rounded-lg bg-primary/15 flex items-center justify-center text-primary mb-3">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-lg">
                  Notion-Style Block Editor
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Create pages with rich components, headers, slash commands,
                  and block-level controls.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2 pb-6">
                <Button
                  onClick={handleCreateFirstPage}
                  disabled={docCreating}
                  className="w-full justify-between font-medium group"
                >
                  {docCreating ? (
                    <>
                      <div className="flex items-center gap-2">
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span aria-hidden="true">Creating page...</span>
                      </div>
                      <span className="sr-only">Creating page...</span>
                    </>
                  ) : (
                    'Create First Page'
                  )}
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Button>
              </CardContent>
            </Card>
          </motion.div>

          {/* Card 2: Knowledge Graph */}
          <motion.div
            whileHover={{ scale: 1.01, y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            <Card className="h-full border-primary/10 bg-white/5 dark:bg-zinc-950/30 backdrop-blur-xs flex flex-col justify-between hover:border-primary/45 transition-all">
              <CardHeader className="pb-3">
                <div className="h-10 w-10 rounded-lg bg-blue-500/15 flex items-center justify-center text-blue-500 mb-3">
                  <Network className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-lg">
                  Interactive Knowledge Graph
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Visualize connections between documents. Reveal maps of your
                  thinking hidden in flat directory files.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2 pb-6">
                <Button
                  variant="secondary"
                  onClick={() => handleNavigateView('graph')}
                  className="w-full justify-between font-medium group"
                >
                  Open Graph View
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Button>
              </CardContent>
            </Card>
          </motion.div>

          {/* Card 3: Kanban Board */}
          <motion.div
            whileHover={{ scale: 1.01, y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            <Card className="h-full border-primary/10 bg-white/5 dark:bg-zinc-950/30 backdrop-blur-xs flex flex-col justify-between hover:border-primary/45 transition-all">
              <CardHeader className="pb-3">
                <div className="h-10 w-10 rounded-lg bg-green-500/15 flex items-center justify-center text-green-500 mb-3">
                  <Kanban className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-lg">Project Kanban Board</CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Track files and tasks across project phases with drag-and-drop
                  workflow lists.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2 pb-6">
                <Button
                  variant="secondary"
                  onClick={() => handleNavigateView('kanban')}
                  className="w-full justify-between font-medium group"
                >
                  Open Kanban Board
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Button>
              </CardContent>
            </Card>
          </motion.div>

          {/* Card 4: Fokera Mind Map */}
          <motion.div
            whileHover={{ scale: 1.01, y: -2 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            <Card className="h-full border-primary/10 bg-white/5 dark:bg-zinc-950/30 backdrop-blur-xs flex flex-col justify-between hover:border-primary/45 transition-all">
              <CardHeader className="pb-3">
                <div className="h-10 w-10 rounded-lg bg-purple-500/15 flex items-center justify-center text-purple-500 mb-3">
                  <Brain className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle className="text-lg">Fokera Thoughts Board</CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Brainstorm rapid-fire cards and draw links on a zoomable, 2D
                  visual layout canvas.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2 pb-6">
                <Button
                  variant="secondary"
                  onClick={() => handleNavigateView('thoughts')}
                  className="w-full justify-between font-medium group"
                >
                  Open Thoughts Board
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Technical Debt refactoring notes hidden from client rendering but kept in source code */}
        {/*
          TODO: Refactor local-first localStorage onboarding completion check to a database flag.
          Move to user_metadata custom field on prisma schema.
        */}

        {/* Drag and Drop notice */}
        <div className="p-4 rounded-xl border border-muted bg-muted/20 flex flex-col gap-2 text-xs md:text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            💡 Tip: Upload Files Anytime
          </p>
          <p>
            You can drop files (images, text files) directly into the sidebar to
            upload them to your project and link them in documents.
          </p>
        </div>
      </div>
    </div>
  );
}
