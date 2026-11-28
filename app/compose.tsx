import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { theme } from '../src/theme';
import { Note, NoteTag, NOTE_TAGS } from '../src/types/note';
import { saveNote, getNoteById, deleteNote } from '../src/storage/notes';

export default function ComposeModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const noteId = params.id;

  const [title, setTitle] = useState('');
  const [tag, setTag] = useState<NoteTag>('Field');
  const [body, setBody] = useState('');
  const [existingCreatedAt, setExistingCreatedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (noteId) {
      getNoteById(noteId).then((existing) => {
        if (existing) {
          setTitle(existing.title);
          setTag(existing.tag);
          setBody(existing.body);
          setExistingCreatedAt(existing.createdAt);
        }
      });
    }
  }, [noteId]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);

    const noteTitle = title.trim() || 'Untitled Note';
    const now = Date.now();
    const noteToSave: Note = {
      id: noteId || `note-${now}-${Math.random().toString(36).substring(2, 9)}`,
      title: noteTitle,
      tag,
      body: body.trim(),
      createdAt: existingCreatedAt ?? now,
      updatedAt: now,
    };

    try {
      await saveNote(noteToSave);
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // Fallback or unsupported platform
      }
    } catch (error) {
      console.error('Failed to save note:', error);
    } finally {
      setSaving(false);
      router.back();
    }
  };

  const handleDelete = () => {
    if (!noteId) return;

    Alert.alert(
      'Delete Note',
      'Are you sure you want to permanently delete this field note? This action cannot be undone.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteNote(noteId);
              try {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              } catch {
                // Fallback or unsupported platform
              }
              router.back();
            } catch (error) {
              console.error('Failed to delete note:', error);
            }
          },
        },
      ]
    );
  };

  const handleCancel = () => {
    router.back();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={handleCancel} style={styles.headerButton}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {noteId ? 'Edit Field Note' : 'New Field Note'}
          </Text>
          <TouchableOpacity
            onPress={handleSave}
            style={styles.headerButton}
            disabled={saving}
          >
            <Text style={[styles.saveText, saving && styles.saveTextDisabled]}>
              {saving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.label}>CLASSIFICATION TAG</Text>
          <View style={styles.tagSelector}>
            {NOTE_TAGS.map((t) => {
              const isSelected = t === tag;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => setTag(t)}
                  style={[
                    styles.tagChip,
                    isSelected ? styles.tagChipActive : styles.tagChipInactive,
                  ]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.tagChipText,
                      isSelected ? styles.tagChipTextActive : styles.tagChipTextInactive,
                    ]}
                  >
                    {t}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>NOTE TITLE</Text>
          <TextInput
            style={styles.titleInput}
            placeholder="Field code or identifier"
            placeholderTextColor={theme.colors.textMuted}
            value={title}
            onChangeText={setTitle}
            maxLength={60}
          />

          <Text style={styles.label}>PAYLOAD / CONTENT</Text>
          <TextInput
            style={styles.bodyInput}
            placeholder="Enter encrypted or sensitive field notes..."
            placeholderTextColor={theme.colors.textMuted}
            value={body}
            onChangeText={setBody}
            multiline
            numberOfLines={8}
            textAlignVertical="top"
          />

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.actionCancelButton}
              onPress={handleCancel}
              activeOpacity={0.7}
            >
              <Text style={styles.actionCancelText}>Discard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionSaveButton, saving && styles.actionSaveButtonDisabled]}
              onPress={handleSave}
              disabled={saving}
              activeOpacity={0.7}
            >
              <Text style={styles.actionSaveText}>
                {saving ? 'Saving...' : noteId ? 'Update Note' : 'Store Note'}
              </Text>
            </TouchableOpacity>
          </View>

          {!!noteId && (
            <TouchableOpacity
              style={styles.actionDeleteButton}
              onPress={handleDelete}
              activeOpacity={0.7}
            >
              <Text style={styles.actionDeleteText}>Delete Note</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  keyboardAvoid: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  headerTitle: {
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
  },
  headerButton: {
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
  },
  cancelText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.sm,
  },
  saveText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.sm,
    fontWeight: '700',
  },
  saveTextDisabled: {
    opacity: 0.5,
  },
  content: {
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  label: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: theme.colors.textMuted,
    marginTop: theme.spacing.sm,
  },
  tagSelector: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
    flexWrap: 'wrap',
  },
  tagChip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.full,
    borderWidth: 1,
  },
  tagChipActive: {
    backgroundColor: '#0c4a6e',
    borderColor: theme.colors.accent,
  },
  tagChipInactive: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
  },
  tagChipText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  tagChipTextActive: {
    color: theme.colors.accent,
  },
  tagChipTextInactive: {
    color: theme.colors.textSubtle,
  },
  titleInput: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
    color: theme.colors.text,
    fontSize: theme.fontSizes.md,
  },
  bodyInput: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
    color: theme.colors.text,
    fontSize: theme.fontSizes.sm,
    minHeight: 180,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.lg,
  },
  actionCancelButton: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.md,
    alignItems: 'center',
  },
  actionCancelText: {
    color: theme.colors.textSubtle,
    fontWeight: '600',
    fontSize: theme.fontSizes.sm,
  },
  actionSaveButton: {
    flex: 1,
    backgroundColor: theme.colors.accentMuted,
    borderWidth: 1,
    borderColor: theme.colors.accent,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.md,
    alignItems: 'center',
  },
  actionSaveButtonDisabled: {
    opacity: 0.6,
  },
  actionSaveText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: theme.fontSizes.sm,
  },
  actionDeleteButton: {
    backgroundColor: '#450a0a',
    borderColor: theme.colors.danger,
    borderWidth: 1,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.md,
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  actionDeleteText: {
    color: theme.colors.danger,
    fontWeight: '700',
    fontSize: theme.fontSizes.sm,
  },
});
