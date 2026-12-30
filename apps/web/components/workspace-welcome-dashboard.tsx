'use client';

import * as React from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import {
  CreateDocumentDocument,
  GetMyDocumentsDocument,
  GetMyProjectsDocument,
} from '@/src/gql/graphql';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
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
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  FileText,
  Kanban,
  Layers,
  Loader2,
  Network,
  Rocket,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/workspace-context';
import { LogyMascot } from '@/components/mascot/LogyMascot';
import {
  STARTER_TEMPLATES,
  type StarterTemplateId,
} from '@/lib/starter-templates';
import { seedStarterTemplate } from '@/lib/seed-starter-template';

interface WorkspaceWelcomeDashboardProps {
  projectId: string;
  onDismiss: () => void;
}

function TemplateIcon({
  templateId,
  color,
}: {
  readonly templateId: StarterTemplateId;
  readonly color: string;
}): React.ReactElement {
  const props = {
    className: 'h-4 w-4',
    style: { color },
    'aria-hidden': true as const,
  };
  if (templateId === 'product-launch') {
    return <Rocket {...props} />;
  }
  if (templateId === 'second-brain') {
    return <BookOpen {...props} />;
  }
  return <Layers {...props} />;
}

export function WorkspaceWelcomeDashboard({
  projectId,
  onDismiss,
}: WorkspaceWelcomeDashboardProps): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const apolloClient = useApolloClient();
  const { workspaceId } = useWorkspace();
  const [seedingTemplateId, setSeedingTemplateId] =
    React.useState<StarterTemplateId | null>(null);
  const [seedingStage, setSeedingStage] = React.useState<string>('');
  const [hoveringStarter, setHoveringStarter] = React.useState(false);

  const [createDocument, { loading: docCreating }] = useMutation(
    CreateDocumentDocument,
    {
      refetchQueries: [
        {
          query: GetMyDocumentsDocument,
          variables: {
            workspaceId: workspaceId ?? '',
            projectId,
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

  const isBusy = seedingTemplateId !== null || docCreating;

  const logTelemetryEvent = (
    name: string,
    metadata: Record<string, unknown>,
  ): void => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const events = JSON.parse(
        localStorage.getItem('logyxcode_analytics_events') || '[]',
      ) as Array<Record<string, unknown>>;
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
  };

  React.useEffect(() => {
    logTelemetryEvent('welcome_dashboard_viewed', { projectId });
  }, [projectId]);

  const handleCreateFirstPage = async (): Promise<void> => {
    logTelemetryEvent('welcome_card_clicked', {
      feature: 'block_editor',
      action: 'create_doc',
    });
    try {
      const result = await createDocument({
        variables: {
          createDocumentInput: {
            name: 'Getting Started',
            rawContent: '',
            projectId,
            folderId: null,
          },
        },
      });

      const newDocId = result.data?.createDocument?.id;
      if (newDocId) {
        toast.success('Your first document has been created!');
        localStorage.setItem(
          `logyxcode_onboarding_completed_${projectId}`,
          'true',
        );
        const params = new URLSearchParams(searchParams.toString());
        params.set('documentId', newDocId);
        router.push(`?${params.toString()}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to create page: ${msg}`);
    }
  };

  const handleNavigateView = (view: 'graph' | 'kanban' | 'thoughts'): void => {
    logTelemetryEvent('welcome_card_clicked', {
      feature: view,
      action: 'open_view',
    });
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', view);
    router.push(`?${params.toString()}`);
  };

  const handleSelectTemplate = async (
    templateId: StarterTemplateId,
  ): Promise<void> => {
    if (isBusy || !workspaceId) {
      return;
    }
    setSeedingTemplateId(templateId);
    setSeedingStage('Starting...');
    logTelemetryEvent('welcome_card_clicked', {
      feature: 'starter_template',
      templateId,
      action: 'seed_sample_project',
    });

    try {
      const result = await seedStarterTemplate({
        apolloClient,
        workspaceId,
        projectId,
        templateId,
        onProgress: setSeedingStage,
      });

      localStorage.setItem(
        `logyxcode_onboarding_completed_${projectId}`,
        'true',
      );
      toast.success(
        `Loaded ${result.documentCount} docs, ${result.folderCount} folders, ${result.boardElementCount} canvas elements, and ${result.ticketCount} tickets!`,
      );

      if (result.initialDocumentId) {
        const params = new URLSearchParams(searchParams.toString());
        params.set('projectId', projectId);
        params.set('documentId', result.initialDocumentId);
        params.delete('view');
        params.delete('attachmentId');
        router.push(`?${params.toString()}`);
      } else {
        onDismiss();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to load starter template: ${msg}`);
    } finally {
      setSeedingTemplateId(null);
      setSeedingStage('');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-background text-foreground overflow-y-auto px-6 py-8 md:px-10 md:py-10 relative">
      {/* Header section with Skip option */}
      <div className="max-w-5xl mx-auto w-full flex items-center justify-between border-b border-border pb-4 mb-6 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Onboarding Playground
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={isBusy}
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 rounded-md"
          onClick={onDismiss}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Skip Onboarding
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="max-w-5xl mx-auto w-full space-y-6 flex-1">
        {/* Welcome Headline */}
        <div className="flex flex-col md:flex-row items-center md:items-start gap-5 text-center md:text-left">
          <LogyMascot
            mood={
              isBusy ? 'thinking' : hoveringStarter ? 'happy' : 'idle'
            }
            size={68}
            className="shrink-0"
          />
          <div className="space-y-2">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground">
              Welcome to your new <span className="text-primary">workspace_</span>
            </h1>
            <p className="text-sm md:text-base text-muted-foreground max-w-2xl leading-relaxed">
              Start from a blank canvas or load a curated starter template with
              connected folders, rich BlockNote docs, Thoughts Board diagrams,
              and Kanban sprint tickets in one click.
            </p>
          </div>
        </div>

        {/* Starter Workspace Templates Grid */}
        <section
          aria-label="Starter Workspace Templates"
          className="space-y-3"
          onMouseEnter={() => setHoveringStarter(true)}
          onMouseLeave={() => setHoveringStarter(false)}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Starter Workspace Templates
            </h2>
            {seedingTemplateId && seedingStage && (
              <span
                role="status"
                aria-live="polite"
                className="text-xs font-medium text-primary animate-pulse"
              >
                {seedingStage}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STARTER_TEMPLATES.map((template) => {
              const { meta } = template;
              const isRecommended = Boolean(meta.badge);
              const isActiveSeed = seedingTemplateId === meta.id;

              return (
                <Card
                  key={meta.id}
                  className={`h-full flex flex-col justify-between py-4 transition-colors ${
                    isRecommended
                      ? 'border-primary/40 bg-primary/5 hover:border-primary/60'
                      : 'border-border bg-card hover:border-primary/40'
                  }`}
                >
                  <CardHeader className="px-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${meta.accentColor}22` }}
                      >
                        <TemplateIcon
                          templateId={meta.id}
                          color={meta.accentColor}
                        />
                      </div>
                      {meta.badge && (
                        <Badge
                          variant="secondary"
                          className="text-[11px] font-mono"
                        >
                          {meta.badge}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base">{meta.title}</CardTitle>
                    <CardDescription className="text-xs leading-relaxed text-muted-foreground">
                      {meta.tagline}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="px-5 space-y-4">
                    <ul className="space-y-1.5 text-xs text-muted-foreground">
                      {meta.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check
                            className="h-3.5 w-3.5 mt-0.5 shrink-0"
                            style={{ color: meta.accentColor }}
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <Button
                      variant={isRecommended ? 'solid' : 'outline'}
                      onClick={() => handleSelectTemplate(meta.id)}
                      disabled={isBusy || !workspaceId}
                      className="w-full gap-2 font-medium"
                    >
                      {isActiveSeed ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          <span>{seedingStage || 'Loading...'}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Use {meta.title}</span>
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Feature Grid: 1-col on mobile, 2-col on desktop */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="h-full border-border bg-card flex flex-col justify-between py-4 hover:border-primary/40 transition-colors">
            <CardHeader className="px-5">
              <div className="h-9 w-9 rounded-lg bg-primary/15 flex items-center justify-center text-primary mb-2">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </div>
              <CardTitle className="text-base">
                Notion-Style Block Editor
              </CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Create pages with rich components, headers, slash commands, and
                block-level controls.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <Button
                variant="outline"
                onClick={handleCreateFirstPage}
                disabled={isBusy}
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

          <Card className="h-full border-border bg-card flex flex-col justify-between py-4 hover:border-primary/40 transition-colors">
            <CardHeader className="px-5">
              <div className="h-9 w-9 rounded-lg bg-blue-500/15 flex items-center justify-center text-blue-500 mb-2">
                <Network className="h-4 w-4" aria-hidden="true" />
              </div>
              <CardTitle className="text-base">
                Interactive Knowledge Graph
              </CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Visualize connections between documents. Reveal maps of your
                thinking hidden in flat directory files.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <Button
                variant="outline"
                disabled={isBusy}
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

          <Card className="h-full border-border bg-card flex flex-col justify-between py-4 hover:border-primary/40 transition-colors">
            <CardHeader className="px-5">
              <div className="h-9 w-9 rounded-lg bg-green-500/15 flex items-center justify-center text-green-500 mb-2">
                <Kanban className="h-4 w-4" aria-hidden="true" />
              </div>
              <CardTitle className="text-base">Project Kanban Board</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Track files and tasks across project phases with drag-and-drop
                workflow lists.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <Button
                variant="outline"
                disabled={isBusy}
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

          <Card className="h-full border-border bg-card flex flex-col justify-between py-4 hover:border-primary/40 transition-colors">
            <CardHeader className="px-5">
              <div className="h-9 w-9 rounded-lg bg-purple-500/15 flex items-center justify-center text-purple-500 mb-2">
                <Brain className="h-4 w-4" aria-hidden="true" />
              </div>
              <CardTitle className="text-base">Fokera Thoughts Board</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Brainstorm rapid-fire cards and draw links on a zoomable, 2D
                visual layout canvas.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <Button
                variant="outline"
                disabled={isBusy}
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
        </div>

        {/* Drag and Drop notice */}
        <div className="p-3.5 rounded-xl border border-muted bg-muted/20 flex flex-col gap-1 text-xs md:text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            Tip: Upload Files Anytime
          </p>
          <p>
            You can drop files (images, PDFs, videos, text files) directly into
            the sidebar to upload them to your project and link them in
            documents.
          </p>
        </div>
      </div>
    </div>
  );
}
