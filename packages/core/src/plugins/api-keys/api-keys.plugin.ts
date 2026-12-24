import { z } from 'zod';
import type {
  ApiKeyEntity,
  ApiKeyWithUser,
  CreatedApiKeyResult,
} from '../../domain/entities.js';
import { NotFoundError, ValidationError } from '../../errors/domain-errors.js';
import type { LogyxPlugin } from '../../kernel/types.js';

const createApiKeyInputSchema = z.object({
  name: z.string().min(1),
  expiresAt: z.union([z.date(), z.string().min(1)]).nullable().optional(),
  readOnly: z.boolean().optional(),
});

const revokeApiKeyInputSchema = z.object({
  id: z.string().min(1),
});

const verifyApiKeyInputSchema = z.object({
  rawKey: z.string().min(1),
});

const emptyInputSchema = z.object({});

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateRawApiKey(readOnly: boolean): string {
  const keyPrefix = readOnly ? 'lyx_live_ro_' : 'lyx_live_';
  const bytes = new Uint8Array(new ArrayBuffer(32));
  globalThis.crypto.getRandomValues(bytes);
  return keyPrefix + bytesToBase64Url(bytes);
}

export async function sha256Hex(raw: string): Promise<string> {
  const encoded = new TextEncoder().encode(raw);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const view = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < view.length; i++) {
    hex += (view[i] ?? 0).toString(16).padStart(2, '0');
  }
  return hex;
}

function parseOptionalExpiresAt(value: Date | string | null | undefined): Date | null {
  if (value === undefined || value === null) {
    return null;
  }
  const parsed = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Invalid expiresAt date');
  }
  return parsed;
}

export function createApiKeysPlugin(): LogyxPlugin {
  return {
    id: 'core.api-keys',
    name: 'Logyx API Keys',
    version: '0.1.0',
    permissions: ['persistence:api-keys'],
    setup(ctx): void {
      const { apiKeys } = ctx.adapters.repos;

      ctx.registerCommand<z.infer<typeof createApiKeyInputSchema>, CreatedApiKeyResult>({
        name: 'apiKeys.create',
        inputSchema: createApiKeyInputSchema,
        handler: async (input, actor) => {
          const expiresAt = parseOptionalExpiresAt(input.expiresAt);
          const rawKey = generateRawApiKey(input.readOnly ?? false);
          const keyHash = await sha256Hex(rawKey);
          const prefix = rawKey.slice(0, 16);
          const record = await apiKeys.create({
            name: input.name,
            keyHash,
            prefix,
            userId: actor.userId,
            expiresAt,
          });
          return { ...record, key: rawKey };
        },
      });

      ctx.registerCommand<z.infer<typeof revokeApiKeyInputSchema>, boolean>({
        name: 'apiKeys.revoke',
        inputSchema: revokeApiKeyInputSchema,
        handler: async (input, actor) => {
          const existing = await apiKeys.findByIdAndUser(input.id, actor.userId);
          if (!existing) {
            throw new NotFoundError('API Key not found');
          }
          await apiKeys.deleteById(existing.id);
          return true;
        },
      });

      ctx.registerQuery<z.infer<typeof emptyInputSchema>, ApiKeyEntity[]>({
        name: 'apiKeys.listMine',
        inputSchema: emptyInputSchema,
        handler: async (_input, actor) => {
          if (!actor) {
            return [];
          }
          return apiKeys.listByUser(actor.userId);
        },
      });

      ctx.registerQuery<z.infer<typeof verifyApiKeyInputSchema>, ApiKeyWithUser | null>({
        name: 'apiKeys.verify',
        inputSchema: verifyApiKeyInputSchema,
        allowAnonymous: true,
        handler: async (input) => {
          const keyHash = await sha256Hex(input.rawKey);
          const apiKey = await apiKeys.findByKeyHashWithUser(keyHash);
          if (!apiKey) {
            return null;
          }
          if (
            apiKey.expiresAt &&
            apiKey.expiresAt.getTime() < ctx.adapters.clock.now().getTime()
          ) {
            return null;
          }
          return apiKey;
        },
      });
    },
  };
}
