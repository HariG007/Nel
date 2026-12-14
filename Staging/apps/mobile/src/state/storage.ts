import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';

/**
 * Small, non-secret app state on the phone (language, display settings, onboarding progress).
 * Never tokens, phone numbers or locations: those go to the secure store in Phase 6, or nowhere.
 * Storage failures (private mode on web, full disk) fall back to memory, so the app still starts.
 */
const memory = new Map<string, string>();

const safe: StateStorage = {
  getItem: async (k) => {
    try {
      return (await AsyncStorage.getItem(k)) ?? memory.get(k) ?? null;
    } catch {
      return memory.get(k) ?? null;
    }
  },
  setItem: async (k, v) => {
    memory.set(k, v);
    try {
      await AsyncStorage.setItem(k, v);
    } catch {
      // memory copy is enough for this session
    }
  },
  removeItem: async (k) => {
    memory.delete(k);
    try {
      await AsyncStorage.removeItem(k);
    } catch {
      // ignore
    }
  },
};

export const appStorage = createJSONStorage(() => safe);
