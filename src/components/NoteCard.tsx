import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Note, NoteTag } from '../types/note';
import { theme } from '../theme';

interface NoteCardProps {
  note: Note;
  locked: boolean;
  onPress?: () => void;
}

function getTagColors(tag: NoteTag) {
  switch (tag) {
    case 'Field':
      return { bg: '#083344', text: '#38bdf8', border: '#0e7490' };
    case 'Cue':
      return { bg: '#451a03', text: '#fbbf24', border: '#b45309' };
    case 'Check-in':
      return { bg: '#052e16', text: '#4ade80', border: '#15803d' };
    case 'Code':
      return { bg: '#2e1065', text: '#c084fc', border: '#6b21a8' };
    default:
      return { bg: theme.colors.surfaceMuted, text: theme.colors.textSubtle, border: theme.colors.border };
  }
}

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function NoteCard({ note, locked, onPress }: NoteCardProps) {
  const tagColors = getTagColors(note.tag);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      disabled={locked}
      activeOpacity={locked ? 1 : 0.7}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title} numberOfLines={1}>
          {note.title}
        </Text>
        <View style={[styles.tagBadge, { backgroundColor: tagColors.bg, borderColor: tagColors.border }]}>
          <Text style={[styles.tagText, { color: tagColors.text }]}>{note.tag}</Text>
        </View>
      </View>

      <Text style={styles.timestamp}>{formatTimestamp(note.createdAt)}</Text>

      <View style={styles.bodyContainer}>
        {locked ? (
          <View style={styles.maskedContainer}>
            <View style={[styles.maskBar, { width: '92%' }]} />
            <View style={[styles.maskBar, { width: '84%' }]} />
            <View style={[styles.maskBar, { width: '68%' }]} />
            <Text style={styles.maskDots}>•••••••• •••••••• ••••••••</Text>
          </View>
        ) : (
          <Text style={styles.bodyText}>{note.body}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
    marginRight: theme.spacing.sm,
  },
  tagBadge: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.radii.xs,
    borderWidth: 1,
  },
  tagText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  timestamp: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textMuted,
    marginBottom: theme.spacing.sm,
  },
  bodyContainer: {
    marginTop: theme.spacing.xs,
  },
  bodyText: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSubtle,
    lineHeight: 20,
  },
  maskedContainer: {
    opacity: 0.35,
    gap: 6,
    paddingVertical: 2,
  },
  maskBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.textMuted,
  },
  maskDots: {
    fontSize: 10,
    letterSpacing: 2,
    color: theme.colors.textMuted,
    marginTop: 2,
  },
});
