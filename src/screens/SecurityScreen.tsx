import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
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

  const detectorRef = useRef<ShakeDetector>(new ShakeDetector());
  const prevMagRef = useRef<number>(1.0);

  // Load saved sensitivity settings on mount
  useEffect(() => {
    getSettings()
      .then((s) => {
        setSensitivity(s.sensitivity);
      })
      .catch(() => {});
  }, []);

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
          </View>
        </View>

        {/* Section 3: Second Factor */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SECOND FACTOR</Text>
          <View style={styles.card}>
            <Text style={styles.placeholderText}>
              Biometric authentication policies and encrypted PIN fallback controls.
            </Text>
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
  buttonPressed: {
    opacity: 0.7,
  },
});
