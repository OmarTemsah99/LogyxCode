import { useUIStore } from './useUIStore';

describe('useUIStore', () => {
  beforeEach(() => {
    useUIStore.setState({
      isSearchOpen: false,
      isShortcutsOpen: false,
    });
  });

  it('should have initial state with all modals closed', () => {
    const state = useUIStore.getState();
    expect(state.isSearchOpen).toBe(false);
    expect(state.isShortcutsOpen).toBe(false);
  });

  it('should toggle isSearchOpen without affecting isShortcutsOpen', () => {
    useUIStore.getState().setIsSearchOpen(true);
    expect(useUIStore.getState().isSearchOpen).toBe(true);
    expect(useUIStore.getState().isShortcutsOpen).toBe(false);

    useUIStore.getState().setIsSearchOpen(false);
    expect(useUIStore.getState().isSearchOpen).toBe(false);
    expect(useUIStore.getState().isShortcutsOpen).toBe(false);
  });

  it('should toggle isShortcutsOpen without affecting isSearchOpen', () => {
    useUIStore.getState().setIsShortcutsOpen(true);
    expect(useUIStore.getState().isShortcutsOpen).toBe(true);
    expect(useUIStore.getState().isSearchOpen).toBe(false);

    useUIStore.getState().setIsShortcutsOpen(false);
    expect(useUIStore.getState().isShortcutsOpen).toBe(false);
    expect(useUIStore.getState().isSearchOpen).toBe(false);
  });

  it('should allow both modals to be open simultaneously', () => {
    useUIStore.getState().setIsSearchOpen(true);
    useUIStore.getState().setIsShortcutsOpen(true);

    const state = useUIStore.getState();
    expect(state.isSearchOpen).toBe(true);
    expect(state.isShortcutsOpen).toBe(true);
  });
});
