import { Linking, Platform } from 'react-native';

const PACKAGE = 'com.nelorg.nel';

/** Opens Nel's page in Google Play: the Play app first, the web page if there is no Play app. False in the web preview. */
export async function openStore(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await Linking.openURL(`market://details?id=${PACKAGE}`);
    return true;
  } catch {
    try {
      await Linking.openURL(`https://play.google.com/store/apps/details?id=${PACKAGE}`);
      return true;
    } catch {
      return false;
    }
  }
}
