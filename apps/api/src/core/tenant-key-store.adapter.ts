import type { CoreRepositories, CryptoScope } from '@logyx/core';
import {
  isWrappedDekRecord,
  type TenantKeyStore,
  type WrappedDekRecord,
} from '@logyx/adapters-infra/crypto/aes-gcm';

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

export class CoreTenantKeyStore implements TenantKeyStore {
  constructor(private readonly repos: CoreRepositories) {}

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
      const org = await this.repos.organizations.findById(scopeId);
      if (!org) {
        return;
      }
      const metadata = parseJsonRecord(org.metadata);
      await this.repos.organizations.updateMetadata(
        scopeId,
        JSON.stringify({ ...metadata, encryption: record }),
      );
      return;
    }

    const user = await this.repos.users.findById(scopeId);
    if (!user) {
      return;
    }
    const settings = parseJsonRecord(user.settings);
    await this.repos.users.update(scopeId, {
      settings: JSON.stringify({ ...settings, encryption: record }),
    });
  }

  private async loadOrgMetadata(
    organizationId: string,
  ): Promise<Record<string, unknown>> {
    const org = await this.repos.organizations.findById(organizationId);
    return parseJsonRecord(org?.metadata);
  }

  private async loadUserSettings(
    userId: string,
  ): Promise<Record<string, unknown>> {
    const user = await this.repos.users.findById(userId);
    return parseJsonRecord(user?.settings);
  }
}
