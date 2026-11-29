import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';

export default function SecurityScreen() {
  const router = useRouter();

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
            <Text style={styles.placeholderText}>
              Real-time accelerometer diagnostics will initialize here.
            </Text>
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
  placeholderText: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSubtle,
    lineHeight: 20,
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
