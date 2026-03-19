import { create } from 'zustand';

interface UIState {
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
}

/**
 * useUIStore manages global UI-related state that needs to be shared across 
 * various components but doesn't necessarily need to be persisted.
 */
export const useUIStore = create<UIState>((set) => ({
  isSearchOpen: false,
  setIsSearchOpen: (open) => set({ isSearchOpen: open }),
}));
