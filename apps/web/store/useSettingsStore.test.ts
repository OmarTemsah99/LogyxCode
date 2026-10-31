import { useSettingsStore } from './useSettingsStore';
import { authClient } from '../lib/auth-client';
import { defaultSettings } from '@repo/types';

jest.mock('../lib/auth-client', () => ({
  authClient: {
    updateUser: jest.fn(),
  },
}));

describe('useSettingsStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingsStore.setState({
      settings: defaultSettings,
      isHydrated: false,
    });
  });

  it('should have initial state with defaultSettings and isHydrated false', () => {
    const state = useSettingsStore.getState();
    expect(state.settings).toEqual(defaultSettings);
    expect(state.isHydrated).toBe(false);
  });

  describe('hydrate', () => {
    it('should hydrate with valid settings object', () => {
      const customSettings = {
        ...defaultSettings,
        theme: 'dark',
      };

      useSettingsStore.getState().hydrate(customSettings);

      const state = useSettingsStore.getState();
      expect(state.settings.theme).toBe('dark');
      expect(state.isHydrated).toBe(true);
    });

    it('should hydrate with valid JSON string', () => {
      const customSettings = {
        ...defaultSettings,
        theme: 'light',
      };

      useSettingsStore.getState().hydrate(JSON.stringify(customSettings));

      const state = useSettingsStore.getState();
      expect(state.settings.theme).toBe('light');
      expect(state.isHydrated).toBe(true);
    });

    it('should fall back to defaultSettings when given invalid JSON string', () => {
      useSettingsStore.getState().hydrate('invalid-json{{{');

      const state = useSettingsStore.getState();
      expect(state.settings).toEqual(defaultSettings);
      expect(state.isHydrated).toBe(true);
    });

    it('should fall back to defaultSettings when schema validation fails', () => {
      useSettingsStore.getState().hydrate({
        theme: 12345, // invalid type
      });

      const state = useSettingsStore.getState();
      expect(state.settings).toEqual(defaultSettings);
      expect(state.isHydrated).toBe(true);
    });
  });

  describe('updateSetting', () => {
    it('should optimistically update setting and call authClient.updateUser on success', async () => {
      (authClient.updateUser as jest.Mock).mockResolvedValueOnce({ error: null });

      await useSettingsStore.getState().updateSetting('theme', 'dark');

      const state = useSettingsStore.getState();
      expect(state.settings.theme).toBe('dark');
      expect(authClient.updateUser).toHaveBeenCalledWith({
        settings: JSON.stringify({ ...defaultSettings, theme: 'dark' }),
      });
    });

    it('should roll back setting when authClient.updateUser returns an error', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      (authClient.updateUser as jest.Mock).mockResolvedValueOnce({
        error: { message: 'Server rejected update' },
      });

      await useSettingsStore.getState().updateSetting('theme', 'dark');

      const state = useSettingsStore.getState();
      expect(state.settings.theme).toBe(defaultSettings.theme);
      consoleSpy.mockRestore();
    });

    it('should roll back setting when authClient.updateUser throws an exception', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      (authClient.updateUser as jest.Mock).mockRejectedValueOnce(
        new Error('Network failure'),
      );

      await useSettingsStore.getState().updateSetting('theme', 'dark');

      const state = useSettingsStore.getState();
      expect(state.settings.theme).toBe(defaultSettings.theme);
      consoleSpy.mockRestore();
    });
  });
});
