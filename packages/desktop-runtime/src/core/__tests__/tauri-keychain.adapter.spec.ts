import { describe, expect, it, jest } from '@jest/globals';
import type { TauriInvokeFn } from '../tauri-ipc.js';
import {
  DEFAULT_MASTER_KEY_ACCOUNT,
  TauriKeychainStore,
  WebCryptoAesGcmAdapter,
  isEncryptedJsonEnvelope,
  isEncryptedStringEnvelope,
} from '../tauri-keychain.adapter.js';

const KEY_A = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const KEY_B = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

describe('TauriKeychainStore', () => {
  it('stores, reads, deletes secrets and returns/creates master key', async () => {
    const secrets = new Map<string, string>();
    const invoke = jest.fn<TauriInvokeFn>(async (cmd, args = {}) => {
      const account = String(args.account ?? DEFAULT_MASTER_KEY_ACCOUNT);
      if (cmd === 'keychain_set') {
        secrets.set(account, String(args.secret));
        return undefined;
      }
      if (cmd === 'keychain_get') {
        return secrets.get(account) ?? null;
      }
      if (cmd === 'keychain_delete') {
        return secrets.delete(account);
      }
      if (cmd === 'keychain_get_or_create_master_key') {
        if (!secrets.has(account)) {
          secrets.set(account, KEY_A.toUpperCase());
        }
        return secrets.get(account);
      }
      throw new Error(`Unexpected IPC cmd: ${cmd}`);
    });

    const store = new TauriKeychainStore(invoke);
    expect(await store.get('sync-token')).toBeNull();

    await store.set('sync-token', 'secret-bearer-token');
    expect(await store.get('sync-token')).toBe('secret-bearer-token');

    expect(await store.delete('sync-token')).toBe(true);
    expect(await store.delete('sync-token')).toBe(false);

    const masterKey = await store.getOrCreateMasterKey();
    expect(masterKey).toBe(KEY_A);
    expect(invoke).toHaveBeenCalledWith('keychain_get_or_create_master_key', {
      account: DEFAULT_MASTER_KEY_ACCOUNT,
    });
  });

  it('rejects invalid keychain IPC responses', async () => {
    const invoke = jest.fn<TauriInvokeFn>(async (cmd) => {
      if (cmd === 'keychain_get') {
        return 123;
      }
      return 'too-short';
    });
    const store = new TauriKeychainStore(invoke);

    await expect(store.get('acct')).rejects.toThrow('string or null');
    await expect(store.getOrCreateMasterKey()).rejects.toThrow('64-character hex');
  });
});

describe('WebCryptoAesGcmAdapter', () => {
  it('requires at least one master key source', () => {
    expect(() => new WebCryptoAesGcmAdapter({})).toThrow('requires masterKeyHex');
  });

  it('roundtrips JSON and text envelopes idempotently using Web Crypto AES-256-GCM', async () => {
    const crypto = new WebCryptoAesGcmAdapter({ masterKeyHex: KEY_A });
    const payload = { title: 'Board Card', nested: { count: 42 }, tags: ['local'] };

    const encrypted = await crypto.encryptJson('org', 'org_1', 'BoardElement.data', payload);
    expect(isEncryptedJsonEnvelope(encrypted)).toBe(true);
    expect(JSON.stringify(encrypted)).not.toContain('Board Card');

    const doubleEncrypted = await crypto.encryptJson(
      'org',
      'org_1',
      'BoardElement.data',
      encrypted,
    );
    expect(doubleEncrypted).toEqual(encrypted);

    const decrypted = await crypto.decryptJson<typeof payload>(
      'org',
      'org_1',
      'BoardElement.data',
      encrypted,
    );
    expect(decrypted).toEqual(payload);
    expect(
      await crypto.decryptJson('org', 'org_1', 'BoardElement.data', { plain: true }),
    ).toEqual({ plain: true });

    const text = 'Secret local-first markdown note';
    const encryptedText = await crypto.encryptText('org', 'org_1', 'Document.rawContent', text);
    expect(isEncryptedStringEnvelope(encryptedText)).toBe(true);
    expect(encryptedText).not.toContain(text);
    expect(
      await crypto.encryptText('org', 'org_1', 'Document.rawContent', encryptedText),
    ).toBe(encryptedText);
    expect(
      await crypto.decryptText('org', 'org_1', 'Document.rawContent', encryptedText),
    ).toBe(text);
    expect(await crypto.decryptText('org', 'org_1', 'Document.rawContent', 'plain')).toBe(
      'plain',
    );
  });

  it('enforces AAD isolation across scope, scopeId, field, and master keys', async () => {
    const cryptoA = new WebCryptoAesGcmAdapter({ masterKeyHex: KEY_A });
    const cryptoB = new WebCryptoAesGcmAdapter({ masterKeyHex: KEY_B });

    const encrypted = await cryptoA.encryptJson('org', 'org_1', 'Document.content', {
      ok: true,
    });

    await expect(
      cryptoB.decryptJson('org', 'org_1', 'Document.content', encrypted),
    ).rejects.toThrow();
    await expect(
      cryptoA.decryptJson('org', 'org_2', 'Document.content', encrypted),
    ).rejects.toThrow();
    await expect(
      cryptoA.decryptJson('org', 'org_1', 'Document.other', encrypted),
    ).rejects.toThrow();
    await expect(
      cryptoA.decryptJson('user', 'org_1', 'Document.content', encrypted),
    ).rejects.toThrow();
  });

  it('rejects tampered text envelopes and invalid hex master keys', async () => {
    const crypto = new WebCryptoAesGcmAdapter({ masterKeyHex: KEY_A });
    const enc = await crypto.encryptText('org', 'org_1', 'Document.rawContent', 'hello');
    const parts = enc.split(':');
    parts[4] = globalThis.btoa('0123456789abcdef');
    const tampered = parts.join(':');

    await expect(
      crypto.decryptText('org', 'org_1', 'Document.rawContent', tampered),
    ).rejects.toThrow();

    const badCrypto = new WebCryptoAesGcmAdapter({ masterKeyHex: 'not-hex' });
    await expect(
      badCrypto.encryptText('org', 'org_1', 'Document.rawContent', 'hello'),
    ).rejects.toThrow('64-character hex');
  });

  it('loads the master key lazily from TauriKeychainStore', async () => {
    const invoke = jest.fn<TauriInvokeFn>(async () => KEY_A);
    const keychain = new TauriKeychainStore(invoke);
    const crypto = new WebCryptoAesGcmAdapter({ keychain });

    const encrypted = await crypto.encryptText('user', 'u_1', 'note', 'private');
    expect(await crypto.decryptText('user', 'u_1', 'note', encrypted)).toBe('private');
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
