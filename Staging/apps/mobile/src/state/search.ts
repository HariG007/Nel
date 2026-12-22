import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { rememberSearch } from '@nel/shared';
import { appStorage } from './storage';

/** Recent searches on this phone only (never sent anywhere): newest first, at most 6 (Part 34). */
interface SearchState {
  recent: string[];
  remember: (q: string) => void;
  clear: () => void;
}

export const useRecentSearches = create<SearchState>()(
  persist(
    (set, get) => ({
      recent: [],
      remember: (q) => set({ recent: rememberSearch(get().recent, q) }),
      clear: () => set({ recent: [] }),
    }),
    { name: 'nel.search.v1', storage: appStorage, partialize: (s) => ({ recent: s.recent }) },
  ),
);
