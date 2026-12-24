import type { CryptoScope } from '@logyx/core';
import {
  isWrappedDekRecord,
  type TenantKeyStore,
  type WrappedDekRecord,
} from '@logyx/adapters-infra/crypto/aes-gcm';
import type { Prisma8Service } from '../prisma8.service.js';

function parseJsonRecord(
  raw: string | null | undefined,
): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export class PrismaTenantKeyStore implements TenantKeyStore {
  constructor(private readonly prisma8: Prisma8Service) {}

  public async getWrappedDek(
    scope: CryptoScope,
    scopeId: string,
  ): Promise<WrappedDekRecord | null> {
    const record =
      scope === 'org'
        ? await this.loadOrgMetadata(scopeId)
        : await this.loadUserSettings(scopeId);
    return isWrappedDekRecord(record.encryption) ? record.encryption : null;
  }

  public async saveWrappedDek(
    scope: CryptoScope,
    scopeId: string,
    record: WrappedDekRecord,
  ): Promise<void> {
    if (scope === 'org') {
      const org = await this.prisma8.orm.public.Organization.first({
        id: scopeId,
      });
      if (!org) {
        return;
      }
      const metadata = parseJsonRecord(org.metadata);
      await this.prisma8.orm.public.Organization.where({ id: scopeId }).updateFirst({
        metadata: JSON.stringify({ ...metadata, encryption: record }),
      });
      return;
    }

    const user = await this.prisma8.orm.public.User.first({ id: scopeId });
    if (!user) {
      return;
    }
    const settings = parseJsonRecord(user.settings);
    await this.prisma8.orm.public.User.where({ id: scopeId }).updateFirst({
      settings: JSON.stringify({ ...settings, encryption: record }),
    });
  }

  private async loadOrgMetadata(
    organizationId: string,
  ): Promise<Record<string, unknown>> {
    const org = await this.prisma8.orm.public.Organization.first({
      id: organizationId,
    });
    return parseJsonRecord(org?.metadata);
  }

  private async loadUserSettings(
    userId: string,
  ): Promise<Record<string, unknown>> {
    const user = await this.prisma8.orm.public.User.first({ id: userId });
    return parseJsonRecord(user?.settings);
  }
}
