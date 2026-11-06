'use client';

import * as React from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import {
  ApplyBoardOpsDocument,
  CreateDocumentDocument,
  CreateKanbanTicketDocument,
  GetMyDocumentsDocument,
  GetMyProjectsDocument,
  LinkDocumentToTicketDocument,
  SyncDocumentLinksDocument,
  ThoughtsBoardDocument,
  TicketPriority,
} from '@/src/gql/graphql';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Layers,
} from 'lucide-react';
import { useWorkspace } from '@/components/workspace-context';
import { LogyMascot } from '@/components/mascot/LogyMascot';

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
  const apolloClient = useApolloClient();
  const { workspaceId } = useWorkspace();
  const [seedingTemplate, setSeedingTemplate] = React.useState(false);
  const [hoveringStarter, setHoveringStarter] = React.useState(false);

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
        {
          query: GetMyProjectsDocument,
          variables: {
            workspaceId: workspaceId ?? '',
          },
        },
      ],
    },
  );
  const [syncDocumentLinks] = useMutation(SyncDocumentLinksDocument);
  const [applyBoardOps] = useMutation(ApplyBoardOpsDocument);
  const [createKanbanTicket] = useMutation(CreateKanbanTicketDocument);
  const [linkDocumentToTicket] = useMutation(LinkDocumentToTicketDocument);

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

  // 1-Click Sample Engineering Architecture Seed
  const handleLoadSampleArchitecture = async () => {
    if (seedingTemplate) return;
    setSeedingTemplate(true);
    logTelemetryEvent('welcome_card_clicked', {
      feature: 'starter_architecture_template',
      action: 'seed_sample_project',
    });

    try {
      // 1. Create two connected RFC documents
      const gatewayRfcContent = [
        '# API Gateway & Rate Limiter Spec',
        '',
        '## Overview',
        'Defines the edge token-bucket rate limiter (10,000 req/min burst cap) and circuit-breaker behavior for upstream microservices.',
        '',
        '## Decisions',
        '- Enforce per-tenant token buckets backed by Redis Cluster.',
        '- Fail-open with local in-memory fallback if Redis p99 latency exceeds 15ms.',
      ].join('\n');

      const gatewayDocRes = await createDocument({
        variables: {
          createDocumentInput: {
            name: 'API Gateway & Rate Limiter Spec',
            rawContent: gatewayRfcContent,
            projectId,
            folderId: null,
          },
        },
      });
      const gatewayDocId = gatewayDocRes.data?.createDocument?.id;

      const archRfcContent = [
        '# System Architecture RFC',
        '',
        '## Core Topology',
        'All client and MCP agent traffic enters through the Edge Gateway before routing to GraphQL and Realtime WebSocket workers.',
        '',
        '## Linked Specifications',
        '- See **API Gateway & Rate Limiter Spec** for edge throttling rules and Redis token-bucket parameters.',
      ].join('\n');

      const archDocRes = await createDocument({
        variables: {
          createDocumentInput: {
            name: 'System Architecture RFC',
            rawContent: archRfcContent,
            projectId,
            folderId: null,
          },
        },
      });
      const archDocId = archDocRes.data?.createDocument?.id;

      // 2. Link the two RFCs bidirectionally for the Knowledge Graph
      if (archDocId && gatewayDocId) {
        await syncDocumentLinks({
          variables: {
            sourceId: archDocId,
            projectId,
            newTargetIds: [gatewayDocId],
          },
        });
      }

      // 3. Seed the project Thoughts Board with an Edge Gateway container + 2 Fokera nodes
      try {
        const boardRes = await apolloClient.query({
          query: ThoughtsBoardDocument,
          variables: { projectId },
          fetchPolicy: 'network-only',
        });
        const boardId = boardRes.data?.thoughtsBoard?.id;
        if (boardId) {
          const containerId = `seed-container-${Date.now()}`;
          const gatewayNodeId = `seed-fokera-gw-${Date.now()}`;
          const redisNodeId = `seed-fokera-redis-${Date.now()}`;
          await applyBoardOps({
            variables: {
              boardId,
              ops: [
                {
                  id: containerId,
                  type: 'container',
                  index: 'a0',
                  version: 1,
                  versionNonce: 101,
                  data: {
                    x: 120,
                    y: 100,
                    width: 620,
                    height: 300,
                    label: 'Edge Gateway Cluster',
                    strokeColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.08)',
                  },
                },
                {
                  id: gatewayNodeId,
                  type: 'fokera',
                  parentId: containerId,
                  index: 'a1',
                  version: 1,
                  versionNonce: 102,
                  data: {
                    x: 150,
                    y: 160,
                    width: 240,
                    height: 160,
                    title: 'API Gateway Router',
                    text: 'Routes GraphQL + WebSocket traffic and validates Better Auth sessions.',
                    strokeColor: '#10b981',
                  },
                },
                {
                  id: redisNodeId,
                  type: 'fokera',
                  parentId: containerId,
                  index: 'a2',
                  version: 1,
                  versionNonce: 103,
                  data: {
                    x: 450,
                    y: 160,
                    width: 240,
                    height: 160,
                    title: 'Redis Token-Bucket Limiter',
                    text: '10,000 req/min burst cap · Fail-open circuit breaker at 15ms p99.',
                    strokeColor: '#f59e0b',
                  },
                },
              ],
            },
          });
        }
      } catch {
        // Non-fatal if Thoughts Board initialization is skipped
      }

      // 4. Create a cross-linked Kanban ticket
      try {
        const ticketRes = await createKanbanTicket({
          variables: {
            input: {
              projectId,
              title: 'Implement Redis token-bucket rate limiter middleware',
              description:
                'Wire edge rate limiting to the API Gateway Router per the RFC specification.',
              priority: TicketPriority.High,
            },
          },
        });
        const ticketId = ticketRes.data?.createKanbanTicket?.id;
        if (ticketId && gatewayDocId) {
          await linkDocumentToTicket({
            variables: {
              ticketId,
              documentId: gatewayDocId,
            },
          });
        }
      } catch {
        // Non-fatal if Kanban ticket creation is skipped
      }

      localStorage.setItem(
        `logyxcode_onboarding_completed_${projectId}`,
        'true',
      );
      toast.success(
        'Sample Engineering Architecture loaded! Linked RFCs, Thoughts Board, and Kanban ticket are ready.',
      );

      if (archDocId) {
        const params = new URLSearchParams(searchParams.toString());
        params.set('documentId', archDocId);
        router.push(`?${params.toString()}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('Failed to load sample architecture: ' + msg);
    } finally {
      setSeedingTemplate(false);
    }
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
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 rounded-md"
          onClick={onDismiss}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Skip Onboarding
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="max-w-4xl mx-auto w-full space-y-10 flex-1">
        {/* Welcome Headline */}
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 text-center md:text-left">
          <LogyMascot
            mood={
              seedingTemplate || docCreating
                ? 'thinking'
                : hoveringStarter
                  ? 'happy'
                  : 'idle'
            }
            size={80}
            className="shrink-0"
          />
          <div className="space-y-3">
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-foreground">
              Welcome to your new <span className="text-primary">workspace_</span>
            </h1>
            <p className="text-base md:text-lg text-muted-foreground max-w-2xl leading-relaxed">
              Start from a blank page or seed a connected sample engineering
              architecture (linked RFCs, Thoughts Board diagram, Knowledge Graph,
              and Kanban ticket) in one click.
            </p>
          </div>
        </div>

        {/* 1-Click Starter Architecture Banner */}
        <Card
          className="border-primary/40 bg-primary/5 backdrop-blur-xs"
          onMouseEnter={() => setHoveringStarter(true)}
          onMouseLeave={() => setHoveringStarter(false)}
        >
          <CardContent className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-primary" aria-hidden="true" />
                <span className="font-semibold text-base">
                  Instant AHA: Load Sample Engineering Architecture
                </span>
                <Badge variant="secondary" className="text-[11px] font-mono">
                  Recommended
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground max-w-xl">
                Populates 2 bidirectionally linked RFCs, an Edge Gateway
                Thoughts Board canvas, and a cross-linked Kanban sprint ticket so
                you can test the full dependency graph immediately.
              </p>
            </div>
            <Button
              onClick={handleLoadSampleArchitecture}
              disabled={seedingTemplate || docCreating}
              className="shrink-0 gap-2"
            >
              {seedingTemplate ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Seeding Architecture...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Load Sample Architecture</span>
                </>
              )}
            </Button>
          </CardContent>
        </Card>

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
                    <div className="flex items-center gap-2">
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Creating page...</span>
                    </div>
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
            Tip: Upload Files Anytime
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
