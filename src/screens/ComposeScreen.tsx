import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { Note, NoteTag, NOTE_TAGS } from '../types/note';
import {
  saveNote,
  getNoteById,
  deleteNote,
  getDraftNote,
  saveDraftNote,
  clearDraftNote,
} from '../storage/notes';
import { success, warning } from '../services/haptics';
import { useLock } from '../hooks/LockContext';

export default function ComposeScreen() {
  const router = useRouter();
  const { isUnlocked } = useLock();
  const params = useLocalSearchParams<{ id?: string }>();
  const noteId = params.id;

  const [title, setTitle] = useState('');
  const [tag, setTag] = useState<NoteTag>('Field');
  const [body, setBody] = useState('');
  const [existingCreatedAt, setExistingCreatedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const isLoadedRef = useRef(false);

  // If vault locks while Compose is open, dismiss safely
  useEffect(() => {
    if (!isUnlocked) {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    }
  }, [isUnlocked, router]);

  // Load existing note or restore draft for new note (never restore when locked)
  useEffect(() => {
    let isMounted = true;

    if (noteId) {
      getNoteById(noteId).then((existing) => {
        if (existing && isMounted) {
          setTitle(existing.title);
          setTag(existing.tag);
          setBody(existing.body);
          setExistingCreatedAt(existing.createdAt);
        }
        isLoadedRef.current = true;
      });
    } else if (isUnlocked) {
      getDraftNote().then((draft) => {
        if (draft && isMounted) {
          if (draft.title !== undefined) setTitle(draft.title);
          if (draft.tag) setTag(draft.tag);
          if (draft.body !== undefined) setBody(draft.body);
        }
        isLoadedRef.current = true;
      });
    } else {
      isLoadedRef.current = true;
    }

    return () => {
      isMounted = false;
    };
  }, [noteId, isUnlocked]);

  // Debounced auto-save draft for new notes (~400ms)
  useEffect(() => {
    if (noteId || !isLoadedRef.current || !isUnlocked) return;

    const timer = setTimeout(() => {
      saveDraftNote({ title, tag, body });
    }, 400);

    return () => clearTimeout(timer);
  }, [title, tag, body, noteId, isUnlocked]);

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
      if (!noteId) {
        await clearDraftNote();
      }
      await success();
    } catch (error) {
      console.error('Failed to save note:', error);
    } finally {
      setSaving(false);
      router.back();
    }
  };

  const handleDiscard = async () => {
    if (!noteId) {
      await clearDraftNote();
    }
    router.back();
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
              await warning();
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
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <Pressable
            onPress={handleCancel}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.buttonPressed,
            ]}
            hitSlop={8}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={styles.headerTitle}>
            {noteId ? 'Edit Field Note' : 'New Field Note'}
          </Text>
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.buttonPressed,
            ]}
            disabled={saving}
            hitSlop={8}
          >
            <Text style={[styles.saveText, saving && styles.saveTextDisabled]}>
              {saving ? 'Saving...' : 'Save'}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.label}>CLASSIFICATION TAG</Text>
          <View style={styles.tagSelector}>
            {NOTE_TAGS.map((t) => {
              const isSelected = t === tag;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTag(t)}
                  style={({ pressed }) => [
                    styles.tagChip,
                    isSelected ? styles.tagChipActive : styles.tagChipInactive,
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.tagChipText,
                      isSelected ? styles.tagChipTextActive : styles.tagChipTextInactive,
                    ]}
                  >
                    {t}
                  </Text>
                </Pressable>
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
            scrollEnabled={false}
            textAlignVertical="top"
          />
        </ScrollView>

        {/* Pinned action bar above keyboard */}
        <View style={styles.actionBar}>
          {!!noteId ? (
            <View style={styles.actionRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.actionDeleteButton,
                  pressed && styles.buttonPressed,
                ]}
                onPress={handleDelete}
              >
                <Text style={styles.actionDeleteText}>Delete Note</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.actionSaveButton,
                  saving && styles.actionSaveButtonDisabled,
                  pressed && !saving && styles.buttonPressed,
                ]}
                onPress={handleSave}
                disabled={saving}
              >
                <Text style={styles.actionSaveText}>
                  {saving ? 'Saving...' : 'Update Note'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.actionRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.actionCancelButton,
                  pressed && styles.buttonPressed,
                ]}
                onPress={handleDiscard}
              >
                <Text style={styles.actionCancelText}>Discard</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.actionSaveButton,
                  saving && styles.actionSaveButtonDisabled,
                  pressed && !saving && styles.buttonPressed,
                ]}
                onPress={handleSave}
                disabled={saving}
              >
                <Text style={styles.actionSaveText}>
                  {saving ? 'Saving...' : 'Store Note'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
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
    backgroundColor: theme.colors.background,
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
  scrollArea: {
    flex: 1,
  },
  content: {
    padding: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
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
    textAlignVertical: 'top',
  },
  actionBar: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  actionRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  actionCancelButton: {
    flex: 1,
    backgroundColor: theme.colors.surfaceMuted,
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
    flex: 1,
    backgroundColor: '#450a0a',
    borderColor: theme.colors.danger,
    borderWidth: 1,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.md,
    alignItems: 'center',
  },
  actionDeleteText: {
    color: theme.colors.danger,
    fontWeight: '700',
    fontSize: theme.fontSizes.sm,
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
