import { webcrypto } from 'crypto';
import { TextDecoder, TextEncoder } from 'util';
import {
  consumePlaygroundPendingWorkspaceImport,
  createEncryptedShareHash,
  decryptDualSlotVault,
  decryptShareHashScene,
  encryptWithDualSlotVault,
  isDualSlotVaultEnvelope,
  loadPlaygroundSceneLocally,
  markPlaygroundPendingWorkspaceImport,
  savePlaygroundSceneLocally,
} from './client-e2ee';

Object.defineProperty(globalThis, 'crypto', {
  value: webcrypto,
  configurable: true,
});
Object.defineProperty(globalThis, 'TextEncoder', {
  value: TextEncoder,
  configurable: true,
});
Object.defineProperty(globalThis, 'TextDecoder', {
  value: TextDecoder,
  configurable: true,
});

describe('client-e2ee (Dual-Key Slot Vault & Excalidraw-Style Zero-Login Persistence/Sharing)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('should encrypt content with Dual-Slot Vault and unlock via EITHER passphrase OR Emergency Recovery Key', async () => {
    const secretDoc = {
      title: 'Zero-Knowledge Architecture RFC',
      blocks: [{ id: '1', text: 'Encrypted in browser' }],
    };

    const { envelope, recoveryKey } = await encryptWithDualSlotVault(
      secretDoc,
      'correct-horse-battery-staple',
    );

    expect(isDualSlotVaultEnvelope(envelope)).toBe(true);
    expect(recoveryKey.startsWith('lyx-rec-')).toBe(true);
    expect(JSON.stringify(envelope)).not.toContain('Encrypted in browser');

    // 1. Unlock with primary passphrase
    const unlockedByPassphrase = await decryptDualSlotVault<typeof secretDoc>(
      envelope,
      'correct-horse-battery-staple',
    );
    expect(unlockedByPassphrase).toEqual(secretDoc);

    // 2. Unlock with Emergency Recovery Key (when developer/user forgets passphrase)
    const unlockedByRecovery = await decryptDualSlotVault<typeof secretDoc>(
      envelope,
      recoveryKey,
    );
    expect(unlockedByRecovery).toEqual(secretDoc);

    // 3. Reject wrong passphrase
    await expect(
      decryptDualSlotVault(envelope, 'wrong-passphrase'),
    ).rejects.toThrow();
  });

  it('should generate and decrypt Excalidraw-style #hash zero-knowledge share links', async () => {
    const sceneJson = JSON.stringify({
      schemaVersion: 1,
      elements: [{ id: 'fokera-1', type: 'card', title: 'Shared Node' }],
    });

    const hash = await createEncryptedShareHash(sceneJson);
    expect(hash.startsWith('#scene=')).toBe(true);
    expect(hash).toContain('&key=');
    expect(hash).not.toContain('Shared Node');

    const restored = await decryptShareHashScene(hash);
    expect(restored).toBe(sceneJson);
  });

  it('should persist playground scenes locally without login and queue workspace import handoff', () => {
    const sampleScene = '{"schemaVersion":1,"elements":[{"id":"c1"}]}';
    savePlaygroundSceneLocally(sampleScene, 'dark');

    const loaded = loadPlaygroundSceneLocally();
    expect(loaded?.sceneJson).toBe(sampleScene);
    expect(loaded?.theme).toBe('dark');

    markPlaygroundPendingWorkspaceImport(sampleScene);
    expect(consumePlaygroundPendingWorkspaceImport()).toBe(sampleScene);
    expect(consumePlaygroundPendingWorkspaceImport()).toBeNull();
  });
});
