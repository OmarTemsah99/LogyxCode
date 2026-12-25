import { z } from 'zod';

export const UI_FONT_OPTIONS = [
  'space-grotesk',
  'inter',
  'plus-jakarta',
  'system',
] as const;

export const MONO_FONT_OPTIONS = [
  'fira-code',
  'jetbrains-mono',
  'system-mono',
] as const;

export type UiFontId = (typeof UI_FONT_OPTIONS)[number];
export type MonoFontId = (typeof MONO_FONT_OPTIONS)[number];

export const DEFAULT_ACCENT_COLOR = '#6155f5';

export const UserSettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default(DEFAULT_ACCENT_COLOR),
  uiFont: z.enum(UI_FONT_OPTIONS).default('space-grotesk'),
  monoFont: z.enum(MONO_FONT_OPTIONS).default('fira-code'),
  sidebarCollapsed: z.boolean().default(false),
  projectOrder: z.record(z.string(), z.array(z.string())).default({}),
  // Add new keys here — no migration needed, just a default
});

export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const defaultSettings: UserSettings = UserSettingsSchema.parse({});
