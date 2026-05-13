import { Platform } from 'react-native';

const NOTIF_ID_KEY = 'monarch_weekly_notif_id';

/** Schedule (or reschedule) a weekly Sunday 8am import reminder. No-op on web. */
export async function scheduleWeeklyReminder(daysSinceImport: number): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const Notifications = await import('expo-notifications');

    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;

    // Cancel any existing reminder before rescheduling
    await cancelWeeklyReminder();

    await Notifications.scheduleNotificationAsync({
      content: {
        title: '📊 Time to sync Monarch!',
        body:  `Last import was ${daysSinceImport} day${daysSinceImport !== 1 ? 's' : ''} ago. Keep your finance data fresh.`,
        sound: true,
      },
      trigger: {
        type:    Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 1, // Sunday
        hour:    8,
        minute:  0,
      },
    });
  } catch (e) {
    // expo-notifications not available in this environment — silently skip
  }
}

export async function cancelWeeklyReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (_) {}
}
