import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  PayloadTooLargeException,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Request, Response } from 'express';
import { extname } from 'node:path';
import type { BlobStoragePort } from '@logyx/core';
import { LocalFsBlobAdapter } from '@logyx/adapters-infra/blobs/local-fs';
import type { CoreConfig } from './core.config.js';
import { BLOB_STORAGE_PORT, CORE_CONFIG } from './core.tokens.js';
import { mapDomainErrorToNest } from './error-mapper.js';

const MAX_LOCAL_BLOB_BYTES = 50 * 1024 * 1024;

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
};

function extractKeyParam(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) {
    return raw.join('/');
  }
  return typeof raw === 'string' ? raw : '';
}

function guessContentType(key: string): string {
  const ext = extname(key).toLowerCase();
  return MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';
}

function readPreparsedBody(body: unknown): Uint8Array | null {
  if (Buffer.isBuffer(body)) {
    return Uint8Array.from(body);
  }
  if (body instanceof Uint8Array) {
    return body;
  }
  if (typeof body === 'string') {
    return Buffer.from(body, 'utf8');
  }
  if (body && typeof body === 'object' && Object.keys(body).length > 0) {
    return Buffer.from(JSON.stringify(body), 'utf8');
  }
  return null;
}

async function readRawRequestBytes(req: Request): Promise<Uint8Array> {
  const preparsed = readPreparsedBody(req.body);
  if (preparsed !== null) {
    return preparsed;
  }

  return new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer | string) => {
      if (aborted) {
        return;
      }
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_LOCAL_BLOB_BYTES) {
        aborted = true;
        reject(new PayloadTooLargeException('Uploaded blob exceeds size limit'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (!aborted) {
        resolve(Uint8Array.from(Buffer.concat(chunks)));
      }
    });
    req.on('error', (error: Error) => {
      if (!aborted) {
        reject(error);
      }
    });
  });
}

@AllowAnonymous()
@Controller('internal/local-blobs')
export class LocalBlobTransportController {
  constructor(
    @Inject(CORE_CONFIG) private readonly config: CoreConfig,
    @Inject(BLOB_STORAGE_PORT) private readonly blobStorage: BlobStoragePort,
  ) {}

  @Put(':bucket/*key')
  public async putBlob(
    @Req() req: Request,
    @Query('token') token: string | undefined,
  ): Promise<{ ok: true; bucket: string; key: string }> {
    const adapter = this.requireLocalFsAdapter();
    const { bucket, key } = this.extractLocation(req);
    if (!token || !adapter.verifyUploadToken(bucket, key, token)) {
      throw new ForbiddenException('Invalid or expired upload token');
    }

    const bytes = await readRawRequestBytes(req);
    const contentTypeHeader = req.headers['content-type'];
    const contentType =
      typeof contentTypeHeader === 'string' && contentTypeHeader.length > 0
        ? contentTypeHeader
        : guessContentType(key);

    try {
      await adapter.putObject(bucket, key, bytes, contentType);
    } catch (error) {
      mapDomainErrorToNest(error);
    }

    return { ok: true, bucket, key };
  }

  @Get(':bucket/*key')
  public async getBlob(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const adapter = this.requireLocalFsAdapter();
    const { bucket, key } = this.extractLocation(req);

    let data: Uint8Array;
    try {
      data = await adapter.downloadObject(bucket, key);
    } catch (error) {
      mapDomainErrorToNest(error);
    }

    res.setHeader('Content-Type', guessContentType(key));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(Buffer.from(data));
  }

  private requireLocalFsAdapter(): LocalFsBlobAdapter {
    if (
      this.config.storageDriver !== 'local-fs' ||
      !(this.blobStorage instanceof LocalFsBlobAdapter)
    ) {
      throw new NotFoundException('Local blob transport is not enabled');
    }
    return this.blobStorage;
  }

  private extractLocation(req: Request): { bucket: string; key: string } {
    const params = req.params as Record<string, string | string[] | undefined>;
    const bucket = extractKeyParam(params.bucket);
    const key = extractKeyParam(params.key);
    if (!bucket || !key) {
      throw new BadRequestException('Bucket and object key are required');
    }
    return { bucket, key };
  }
}
