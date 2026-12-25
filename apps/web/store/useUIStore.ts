import { create } from 'zustand';

export type SettingsSectionId =
  | 'account'
  | 'appearance'
  | 'shortcuts'
  | 'api-keys'
  | 'plugins'
  | 'storage'
  | 'sync'
  | 'workspace'
  | 'plan'
  | 'docs';

interface UIState {
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  isShortcutsOpen: boolean;
  setIsShortcutsOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  settingsSection: SettingsSectionId;
  openSettings: (section?: SettingsSectionId) => void;
  closeSettings: () => void;
  setSettingsSection: (section: SettingsSectionId) => void;
}

/**
 * useUIStore manages global UI-related state that needs to be shared across
 * various components but doesn't necessarily need to be persisted.
 */
export const useUIStore = create<UIState>((set) => ({
  isSearchOpen: false,
  setIsSearchOpen: (open) => set({ isSearchOpen: open }),
  isShortcutsOpen: false,
  setIsShortcutsOpen: (open) => set({ isShortcutsOpen: open }),
  isSettingsOpen: false,
  settingsSection: 'account',
  openSettings: (section) =>
    set((state) => ({
      isSettingsOpen: true,
      settingsSection: section ?? state.settingsSection,
    })),
  closeSettings: () => set({ isSettingsOpen: false }),
  setSettingsSection: (section) => set({ settingsSection: section }),
}));
