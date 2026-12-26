import type {
  SyncChangeEntity,
  SyncPullResult,
  SyncPushMutationInput,
  SyncPushResult,
  SyncRemoteTransport,
  SyncStatusResult,
  WorkspaceClaimResult,
  WorkspaceClaimSnapshot,
} from '@logyx/core';

import {
  normalizeBearerToken,
  normalizeServerOrigin,
} from './cloud-auth.client.js';

export const LOCAL_GRAPHQL_ENDPOINT = 'http://localhost:8000/graphql';
export const CLOUD_GRAPHQL_ENDPOINT = 'https://api.logyxcode.dev/graphql';

const PUSH_SYNC_MUTATIONS_DOCUMENT = `
  mutation PushSyncMutations($input: PushSyncMutationsInput!) {
    pushSyncMutations(input: $input) {
      workspaceId
      deviceId
      cursorSeq
      results {
        mutationId
        entityType
        entityId
        status
        resolution
        seq
        serverVersion
        resolvedPayload
      }
    }
  }
`;

const PULL_SYNC_CHANGES_DOCUMENT = `
  query PullSyncChanges($workspaceId: String!, $deviceId: String!, $sinceSeq: Int, $limit: Int) {
    pullSyncChanges(workspaceId: $workspaceId, deviceId: $deviceId, sinceSeq: $sinceSeq, limit: $limit) {
      workspaceId
      deviceId
      nextSeq
      hasMore
      changes {
        id
        workspaceId
        seq
        entityType
        entityId
        operation
        payload
        mutationId
        deviceId
        actorId
        baseVersion
        serverVersion
        createdAt
      }
    }
  }
`;

const SYNC_STATUS_DOCUMENT = `
  query SyncStatus($workspaceId: String!, $deviceId: String!) {
    syncStatus(workspaceId: $workspaceId, deviceId: $deviceId) {
      workspaceId
      deviceId
      latestServerSeq
      deviceLastSeq
      pendingOutboxCount
      lastPulledAt
      lastPushedAt
    }
  }
`;

const CLAIM_LOCAL_WORKSPACE_DOCUMENT = `
  mutation ClaimLocalWorkspace($input: ClaimLocalWorkspaceInput!) {
    claimLocalWorkspace(input: $input) {
      localWorkspaceId
      cloudWorkspaceId
      localUserId
      cloudUserId
      deviceId
      cursorSeq
      remappedCounts
    }
  }
`;

const EXPORT_WORKSPACE_SNAPSHOT_DOCUMENT = `
  query ExportWorkspaceSnapshot($workspaceId: String!) {
    exportWorkspaceSnapshot(workspaceId: $workspaceId)
  }
`;

const GET_UPLOAD_URL_DOCUMENT = `
  mutation GetRemoteUploadUrl(
    $filename: String!
    $mimeType: String!
    $size: Int!
    $context: UploadContext!
    $workspaceId: String
  ) {
    getUploadUrl(
      filename: $filename
      mimeType: $mimeType
      size: $size
      context: $context
      workspaceId: $workspaceId
    ) {
      uploadUrl
      key
      token
    }
  }
`;

export interface GraphQLSyncTransportOptions {
  readonly endpoint: string;
  readonly getBearerToken?: () => Promise<string | null> | string | null;
  readonly fetchImpl?: typeof fetch;
}

export interface ClaimLocalWorkspaceParams {
  readonly localWorkspaceId: string;
  readonly cloudWorkspaceId: string;
  readonly localUserId: string;
  readonly deviceId: string;
  readonly snapshot: WorkspaceClaimSnapshot;
}

export interface GetRemoteUploadUrlInput {
  readonly filename: string;
  readonly mimeType: string;
  readonly size: number;
  readonly context: string;
  readonly workspaceId?: string;
}

export interface RemoteSignedUploadResult {
  readonly uploadUrl: string;
  readonly key: string;
  readonly token: string;
}

interface GraphQLResponseEnvelope<TData> {
  readonly data?: TData | null;
  readonly errors?: ReadonlyArray<{ readonly message?: string }>;
}

interface RawSyncChange extends Omit<SyncChangeEntity, 'createdAt'> {
  readonly createdAt: string | Date;
}

interface RawSyncPullResult extends Omit<SyncPullResult, 'changes'> {
  readonly changes: RawSyncChange[];
}

interface RawSyncStatusResult
  extends Omit<SyncStatusResult, 'lastPulledAt' | 'lastPushedAt'> {
  readonly lastPulledAt: string | Date | null;
  readonly lastPushedAt: string | Date | null;
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

function toNullableDate(value: string | Date | null): Date | null {
  return value === null ? null : toDate(value);
}

function sanitizeMutations(
  mutations: readonly SyncPushMutationInput[],
): SyncPushMutationInput[] {
  return mutations.map((mutation) => ({
    mutationId: mutation.mutationId,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    operation: mutation.operation,
    payload: mutation.payload,
    ...(mutation.baseVersion !== undefined
      ? { baseVersion: mutation.baseVersion }
      : {}),
    ...(mutation.clientUpdatedAt !== undefined
      ? { clientUpdatedAt: mutation.clientUpdatedAt }
      : {}),
  }));
}

export class GraphQLSyncTransport implements SyncRemoteTransport {
  private readonly fetchImpl: typeof fetch;
  private readonly normalizedEndpoint: string;

  constructor(private readonly options: GraphQLSyncTransportOptions) {
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    try {
      this.normalizedEndpoint = normalizeServerOrigin(
        options.endpoint,
      ).graphqlEndpoint;
    } catch {
      this.normalizedEndpoint = options.endpoint;
    }
  }

  public get endpoint(): string {
    return this.normalizedEndpoint;
  }

  public async push(input: {
    workspaceId: string;
    deviceId: string;
    mutations: SyncPushMutationInput[];
  }): Promise<SyncPushResult> {
    const data = await this.execute<{ pushSyncMutations: SyncPushResult }>(
      PUSH_SYNC_MUTATIONS_DOCUMENT,
      {
        input: {
          workspaceId: input.workspaceId,
          deviceId: input.deviceId,
          mutations: sanitizeMutations(input.mutations),
        },
      },
    );
    return data.pushSyncMutations;
  }

  public async pull(input: {
    workspaceId: string;
    deviceId: string;
    sinceSeq: number;
    limit?: number;
  }): Promise<SyncPullResult> {
    const data = await this.execute<{ pullSyncChanges: RawSyncPullResult }>(
      PULL_SYNC_CHANGES_DOCUMENT,
      {
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        sinceSeq: input.sinceSeq,
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
      },
    );
    const raw = data.pullSyncChanges;
    return {
      workspaceId: raw.workspaceId,
      deviceId: raw.deviceId,
      nextSeq: raw.nextSeq,
      hasMore: raw.hasMore,
      changes: raw.changes.map((change) => ({
        ...change,
        createdAt: toDate(change.createdAt),
      })),
    };
  }

  public async syncStatus(input: {
    workspaceId: string;
    deviceId: string;
  }): Promise<SyncStatusResult> {
    const data = await this.execute<{ syncStatus: RawSyncStatusResult }>(
      SYNC_STATUS_DOCUMENT,
      {
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
      },
    );
    const raw = data.syncStatus;
    return {
      ...raw,
      lastPulledAt: toNullableDate(raw.lastPulledAt),
      lastPushedAt: toNullableDate(raw.lastPushedAt),
    };
  }

  public async claimLocalWorkspace(
    input: ClaimLocalWorkspaceParams,
  ): Promise<WorkspaceClaimResult> {
    const data = await this.execute<{
      claimLocalWorkspace: WorkspaceClaimResult;
    }>(CLAIM_LOCAL_WORKSPACE_DOCUMENT, { input });
    return data.claimLocalWorkspace;
  }

  public async exportWorkspaceSnapshot(
    workspaceId: string,
  ): Promise<WorkspaceClaimSnapshot> {
    const data = await this.execute<{
      exportWorkspaceSnapshot: WorkspaceClaimSnapshot;
    }>(EXPORT_WORKSPACE_SNAPSHOT_DOCUMENT, { workspaceId });
    return data.exportWorkspaceSnapshot;
  }

  public async getUploadUrl(
    input: GetRemoteUploadUrlInput,
  ): Promise<RemoteSignedUploadResult> {
    const data = await this.execute<{
      getUploadUrl: RemoteSignedUploadResult;
    }>(GET_UPLOAD_URL_DOCUMENT, {
      filename: input.filename,
      mimeType: input.mimeType,
      size: input.size,
      context: input.context,
      ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
    });
    return data.getUploadUrl;
  }

  private async execute<TData>(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<TData> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    const token = await this.options.getBearerToken?.();
    const normalizedToken = token ? normalizeBearerToken(token) : '';
    if (normalizedToken.length > 0) {
      headers.authorization = `Bearer ${normalizedToken}`;
    }

    const response = await this.fetchImpl(this.normalizedEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      throw new Error(
        `Sync GraphQL request failed with HTTP ${response.status}`,
      );
    }

    const body = (await response.json()) as GraphQLResponseEnvelope<TData>;
    if (body.errors && body.errors.length > 0) {
      const messages = body.errors
        .map((err) => err.message ?? 'Unknown GraphQL error')
        .join('; ');
      throw new Error(`Sync GraphQL error: ${messages}`);
    }
    if (!body.data) {
      throw new Error('Sync GraphQL response did not contain data');
    }
    return body.data;
  }
}
