import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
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
  DEFAULT_SETTINGS,
} from '../storage/settings';

interface SensorData {
  x: number;
  y: number;
  z: number;
}

export default function SecurityScreen() {
  const router = useRouter();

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

  const detectorRef = useRef<ShakeDetector>(new ShakeDetector());
  const prevMagRef = useRef<number>(1.0);

  // Load saved settings on mount
  useEffect(() => {
    getSettings()
      .then((s) => {
        setSensitivity(s.sensitivity);
        setMinGapMs(s.minGapMs);
        setMaxGapMs(s.maxGapMs);
        setCooldownMs(s.cooldownMs);
        setRequireSecondFactor(s.requireSecondFactor);
      })
      .catch(() => {});
  }, []);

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
          </View>
        </View>

        {/* Section 4: Auto-lock */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>AUTO-LOCK</Text>
          <View style={styles.card}>
            <Text style={styles.placeholderText}>
              Automated inactivity timeouts and app backgrounding security rules.
            </Text>
          </View>
        </View>
      </ScrollView>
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
  buttonPressed: {
    opacity: 0.7,
  },
});
