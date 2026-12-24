import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { NotFoundError, ValidationError, type ClockPort } from '@logyx/core';
import { LocalFsBlobAdapter } from '../blobs/local-fs.js';
import { MemoryBlobAdapter } from '../blobs/memory.js';

function createFakeClock(initialMs: number): { clock: ClockPort; advance: (ms: number) => void } {
  let currentMs = initialMs;
  return {
    clock: {
      now: () => new Date(currentMs),
    },
    advance: (ms: number) => {
      currentMs += ms;
    },
  };
}

describe('LocalFsBlobAdapter', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'logyx-blob-test-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('stores, downloads, overwrites, and deletes objects atomically', async () => {
    const adapter = new LocalFsBlobAdapter({
      rootDir: tempRoot,
      baseUrl: 'http://localhost:8000/blobs/',
      signingSecret: 'test-signing-secret',
    });

    const data = new TextEncoder().encode('hello local blob');
    await adapter.putObject('attachments', 'user-1/notes/a.txt', data, 'text/plain');

    const downloaded = await adapter.downloadObject('attachments', 'user-1/notes/a.txt');
    expect(new TextDecoder().decode(downloaded)).toBe('hello local blob');
    expect(adapter.getPublicUrl('attachments', 'user-1/notes/a.txt')).toBe(
      'http://localhost:8000/blobs/attachments/user-1/notes/a.txt',
    );

    const updated = new TextEncoder().encode('updated payload');
    await adapter.putObject('attachments', 'user-1/notes/a.txt', updated, 'text/plain');
    expect(new TextDecoder().decode(await adapter.downloadObject('attachments', 'user-1/notes/a.txt'))).toBe(
      'updated payload',
    );

    await adapter.deleteObjects('attachments', ['user-1/notes/a.txt', 'user-1/notes/missing.txt']);
    await expect(
      adapter.downloadObject('attachments', 'user-1/notes/a.txt'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects path-traversal attempts across bucket and key operations', async () => {
    const adapter = new LocalFsBlobAdapter({
      rootDir: tempRoot,
      signingSecret: 'test-signing-secret',
    });
    const bytes = new Uint8Array([1, 2, 3]);

    const maliciousKeys = [
      '../escape.txt',
      'a/../../escape.txt',
      '/etc/passwd',
      'a\\b.txt',
      'bad\0key.txt',
      '',
      '.',
    ];
    for (const key of maliciousKeys) {
      await expect(adapter.putObject('attachments', key, bytes, 'application/octet-stream')).rejects.toBeInstanceOf(
        ValidationError,
      );
      await expect(adapter.downloadObject('attachments', key)).rejects.toBeInstanceOf(ValidationError);
      await expect(adapter.createSignedUpload('attachments', key)).rejects.toBeInstanceOf(ValidationError);
      expect(() => adapter.getPublicUrl('attachments', key)).toThrow(ValidationError);
    }

    await expect(adapter.deleteObjects('attachments', ['valid.txt', '../evil.txt'])).rejects.toBeInstanceOf(
      ValidationError,
    );

    const maliciousBuckets = ['../outside', 'a/b', 'a\\b', '.', '..', '', 'bad\0bucket'];
    for (const bucket of maliciousBuckets) {
      await expect(adapter.putObject(bucket, 'file.txt', bytes, 'application/octet-stream')).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
  });

  it('signs upload tokens with HMAC-SHA256 and rejects tampering, wrong scope, and expiry', async () => {
    const { clock, advance } = createFakeClock(1_700_000_000_000);
    const adapter = new LocalFsBlobAdapter({
      rootDir: tempRoot,
      signingSecret: 'super-secret-hmac-key',
      tokenTtlMs: 60_000,
      clock,
    });

    const signed = await adapter.createSignedUpload('editor-uploads', 'user-1/pic.png');
    expect(signed.uploadUrl).toContain('token=');
    expect(adapter.verifyUploadToken('editor-uploads', 'user-1/pic.png', signed.token)).toBe(true);

    // Wrong bucket or key
    expect(adapter.verifyUploadToken('avatars', 'user-1/pic.png', signed.token)).toBe(false);
    expect(adapter.verifyUploadToken('editor-uploads', 'user-2/pic.png', signed.token)).toBe(false);
    // Traversal rejected cleanly
    expect(adapter.verifyUploadToken('editor-uploads', '../secret.png', signed.token)).toBe(false);

    // Tampered token signature and expiry
    const [exp, sig] = signed.token.split('.');
    const flipped = `${sig?.[0] === 'a' ? 'b' : 'a'}${sig?.slice(1) ?? ''}`;
    expect(adapter.verifyUploadToken('editor-uploads', 'user-1/pic.png', `${exp}.${flipped}`)).toBe(false);
    expect(adapter.verifyUploadToken('editor-uploads', 'user-1/pic.png', `${Number(exp) + 1}.${sig}`)).toBe(false);
    expect(adapter.verifyUploadToken('editor-uploads', 'user-1/pic.png', 'malformed-token')).toBe(false);

    // Different secret fails verification
    const otherAdapter = new LocalFsBlobAdapter({
      rootDir: tempRoot,
      signingSecret: 'different-secret',
      clock,
    });
    expect(otherAdapter.verifyUploadToken('editor-uploads', 'user-1/pic.png', signed.token)).toBe(false);

    // Expired token fails verification
    advance(60_000);
    expect(adapter.verifyUploadToken('editor-uploads', 'user-1/pic.png', signed.token)).toBe(false);
  });
});

describe('MemoryBlobAdapter', () => {
  it('stores defensive copies, tracks content type, signs uploads, and deletes objects', async () => {
    const adapter = new MemoryBlobAdapter('https://cdn.example.test/blobs/');
    const input = new Uint8Array([10, 20, 30]);

    const signed = await adapter.createSignedUpload('avatars', 'u1/a.png');
    expect(signed.token.length).toBeGreaterThan(0);
    expect(signed.uploadUrl).toContain('https://cdn.example.test/blobs/avatars/u1/a.png?token=');

    await adapter.putObject('avatars', 'u1/a.png', input, 'image/png');
    input[0] = 99;

    const output = await adapter.downloadObject('avatars', 'u1/a.png');
    expect(Array.from(output)).toEqual([10, 20, 30]);
    output[1] = 88;
    expect(Array.from(await adapter.downloadObject('avatars', 'u1/a.png'))).toEqual([10, 20, 30]);
    expect(adapter.getContentType('avatars', 'u1/a.png')).toBe('image/png');

    await adapter.deleteObjects('avatars', ['u1/a.png']);
    await expect(adapter.downloadObject('avatars', 'u1/a.png')).rejects.toBeInstanceOf(NotFoundError);
  });
});
