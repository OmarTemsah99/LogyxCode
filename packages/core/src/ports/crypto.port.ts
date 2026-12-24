export type CryptoScope = 'org' | 'user';

export interface CryptoPort {
  encryptJson(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: unknown,
  ): Promise<unknown>;
  decryptJson<T = unknown>(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: unknown,
  ): Promise<T>;
  encryptText(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: string,
  ): Promise<string>;
  decryptText(
    scope: CryptoScope,
    scopeId: string,
    field: string,
    value: string,
  ): Promise<string>;
}

export interface HmacSignerPort {
  sign(payload: string): Promise<string>;
  verify(payload: string, signature: string): Promise<boolean>;
}
