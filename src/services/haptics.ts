import * as Haptics from 'expo-haptics';

/**
 * Trigger a subtle tick / selection haptic feedback.
 */
export async function tick(): Promise<void> {
  try {
    await Haptics.selectionAsync();
  } catch {
    // Graceful fallback if haptics are unsupported or disabled
  }
}

/**
 * Trigger a success notification haptic pattern.
 */
export async function success(): Promise<void> {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Graceful fallback if haptics are unsupported or disabled
  }
}

/**
 * Trigger a warning notification haptic pattern.
 */
export async function warning(): Promise<void> {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Graceful fallback if haptics are unsupported or disabled
  }
}

/**
 * Trigger a distinct lock impact haptic feedback (heavy mechanical feel).
 */
export async function lock(): Promise<void> {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  } catch {
    // Graceful fallback if haptics are unsupported or disabled
  }
}
