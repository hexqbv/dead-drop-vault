import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const PIN_SALT_KEY = 'vault_pin_salt';
const PIN_HASH_KEY = 'vault_pin_hash';

export interface PinResult {
  success: boolean;
  error?: string;
}

/**
 * Validates that a PIN consists of 4 to 6 numeric digits only.
 */
export function isValidPinFormat(pin: string): boolean {
  if (typeof pin !== 'string') return false;
  return /^\d{4,6}$/.test(pin);
}

/**
 * Checks whether a PIN is currently configured in SecureStore.
 */
export async function hasPin(): Promise<boolean> {
  try {
    const hash = await SecureStore.getItemAsync(PIN_HASH_KEY);
    return Boolean(hash);
  } catch {
    return false;
  }
}

/**
 * Sets a new PIN.
 * Rejects any PIN that is not 4 to 6 digits with a clear error result.
 * Stores only a cryptographically random salt and the SHA-256 hash of (salt + pin) in SecureStore.
 * The raw PIN is never stored.
 */
export async function setPin(pin: string): Promise<PinResult> {
  if (!isValidPinFormat(pin)) {
    return {
      success: false,
      error: 'Invalid PIN: PIN must be between 4 and 6 numeric digits.',
    };
  }

  try {
    const saltBytes = Crypto.getRandomBytes(16);
    const salt = Array.from(saltBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      salt + pin
    );

    await SecureStore.setItemAsync(PIN_SALT_KEY, salt);
    await SecureStore.setItemAsync(PIN_HASH_KEY, hash);

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to securely store PIN.',
    };
  }
}

/**
 * Performs a constant-time style comparison between two strings
 * to resist timing attacks.
 */
function constantTimeCompare(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

/**
 * Verifies an entered PIN against the stored salt + SHA-256 hash
 * using a constant-time comparison.
 */
export async function verifyPin(pin: string): Promise<boolean> {
  if (!pin || typeof pin !== 'string') {
    return false;
  }

  try {
    const [salt, storedHash] = await Promise.all([
      SecureStore.getItemAsync(PIN_SALT_KEY),
      SecureStore.getItemAsync(PIN_HASH_KEY),
    ]);

    if (!salt || !storedHash) {
      return false;
    }

    const computedHash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      salt + pin
    );

    return constantTimeCompare(computedHash, storedHash);
  } catch {
    return false;
  }
}

/**
 * Clears stored PIN data from SecureStore.
 */
export async function removePin(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(PIN_SALT_KEY);
    await SecureStore.deleteItemAsync(PIN_HASH_KEY);
  } catch {
    // Ignore deletion errors
  }
}
