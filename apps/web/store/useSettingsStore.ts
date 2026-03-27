import { create } from 'zustand';
import { authClient } from '@/lib/auth-client';
import { UserSettings, defaultSettings, UserSettingsSchema } from '@repo/types';

interface SettingsState {
  settings: UserSettings;
  isHydrated: boolean;
  hydrate: (raw: unknown) => void;
  updateSetting: <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K],
  ) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: defaultSettings,
  isHydrated: false,

  hydrate: (raw) => {
    let data = raw;
    if (typeof raw === 'string') {
      try {
        data = JSON.parse(raw);
      } catch {
        data = {};
      }
    }

    const parsed = UserSettingsSchema.safeParse(data);
    set({
      settings: parsed.success ? parsed.data : defaultSettings,
      isHydrated: true,
    });
  },

  updateSetting: async (key, value) => {
    const prev = get().settings;
    const next = { ...prev, [key]: value };

    // Optimistic update
    set({ settings: next });

    try {
      const { error } = await authClient.updateUser({
        settings: JSON.stringify(next),
      } as Parameters<typeof authClient.updateUser>[0] & { settings: string });

      if (error) {
        throw new Error(error.message);
      }
    } catch (err) {
      console.error('Failed to update user settings:', err);
      // Rollback on failure
      set({ settings: prev });
    }
  },
}));
