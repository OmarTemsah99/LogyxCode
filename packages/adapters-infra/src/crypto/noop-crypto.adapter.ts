import type { CryptoPort, CryptoScope } from '@logyx/core';

export class NoopCryptoAdapter implements CryptoPort {
  public async encryptJson(
    _scope: CryptoScope,
    _scopeId: string,
    _field: string,
    value: unknown,
  ): Promise<unknown> {
    return value;
  }

  public async decryptJson<T = unknown>(
    _scope: CryptoScope,
    _scopeId: string,
    _field: string,
    value: unknown,
  ): Promise<T> {
    return value as T;
  }

  public async encryptText(
    _scope: CryptoScope,
    _scopeId: string,
    _field: string,
    value: string,
  ): Promise<string> {
    return value;
  }

  public async decryptText(
    _scope: CryptoScope,
    _scopeId: string,
    _field: string,
    value: string,
  ): Promise<string> {
    return value;
  }
}
