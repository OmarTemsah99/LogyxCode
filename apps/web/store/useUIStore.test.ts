/**
 * @jest-environment jsdom
 */
import { useUIStore } from './useUIStore';

describe('useUIStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useUIStore.setState({
      isSearchOpen: false,
      isShortcutsOpen: false,
      isSettingsOpen: false,
      settingsSection: 'account',
      ticketPeekMode: 'side',
    });
  });

  it('should switch and persist ticketPeekMode in localStorage', () => {
    expect(useUIStore.getState().ticketPeekMode).toBe('side');

    useUIStore.getState().setTicketPeekMode('center');
    expect(useUIStore.getState().ticketPeekMode).toBe('center');
    expect(window.localStorage.getItem('logyx:ticket-peek-mode')).toBe(
      'center',
    );

    useUIStore.getState().setTicketPeekMode('side');
    expect(useUIStore.getState().ticketPeekMode).toBe('side');
    expect(window.localStorage.getItem('logyx:ticket-peek-mode')).toBe('side');
  });

  it('should have initial state with all modals closed and account section selected', () => {
    const state = useUIStore.getState();
    expect(state.isSearchOpen).toBe(false);
    expect(state.isShortcutsOpen).toBe(false);
    expect(state.isSettingsOpen).toBe(false);
    expect(state.settingsSection).toBe('account');
  });

  it('should toggle isSearchOpen without affecting isShortcutsOpen or settings', () => {
    useUIStore.getState().setIsSearchOpen(true);
    expect(useUIStore.getState().isSearchOpen).toBe(true);
    expect(useUIStore.getState().isShortcutsOpen).toBe(false);
    expect(useUIStore.getState().isSettingsOpen).toBe(false);

    useUIStore.getState().setIsSearchOpen(false);
    expect(useUIStore.getState().isSearchOpen).toBe(false);
    expect(useUIStore.getState().isShortcutsOpen).toBe(false);
  });

  it('should toggle isShortcutsOpen without affecting isSearchOpen or settings', () => {
    useUIStore.getState().setIsShortcutsOpen(true);
    expect(useUIStore.getState().isShortcutsOpen).toBe(true);
    expect(useUIStore.getState().isSearchOpen).toBe(false);
    expect(useUIStore.getState().isSettingsOpen).toBe(false);

    useUIStore.getState().setIsShortcutsOpen(false);
    expect(useUIStore.getState().isShortcutsOpen).toBe(false);
    expect(useUIStore.getState().isSearchOpen).toBe(false);
  });

  it('should allow search and shortcuts modals to be open simultaneously', () => {
    useUIStore.getState().setIsSearchOpen(true);
    useUIStore.getState().setIsShortcutsOpen(true);

    const state = useUIStore.getState();
    expect(state.isSearchOpen).toBe(true);
    expect(state.isShortcutsOpen).toBe(true);
  });

  it('should open settings to an explicit section and preserve section on close', () => {
    useUIStore.getState().openSettings('storage');
    expect(useUIStore.getState().isSettingsOpen).toBe(true);
    expect(useUIStore.getState().settingsSection).toBe('storage');

    useUIStore.getState().closeSettings();
    expect(useUIStore.getState().isSettingsOpen).toBe(false);
    expect(useUIStore.getState().settingsSection).toBe('storage');

    useUIStore.getState().openSettings();
    expect(useUIStore.getState().isSettingsOpen).toBe(true);
    expect(useUIStore.getState().settingsSection).toBe('storage');
  });

  it('should switch active settings section independently via setSettingsSection', () => {
    useUIStore.getState().setSettingsSection('sync');
    expect(useUIStore.getState().settingsSection).toBe('sync');
    expect(useUIStore.getState().isSettingsOpen).toBe(false);
  });
});
