import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Tracks the note ID currently open in ComposeScreen for notification suppression
let activeOpenNoteId: string | null = null;

export function setCurrentlyOpenNoteId(noteId: string | null): void {
  activeOpenNoteId = noteId;
}

export function getCurrentlyOpenNoteId(): string | null {
  return activeOpenNoteId;
}

// Global notification presentation handler
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data;
    const noteId = data && typeof data === 'object' && 'noteId' in data ? (data as { noteId: string }).noteId : null;

    // Suppress in-app banner/alert if the user is actively viewing this specific note
    if (activeOpenNoteId && noteId && activeOpenNoteId === noteId) {
      return {
        shouldShowAlert: false,
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    }

    return {
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    };
  },
});

export function extractNoteIdFromResponse(
  response: Notifications.NotificationResponse | null | undefined
): string | null {
  if (!response) return null;
  const data = response.notification.request.content.data;
  return data && typeof data === 'object' && 'noteId' in data
    ? (data as { noteId: string }).noteId
    : null;
}

export const NOTIFICATION_CHANNEL_ID = 'dead-drop-reminders';

export async function setupNotificationChannel(): Promise<void> {
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
        name: 'Dead Drop Reminders',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#00ff66',
        sound: 'default',
      });
    } catch (err) {
      console.warn('Failed to setup notification channel:', err);
    }
  }
}

export interface PermissionResult {
  granted: boolean;
  canAskAgain: boolean;
}

export async function checkNotificationPermission(): Promise<PermissionResult> {
  try {
    const status = await Notifications.getPermissionsAsync();
    return {
      granted: status.granted || status.status === 'granted',
      canAskAgain: status.canAskAgain,
    };
  } catch (err) {
    console.warn('Failed to check notification permission:', err);
    return { granted: false, canAskAgain: true };
  }
}

export async function requestNotificationPermission(): Promise<PermissionResult> {
  try {
    const status = await Notifications.requestPermissionsAsync();
    return {
      granted: status.granted || status.status === 'granted',
      canAskAgain: status.canAskAgain,
    };
  } catch (err) {
    console.warn('Failed to request notification permission:', err);
    return { granted: false, canAskAgain: false };
  }
}

export async function cancelScheduledNotification(notificationId?: string): Promise<void> {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (err) {
    console.warn(`Failed to cancel notification ${notificationId}:`, err);
  }
}

export async function scheduleCheckinReminder(
  noteId: string,
  option: '1h' | 'tomorrow_9am'
): Promise<string | null> {
  try {
    await setupNotificationChannel();

    let trigger: Notifications.NotificationTriggerInput;

    if (option === '1h') {
      trigger = {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 3600,
        channelId: NOTIFICATION_CHANNEL_ID,
      };
    } else {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + 1);
      targetDate.setHours(9, 0, 0, 0);

      trigger = {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: targetDate,
        channelId: NOTIFICATION_CHANNEL_ID,
      };
    }

    // Generic title and body only; never leak note title or payload content
    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Dead Drop Vault',
        body: 'Check-in reminder',
        data: { noteId },
        sound: true,
      },
      trigger,
    });

    return identifier;
  } catch (err) {
    console.error('Failed to schedule check-in notification:', err);
    return null;
  }
}
