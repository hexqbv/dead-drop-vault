import React from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { theme } from '../theme';
import { CueData } from '../services/cue';

interface CueCardProps {
  cue: CueData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSaveAsNote: (cue: CueData) => void;
  isUnlocked: boolean;
  isOffline?: boolean;
}

export function CueCard({
  cue,
  loading,
  error,
  onRetry,
  onSaveAsNote,
  isUnlocked,
  isOffline,
}: CueCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.badgeContainer}>
          <Text style={styles.badgeText}>CUE OF THE DAY</Text>
          {isOffline && (
            <Text style={styles.offlineBadge}>Offline · showing saved cue</Text>
          )}
        </View>

        {cue && (
          <Pressable
            onPress={() => onSaveAsNote(cue)}
            disabled={!isUnlocked}
            style={({ pressed }) => [
              styles.saveButton,
              !isUnlocked ? styles.saveButtonDisabled : styles.saveButtonEnabled,
              pressed && isUnlocked && styles.buttonPressed,
            ]}
            hitSlop={6}
          >
            <Text
              style={[
                styles.saveButtonText,
                !isUnlocked
                  ? styles.saveButtonTextDisabled
                  : styles.saveButtonTextEnabled,
              ]}
            >
              + Save as note
            </Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={theme.colors.accent} />
          <Text style={styles.loadingText}>Fetching secure cue…</Text>
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [
              styles.retryButton,
              pressed && styles.buttonPressed,
            ]}
            hitSlop={8}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : cue ? (
        <View style={styles.contentBox}>
          <Text style={styles.quoteText}>"{cue.quote}"</Text>
          <Text style={styles.authorText}>— {cue.author}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    flexWrap: 'wrap',
  },
  badgeText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  offlineBadge: {
    color: theme.colors.textMuted,
    fontSize: 10,
    fontStyle: 'italic',
  },
  saveButton: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: theme.radii.xs,
    borderWidth: 1,
  },
  saveButtonEnabled: {
    backgroundColor: '#0c4a6e',
    borderColor: theme.colors.accent,
  },
  saveButtonDisabled: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
    opacity: 0.5,
  },
  saveButtonText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  saveButtonTextEnabled: {
    color: theme.colors.accent,
  },
  saveButtonTextDisabled: {
    color: theme.colors.textMuted,
  },
  centerBox: {
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  loadingText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
  },
  errorBox: {
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.xs,
    flex: 1,
    marginRight: theme.spacing.sm,
  },
  retryButton: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radii.xs,
  },
  retryButtonText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  contentBox: {
    gap: theme.spacing.xs,
  },
  quoteText: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.sm,
    fontStyle: 'italic',
    lineHeight: 20,
  },
  authorText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
    textAlign: 'right',
    fontWeight: '500',
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
