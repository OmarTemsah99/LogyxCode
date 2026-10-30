import type { Prisma8Service } from '../prisma8.service.js';
import type { TenantCryptoService } from '../common/crypto/tenant-crypto.service.js';
import type { EncryptionScope } from '../common/crypto/envelope-cipher.js';
import type { ThoughtsBoardRecord } from '../thoughts-board/thoughts-board.service.js';
import { resolveOrganizationIdForProject } from '../documents/document-crypto.helper.js';

export interface ResolvedBoardScope {
  readonly scope: EncryptionScope;
  readonly tenantId: string;
}

export async function resolveBoardTenantScope(
  prisma8: Prisma8Service,
  board: ThoughtsBoardRecord,
): Promise<ResolvedBoardScope | null> {
  if (board.projectId) {
    const orgId = await resolveOrganizationIdForProject(
      prisma8,
      board.projectId,
    );
    if (orgId) {
      return { scope: 'org', tenantId: orgId };
    }
  }
  if (board.userId) {
    return { scope: 'user', tenantId: board.userId };
  }
  return null;
}

export async function encryptBoardElementData(
  tenantCrypto: TenantCryptoService | undefined,
  resolved: ResolvedBoardScope | null,
  data: Record<string, unknown>,
): Promise<unknown> {
  if (!tenantCrypto || !resolved) return data;
  return tenantCrypto.encryptJson(
    resolved.scope,
    resolved.tenantId,
    'BoardElement.data',
    data,
  );
}

export async function decryptBoardElementData(
  tenantCrypto: TenantCryptoService | undefined,
  resolved: ResolvedBoardScope | null,
  rawData: unknown,
): Promise<Record<string, unknown>> {
  if (!tenantCrypto || !resolved) {
    return rawData && typeof rawData === 'object'
      ? (rawData as Record<string, unknown>)
      : {};
  }
  const decrypted = await tenantCrypto.decryptJson<Record<string, unknown>>(
    resolved.scope,
    resolved.tenantId,
    'BoardElement.data',
    rawData,
  );
  return decrypted && typeof decrypted === 'object' ? decrypted : {};
}
