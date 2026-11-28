import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricAuthReason =
  | 'success'
  | 'cancelled'
  | 'failed'
  | 'not_enrolled'
  | 'not_available'
  | 'error';

export interface BiometricAuthResult {
  ok: boolean;
  reason: BiometricAuthReason;
}

/**
 * Checks whether biometric hardware is present on the device
 * AND at least one biometric credential (fingerprint, facial data, iris) is enrolled.
 * Never throws; returns false on any error.
 */
export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return false;
    }
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return Boolean(isEnrolled);
  } catch {
    return false;
  }
}

/**
 * Attempts biometric authentication using TouchID, FaceID, or fingerprint scanner.
 * Device passcode fallback is disabled so custom PIN fallback can be used instead.
 * Never throws; returns a structured result object.
 */
export async function authenticateBiometric(
  promptMessage = 'Authenticate to access Dead Drop Vault'
): Promise<BiometricAuthResult> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return { ok: false, reason: 'not_available' };
    }

    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (!isEnrolled) {
      return { ok: false, reason: 'not_enrolled' };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      disableDeviceFallback: true,
      fallbackLabel: '',
      requireConfirmation: true,
    });

    if (result.success) {
      return { ok: true, reason: 'success' };
    }

    switch (result.error) {
      case 'user_cancel':
      case 'app_cancel':
      case 'system_cancel':
      case 'user_fallback':
        return { ok: false, reason: 'cancelled' };
      case 'not_enrolled':
      case 'passcode_not_set':
        return { ok: false, reason: 'not_enrolled' };
      case 'not_available':
        return { ok: false, reason: 'not_available' };
      case 'authentication_failed':
      case 'lockout':
        return { ok: false, reason: 'failed' };
      default:
        return { ok: false, reason: 'error' };
    }
  } catch {
    return { ok: false, reason: 'error' };
  }
}
