import { UserSettingsSchema, defaultSettings, UserSettings } from '@repo/types';

/**
 * parseUserSettings safely parses a raw settings object (or JSON string)
 * and returns a typed UserSettings object, falling back to defaults if parsing fails.
 */
export function parseUserSettings(raw: unknown): UserSettings {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return defaultSettings;
    }
  }

  const parsed = UserSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : defaultSettings;
}
