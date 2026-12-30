'use client';

import * as React from 'react';
import { authClient, useSession } from '@/lib/auth-client';
import { useWorkspace } from '@/components/workspace-context';
import { useApolloClient, useMutation } from '@apollo/client/react';
import {
  CreateProjectDocument,
  GetMyProjectsDocument,
} from '@/src/gql/graphql';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Building, LayoutGrid, Check } from 'lucide-react';
import { LogyMascot } from '@/components/mascot/LogyMascot';
import { Badge } from '@/components/ui/badge';
import {
  STARTER_TEMPLATES,
  getStarterTemplate,
  type StarterTemplateId,
} from '@/lib/starter-templates';
import { seedStarterTemplate } from '@/lib/seed-starter-template';

type ProjectTemplateChoice = 'blank' | StarterTemplateId;

export function WorkspaceOnboardingWizard() {
  const { data: session } = useSession();
  const { workspaceId, organizations, refreshOrganizations, setWorkspaceId } =
    useWorkspace();
  const router = useRouter();
  const apolloClient = useApolloClient();
  const [createProject] = useMutation(CreateProjectDocument);

  // wizard step derived statelessly
  // step 1: needs workspace
  // step 2: has workspace, needs project
  const hasWorkspace = !!workspaceId && organizations.length > 0;
  const currentStep = !hasWorkspace ? 1 : 2;

  // input values
  const [workspaceName, setWorkspaceName] = React.useState('');
  const [projectName, setProjectName] = React.useState('');
  const [selectedTemplate, setSelectedTemplate] =
    React.useState<ProjectTemplateChoice>('blank');

  // UI state
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [inputFocused, setInputFocused] = React.useState(false);

  const activeInputText = currentStep === 1 ? workspaceName : projectName;
  const inputLookOffset =
    inputFocused && !isSubmitting
      ? {
          x: Math.min(1, Math.max(-1, (activeInputText.length - 10) / 14)),
          y: 0.35,
        }
      : null;

  // clear error on step transition
  React.useEffect(() => {
    setError(null);
  }, [currentStep]);

  // validation helpers
  const validateName = (name: string) => {
    if (!name || name.trim().length < 2) {
      return 'Name must be at least 2 characters long.';
    }
    if (name.trim().length > 50) {
      return 'Name must be 50 characters or less.';
    }
    return null;
  };

  // Step 1: Create Workspace
  const handleCreateWorkspace = async (nameToCreate: string) => {
    const validationError = validateName(nameToCreate);
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const generatedSlug = nameToCreate
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');

      const { data, error: apiError } = await authClient.organization.create({
        name: nameToCreate,
        slug: generatedSlug || `ws-${Date.now()}`,
        metadata: {
          creatorEmail: session?.user?.email || '',
        },
      });

      if (apiError) {
        setError(apiError.message || 'Failed to create workspace.');
        setIsSubmitting(false);
        return;
      }

      if (data) {
        toast.success(`Workspace "${data.name}" created!`);
        // Refresh & Select the newly created workspace
        await refreshOrganizations();
        setWorkspaceId(data.id);

        // Log telemetry event to localStorage local analytics store
        logTelemetryEvent('onboarding_workspace_created', {
          id: data.id,
          name: data.name,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg || 'An unexpected error occurred.');
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Create Project
  const handleCreateProject = async (nameToCreate: string) => {
    const validationError = validateName(nameToCreate);
    if (validationError) {
      setError(validationError);
      return;
    }

    if (!workspaceId) {
      setError('No active workspace selected.');
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('Initializing project...');
    setError(null);

    try {
      const { data } = await createProject({
        variables: {
          createProjectInput: {
            name: nameToCreate,
            workspaceId,
          },
        },
        refetchQueries: [
          {
            query: GetMyProjectsDocument,
            variables: { workspaceId },
          },
        ],
      });

      const createdProject = data?.createProject;
      if (!createdProject) {
        setError('Failed to create project. Please try again.');
        return;
      }

      logTelemetryEvent('onboarding_project_created', {
        id: createdProject.id,
        name: createdProject.name,
        templateId: selectedTemplate,
      });

      if (selectedTemplate !== 'blank') {
        try {
          const seeded = await seedStarterTemplate({
            apolloClient,
            workspaceId,
            projectId: createdProject.id,
            templateId: selectedTemplate,
            onProgress: setStatusMessage,
          });
          localStorage.setItem(
            `logyxcode_onboarding_completed_${createdProject.id}`,
            'true',
          );
          toast.success(
            `Project "${createdProject.name}" ready with ${seeded.documentCount} linked docs and ${seeded.ticketCount} tickets!`,
          );
          const nextUrl = seeded.initialDocumentId
            ? `?projectId=${createdProject.id}&documentId=${seeded.initialDocumentId}`
            : `?projectId=${createdProject.id}`;
          router.push(nextUrl);
          return;
        } catch (seedErr: unknown) {
          const seedMsg =
            seedErr instanceof Error ? seedErr.message : String(seedErr);
          toast.error(
            `Project created, but starter template seeding failed: ${seedMsg}`,
          );
        }
      } else {
        toast.success(`Project "${createdProject.name}" initialized!`);
      }

      router.push(`?projectId=${createdProject.id}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg || 'An unexpected error occurred during project creation.');
      console.error(err);
    } finally {
      setIsSubmitting(false);
      setStatusMessage('');
    }
  };

  // Handle Skip actions
  const handleSkipWorkspace = () => {
    const defaultName = session?.user?.name
      ? `${session.user.name}'s Workspace`
      : 'My Workspace';
    handleCreateWorkspace(defaultName);
  };

  const handleSkipProject = () => {
    const fallbackName =
      selectedTemplate === 'blank'
        ? 'Getting Started'
        : getStarterTemplate(selectedTemplate).meta.defaultProjectName;
    handleCreateProject(fallbackName);
  };

  // Local telemetry logging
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

  return (
    <div className="flex-1 flex items-center justify-center p-6 bg-background/95 backdrop-blur-xs relative overflow-hidden h-full w-full">
      <div
        className={`relative w-full ${currentStep === 2 ? 'max-w-xl' : 'max-w-md'} rounded-2xl border border-border bg-card shadow-xl p-8 overflow-hidden transition-all duration-200`}
      >
        {/* Mascot Greeting */}
        <div className="flex flex-col items-center justify-center mb-4">
          <LogyMascot
            mood={
              error
                ? 'error'
                : isSubmitting
                  ? 'thinking'
                  : inputFocused
                    ? 'idle'
                    : 'happy'
            }
            size={76}
            lookAtOffset={inputLookOffset}
          />
          {isSubmitting && (
            <p className="mt-2 text-xs font-medium text-primary animate-pulse">
              {statusMessage || 'Setting up your experience...'}
            </p>
          )}
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 mb-6">
          <span
            className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${currentStep === 1 ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-muted text-muted-foreground'}`}
          >
            1
          </span>
          <div className="h-px flex-1 bg-muted-foreground/20" />
          <span
            className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${currentStep === 2 ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-muted text-muted-foreground'}`}
          >
            2
          </span>
        </div>

        {currentStep === 1 ? (
          /* Step 1: Create Workspace UI */
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Building className="h-5 w-5 text-primary" aria-hidden="true" />
                Name your Workspace
              </h2>
              <p className="text-sm text-muted-foreground">
                Workspaces house your files, document databases, and team
                configurations. Make it yours.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateWorkspace(workspaceName);
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label
                  htmlFor="workspaceName"
                  className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
                >
                  Workspace Name
                </Label>
                <Input
                  id="workspaceName"
                  placeholder="e.g. Acme Corp, Personal Space"
                  value={workspaceName}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'workspaceName-error' : undefined}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onChange={(e) => {
                    setWorkspaceName(e.target.value);
                    if (error) setError(null);
                  }}
                  className="bg-transparent border-primary/15 focus-visible:ring-primary h-10 px-3 rounded-lg"
                  autoFocus
                />
              </div>

              {error && (
                <div
                  id="workspaceName-error"
                  role="alert"
                  className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-10 font-medium"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="mr-2 h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Creating Workspace...
                    </>
                  ) : (
                    'Create Workspace'
                  )}
                </Button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSkipWorkspace}
                  className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors py-2 disabled:opacity-50"
                >
                  Skip and use default name
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* Step 2: Create Project UI */
          <div className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <LayoutGrid className="h-5 w-5 text-primary" aria-hidden="true" />
                Initialize a Project
              </h2>
              <p className="text-sm text-muted-foreground">
                Projects organize your documents, graphs, Kanban boards, and
                thoughts in one place.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateProject(projectName);
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label
                  htmlFor="projectName"
                  className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
                >
                  Project Name
                </Label>
                <Input
                  id="projectName"
                  placeholder={
                    selectedTemplate === 'blank'
                      ? 'e.g. Logyx Launch, Brainstorm'
                      : `e.g. ${getStarterTemplate(selectedTemplate).meta.defaultProjectName}`
                  }
                  value={projectName}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'projectName-error' : undefined}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onChange={(e) => {
                    setProjectName(e.target.value);
                    if (error) setError(null);
                  }}
                  className="bg-transparent border-primary/15 focus-visible:ring-primary h-10 px-3 rounded-lg"
                  autoFocus
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Starter Template
                </Label>
                <div
                  role="radiogroup"
                  aria-label="Starter Template"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedTemplate === 'blank'}
                    disabled={isSubmitting}
                    onClick={() => setSelectedTemplate('blank')}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${
                      selectedTemplate === 'blank'
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-background/60 hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        Blank Project
                      </span>
                      {selectedTemplate === 'blank' && (
                        <Check
                          className="h-3.5 w-3.5 text-primary shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Start clean with no sample content.
                    </p>
                  </button>

                  {STARTER_TEMPLATES.map(({ meta }) => {
                    const checked = selectedTemplate === meta.id;
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        disabled={isSubmitting}
                        onClick={() => setSelectedTemplate(meta.id)}
                        className={`rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${
                          checked
                            ? 'border-primary bg-primary/10'
                            : 'border-border bg-background/60 hover:border-primary/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {meta.title}
                          </span>
                          {meta.badge ? (
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-mono px-1.5 py-0 shrink-0"
                            >
                              {meta.badge}
                            </Badge>
                          ) : (
                            checked && (
                              <Check
                                className="h-3.5 w-3.5 text-primary shrink-0"
                                aria-hidden="true"
                              />
                            )
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                          {meta.highlights[0]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div
                  id="projectName-error"
                  role="alert"
                  className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-10 font-medium"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="mr-2 h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Initializing Project...
                    </>
                  ) : (
                    'Initialize Project'
                  )}
                </Button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSkipProject}
                  className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors py-2 disabled:opacity-50"
                >
                  Skip and create &quot;
                  {selectedTemplate === 'blank'
                    ? 'Getting Started'
                    : getStarterTemplate(selectedTemplate).meta
                        .defaultProjectName}
                  &quot;
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
