import { StyleSheet, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

/** Web: a backdrop-filter blur. */
export const GLASS_HAS_BLUR = true;

export function GlassBackdrop({ style }: { style?: ViewStyle }) {
  return <BlurView tint="light" intensity={60} style={[StyleSheet.absoluteFill, style]} />;
}
