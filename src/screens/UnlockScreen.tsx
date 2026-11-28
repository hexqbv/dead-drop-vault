import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { useLock } from '../hooks/LockContext';
import { hasPin, setPin as setPinService, verifyPin } from '../services/pin';
import { isBiometricAvailable, authenticateBiometric } from '../services/biometrics';
import { tick, success, warning } from '../services/haptics';

export default function UnlockScreen() {
  const router = useRouter();
  const { unlock, suspendAutoLock, resumeAutoLock } = useLock();

  const [loading, setLoading] = useState(true);
  const [hasConfiguredPin, setHasConfiguredPin] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  const [pin, setPin] = useState('');
  const [createStep, setCreateStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');

  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const [pinExists, bioAvailable] = await Promise.all([
          hasPin(),
          isBiometricAvailable(),
        ]);
        if (isMounted) {
          setHasConfiguredPin(pinExists);
          setBiometricAvailable(bioAvailable);
          setLoading(false);
        }
      } catch {
        if (isMounted) {
          setHasConfiguredPin(false);
          setBiometricAvailable(false);
          setLoading(false);
        }
      }
    }
    checkAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCancel = useCallback(() => {
    router.back();
  }, [router]);

  const handleBiometricAuth = useCallback(async () => {
    if (processing) return;
    setError('');
    suspendAutoLock();
    try {
      const res = await authenticateBiometric('Authenticate to unlock Dead Drop Vault');
      if (res.ok) {
        unlock();
        await success();
        router.back();
      } else {
        if (res.reason === 'failed') {
          await warning();
          setError('Biometric authentication failed. Enter your PIN.');
        } else if (res.reason === 'not_available' || res.reason === 'not_enrolled') {
          setBiometricAvailable(false);
          setError('Biometrics unavailable. Please use PIN.');
        }
        // 'cancelled' gracefully falls back to keypad without noisy error
      }
    } finally {
      resumeAutoLock();
    }
  }, [processing, unlock, router, suspendAutoLock, resumeAutoLock]);

  const handleDigit = useCallback(
    async (digit: string) => {
      if (processing) return;
      if (pin.length >= 6) return;
      await tick();
      setError('');
      setPin((prev) => prev + digit);
    },
    [processing, pin]
  );

  const handleDelete = useCallback(async () => {
    if (processing || pin.length === 0) return;
    await tick();
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }, [processing, pin]);

  const handleSubmit = useCallback(async () => {
    if (processing || pin.length < 4) return;
    setProcessing(true);
    setError('');

    if (!hasConfiguredPin) {
      // Create-PIN flow
      if (createStep === 'enter') {
        await tick();
        setFirstPin(pin);
        setPin('');
        setCreateStep('confirm');
        setProcessing(false);
      } else {
        // Confirmation step
        if (pin !== firstPin) {
          await warning();
          setError('PINs do not match. Please try again.');
          setPin('');
          setFirstPin('');
          setCreateStep('enter');
          setProcessing(false);
        } else {
          const res = await setPinService(pin);
          if (res.success) {
            unlock();
            await success();
            router.back();
          } else {
            await warning();
            setError(res.error || 'Failed to set PIN.');
            setPin('');
            setFirstPin('');
            setCreateStep('enter');
            setProcessing(false);
          }
        }
      }
    } else {
      // Existing PIN verification
      const ok = await verifyPin(pin);
      if (ok) {
        unlock();
        await success();
        router.back();
      } else {
        await warning();
        setError('Incorrect PIN. Access denied.');
        setPin('');
        setProcessing(false);
      }
    }
  }, [processing, pin, hasConfiguredPin, createStep, firstPin, unlock, router]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <Text style={styles.loadingText}>Initializing security...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const getTitle = () => {
    if (!hasConfiguredPin) {
      return createStep === 'enter' ? 'Create Vault PIN' : 'Confirm Vault PIN';
    }
    return 'Unlock Vault';
  };

  const getSubtitle = () => {
    if (!hasConfiguredPin) {
      return createStep === 'enter'
        ? 'Enter 4 to 6 digits to secure your vault'
        : 'Re-enter your PIN to confirm';
    }
    return 'Enter your secure PIN';
  };

  const getSubmitLabel = () => {
    if (!hasConfiguredPin) {
      return createStep === 'enter' ? 'Next' : 'Set PIN';
    }
    return 'Unlock';
  };

  const canSubmit = pin.length >= 4 && !processing;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {/* Header with Cancel action */}
        <View style={styles.header}>
          <Pressable
            onPress={handleCancel}
            style={({ pressed }) => [
              styles.cancelButton,
              pressed && styles.buttonPressed,
            ]}
            hitSlop={12}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </Pressable>
          <Text style={styles.securityBadge}>DEAD DROP SECURITY</Text>
          <View style={styles.headerSpacer} />
        </View>

        {/* Content area */}
        <View style={styles.content}>
          <Text style={styles.title}>{getTitle()}</Text>
          <Text style={styles.subtitle}>{getSubtitle()}</Text>

          {/* Biometrics button (only shown if biometrics available and PIN configured) */}
          {hasConfiguredPin && biometricAvailable && (
            <Pressable
              onPress={handleBiometricAuth}
              style={({ pressed }) => [
                styles.biometricButton,
                pressed && styles.biometricButtonPressed,
              ]}
            >
              <Text style={styles.biometricButtonText}>Use Biometrics</Text>
            </Pressable>
          )}

          {/* PIN dots display */}
          <View style={styles.dotsContainer}>
            {[0, 1, 2, 3, 4, 5].map((index) => {
              const isFilled = index < pin.length;
              return (
                <View
                  key={index}
                  style={[styles.dot, isFilled && styles.dotFilled]}
                />
              );
            })}
          </View>

          {/* Inline error display without leaking data */}
          <View style={styles.errorContainer}>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        </View>

        {/* Numeric keypad */}
        <View style={styles.keypad}>
          <View style={styles.keyRow}>
            {['1', '2', '3'].map((digit) => (
              <Pressable
                key={digit}
                onPress={() => handleDigit(digit)}
                style={({ pressed }) => [
                  styles.keyButton,
                  pressed && styles.keyPressed,
                ]}
              >
                <Text style={styles.keyDigit}>{digit}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.keyRow}>
            {['4', '5', '6'].map((digit) => (
              <Pressable
                key={digit}
                onPress={() => handleDigit(digit)}
                style={({ pressed }) => [
                  styles.keyButton,
                  pressed && styles.keyPressed,
                ]}
              >
                <Text style={styles.keyDigit}>{digit}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.keyRow}>
            {['7', '8', '9'].map((digit) => (
              <Pressable
                key={digit}
                onPress={() => handleDigit(digit)}
                style={({ pressed }) => [
                  styles.keyButton,
                  pressed && styles.keyPressed,
                ]}
              >
                <Text style={styles.keyDigit}>{digit}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.keyRow}>
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [
                styles.keyButton,
                styles.keyAction,
                pressed && styles.keyPressed,
              ]}
              hitSlop={8}
            >
              <Text style={styles.keyActionText}>⌫</Text>
            </Pressable>

            <Pressable
              onPress={() => handleDigit('0')}
              style={({ pressed }) => [
                styles.keyButton,
                pressed && styles.keyPressed,
              ]}
            >
              <Text style={styles.keyDigit}>0</Text>
            </Pressable>

            <Pressable
              onPress={handleSubmit}
              disabled={!canSubmit}
              style={({ pressed }) => [
                styles.keyButton,
                styles.keyAction,
                canSubmit ? styles.keyActionSubmitActive : styles.keyActionSubmitDisabled,
                pressed && canSubmit && styles.keyPressed,
              ]}
            >
              <Text
                style={[
                  styles.submitText,
                  canSubmit ? styles.submitTextActive : styles.submitTextDisabled,
                ]}
              >
                {getSubmitLabel()}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
    justifyContent: 'space-between',
    paddingBottom: theme.spacing.lg,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: theme.spacing.md,
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.sm,
  },
  cancelButton: {
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
  },
  cancelButtonText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.md,
  },
  securityBadge: {
    color: theme.colors.textMuted,
    fontSize: theme.fontSizes.xs,
    letterSpacing: 1.5,
    fontWeight: '700',
  },
  headerSpacer: {
    width: 60,
  },
  content: {
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  title: {
    fontSize: theme.fontSizes.xl,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
  },
  subtitle: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSubtle,
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
  },
  biometricButton: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radii.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.lg,
  },
  biometricButtonPressed: {
    backgroundColor: theme.colors.border,
  },
  biometricButtonText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 32,
    marginVertical: theme.spacing.md,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: 'transparent',
    marginHorizontal: theme.spacing.xs + 2,
  },
  dotFilled: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  errorContainer: {
    minHeight: 24,
    marginTop: theme.spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.sm,
    textAlign: 'center',
    fontWeight: '500',
  },
  keypad: {
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.md,
  },
  keyButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  keyPressed: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.accentMuted,
  },
  keyDigit: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.xxl,
    fontWeight: '500',
  },
  keyAction: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  keyActionText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xl,
  },
  keyActionSubmitActive: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.accent,
  },
  keyActionSubmitDisabled: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  submitText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: '700',
  },
  submitTextActive: {
    color: theme.colors.accent,
  },
  submitTextDisabled: {
    color: theme.colors.textMuted,
  },
  buttonPressed: {
    opacity: 0.6,
  },
});
