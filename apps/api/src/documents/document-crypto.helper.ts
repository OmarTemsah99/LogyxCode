import type { TenantCryptoService } from '../common/crypto/tenant-crypto.service.js';

export interface ProjectOrgLookupClient {
  orm?: {
    public?: {
      Project?: {
        where: (filter: { id: string }) => {
          first: () => Promise<{ organizationId?: unknown } | null>;
        };
      };
    };
  };
}

const projectOrgCache = new Map<string, string>();

export async function resolveOrganizationIdForProject(
  client: ProjectOrgLookupClient,
  projectId: string | undefined | null,
): Promise<string | null> {
  if (!projectId) return null;
  const cached = projectOrgCache.get(projectId);
  if (cached) return cached;

  try {
    const project = await client.orm?.public?.Project?.where({
      id: projectId,
    }).first();
    if (project?.organizationId) {
      const orgId = String(project.organizationId);
      projectOrgCache.set(projectId, orgId);
      return orgId;
    }
  } catch {
    // Ignore in partial test mocks
  }
  return null;
}

export async function encryptDocumentWritePayload(
  client: ProjectOrgLookupClient,
  tenantCrypto: TenantCryptoService | undefined,
  projectId: string | undefined | null,
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!tenantCrypto) return data;
  const orgId = await resolveOrganizationIdForProject(client, projectId);
  if (!orgId) return data;

  const next = { ...data };
  if (next.content !== undefined && next.content !== null) {
    next.content = await tenantCrypto.encryptJson(
      'org',
      orgId,
      'Document.content',
      next.content,
    );
  }
  if (typeof next.rawContent === 'string' && next.rawContent.length > 0) {
    next.rawContent = await tenantCrypto.encryptText(
      'org',
      orgId,
      'Document.rawContent',
      next.rawContent,
    );
  }
  return next;
}

export async function decryptDocumentRow<T = Record<string, unknown> | null>(
  client: ProjectOrgLookupClient,
  tenantCrypto: TenantCryptoService | undefined,
  rawRow: T,
): Promise<T> {
  if (!rawRow || typeof rawRow !== 'object' || !tenantCrypto) return rawRow;
  const row = rawRow as Record<string, unknown>;
  const projectId =
    typeof row.projectId === 'string' ? row.projectId : undefined;
  const orgId = await resolveOrganizationIdForProject(client, projectId);
  if (!orgId) return rawRow;

  const content =
    row.content !== undefined && row.content !== null
      ? await tenantCrypto.decryptJson(
          'org',
          orgId,
          'Document.content',
          row.content,
        )
      : row.content;
  const rawContent =
    typeof row.rawContent === 'string'
      ? await tenantCrypto.decryptText(
          'org',
          orgId,
          'Document.rawContent',
          row.rawContent,
        )
      : row.rawContent;

  return {
    ...row,
    content,
    rawContent,
  } as unknown as T;
}
