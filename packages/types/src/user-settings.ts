import { z } from 'zod';

export const UserSettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  sidebarCollapsed: z.boolean().default(false),
  projectOrder: z.record(z.string(), z.array(z.string())).default({}),
  // Add new keys here — no migration needed, just a default
});

export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const defaultSettings: UserSettings = UserSettingsSchema.parse({});
