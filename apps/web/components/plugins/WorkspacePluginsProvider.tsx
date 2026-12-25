'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { toast } from 'sonner';
import { CURATED_MARKETPLACE_CATALOG } from '@logyx/plugin-daily-standup';
import {
  extractPluginUiView,
  type PluginTrustStatus,
  type PluginUiFollowUpAction,
  type PluginUiSlot,
  type PluginUiView,
} from '@logyx/plugin-sdk';
import { useWorkspace } from '@/components/workspace-context';
import { useSession } from '@/lib/auth-client';
import {
  acquireSharedDesktopRuntime,
  isTauriRuntime,
  type ActivePluginUiContribution,
  type DesktopRuntime,
} from '@/lib/desktop-runtime';
import {
  ExecutePluginCommandDocument,
  InstalledPluginsDocument,
} from '@/src/gql/graphql';

export interface PluginViewContextTarget {
  readonly projectId: string | null;
  readonly documentId: string | null;
}

export interface ActivePluginViewState {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly trustStatus: PluginTrustStatus;
  readonly view: PluginUiView | null;
  readonly rawJson: string | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly context: PluginViewContextTarget;
}

export interface WorkspacePluginsContextValue {
  getSlotContributions: (slot: PluginUiSlot) => ActivePluginUiContribution[];
  runContribution: (
    item: ActivePluginUiContribution,
    ctx?: { projectId?: string | null; documentId?: string | null },
  ) => Promise<void>;
  runFollowUpAction: (
    pluginId: string,
    action: PluginUiFollowUpAction,
  ) => Promise<void>;
  activeViewState: ActivePluginViewState | null;
  closeActiveView: () => void;
  refresh: () => Promise<void>;
}

const DESKTOP_LOCAL_DATA_CHANGED_EVENT = 'desktop:local-data-changed';

const DEFAULT_WORKSPACE_PLUGINS_CONTEXT: WorkspacePluginsContextValue = {
  getSlotContributions: () => [],
  runContribution: async () => undefined,
  runFollowUpAction: async () => undefined,
  activeViewState: null,
  closeActiveView: () => undefined,
  refresh: async () => undefined,
};

const WorkspacePluginsContext = createContext<WorkspacePluginsContextValue>(
  DEFAULT_WORKSPACE_PLUGINS_CONTEXT,
);

function buildActionInput(
  workspaceId: string | null,
  context: PluginViewContextTarget,
  extraInput?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...(workspaceId ? { workspaceId } : {}),
    ...(context.projectId ? { projectId: context.projectId } : {}),
    ...(context.documentId ? { documentId: context.documentId } : {}),
    ...(extraInput ?? {}),
  };
}

function formatRawJson(result: unknown): string {
  if (result === undefined) {
    return 'null';
  }
  try {
    return JSON.stringify(result, null, 2);
  } catch {
    return String(result);
  }
}

function isPluginChangePayload(payload: unknown): boolean {
  return (
    payload !== null &&
    typeof payload === 'object' &&
    'source' in payload &&
    (payload as { source?: unknown }).source === 'plugin'
  );
}

interface InstalledWebPluginLike {
  readonly id: string;
  readonly name: string;
  readonly enabled: boolean;
}

function buildWebContributions(
  installedPlugins: readonly InstalledWebPluginLike[] | undefined,
): ActivePluginUiContribution[] {
  if (!installedPlugins || installedPlugins.length === 0) {
    return [];
  }
  const result: ActivePluginUiContribution[] = [];
  for (const plugin of installedPlugins) {
    if (!plugin.enabled) {
      continue;
    }
    const entry = CURATED_MARKETPLACE_CATALOG.find(
      (candidate) => candidate.manifest.id === plugin.id,
    );
    if (!entry || entry.verification.status === 'unsafe') {
      continue;
    }
    const contributions = entry.manifest.uiContributions ?? [];
    for (const contribution of contributions) {
      result.push({
        pluginId: plugin.id,
        pluginName: plugin.name || entry.manifest.name,
        trustStatus: entry.verification.status,
        contribution,
      });
    }
  }
  return result;
}

interface InvokeActionParams {
  readonly isDesktop: boolean;
  readonly runtimeRef: React.MutableRefObject<DesktopRuntime | null>;
  readonly pluginId: string;
  readonly actionKind: 'query' | 'command';
  readonly actionName: string;
  readonly input: Record<string, unknown>;
  readonly executePluginCommand: (options: {
    variables: {
      pluginId: string;
      command: string;
      input: Record<string, unknown>;
    };
  }) => Promise<{ data?: { executePluginCommand?: unknown } | null }>;
}

async function invokePluginAction({
  isDesktop,
  runtimeRef,
  pluginId,
  actionKind,
  actionName,
  input,
  executePluginCommand,
}: InvokeActionParams): Promise<unknown> {
  if (isDesktop) {
    const rt = runtimeRef.current ?? (await acquireSharedDesktopRuntime());
    runtimeRef.current = rt;
    if (actionKind === 'query') {
      return rt.kernel.executeQuery(actionName, input, rt.actor);
    }
    return rt.kernel.executeCommand(actionName, input, rt.actor);
  }

  if (actionKind === 'query') {
    throw new Error(
      'Plugin queries are not supported over the Web GraphQL mutation. Run this action in LogyxCode Desktop.',
    );
  }

  const response = await executePluginCommand({
    variables: { pluginId, command: actionName, input },
  });
  return response.data?.executePluginCommand;
}

export function WorkspacePluginsProvider({
  children,
}: {
  readonly children: React.ReactNode;
}): React.ReactElement {
  const apolloClient = useApolloClient();
  const { workspaceId } = useWorkspace();
  const { data: session } = useSession();
  const [mounted, setMounted] = useState(false);
  const [desktopContributions, setDesktopContributions] = useState<
    ActivePluginUiContribution[]
  >([]);
  const [activeViewState, setActiveViewState] =
    useState<ActivePluginViewState | null>(null);

  const runtimeRef = useRef<DesktopRuntime | null>(null);
  const shownUnsafeNoticesRef = useRef<Set<string>>(new Set());
  const requestSeqRef = useRef(0);
  const activeViewStateRef = useRef<ActivePluginViewState | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    activeViewStateRef.current = activeViewState;
  }, [activeViewState]);

  const isDesktop = mounted && isTauriRuntime();

  const { data: webPluginsData, refetch: refetchWebPlugins } = useQuery(
    InstalledPluginsDocument,
    {
      skip: !mounted || isDesktop || !session?.user,
      fetchPolicy: 'network-only',
    },
  );

  const [executePluginCommand] = useMutation(ExecutePluginCommandDocument);

  useEffect(() => {
    if (!isDesktop) {
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const loadNotices = async (rt: DesktopRuntime): Promise<void> => {
      if (typeof rt.pluginManager.listRemovedUnsafeNotices !== 'function') {
        return;
      }
      try {
        const notices = await rt.pluginManager.listRemovedUnsafeNotices();
        if (cancelled) {
          return;
        }
        for (const notice of notices) {
          const noticeKey = `${notice.pluginId}:${notice.advisoryId}`;
          if (shownUnsafeNoticesRef.current.has(noticeKey)) {
            continue;
          }
          shownUnsafeNoticesRef.current.add(noticeKey);
          toast.warning(
            `Removed unsafe plugin "${notice.pluginName}" (${notice.advisoryId}): ${notice.reason}`,
          );
        }
      } catch {
        // Ignore notice lookup failures so workspace plugins remain usable.
      }
    };

    acquireSharedDesktopRuntime()
      .then((rt) => {
        if (cancelled) {
          return;
        }
        runtimeRef.current = rt;
        setDesktopContributions(rt.pluginManager.getActiveUiContributions());
        void loadNotices(rt);

        unsubscribe = rt.events.subscribe(
          DESKTOP_LOCAL_DATA_CHANGED_EVENT,
          (payload: unknown) => {
            if (!cancelled && isPluginChangePayload(payload)) {
              setDesktopContributions(
                rt.pluginManager.getActiveUiContributions(),
              );
            }
          },
        );
      })
      .catch(() => {
        // Runtime initialization failures are surfaced by the workspace shell.
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [isDesktop]);

  const webContributions = useMemo(
    () => buildWebContributions(webPluginsData?.installedPlugins),
    [webPluginsData?.installedPlugins],
  );

  const contributions = isDesktop ? desktopContributions : webContributions;

  const getSlotContributions = useCallback(
    (slot: PluginUiSlot): ActivePluginUiContribution[] =>
      contributions.filter((item) => item.contribution.slot === slot),
    [contributions],
  );

  const closeActiveView = useCallback((): void => {
    requestSeqRef.current += 1;
    setActiveViewState(null);
  }, []);

  const executeAndDisplay = useCallback(
    async (
      meta: Pick<
        ActivePluginViewState,
        'pluginId' | 'pluginName' | 'trustStatus' | 'context'
      >,
      actionKind: 'query' | 'command',
      actionName: string,
      input: Record<string, unknown>,
      preserveView: boolean,
    ): Promise<void> => {
      requestSeqRef.current += 1;
      const reqId = requestSeqRef.current;

      setActiveViewState((prev) => ({
        pluginId: meta.pluginId,
        pluginName: meta.pluginName,
        trustStatus: meta.trustStatus,
        view: preserveView ? (prev?.view ?? null) : null,
        rawJson: preserveView ? (prev?.rawJson ?? null) : null,
        loading: true,
        error: null,
        context: meta.context,
      }));

      try {
        const result = await invokePluginAction({
          isDesktop,
          runtimeRef,
          pluginId: meta.pluginId,
          actionKind,
          actionName,
          input,
          executePluginCommand,
        });
        if (requestSeqRef.current !== reqId) {
          return;
        }
        if (actionKind === 'command') {
          if (isDesktop && runtimeRef.current) {
            const rt = runtimeRef.current;
            void rt.events
              ?.publish?.(DESKTOP_LOCAL_DATA_CHANGED_EVENT, {
                source: 'plugin',
                workspaceId: rt.workspaceId,
                operation: actionName,
              })
              ?.catch?.(() => undefined);
            rt.vaultBridge?.scheduleWorkspaceMirror?.(rt.workspaceId);
          }
          await apolloClient
            .refetchQueries({ include: 'active' })
            .catch(() => undefined);
        }
        const view = extractPluginUiView(result);
        setActiveViewState({
          pluginId: meta.pluginId,
          pluginName: meta.pluginName,
          trustStatus: meta.trustStatus,
          view,
          rawJson: view ? null : formatRawJson(result),
          loading: false,
          error: null,
          context: meta.context,
        });
      } catch (error) {
        if (requestSeqRef.current !== reqId) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to run plugin action.';
        toast.error(message);
        setActiveViewState((prev) => ({
          pluginId: meta.pluginId,
          pluginName: meta.pluginName,
          trustStatus: meta.trustStatus,
          view: preserveView ? (prev?.view ?? null) : null,
          rawJson: preserveView ? (prev?.rawJson ?? null) : null,
          loading: false,
          error: message,
          context: meta.context,
        }));
      }
    },
    [apolloClient, executePluginCommand, isDesktop],
  );

  const runContribution = useCallback(
    async (
      item: ActivePluginUiContribution,
      ctx?: { projectId?: string | null; documentId?: string | null },
    ): Promise<void> => {
      const context: PluginViewContextTarget = {
        projectId: ctx?.projectId ?? null,
        documentId: ctx?.documentId ?? null,
      };
      const input = buildActionInput(workspaceId, context);
      await executeAndDisplay(
        {
          pluginId: item.pluginId,
          pluginName: item.pluginName,
          trustStatus: item.trustStatus,
          context,
        },
        item.contribution.actionKind,
        item.contribution.actionName,
        input,
        false,
      );
    },
    [executeAndDisplay, workspaceId],
  );

  const runFollowUpAction = useCallback(
    async (
      pluginId: string,
      action: PluginUiFollowUpAction,
    ): Promise<void> => {
      const current = activeViewStateRef.current;
      if (!current || current.pluginId !== pluginId) {
        return;
      }
      const input = buildActionInput(workspaceId, current.context, action.input);
      await executeAndDisplay(
        {
          pluginId: current.pluginId,
          pluginName: current.pluginName,
          trustStatus: current.trustStatus,
          context: current.context,
        },
        action.actionKind,
        action.actionName,
        input,
        true,
      );
    },
    [executeAndDisplay, workspaceId],
  );

  const refresh = useCallback(async (): Promise<void> => {
    if (isDesktop) {
      const rt = runtimeRef.current ?? (await acquireSharedDesktopRuntime());
      runtimeRef.current = rt;
      setDesktopContributions(rt.pluginManager.getActiveUiContributions());
      return;
    }
    if (session?.user) {
      await refetchWebPlugins();
    }
  }, [isDesktop, refetchWebPlugins, session?.user]);

  const value = useMemo<WorkspacePluginsContextValue>(
    () => ({
      getSlotContributions,
      runContribution,
      runFollowUpAction,
      activeViewState,
      closeActiveView,
      refresh,
    }),
    [
      activeViewState,
      closeActiveView,
      getSlotContributions,
      refresh,
      runContribution,
      runFollowUpAction,
    ],
  );

  return (
    <WorkspacePluginsContext.Provider value={value}>
      {children}
    </WorkspacePluginsContext.Provider>
  );
}

export function useWorkspacePlugins(): WorkspacePluginsContextValue {
  return useContext(WorkspacePluginsContext);
}
