import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** Light tap feedback. Never throws, and does nothing on the web preview or when Lite mode is on. */
export function tapFeedback(strength: 'light' | 'medium' = 'light', lite = false): void {
  if (Platform.OS === 'web' || lite) return;
  try {
    Haptics.impactAsync(strength === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  } catch {
    // haptics are optional
  }
}
