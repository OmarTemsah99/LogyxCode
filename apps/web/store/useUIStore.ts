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
  | 'updates'
  | 'docs';

export type TicketPeekMode = 'side' | 'center';

const TICKET_PEEK_MODE_STORAGE_KEY = 'logyx:ticket-peek-mode';

function readStoredTicketPeekMode(): TicketPeekMode {
  if (typeof window === 'undefined') return 'side';
  try {
    const stored = window.localStorage.getItem(TICKET_PEEK_MODE_STORAGE_KEY);
    return stored === 'center' ? 'center' : 'side';
  } catch {
    return 'side';
  }
}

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
  ticketPeekMode: TicketPeekMode;
  setTicketPeekMode: (mode: TicketPeekMode) => void;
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
  ticketPeekMode: readStoredTicketPeekMode(),
  setTicketPeekMode: (mode) => {
    set({ ticketPeekMode: mode });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(TICKET_PEEK_MODE_STORAGE_KEY, mode);
      } catch {
        // Ignore storage quota or access errors
      }
    }
  },
}));
