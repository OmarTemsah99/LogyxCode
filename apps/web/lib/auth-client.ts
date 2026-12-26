// auth-client.ts
import { useCallback, useEffect, useState } from 'react';
import { createAuthClient } from 'better-auth/react';
import { organizationClient } from 'better-auth/client/plugins';
import { getApiUrl } from './env';
import {
  DEFAULT_SYNC_TOKEN_ACCOUNT,
  acquireSharedDesktopRuntime,
  getLocalSessionSnapshot,
  isTauriRuntime,
  normalizeBearerToken,
  normalizeServerOrigin,
  type DesktopRuntime,
  type LocalSessionSnapshot,
} from './desktop-runtime';
// Explicitly import types to satisfy TS2742 portability error
import type { PathToObject, AuthQueryAtom } from 'better-auth/client';

const baseAuthClient = createAuthClient({
  baseURL: `${getApiUrl()}/api/auth`,
  fetchOptions: {
    credentials: 'include', // ← critical for cross-origin cookies
  },
  plugins: [organizationClient()],
});

type LocalSessionData = Omit<LocalSessionSnapshot, 'user'> & {
  user: Omit<LocalSessionSnapshot['user'], 'image'> & {
    image: string | null;
    settings?: string | null;
  };
};

type LocalError = { message: string };

interface LocalOrgCreateInput {
  name: string;
  slug: string;
  logo?: string | null;
  metadata?: Record<string, unknown> | string | null;
}

interface LocalOrgUpdateInput {
  organizationId?: string;
  data: {
    name?: string;
    slug?: string;
    logo?: string | null;
    metadata?: Record<string, unknown> | string | null;
  };
}

interface LocalUpdateUserInput {
  name?: string | null;
  email?: string;
  image?: string | null;
  settings?: string | null;
}

let cachedLocalSession: LocalSessionData | null = null;
let inflightSessionLoad: Promise<LocalSessionData> | null = null;
const sessionListeners = new Set<(session: LocalSessionData | null) => void>();

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function serializeMetadata(
  metadata: Record<string, unknown> | string | null | undefined,
): string | null {
  if (metadata === undefined || metadata === null) {
    return null;
  }
  return typeof metadata === 'string' ? metadata : JSON.stringify(metadata);
}

function generateLocalId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function notifySessionListeners(snapshot: LocalSessionData | null): void {
  cachedLocalSession = snapshot;
  for (const listener of sessionListeners) {
    listener(snapshot);
  }
}

async function buildLocalSession(
  runtime: DesktopRuntime,
): Promise<LocalSessionData> {
  const base = getLocalSessionSnapshot(runtime);
  const storedUser = await runtime.persistence.repositories.users.findById(
    runtime.userId,
  );
  if (!storedUser) {
    return base;
  }
  return {
    ...base,
    user: {
      ...base.user,
      name: storedUser.name ?? base.user.name,
      email: storedUser.email || base.user.email,
      image: storedUser.image ?? null,
      settings: storedUser.settings ?? null,
      updatedAt: storedUser.updatedAt,
    },
  };
}

async function loadLocalSession(force = false): Promise<LocalSessionData> {
  if (!force && cachedLocalSession) {
    return cachedLocalSession;
  }
  if (!force && inflightSessionLoad) {
    return inflightSessionLoad;
  }
  const task = acquireSharedDesktopRuntime()
    .then((runtime) => buildLocalSession(runtime))
    .then((snapshot) => {
      notifySessionListeners(snapshot);
      return snapshot;
    })
    .finally(() => {
      inflightSessionLoad = null;
    });
  inflightSessionLoad = task;
  return task;
}

function useLocalSession(): ReturnType<typeof baseAuthClient.useSession> {
  const [data, setData] = useState<LocalSessionData | null>(cachedLocalSession);
  const [isPending, setIsPending] = useState<boolean>(
    cachedLocalSession === null,
  );
  const [error, setError] = useState<LocalError | null>(null);

  const refetch = useCallback(async () => {
    setIsPending(true);
    try {
      const snapshot = await loadLocalSession(true);
      setData(snapshot);
      setError(null);
    } catch (err) {
      setError({
        message: toErrorMessage(err, 'Failed to load local desktop session'),
      });
    } finally {
      setIsPending(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const listener = (next: LocalSessionData | null): void => {
      if (!active) return;
      setData(next);
      setError(null);
      setIsPending(false);
    };
    sessionListeners.add(listener);

    if (!cachedLocalSession) {
      loadLocalSession()
        .then((snapshot) => {
          if (!active) return;
          setData(snapshot);
          setError(null);
          setIsPending(false);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError({
            message: toErrorMessage(
              err,
              'Failed to initialize local desktop session',
            ),
          });
          setIsPending(false);
        });
    }

    return () => {
      active = false;
      sessionListeners.delete(listener);
    };
  }, []);

  return {
    data,
    isPending,
    isRefetching: false,
    error,
    refetch,
  } as unknown as ReturnType<typeof baseAuthClient.useSession>;
}

function cloudOnlyError(action: string): {
  data: null;
  error: LocalError;
} {
  return {
    data: null,
    error: { message: `${action} requires LogyxCode Cloud sync.` },
  };
}

async function createLocalOrganization(input: LocalOrgCreateInput) {
  try {
    const runtime = await acquireSharedDesktopRuntime();
    const id = generateLocalId('org');
    const memberId = generateLocalId('mem');
    const nowIso = new Date().toISOString();
    const metadata = serializeMetadata(input.metadata);
    const logo = input.logo ?? null;

    await runtime.persistence.unitOfWork.run(async () => {
      await runtime.executor.execute(
        `INSERT INTO "Organization" ("id", "name", "slug", "logo", "metadata", "createdAt")
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, input.name, input.slug, logo, metadata, nowIso],
      );
      await runtime.executor.execute(
        `INSERT INTO "Member" ("id", "organizationId", "userId", "email", "role", "createdAt")
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          memberId,
          id,
          runtime.userId,
          cachedLocalSession?.user.email ?? runtime.actor.email ?? null,
          'owner',
          nowIso,
        ],
      );
    });

    const created =
      await runtime.persistence.repositories.organizations.findById(id);
    if (!created) {
      return {
        data: null,
        error: { message: 'Failed to read newly created local workspace' },
      };
    }
    return { data: created, error: null };
  } catch (err) {
    const message = toErrorMessage(err, 'Failed to create local workspace');
    const friendly = message.toLowerCase().includes('unique')
      ? 'A workspace with this slug already exists.'
      : message;
    return { data: null, error: { message: friendly } };
  }
}

async function updateLocalOrganization(input: LocalOrgUpdateInput) {
  try {
    const runtime = await acquireSharedDesktopRuntime();
    const targetId = input.organizationId ?? runtime.workspaceId;
    const setClauses: string[] = [];
    const params: Array<string | null> = [];

    if (input.data.name !== undefined) {
      setClauses.push('"name" = ?');
      params.push(input.data.name);
    }
    if (input.data.slug !== undefined) {
      setClauses.push('"slug" = ?');
      params.push(input.data.slug);
    }
    if (input.data.logo !== undefined) {
      setClauses.push('"logo" = ?');
      params.push(input.data.logo);
    }
    if (input.data.metadata !== undefined) {
      setClauses.push('"metadata" = ?');
      params.push(serializeMetadata(input.data.metadata));
    }

    if (setClauses.length > 0) {
      params.push(targetId);
      await runtime.executor.execute(
        `UPDATE "Organization" SET ${setClauses.join(', ')} WHERE "id" = ?`,
        params,
      );
    }

    const updated =
      await runtime.persistence.repositories.organizations.findById(targetId);
    if (!updated) {
      return { data: null, error: { message: 'Workspace not found' } };
    }
    return { data: updated, error: null };
  } catch (err) {
    return {
      data: null,
      error: { message: toErrorMessage(err, 'Failed to update workspace') },
    };
  }
}

async function updateLocalUser(patch: LocalUpdateUserInput) {
  try {
    const runtime = await acquireSharedDesktopRuntime();
    await runtime.kernel.executeCommand(
      'users.updateSelf',
      {
        id: runtime.userId,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.email !== undefined ? { email: patch.email } : {}),
        ...(patch.image !== undefined ? { image: patch.image } : {}),
        ...(patch.settings !== undefined ? { settings: patch.settings } : {}),
      },
      runtime.actor,
    );
    if (patch.email !== undefined) {
      await runtime.executor.execute(
        `UPDATE "Member" SET "email" = ? WHERE "userId" = ?`,
        [patch.email, runtime.userId],
      );
    }
    const snapshot = await buildLocalSession(runtime);
    notifySessionListeners(snapshot);
    return { data: { status: true }, error: null };
  } catch (err) {
    return {
      data: null,
      error: { message: toErrorMessage(err, 'Failed to update local profile') },
    };
  }
}

async function callRemoteOrgAuth<TData = Record<string, unknown>>(
  actionLabel: string,
  path: string,
  options: {
    readonly method: 'GET' | 'POST';
    readonly body?: Record<string, unknown>;
    readonly emptyOnUnlinkedOrApiKey?: boolean;
  },
): Promise<{ data: TData | null; error: LocalError | null }> {
  try {
    const runtime = await acquireSharedDesktopRuntime();
    const [config, rawToken] = await Promise.all([
      runtime.getSyncConfig(),
      runtime.keychain.get(DEFAULT_SYNC_TOKEN_ACCOUNT),
    ]);
    const token = rawToken ? normalizeBearerToken(rawToken) : '';
    if (!config.cloudWorkspaceId || !config.serverUrl.trim() || !token) {
      if (options.emptyOnUnlinkedOrApiKey) {
        return { data: [] as unknown as TData, error: null };
      }
      return cloudOnlyError(actionLabel);
    }
    if (token.startsWith('lyx_live_')) {
      if (options.emptyOnUnlinkedOrApiKey) {
        return { data: [] as unknown as TData, error: null };
      }
      return {
        data: null,
        error: {
          message:
            'Managing invitations and member roles requires signing in with Email & Password or a session Bearer token (API keys do not have Better Auth organization-admin access).',
        },
      };
    }

    const { origin } = normalizeServerOrigin(config.serverUrl);
    let nextBody = options.body;
    if (
      nextBody &&
      typeof nextBody.organizationId === 'string' &&
      nextBody.organizationId === runtime.workspaceId
    ) {
      nextBody = { ...nextBody, organizationId: config.cloudWorkspaceId };
    }

    const response = await runtime.remoteFetch(
      `${origin}/api/auth/organization/${path}`,
      {
        method: options.method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        ...(options.method === 'POST' && nextBody
          ? { body: JSON.stringify(nextBody) }
          : {}),
      },
    );
    const parsed = (await response.json().catch(() => null)) as
      | (TData & { message?: unknown; error?: unknown })
      | null;
    if (!response.ok) {
      const msg =
        (parsed && typeof parsed.message === 'string' && parsed.message) ||
        (parsed && typeof parsed.error === 'string' && parsed.error) ||
        `Request failed with HTTP ${response.status}.`;
      return { data: null, error: { message: msg } };
    }
    return { data: parsed, error: null };
  } catch (err) {
    return {
      data: null,
      error: { message: toErrorMessage(err, `${actionLabel} failed`) },
    };
  }
}

function createDesktopAuthClient(): typeof baseAuthClient {
  const localOrganization = {
    ...baseAuthClient.organization,
    list: async () => {
      try {
        const runtime = await acquireSharedDesktopRuntime();
        const orgs =
          await runtime.persistence.repositories.organizations.listByUserId(
            runtime.userId,
          );
        return { data: orgs, error: null };
      } catch (err) {
        return {
          data: null,
          error: {
            message: toErrorMessage(err, 'Failed to list local workspaces'),
          },
        };
      }
    },
    create: createLocalOrganization,
    update: updateLocalOrganization,
    listUserInvitations: async () =>
      callRemoteOrgAuth<unknown[]>(
        'Listing invitations',
        'list-user-invitations',
        { method: 'GET', emptyOnUnlinkedOrApiKey: true },
      ),
    inviteMember: async (input: Record<string, unknown>) =>
      callRemoteOrgAuth('Inviting members', 'invite-member', {
        method: 'POST',
        body: input,
      }),
    updateMemberRole: async (input: Record<string, unknown>) =>
      callRemoteOrgAuth('Managing member roles', 'update-member-role', {
        method: 'POST',
        body: input,
      }),
    removeMember: async (input: Record<string, unknown>) =>
      callRemoteOrgAuth('Removing members', 'remove-member', {
        method: 'POST',
        body: input,
      }),
    acceptInvitation: async (input: Record<string, unknown>) =>
      callRemoteOrgAuth('Workspace invitations', 'accept-invitation', {
        method: 'POST',
        body: input,
      }),
    rejectInvitation: async (input: Record<string, unknown>) =>
      callRemoteOrgAuth('Workspace invitations', 'reject-invitation', {
        method: 'POST',
        body: input,
      }),
  };

  return {
    ...baseAuthClient,
    useSession: useLocalSession,
    getSession: async () => {
      try {
        const snapshot = await loadLocalSession();
        return { data: snapshot, error: null };
      } catch (err) {
        return {
          data: null,
          error: {
            message: toErrorMessage(err, 'Failed to get local desktop session'),
          },
        };
      }
    },
    updateUser: updateLocalUser,
    changeEmail: async (input: { newEmail: string; callbackURL?: string }) => {
      const normalized = input.newEmail.trim().toLowerCase();
      if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        return {
          data: null,
          error: { message: 'Please enter a valid email address.' },
        };
      }
      return updateLocalUser({ email: normalized });
    },
    signOut: async () => ({ data: { success: true }, error: null }),
    organization: localOrganization,
  } as unknown as typeof baseAuthClient;
}

export const authClient: typeof baseAuthClient = isTauriRuntime()
  ? createDesktopAuthClient()
  : baseAuthClient;

export const { signIn, signUp, signOut, useSession } = authClient;

export async function refreshLocalSession(): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await loadLocalSession(true);
}

// Export types to satisfy linter and keep them in scope for TS naming
export type { PathToObject, AuthQueryAtom };
