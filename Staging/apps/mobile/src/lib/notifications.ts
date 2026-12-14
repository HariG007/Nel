import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { istToLocalClock } from '@nel/shared';

export type NotifPermission = 'granted' | 'denied' | 'unavailable';

const DAILY_ID = 'nel-daily';

/**
 * Asks for notifications once, after the first counted snap (PRD 9.3). Never throws: anything unexpected is
 * "unavailable", and reminders then wait in the inbox.
 */
export async function askNotificationPermission(): Promise<NotifPermission> {
  try {
    const now = await Notifications.getPermissionsAsync();
    if (now.granted) return 'granted';
    if (!now.canAskAgain) return 'denied';
    const next = await Notifications.requestPermissionsAsync();
    return next.granted ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/**
 * The one combined daily reminder, scheduled on the phone so it works offline and survives push delays
 * (PRD 9.1, 9.3). Times are IST; the phone's own time zone is applied here. Replaces any earlier one.
 */
export async function scheduleDailyReminder(istTime: string, title: string, body: string): Promise<boolean> {
  try {
    const { hour, minute } = istToLocalClock(istTime, new Date().getTimezoneOffset());
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('daily', { name: 'Daily snap reminder', importance: Notifications.AndroidImportance.DEFAULT });
    }
    await Notifications.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined);
    await Notifications.scheduleNotificationAsync({
      identifier: DAILY_ID,
      content: { title, body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'daily' },
    });
    return true;
  } catch {
    return false;
  }
}
