import React, { useState, useEffect, useCallback } from 'react';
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

      Accelerometer.setUpdateInterval(50);
      const subscription = Accelerometer.addListener(({ x, y, z }) => {
        setSensorData({ x, y, z });
      });

      return () => {
        subscription.remove();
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
          </View>
        </View>

        {/* Section 2: Gesture */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>GESTURE</Text>
          <View style={styles.card}>
            <Text style={styles.placeholderText}>
              Double-shake gesture thresholds, temporal windows, and sensitivity configuration.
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
  sensorLabel: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
    color: theme.colors.textSubtle,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  sensorValue: {
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
    fontVariant: ['tabular-nums'],
  },
  placeholderText: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSubtle,
    lineHeight: 20,
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
