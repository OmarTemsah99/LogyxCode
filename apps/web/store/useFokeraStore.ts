import { create } from 'zustand';

interface FokeraState {
  activeFokeraId: string | null;
  setActiveFokeraId: (id: string | null) => void;
}

export const useFokeraStore = create<FokeraState>((set) => ({
  activeFokeraId: null,
  setActiveFokeraId: (id) => set({ activeFokeraId: id }),
}));
