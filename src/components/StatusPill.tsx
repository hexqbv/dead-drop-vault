import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { theme } from '../theme';

interface StatusPillProps {
  locked: boolean;
}

export function StatusPill({ locked }: StatusPillProps) {
  return (
    <View style={[styles.container, locked ? styles.lockedContainer : styles.unlockedContainer]}>
      <View style={[styles.indicatorDot, locked ? styles.lockedDot : styles.unlockedDot]} />
      <Text style={[styles.statusText, locked ? styles.lockedText : styles.unlockedText]}>
        {locked ? 'LOCKED · SHAKE TWICE TO WAKE' : 'UNLOCKED'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.full,
    borderWidth: 1,
  },
  lockedContainer: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
  },
  unlockedContainer: {
    backgroundColor: '#052e16',
    borderColor: '#15803d',
  },
  indicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: theme.spacing.sm,
  },
  lockedDot: {
    backgroundColor: theme.colors.danger,
  },
  unlockedDot: {
    backgroundColor: theme.colors.success,
  },
  statusText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  lockedText: {
    color: theme.colors.textSubtle,
  },
  unlockedText: {
    color: '#86efac',
  },
});
