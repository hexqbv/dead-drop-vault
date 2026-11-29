import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
  Modal,
  AppState,
  AppStateStatus,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Accelerometer } from 'expo-sensors';
import { theme } from '../theme';
import { magnitude, lowPass, netDeviation } from '../services/motion';
import {
  ShakeDetector,
  ShakeState,
  SENSITIVITY_THRESHOLDS,
  DEFAULT_SHAKE_CONFIG,
} from '../services/shakeDetector';
import {
  getSettings,
  updateSettings,
  ShakeSensitivity,
  AutoLockOption,
  DEFAULT_SETTINGS,
} from '../storage/settings';
import { hasPin, setPin, verifyPin } from '../services/pin';
import { tick, success, warning } from '../services/haptics';
import { isBiometricAvailable, authenticateBiometric } from '../services/biometrics';
import { useLock } from '../hooks/LockContext';

interface SensorData {
  x: number;
  y: number;
  z: number;
}

export default function SecurityScreen() {
  const router = useRouter();
  const { suspendAutoLock, resumeAutoLock } = useLock();

  const [appState, setAppState] = useState<AppStateStatus>(
    (AppState.currentState ?? 'active') as AppStateStatus
  );
  const [sensorData, setSensorData] = useState<SensorData>({ x: 0, y: 0, z: 0 });
  const [magnitudeVal, setMagnitudeVal] = useState<number>(1.0);
  const [netDeviationVal, setNetDeviationVal] = useState<number>(0.0);
  const [shakeState, setShakeState] = useState<ShakeState>('Idle');
  const [doubleShakeCount, setDoubleShakeCount] = useState<number>(0);
  const [sensitivity, setSensitivity] = useState<ShakeSensitivity>('medium');
  const [minGapMs, setMinGapMs] = useState<number>(DEFAULT_SETTINGS.minGapMs);
  const [maxGapMs, setMaxGapMs] = useState<number>(DEFAULT_SETTINGS.maxGapMs);
  const [cooldownMs, setCooldownMs] = useState<number>(DEFAULT_SETTINGS.cooldownMs);
  const [requireSecondFactor, setRequireSecondFactor] = useState<boolean>(true);
  const [hasConfiguredPin, setHasConfiguredPin] = useState<boolean>(false);
  const [autoLock, setAutoLock] = useState<AutoLockOption>('background');

  // PIN flow state
  const [pinModalVisible, setPinModalVisible] = useState<boolean>(false);
  const [pinFlowStep, setPinFlowStep] = useState<
    'verify_current' | 'enter_new' | 'confirm_new' | 'test_pin'
  >('enter_new');
  const [currentPinInput, setCurrentPinInput] = useState<string>('');
  const [newPinInput, setNewPinInput] = useState<string>('');
  const [confirmPinInput, setConfirmPinInput] = useState<string>('');
  const [testPinInput, setTestPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const [pinSuccessMsg, setPinSuccessMsg] = useState<string>('');
  const [pinProcessing, setPinProcessing] = useState<boolean>(false);

  // Test unlock flow state
  const [testResult, setTestResult] = useState<'success' | 'cancelled' | 'failed' | null>(
    null
  );
  const [testResultDetails, setTestResultDetails] = useState<string>('');
  const [isTestingUnlock, setIsTestingUnlock] = useState<boolean>(false);

  const detectorRef = useRef<ShakeDetector>(new ShakeDetector());
  const prevMagRef = useRef<number>(1.0);

  // Load saved settings & PIN status on mount
  useEffect(() => {
    getSettings()
      .then((s) => {
        setSensitivity(s.sensitivity);
        setMinGapMs(s.minGapMs);
        setMaxGapMs(s.maxGapMs);
        setCooldownMs(s.cooldownMs);
        setRequireSecondFactor(s.requireSecondFactor);
        setAutoLock(s.autoLock);
      })
      .catch(() => {});

    hasPin()
      .then(setHasConfiguredPin)
      .catch(() => setHasConfiguredPin(false));
  }, []);

  const handleAutoLockChange = async (option: AutoLockOption) => {
    setAutoLock(option);
    await tick();
    try {
      await updateSettings({ autoLock: option });
    } catch (err) {
      console.error('Failed to update autoLock setting:', err);
    }
  };

  const handleStartPinFlow = () => {
    setPinError('');
    setPinSuccessMsg('');
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    if (hasConfiguredPin) {
      setPinFlowStep('verify_current');
    } else {
      setPinFlowStep('enter_new');
    }
    setPinModalVisible(true);
  };

  const handleCancelPinFlow = () => {
    setPinModalVisible(false);
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setTestPinInput('');
    setPinError('');
    setPinSuccessMsg('');
    if (pinFlowStep === 'test_pin') {
      setTestResult('cancelled');
      setTestResultDetails('Test unlock flow cancelled by user');
      setIsTestingUnlock(false);
    }
  };

  const handlePinDigit = async (digit: string) => {
    if (pinProcessing) return;
    await tick();
    setPinError('');

    if (pinFlowStep === 'verify_current') {
      if (currentPinInput.length < 6) {
        setCurrentPinInput((p) => p + digit);
      }
    } else if (pinFlowStep === 'enter_new') {
      if (newPinInput.length < 6) {
        setNewPinInput((p) => p + digit);
      }
    } else if (pinFlowStep === 'confirm_new') {
      if (confirmPinInput.length < 6) {
        setConfirmPinInput((p) => p + digit);
      }
    } else if (pinFlowStep === 'test_pin') {
      if (testPinInput.length < 6) {
        setTestPinInput((p) => p + digit);
      }
    }
  };

  const handlePinDelete = async () => {
    if (pinProcessing) return;
    await tick();
    setPinError('');

    if (pinFlowStep === 'verify_current') {
      setCurrentPinInput((p) => p.slice(0, -1));
    } else if (pinFlowStep === 'enter_new') {
      setNewPinInput((p) => p.slice(0, -1));
    } else if (pinFlowStep === 'confirm_new') {
      setConfirmPinInput((p) => p.slice(0, -1));
    } else if (pinFlowStep === 'test_pin') {
      setTestPinInput((p) => p.slice(0, -1));
    }
  };

  const handlePinSubmit = async () => {
    if (pinProcessing) return;

    if (pinFlowStep === 'verify_current') {
      if (currentPinInput.length < 4 || currentPinInput.length > 6) {
        setPinError('Current PIN must be 4 to 6 digits.');
        await warning();
        return;
      }
      setPinProcessing(true);
      try {
        const isValid = await verifyPin(currentPinInput);
        if (isValid) {
          await success();
          setPinError('');
          setCurrentPinInput('');
          setPinFlowStep('enter_new');
        } else {
          await warning();
          setCurrentPinInput('');
          setPinError('Incorrect current PIN. Please try again.');
        }
      } catch {
        await warning();
        setPinError('Failed to verify current PIN.');
      } finally {
        setPinProcessing(false);
      }
    } else if (pinFlowStep === 'enter_new') {
      if (newPinInput.length < 4 || newPinInput.length > 6) {
        setPinError('New PIN must be 4 to 6 digits.');
        await warning();
        return;
      }
      await tick();
      setPinError('');
      setPinFlowStep('confirm_new');
    } else if (pinFlowStep === 'confirm_new') {
      if (confirmPinInput.length < 4 || confirmPinInput.length > 6) {
        setPinError('PIN must be 4 to 6 digits.');
        await warning();
        return;
      }
      if (confirmPinInput !== newPinInput) {
        await warning();
        setPinError('PINs do not match. Please re-enter.');
        setConfirmPinInput('');
        setNewPinInput('');
        setPinFlowStep('enter_new');
        return;
      }

      setPinProcessing(true);
      try {
        const res = await setPin(confirmPinInput);
        if (res.success) {
          await success();
          setHasConfiguredPin(true);
          setPinSuccessMsg('PIN successfully updated and encrypted.');
          setPinError('');
          setTimeout(() => {
            setPinModalVisible(false);
            setCurrentPinInput('');
            setNewPinInput('');
            setConfirmPinInput('');
            setPinSuccessMsg('');
          }, 900);
        } else {
          await warning();
          setPinError(res.error || 'Failed to save PIN.');
        }
      } catch {
        await warning();
        setPinError('An unexpected error occurred saving PIN.');
      } finally {
        setPinProcessing(false);
      }
    } else if (pinFlowStep === 'test_pin') {
      if (testPinInput.length < 4 || testPinInput.length > 6) {
        setPinError('PIN must be 4 to 6 digits.');
        await warning();
        return;
      }

      setPinProcessing(true);
      try {
        const isValid = await verifyPin(testPinInput);
        if (isValid) {
          await success();
          setPinModalVisible(false);
          setTestResult('success');
          setTestResultDetails('PIN verified successfully (vault not unlocked)');
        } else {
          await warning();
          setPinModalVisible(false);
          setTestResult('failed');
          setTestResultDetails('Incorrect PIN entered');
        }
      } catch {
        await warning();
        setPinModalVisible(false);
        setTestResult('failed');
        setTestResultDetails('PIN verification encountered an error');
      } finally {
        setPinProcessing(false);
        setIsTestingUnlock(false);
        setTestPinInput('');
      }
    }
  };

  const handleTestUnlock = async () => {
    if (isTestingUnlock) return;
    setIsTestingUnlock(true);
    setTestResult(null);
    setTestResultDetails('');

    // 1. Run biometric authentication if hardware and enrolled credentials exist
    const bioAvailable = await isBiometricAvailable();
    if (bioAvailable) {
      suspendAutoLock();
      try {
        const bioRes = await authenticateBiometric('Test biometric authentication');
        if (bioRes.ok) {
          await success();
          setTestResult('success');
          setTestResultDetails('Biometric authentication succeeded (vault not unlocked)');
          setIsTestingUnlock(false);
          return;
        } else if (bioRes.reason === 'cancelled') {
          // If biometric was cancelled and no PIN configured, record cancelled
          const pinConfigured = await hasPin();
          if (!pinConfigured) {
            setTestResult('cancelled');
            setTestResultDetails('Biometric prompt cancelled');
            setIsTestingUnlock(false);
            return;
          }
        }
      } finally {
        resumeAutoLock();
      }
    }

    // 2. Fall back to PIN verification
    const pinConfigured = await hasPin();
    if (pinConfigured) {
      setTestPinInput('');
      setPinError('');
      setPinFlowStep('test_pin');
      setPinModalVisible(true);
    } else {
      await warning();
      setTestResult('failed');
      setTestResultDetails('No biometric enrollment or security PIN configured');
      setIsTestingUnlock(false);
    }
  };

  const handleToggleSecondFactor = async (value: boolean) => {
    setRequireSecondFactor(value);
    try {
      await updateSettings({ requireSecondFactor: value });
    } catch (err) {
      console.error('Failed to update requireSecondFactor:', err);
    }
  };

  const handleSensitivityChange = async (newLevel: ShakeSensitivity) => {
    setSensitivity(newLevel);
    try {
      await updateSettings({ sensitivity: newLevel });
      const threshold =
        SENSITIVITY_THRESHOLDS[newLevel] ?? DEFAULT_SHAKE_CONFIG.threshold;
      detectorRef.current.updateConfig({ threshold });
    } catch (err) {
      console.error('Failed to save sensitivity setting:', err);
    }
  };

  const handleMinGapChange = async (delta: number) => {
    const next = Math.max(100, Math.min(minGapMs + delta, maxGapMs - 100));
    setMinGapMs(next);
    try {
      await updateSettings({ minGapMs: next });
      detectorRef.current.updateConfig({ minGapMs: next });
    } catch (err) {
      console.error('Failed to update minGapMs:', err);
    }
  };

  const handleMaxGapChange = async (delta: number) => {
    const next = Math.max(minGapMs + 100, Math.min(maxGapMs + delta, 2500));
    setMaxGapMs(next);
    try {
      await updateSettings({ maxGapMs: next });
      detectorRef.current.updateConfig({ maxGapMs: next });
    } catch (err) {
      console.error('Failed to update maxGapMs:', err);
    }
  };

  const handleCooldownChange = async (delta: number) => {
    const next = Math.max(300, Math.min(cooldownMs + delta, 2500));
    setCooldownMs(next);
    try {
      await updateSettings({ cooldownMs: next });
      detectorRef.current.updateConfig({ cooldownMs: next });
    } catch (err) {
      console.error('Failed to update cooldownMs:', err);
    }
  };

  const handleResetDefaults = async () => {
    const defaults = {
      sensitivity: DEFAULT_SETTINGS.sensitivity,
      minGapMs: DEFAULT_SETTINGS.minGapMs,
      maxGapMs: DEFAULT_SETTINGS.maxGapMs,
      cooldownMs: DEFAULT_SETTINGS.cooldownMs,
    };
    setSensitivity(defaults.sensitivity);
    setMinGapMs(defaults.minGapMs);
    setMaxGapMs(defaults.maxGapMs);
    setCooldownMs(defaults.cooldownMs);
    try {
      await updateSettings(defaults);
      const threshold =
        SENSITIVITY_THRESHOLDS[defaults.sensitivity] ?? DEFAULT_SHAKE_CONFIG.threshold;
      detectorRef.current.updateConfig({
        threshold,
        minGapMs: defaults.minGapMs,
        maxGapMs: defaults.maxGapMs,
        cooldownMs: defaults.cooldownMs,
      });
    } catch (err) {
      console.error('Failed to reset gesture settings to defaults:', err);
    }
  };

  // Listen to AppState changes
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setAppState(nextState);
    });
    return () => {
      subscription.remove();
    };
  }, []);

  // Subscribe to Accelerometer only while focused and appState is active
  useFocusEffect(
    useCallback(() => {
      if (appState !== 'active') {
        return;
      }

      let isSubscribed = true;

      // Sync detector settings with stored user preferences
      getSettings()
        .then((s) => {
          if (isSubscribed) {
            const threshold =
              SENSITIVITY_THRESHOLDS[s.sensitivity] ?? DEFAULT_SHAKE_CONFIG.threshold;
            detectorRef.current.updateConfig({
              threshold,
              minGapMs: s.minGapMs,
              maxGapMs: s.maxGapMs,
              cooldownMs: s.cooldownMs,
            });
          }
        })
        .catch(() => {});

      Accelerometer.setUpdateInterval(50);
      const subscription = Accelerometer.addListener(({ x, y, z }) => {
        setSensorData({ x, y, z });

        const rawMag = magnitude(x, y, z);
        const smoothedMag = lowPass(prevMagRef.current, rawMag, 0.5);
        prevMagRef.current = smoothedMag;

        const dev = netDeviation(smoothedMag);
        const now = Date.now();

        const triggered = detectorRef.current.update(dev, now);
        if (triggered) {
          setDoubleShakeCount((c) => c + 1);
        }

        setMagnitudeVal(smoothedMag);
        setNetDeviationVal(dev);
        setShakeState(detectorRef.current.getState(now));
      });

      return () => {
        isSubscribed = false;
        subscription.remove();
        detectorRef.current.reset();
        setShakeState('Idle');
      };
    }, [appState])
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.buttonPressed,
          ]}
          hitSlop={8}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Sensor & Security</Text>
        <View style={styles.headerRightSpacer} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Section 1: Live Sensor */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>LIVE SENSOR</Text>
          <View style={styles.card}>
            <View style={styles.sensorRow}>
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>X AXIS</Text>
                <Text style={styles.sensorValue}>{sensorData.x.toFixed(3)}</Text>
              </View>
              <View style={styles.sensorDivider} />
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>Y AXIS</Text>
                <Text style={styles.sensorValue}>{sensorData.y.toFixed(3)}</Text>
              </View>
              <View style={styles.sensorDivider} />
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>Z AXIS</Text>
                <Text style={styles.sensorValue}>{sensorData.z.toFixed(3)}</Text>
              </View>
            </View>

            <View style={styles.horizontalDivider} />

            <View style={styles.sensorRow}>
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>MAGNITUDE</Text>
                <Text style={styles.sensorValue}>{magnitudeVal.toFixed(3)}g</Text>
              </View>
              <View style={styles.sensorDivider} />
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>NET DEVIATION</Text>
                <Text style={styles.sensorValue}>{netDeviationVal.toFixed(3)}g</Text>
              </View>
            </View>

            <View style={styles.horizontalDivider} />

            <View style={styles.sensorRow}>
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>GESTURE STATE</Text>
                <View
                  style={[
                    styles.stateBadge,
                    shakeState === 'Double-shake' && styles.stateBadgeActive,
                    shakeState === 'Spike' && styles.stateBadgeSpike,
                  ]}
                >
                  <Text
                    style={[
                      styles.stateBadgeText,
                      shakeState === 'Double-shake' && styles.stateBadgeTextActive,
                      shakeState === 'Spike' && styles.stateBadgeTextSpike,
                    ]}
                  >
                    {shakeState}
                  </Text>
                </View>
              </View>
              <View style={styles.sensorDivider} />
              <View style={styles.sensorCol}>
                <Text style={styles.sensorLabel}>DOUBLE-SHAKES</Text>
                <Text style={styles.counterValue}>{doubleShakeCount}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Section 2: Gesture */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>GESTURE</Text>
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>SENSITIVITY PRESET</Text>
            <View style={styles.segmentedRow}>
              {(['low', 'medium', 'high'] as ShakeSensitivity[]).map((level) => {
                const isActive = sensitivity === level;
                return (
                  <Pressable
                    key={level}
                    onPress={() => handleSensitivityChange(level)}
                    style={({ pressed }) => [
                      styles.segmentButton,
                      isActive && styles.segmentButtonActive,
                      pressed && styles.buttonPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentButtonText,
                        isActive && styles.segmentButtonTextActive,
                      ]}
                    >
                      {level.charAt(0).toUpperCase() + level.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.fieldHint}>
              {sensitivity === 'low' &&
                'Low: 0.9g threshold (requires firm shake to prevent false triggers)'}
              {sensitivity === 'medium' &&
                'Medium: 0.6g threshold (balanced field default)'}
              {sensitivity === 'high' &&
                'High: 0.4g threshold (responsive, light shake trigger)'}
            </Text>

            <View style={styles.horizontalDivider} />

            {/* Stepper 1: minGapMs */}
            <View style={styles.stepperRow}>
              <View style={styles.stepperInfo}>
                <Text style={styles.stepperLabel}>MINIMUM GAP</Text>
                <Text style={styles.stepperHint}>Min gap between shake spikes</Text>
              </View>
              <View style={styles.stepperControls}>
                <Pressable
                  onPress={() => handleMinGapChange(-20)}
                  disabled={minGapMs <= 100}
                  style={({ pressed }) => [
                    styles.stepperBtn,
                    minGapMs <= 100 && styles.stepperBtnDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                >
                  <Text
                    style={[
                      styles.stepperBtnText,
                      minGapMs <= 100 && styles.stepperBtnTextDisabled,
                    ]}
                  >
                    −
                  </Text>
                </Pressable>
                <View style={styles.stepperValueBox}>
                  <Text style={styles.stepperValueText}>{minGapMs} ms</Text>
                </View>
                <Pressable
                  onPress={() => handleMinGapChange(20)}
                  disabled={minGapMs >= maxGapMs - 100}
                  style={({ pressed }) => [
                    styles.stepperBtn,
                    minGapMs >= maxGapMs - 100 && styles.stepperBtnDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                >
                  <Text
                    style={[
                      styles.stepperBtnText,
                      minGapMs >= maxGapMs - 100 && styles.stepperBtnTextDisabled,
                    ]}
                  >
                    +
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.horizontalDivider} />

            {/* Stepper 2: maxGapMs */}
            <View style={styles.stepperRow}>
              <View style={styles.stepperInfo}>
                <Text style={styles.stepperLabel}>MAXIMUM GAP</Text>
                <Text style={styles.stepperHint}>Max temporal gesture window</Text>
              </View>
              <View style={styles.stepperControls}>
                <Pressable
                  onPress={() => handleMaxGapChange(-100)}
                  disabled={maxGapMs <= minGapMs + 100}
                  style={({ pressed }) => [
                    styles.stepperBtn,
                    maxGapMs <= minGapMs + 100 && styles.stepperBtnDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                >
                  <Text
                    style={[
                      styles.stepperBtnText,
                      maxGapMs <= minGapMs + 100 && styles.stepperBtnTextDisabled,
                    ]}
                  >
                    −
                  </Text>
                </Pressable>
                <View style={styles.stepperValueBox}>
                  <Text style={styles.stepperValueText}>{maxGapMs} ms</Text>
                </View>
                <Pressable
                  onPress={() => handleMaxGapChange(100)}
                  disabled={maxGapMs >= 2500}
                  style={({ pressed }) => [
                    styles.stepperBtn,
                    maxGapMs >= 2500 && styles.stepperBtnDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                >
                  <Text
                    style={[
                      styles.stepperBtnText,
                      maxGapMs >= 2500 && styles.stepperBtnTextDisabled,
                    ]}
                  >
                    +
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.horizontalDivider} />

            {/* Stepper 3: cooldownMs */}
            <View style={styles.stepperRow}>
              <View style={styles.stepperInfo}>
                <Text style={styles.stepperLabel}>COOLDOWN</Text>
                <Text style={styles.stepperHint}>Lockout after trigger</Text>
              </View>
              <View style={styles.stepperControls}>
                <Pressable
                  onPress={() => handleCooldownChange(-100)}
                  disabled={cooldownMs <= 300}
                  style={({ pressed }) => [
                    styles.stepperBtn,
                    cooldownMs <= 300 && styles.stepperBtnDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                >
                  <Text
                    style={[
                      styles.stepperBtnText,
                      cooldownMs <= 300 && styles.stepperBtnTextDisabled,
                    ]}
                  >
                    −
                  </Text>
                </Pressable>
                <View style={styles.stepperValueBox}>
                  <Text style={styles.stepperValueText}>{cooldownMs} ms</Text>
                </View>
                <Pressable
                  onPress={() => handleCooldownChange(100)}
                  disabled={cooldownMs >= 2500}
                  style={({ pressed }) => [
                    styles.stepperBtn,
                    cooldownMs >= 2500 && styles.stepperBtnDisabled,
                    pressed && styles.buttonPressed,
                  ]}
                  hitSlop={6}
                >
                  <Text
                    style={[
                      styles.stepperBtnText,
                      cooldownMs >= 2500 && styles.stepperBtnTextDisabled,
                    ]}
                  >
                    +
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.horizontalDivider} />

            {/* Reset Defaults button */}
            <Pressable
              onPress={handleResetDefaults}
              style={({ pressed }) => [
                styles.resetBtn,
                pressed && styles.buttonPressed,
              ]}
            >
              <Text style={styles.resetBtnText}>Reset to defaults</Text>
            </Pressable>
          </View>
        </View>

        {/* Section 3: Second Factor */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SECOND FACTOR</Text>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.switchTitle}>Require Second Factor</Text>
                <Text style={styles.switchSubtitle}>
                  Prompt for Biometrics or PIN after double-shake gesture
                </Text>
              </View>
              <Switch
                value={requireSecondFactor}
                onValueChange={handleToggleSecondFactor}
                trackColor={{
                  false: theme.colors.surfaceMuted,
                  true: theme.colors.accent,
                }}
                thumbColor={theme.colors.text}
              />
            </View>

            {!requireSecondFactor && (
              <View style={styles.warningBox}>
                <Text style={styles.warningTitle}>⚠️ WARNING: DIRECT UNLOCK ACTIVE</Text>
                <Text style={styles.warningText}>
                  Second-factor authentication is disabled. A double-shake will directly unlock the vault without requiring fingerprint, facial recognition, or PIN entry.
                </Text>
              </View>
            )}

            <View style={styles.horizontalDivider} />

            {/* PIN Configuration */}
            <View style={styles.pinConfigRow}>
              <View style={styles.pinConfigInfo}>
                <Text style={styles.pinConfigTitle}>Security PIN</Text>
                <Text style={styles.pinConfigSubtitle}>
                  {hasConfiguredPin
                    ? 'Encrypted salted SHA-256 PIN configured'
                    : 'No PIN set — required for vault fallback'}
                </Text>
              </View>
              <Pressable
                onPress={handleStartPinFlow}
                style={({ pressed }) => [
                  styles.pinActionBtn,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={styles.pinActionBtnText}>
                  {hasConfiguredPin ? 'Change PIN' : 'Set PIN'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.horizontalDivider} />

            {/* Test Unlock Flow */}
            <View style={styles.testFlowRow}>
              <View style={styles.testFlowInfo}>
                <Text style={styles.testFlowTitle}>Test Unlock Flow</Text>
                <Text style={styles.testFlowSubtitle}>
                  Simulate biometric and PIN verification without unlocking vault
                </Text>
              </View>
              <Pressable
                onPress={handleTestUnlock}
                disabled={isTestingUnlock}
                style={({ pressed }) => [
                  styles.testActionBtn,
                  isTestingUnlock && styles.testActionBtnDisabled,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={styles.testActionBtnText}>
                  {isTestingUnlock ? 'Testing…' : 'Test Unlock'}
                </Text>
              </Pressable>
            </View>

            {testResult && (
              <View
                style={[
                  styles.testResultBox,
                  testResult === 'success' && styles.testResultBoxSuccess,
                  testResult === 'cancelled' && styles.testResultBoxCancelled,
                  testResult === 'failed' && styles.testResultBoxFailed,
                ]}
              >
                <View style={styles.testResultHeader}>
                  <Text
                    style={[
                      styles.testResultBadge,
                      testResult === 'success' && styles.testResultBadgeSuccess,
                      testResult === 'cancelled' && styles.testResultBadgeCancelled,
                      testResult === 'failed' && styles.testResultBadgeFailed,
                    ]}
                  >
                    {testResult === 'success'
                      ? 'RESULT: SUCCESS'
                      : testResult === 'cancelled'
                      ? 'RESULT: CANCELLED'
                      : 'RESULT: FAILED'}
                  </Text>
                  <Text style={styles.testResultVaultStatus}>Vault Locked</Text>
                </View>
                {testResultDetails ? (
                  <Text style={styles.testResultDetailText}>{testResultDetails}</Text>
                ) : null}
              </View>
            )}
          </View>
        </View>

        {/* Section 4: Auto-lock */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>AUTO-LOCK</Text>
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>AUTO-LOCK POLICY</Text>
            <Text style={styles.autoLockSubtitle}>
              Configure automated vault re-locking policy and inactivity timers.
            </Text>

            <View style={styles.optionsList}>
              {[
                {
                  id: 'background' as AutoLockOption,
                  label: 'Immediate on background',
                  hint: 'Locks vault immediately when leaving the application',
                },
                {
                  id: '30s' as AutoLockOption,
                  label: '30s',
                  hint: 'Locks after 30 seconds of inactivity or upon backgrounding',
                },
                {
                  id: '60s' as AutoLockOption,
                  label: '60s',
                  hint: 'Locks after 60 seconds of inactivity or upon backgrounding',
                },
                {
                  id: 'never' as AutoLockOption,
                  label: 'Never while active',
                  hint: 'Does not lock during inactivity; locks on app backgrounding',
                },
              ].map((opt, idx, arr) => {
                const isSelected = autoLock === opt.id;
                return (
                  <View key={opt.id}>
                    <Pressable
                      onPress={() => handleAutoLockChange(opt.id)}
                      style={({ pressed }) => [
                        styles.autoLockOptionRow,
                        isSelected && styles.autoLockOptionRowSelected,
                        pressed && styles.buttonPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.radioCircle,
                          isSelected && styles.radioCircleSelected,
                        ]}
                      >
                        {isSelected && <View style={styles.radioDot} />}
                      </View>
                      <View style={styles.autoLockOptionContent}>
                        <Text
                          style={[
                            styles.autoLockOptionTitle,
                            isSelected && styles.autoLockOptionTitleSelected,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        <Text style={styles.autoLockOptionHint}>{opt.hint}</Text>
                      </View>
                    </Pressable>
                    {idx < arr.length - 1 && <View style={styles.optionDivider} />}
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* PIN Setup / Change Modal */}
      <Modal
        visible={pinModalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={handleCancelPinFlow}
      >
        <SafeAreaView style={styles.modalSafeArea} edges={['top', 'left', 'right', 'bottom']}>
          <View style={styles.modalHeader}>
            <Pressable
              onPress={handleCancelPinFlow}
              style={({ pressed }) => [
                styles.modalCancelBtn,
                pressed && styles.buttonPressed,
              ]}
              hitSlop={8}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalHeaderTitle}>
              {pinFlowStep === 'test_pin'
                ? 'Test Unlock'
                : hasConfiguredPin
                ? 'Security PIN'
                : 'Set PIN'}
            </Text>
            <View style={styles.modalHeaderSpacer} />
          </View>

          <View style={styles.modalBody}>
            <Text style={styles.pinStepTitle}>
              {pinFlowStep === 'verify_current'
                ? 'VERIFY CURRENT PIN'
                : pinFlowStep === 'enter_new'
                ? hasConfiguredPin
                  ? 'ENTER NEW PIN'
                  : 'CREATE SECURITY PIN'
                : pinFlowStep === 'confirm_new'
                ? 'CONFIRM NEW PIN'
                : 'TEST PIN AUTHENTICATION'}
            </Text>
            <Text style={styles.pinStepSubtitle}>
              {pinFlowStep === 'verify_current'
                ? 'Enter your current PIN to authorize this change'
                : pinFlowStep === 'enter_new'
                ? 'Choose a 4 to 6 digit security PIN'
                : pinFlowStep === 'confirm_new'
                ? 'Re-enter your new PIN to confirm'
                : 'Enter PIN to test authentication without unlocking vault'}
            </Text>

            {/* Masked PIN dots - never display raw PIN digits */}
            <View style={styles.dotsRow}>
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const activeLen =
                  pinFlowStep === 'verify_current'
                    ? currentPinInput.length
                    : pinFlowStep === 'enter_new'
                    ? newPinInput.length
                    : pinFlowStep === 'confirm_new'
                    ? confirmPinInput.length
                    : testPinInput.length;
                const isFilled = idx < activeLen;
                return (
                  <View
                    key={idx}
                    style={[styles.pinDot, isFilled && styles.pinDotFilled]}
                  />
                );
              })}
            </View>

            {/* Error / Success feedback */}
            <View style={styles.feedbackContainer}>
              {pinError ? <Text style={styles.pinErrorText}>{pinError}</Text> : null}
              {pinSuccessMsg ? (
                <Text style={styles.pinSuccessText}>{pinSuccessMsg}</Text>
              ) : null}
            </View>
          </View>

          {/* Keypad */}
          <View style={styles.keypad}>
            <View style={styles.keyRow}>
              {['1', '2', '3'].map((digit) => (
                <Pressable
                  key={digit}
                  onPress={() => handlePinDigit(digit)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    pressed && styles.keyPressed,
                  ]}
                >
                  <Text style={styles.keyDigitText}>{digit}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.keyRow}>
              {['4', '5', '6'].map((digit) => (
                <Pressable
                  key={digit}
                  onPress={() => handlePinDigit(digit)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    pressed && styles.keyPressed,
                  ]}
                >
                  <Text style={styles.keyDigitText}>{digit}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.keyRow}>
              {['7', '8', '9'].map((digit) => (
                <Pressable
                  key={digit}
                  onPress={() => handlePinDigit(digit)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    pressed && styles.keyPressed,
                  ]}
                >
                  <Text style={styles.keyDigitText}>{digit}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.keyRow}>
              <Pressable
                onPress={handlePinDelete}
                style={({ pressed }) => [
                  styles.keyBtn,
                  styles.keyActionBtn,
                  pressed && styles.keyPressed,
                ]}
                hitSlop={8}
              >
                <Text style={styles.keyActionText}>⌫</Text>
              </Pressable>

              <Pressable
                onPress={() => handlePinDigit('0')}
                style={({ pressed }) => [
                  styles.keyBtn,
                  pressed && styles.keyPressed,
                ]}
              >
                <Text style={styles.keyDigitText}>0</Text>
              </Pressable>

              {(() => {
                const activeLen =
                  pinFlowStep === 'verify_current'
                    ? currentPinInput.length
                    : pinFlowStep === 'enter_new'
                    ? newPinInput.length
                    : pinFlowStep === 'confirm_new'
                    ? confirmPinInput.length
                    : testPinInput.length;
                const canSubmit = activeLen >= 4 && activeLen <= 6;
                return (
                  <Pressable
                    onPress={handlePinSubmit}
                    disabled={!canSubmit || pinProcessing}
                    style={({ pressed }) => [
                      styles.keyBtn,
                      styles.keyActionBtn,
                      canSubmit ? styles.keySubmitActive : styles.keySubmitDisabled,
                      pressed && canSubmit && styles.keyPressed,
                    ]}
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.keySubmitText,
                        canSubmit
                          ? styles.keySubmitTextActive
                          : styles.keySubmitTextDisabled,
                      ]}
                    >
                      {pinFlowStep === 'confirm_new'
                        ? 'Save'
                        : pinFlowStep === 'test_pin'
                        ? 'Test'
                        : 'Next'}
                    </Text>
                  </Pressable>
                );
              })()}
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  backButton: {
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  backButtonText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
  },
  headerRightSpacer: {
    width: 48,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: theme.spacing.md,
    gap: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
  },
  section: {
    gap: theme.spacing.xs,
  },
  sectionTitle: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: theme.colors.accent,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
  },
  sensorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: theme.spacing.xs,
  },
  sensorCol: {
    alignItems: 'center',
    flex: 1,
  },
  sensorDivider: {
    width: 1,
    height: 36,
    backgroundColor: theme.colors.border,
  },
  horizontalDivider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.sm,
  },
  sensorLabel: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
    color: theme.colors.textSubtle,
    letterSpacing: 0.8,
    marginBottom: 4,
    textAlign: 'center',
  },
  sensorValue: {
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },
  counterValue: {
    fontSize: theme.fontSizes.lg,
    fontWeight: '800',
    color: theme.colors.accent,
    fontVariant: ['tabular-nums'],
  },
  stateBadge: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 4,
    borderRadius: theme.radii.xs,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  stateBadgeActive: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderColor: theme.colors.accent,
  },
  stateBadgeSpike: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderColor: '#eab308',
  },
  stateBadgeText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    color: theme.colors.textSubtle,
    textTransform: 'uppercase',
  },
  stateBadgeTextActive: {
    color: theme.colors.accent,
  },
  stateBadgeTextSpike: {
    color: '#eab308',
  },
  placeholderText: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSubtle,
    lineHeight: 20,
  },
  fieldLabel: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    color: theme.colors.textSubtle,
    letterSpacing: 0.8,
    marginBottom: theme.spacing.xs,
  },
  fieldHint: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
    marginTop: theme.spacing.xs,
  },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radii.sm,
    padding: 3,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: theme.spacing.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.xs,
  },
  segmentButtonActive: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.accent,
    borderWidth: 1,
  },
  segmentButtonText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  segmentButtonTextActive: {
    color: theme.colors.accent,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.xs,
  },
  stepperInfo: {
    flex: 1,
    marginRight: theme.spacing.sm,
  },
  stepperLabel: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    color: theme.colors.text,
    letterSpacing: 0.6,
  },
  stepperHint: {
    fontSize: theme.fontSizes.xs - 1,
    color: theme.colors.textSubtle,
    marginTop: 2,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  stepperBtn: {
    width: 38,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
  },
  stepperBtnDisabled: {
    opacity: 0.3,
  },
  stepperBtnText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
  },
  stepperBtnTextDisabled: {
    color: theme.colors.textSubtle,
  },
  stepperValueBox: {
    paddingHorizontal: theme.spacing.sm,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValueText: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.xs + 1,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  resetBtn: {
    marginTop: theme.spacing.xs,
    paddingVertical: theme.spacing.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
  },
  resetBtnText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  switchInfo: {
    flex: 1,
  },
  switchTitle: {
    fontSize: theme.fontSizes.sm,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 2,
  },
  switchSubtitle: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
  },
  warningBox: {
    marginTop: theme.spacing.md,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: theme.colors.danger,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.sm,
  },
  warningTitle: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '800',
    color: theme.colors.danger,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  warningText: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.text,
    lineHeight: 18,
  },
  pinConfigRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: theme.spacing.xs,
    gap: theme.spacing.md,
  },
  pinConfigInfo: {
    flex: 1,
  },
  pinConfigTitle: {
    fontSize: theme.fontSizes.sm,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 2,
  },
  pinConfigSubtitle: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
  },
  pinActionBtn: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.accent,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
  },
  pinActionBtnText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
  },
  testFlowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: theme.spacing.xs,
    gap: theme.spacing.md,
  },
  testFlowInfo: {
    flex: 1,
  },
  testFlowTitle: {
    fontSize: theme.fontSizes.sm,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 2,
  },
  testFlowSubtitle: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
  },
  testActionBtn: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
  },
  testActionBtnDisabled: {
    opacity: 0.5,
  },
  testActionBtnText: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
  },
  testResultBox: {
    marginTop: theme.spacing.sm,
    padding: theme.spacing.sm,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
  },
  testResultBoxSuccess: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderColor: theme.colors.accent,
  },
  testResultBoxCancelled: {
    backgroundColor: 'rgba(234, 179, 8, 0.1)',
    borderColor: '#eab308',
  },
  testResultBoxFailed: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: theme.colors.danger,
  },
  testResultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  testResultBadge: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  testResultBadgeSuccess: {
    color: theme.colors.accent,
  },
  testResultBadgeCancelled: {
    color: '#eab308',
  },
  testResultBadgeFailed: {
    color: theme.colors.danger,
  },
  testResultVaultStatus: {
    fontSize: theme.fontSizes.xs - 1,
    fontWeight: '700',
    color: theme.colors.textSubtle,
    textTransform: 'uppercase',
  },
  testResultDetailText: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  modalCancelBtn: {
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  modalCancelText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
  },
  modalHeaderTitle: {
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
  },
  modalHeaderSpacer: {
    width: 48,
  },
  modalBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  pinStepTitle: {
    fontSize: theme.fontSizes.md,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: theme.colors.accent,
    marginBottom: theme.spacing.xs,
  },
  pinStepSubtitle: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    marginBottom: theme.spacing.xl,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  pinDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  feedbackContainer: {
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  pinErrorText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
    textAlign: 'center',
  },
  pinSuccessText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    textAlign: 'center',
  },
  keypad: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.sm,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: theme.spacing.md,
  },
  keyBtn: {
    width: 72,
    height: 60,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyDigitText: {
    fontSize: theme.fontSizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
  },
  keyActionBtn: {
    backgroundColor: theme.colors.surfaceMuted,
  },
  keyActionText: {
    fontSize: theme.fontSizes.md,
    color: theme.colors.textSubtle,
    fontWeight: '700',
  },
  keySubmitActive: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  keySubmitDisabled: {
    opacity: 0.3,
  },
  keySubmitText: {
    fontSize: theme.fontSizes.xs + 1,
    fontWeight: '700',
  },
  keySubmitTextActive: {
    color: theme.colors.background,
  },
  keySubmitTextDisabled: {
    color: theme.colors.textSubtle,
  },
  keyPressed: {
    opacity: 0.5,
  },
  autoLockSubtitle: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
    marginBottom: theme.spacing.sm,
  },
  optionsList: {
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  autoLockOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.md,
  },
  autoLockOptionRowSelected: {
    backgroundColor: 'rgba(34, 197, 94, 0.05)',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  radioCircleSelected: {
    borderColor: theme.colors.accent,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.accent,
  },
  autoLockOptionContent: {
    flex: 1,
  },
  autoLockOptionTitle: {
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: 2,
  },
  autoLockOptionTitleSelected: {
    color: theme.colors.accent,
    fontWeight: '700',
  },
  autoLockOptionHint: {
    fontSize: theme.fontSizes.xs - 1,
    color: theme.colors.textSubtle,
    lineHeight: 16,
  },
  optionDivider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginLeft: theme.spacing.md + 20 + theme.spacing.md,
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
