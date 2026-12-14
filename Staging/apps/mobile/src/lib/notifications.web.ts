export type NotifPermission = 'granted' | 'denied' | 'unavailable';

interface BrowserNotification { permission: 'default' | 'granted' | 'denied'; requestPermission(): Promise<'default' | 'granted' | 'denied'> }

/** Web preview: the browser's own permission prompt. */
export async function askNotificationPermission(): Promise<NotifPermission> {
  try {
    const N = (globalThis as unknown as { Notification?: BrowserNotification }).Notification;
    if (!N) return 'unavailable';
    if (N.permission === 'granted') return 'granted';
    if (N.permission === 'denied') return 'denied';
    return (await N.requestPermission()) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/** The web preview cannot schedule a daily reminder; the phone app does. */
export async function scheduleDailyReminder(_istTime: string, _title: string, _body: string): Promise<boolean> {
  return false;
}
