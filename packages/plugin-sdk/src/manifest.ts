import type { PluginCapability } from '@logyx/core';
import { z } from 'zod';
import { ALL_PLUGIN_CAPABILITIES } from './capabilities.js';
import { pluginUiContributionSchema } from './ui.js';

export const PLUGIN_ID_REGEX = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const ENTRY_PATH_REGEX = /^(?:\.\/)?[a-zA-Z0-9._/-]+\.m?js$/;

export function isReservedPluginId(id: string): boolean {
  return id.startsWith('core.') || id.startsWith('logyx.core.');
}

export const pluginCategorySchema = z.enum([
  'productivity',
  'automation',
  'knowledge',
  'canvas',
  'integrations',
  'utilities',
]);
export type PluginCategory = z.infer<typeof pluginCategorySchema>;

export const pluginActionFieldSchema = z.object({
  key: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  type: z.enum(['string', 'boolean', 'projectId']),
  required: z.boolean().optional(),
  defaultValue: z.union([z.string(), z.boolean()]).optional(),
  placeholder: z.string().max(120).optional(),
});
export type PluginActionField = z.infer<typeof pluginActionFieldSchema>;

export const pluginActionDescriptorSchema = z.object({
  name: z.string().min(1).max(120),
  label: z.string().min(1).max(80),
  description: z.string().min(1).max(240),
  kind: z.enum(['command', 'query']),
  fields: z.array(pluginActionFieldSchema).max(12).optional(),
});
export type PluginActionDescriptor = z.infer<
  typeof pluginActionDescriptorSchema
>;

export const pluginCapabilitySchema = z.enum(
  ALL_PLUGIN_CAPABILITIES as unknown as [
    PluginCapability,
    ...PluginCapability[],
  ],
);

function optionalNullable<T extends z.ZodType>(schema: T) {
  return z
    .preprocess(
      (value) => (value === null ? undefined : value),
      schema.optional(),
    )
    .optional();
}

export const pluginManifestSchema = z.object({
  id: z
    .string()
    .regex(
      PLUGIN_ID_REGEX,
      'Plugin id must be 3-64 lowercase letters, digits, dots, underscores, or hyphens.',
    )
    .refine((id) => !id.includes('..'), 'Plugin id must not contain ".."')
    .refine(
      (id) => !isReservedPluginId(id),
      'Plugin id cannot use reserved core.* or logyx.core.* prefix.',
    ),
  name: z.string().trim().min(1).max(80),
  version: z
    .string()
    .regex(SEMVER_REGEX, 'Plugin version must be valid semver (e.g. 1.0.0).'),
  description: z.string().trim().min(1).max(280),
  author: z.string().trim().min(1).max(80),
  category: pluginCategorySchema,
  homepage: optionalNullable(
    z
      .string()
      .url()
      .refine(
        (value) => value.startsWith('https://'),
        'Homepage must use https://',
      ),
  ),
  permissions: z
    .array(pluginCapabilitySchema)
    .transform((caps) => Array.from(new Set(caps))),
  entry: z
    .string()
    .refine(
      (value) =>
        !value.includes('\0') &&
        !value.includes('\\') &&
        !value.startsWith('/') &&
        !value.split('/').includes('..') &&
        ENTRY_PATH_REGEX.test(value),
      'Entry path must be a safe relative .js or .mjs file path.',
    ),
  commands: optionalNullable(z.array(pluginActionDescriptorSchema).max(24)),
  queries: optionalNullable(z.array(pluginActionDescriptorSchema).max(24)),
  uiContributions: optionalNullable(
    z.array(pluginUiContributionSchema).max(16),
  ),
});

export type PluginManifest = z.infer<typeof pluginManifestSchema>;

export function parsePluginManifest(raw: unknown): PluginManifest {
  return pluginManifestSchema.parse(raw);
}
