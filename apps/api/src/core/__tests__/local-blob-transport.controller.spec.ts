import { Readable } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import { MemoryBlobAdapter } from '@logyx/adapters-infra/blobs/memory';
import { loadCoreConfig } from '../core.config.js';
import { LocalBlobTransportController } from '../local-blob-transport.controller.js';

function createRawRequest(
  params: Record<string, string | string[]>,
  bytes: Buffer,
  contentType = 'image/png',
  extraHeaders: Record<string, string> = {},
): Request {
  const stream = Readable.from([bytes]);
  return Object.assign(stream, {
    params,
    headers: { 'content-type': contentType, ...extraHeaders },
  }) as unknown as Request;
}

function createMockResponse(): {
  res: Response;
  headers: Map<string, string>;
  removedHeaders: string[];
  statusCode: () => number;
  body: () => Buffer | undefined;
} {
  const headers = new Map<string, string>();
  const removedHeaders: string[] = [];
  let code = 0;
  let sent: Buffer | undefined;
  const res = {
    setHeader: jest.fn((key: string, value: string) => {
      headers.set(key.toLowerCase(), value);
      return res;
    }),
    removeHeader: jest.fn((key: string) => {
      removedHeaders.push(key.toLowerCase());
      headers.delete(key.toLowerCase());
    }),
    status: jest.fn((statusCode: number) => {
      code = statusCode;
      return res;
    }),
    send: jest.fn((payload: Buffer) => {
      sent = payload;
      return res;
    }),
  } as unknown as Response;

  return {
    res,
    headers,
    removedHeaders,
    statusCode: () => code,
    body: () => sent,
  };
}

describe('LocalBlobTransportController', () => {
  let rootDir: string;
  let adapter: LocalFsBlobAdapter;
  let controller: LocalBlobTransportController;

  beforeEach(async () => {
    rootDir = await mkdtemp(path.join(tmpdir(), 'logyx-blob-ctrl-'));
    const config = loadCoreConfig({
      STORAGE_DRIVER: 'local-fs',
      LOCAL_STORAGE_DIR: rootDir,
      LOCAL_STORAGE_SECRET: 'test-signing-secret',
    });
    adapter = new LocalFsBlobAdapter({
      rootDir,
      baseUrl: config.localBlobBaseUrl,
      signingSecret: config.localStorageSecret,
    });
    controller = new LocalBlobTransportController(config, adapter);
  });

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true });
  });

  it('should return 404 when storageDriver is not local-fs', async () => {
    const memoryConfig = loadCoreConfig({ STORAGE_DRIVER: 'memory' });
    const memoryController = new LocalBlobTransportController(
      memoryConfig,
      new MemoryBlobAdapter(),
    );
    const req = createRawRequest(
      { bucket: 'avatars', key: ['u1', 'pic.png'] },
      Buffer.from('hi'),
    );

    await expect(memoryController.putBlob(req, 'token')).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      memoryController.getBlob(req, createMockResponse().res),
    ).rejects.toThrow(NotFoundException);
  });

  it('should upload and serve a blob with a valid HMAC token and nosniff header', async () => {
    const key = 'org-1/sub/avatar.png';
    const { token } = await adapter.createSignedUpload('avatars', key);
    const payload = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const putReq = createRawRequest(
      { bucket: 'avatars', key: ['org-1', 'sub', 'avatar.png'] },
      payload,
    );
    const putResult = await controller.putBlob(putReq, token);
    expect(putResult).toEqual({ ok: true, bucket: 'avatars', key });

    const getReq = createRawRequest(
      { bucket: 'avatars', key: ['org-1', 'sub', 'avatar.png'] },
      Buffer.alloc(0),
    );
    const mockRes = createMockResponse();
    await controller.getBlob(getReq, mockRes.res);

    expect(mockRes.statusCode()).toBe(200);
    expect(mockRes.headers.get('content-type')).toBe('image/png');
    expect(mockRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(mockRes.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    expect(mockRes.headers.get('accept-ranges')).toBe('bytes');
    expect(mockRes.removedHeaders).toContain('x-frame-options');
    expect(mockRes.headers.get('content-security-policy')).toContain('frame-ancestors');
    expect(mockRes.body()).toEqual(payload);
  });

  it('should sandbox HTML and SVG blobs with strict CSP', async () => {
    for (const [key, content, expectedMime] of [
      ['org-1/page.html', '<html><body>hi</body></html>', 'text/html; charset=utf-8'],
      ['org-1/icon.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'image/svg+xml'],
    ] as const) {
      const { token } = await adapter.createSignedUpload('attachments', key);
      const putReq = createRawRequest(
        { bucket: 'attachments', key: key.split('/') },
        Buffer.from(content),
        expectedMime,
      );
      await controller.putBlob(putReq, token);

      const getReq = createRawRequest(
        { bucket: 'attachments', key: key.split('/') },
        Buffer.alloc(0),
      );
      const mockRes = createMockResponse();
      await controller.getBlob(getReq, mockRes.res);

      expect(mockRes.statusCode()).toBe(200);
      expect(mockRes.headers.get('content-type')).toBe(expectedMime);
      expect(mockRes.headers.get('content-security-policy')).toContain('sandbox;');
      expect(mockRes.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    }
  });

  it('should support HTTP 206 byte ranges and extended media MIME types', async () => {
    const payload = Buffer.from('0123456789abcdef');
    const { token } = await adapter.createSignedUpload('attachments', 'org-1/clip.mov');
    await controller.putBlob(
      createRawRequest(
        { bucket: 'attachments', key: ['org-1', 'clip.mov'] },
        payload,
        'video/quicktime',
      ),
      token,
    );

    const partialRes = createMockResponse();
    await controller.getBlob(
      createRawRequest(
        { bucket: 'attachments', key: ['org-1', 'clip.mov'] },
        Buffer.alloc(0),
        'video/quicktime',
        { range: 'bytes=4-9' },
      ),
      partialRes.res,
    );

    expect(partialRes.statusCode()).toBe(206);
    expect(partialRes.headers.get('content-type')).toBe('video/quicktime');
    expect(partialRes.headers.get('content-range')).toBe('bytes 4-9/16');
    expect(partialRes.headers.get('content-length')).toBe('6');
    expect(partialRes.body()).toEqual(Buffer.from('456789'));

    const invalidRes = createMockResponse();
    await controller.getBlob(
      createRawRequest(
        { bucket: 'attachments', key: ['org-1', 'clip.mov'] },
        Buffer.alloc(0),
        'video/quicktime',
        { range: 'bytes=99-120' },
      ),
      invalidRes.res,
    );
    expect(invalidRes.statusCode()).toBe(416);
    expect(invalidRes.headers.get('content-range')).toBe('bytes */16');
  });

  it('should map .pdf and .mkv extensions to accurate content types', async () => {
    for (const [key, expectedMime, bytes] of [
      ['org-1/spec.pdf', 'application/pdf', Buffer.from('%PDF-1.7')],
      ['org-1/demo.mkv', 'video/x-matroska', Buffer.from([0x1a, 0x45, 0xdf, 0xa3])],
    ] as const) {
      const { token } = await adapter.createSignedUpload('attachments', key);
      await controller.putBlob(
        createRawRequest({ bucket: 'attachments', key: key.split('/') }, bytes, expectedMime),
        token,
      );
      const mockRes = createMockResponse();
      await controller.getBlob(
        createRawRequest({ bucket: 'attachments', key: key.split('/') }, Buffer.alloc(0)),
        mockRes.res,
      );
      expect(mockRes.headers.get('content-type')).toBe(expectedMime);
    }
  });

  it('should reject uploads with missing, invalid, or mismatched tokens', async () => {
    const { token } = await adapter.createSignedUpload(
      'avatars',
      'org-1/other.png',
    );
    const req = createRawRequest(
      { bucket: 'avatars', key: ['org-1', 'avatar.png'] },
      Buffer.from('data'),
    );

    await expect(controller.putBlob(req, undefined)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(controller.putBlob(req, 'invalid.token')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(controller.putBlob(req, token)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should reject path traversal keys', async () => {
    const req = createRawRequest(
      { bucket: 'avatars', key: ['..', 'secret.txt'] },
      Buffer.alloc(0),
    );
    await expect(
      controller.getBlob(req, createMockResponse().res),
    ).rejects.toThrow();
  });

  it('should map missing objects to NotFoundException', async () => {
    const req = createRawRequest(
      { bucket: 'avatars', key: ['missing.png'] },
      Buffer.alloc(0),
    );
    await expect(
      controller.getBlob(req, createMockResponse().res),
    ).rejects.toThrow(NotFoundException);
  });
});
