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
  Image,
  Linking,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { theme } from '../theme';
import { Note, NoteTag, NOTE_TAGS, ReminderOption } from '../types/note';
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
import { persistAttachment, deleteAttachment } from '../services/attachments';
import {
  scheduleCheckinReminder,
  cancelScheduledNotification,
  requestNotificationPermission,
  setCurrentlyOpenNoteId,
} from '../services/notifications';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed';

export default function ComposeScreen() {
  const router = useRouter();
  const { isUnlocked, suspendAutoLock, resumeAutoLock } = useLock();
  const params = useLocalSearchParams<{ id?: string }>();
  const noteId = params.id;

  const [title, setTitle] = useState('');
  const [tag, setTag] = useState<NoteTag>('Field');
  const [body, setBody] = useState('');
  const [imageUri, setImageUri] = useState<string | undefined>(undefined);
  const [stagingImageUri, setStagingImageUri] = useState<string | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [reminderOption, setReminderOption] = useState<ReminderOption>('none');
  const [existingNotificationId, setExistingNotificationId] = useState<string | undefined>(undefined);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [existingCreatedAt, setExistingCreatedAt] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const isLoadedRef = useRef(false);

  // Track currently open note for notification suppression
  useEffect(() => {
    if (noteId) {
      setCurrentlyOpenNoteId(noteId);
    }
    return () => {
      setCurrentlyOpenNoteId(null);
    };
  }, [noteId]);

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
        if (!isMounted) return;
        if (existing) {
          setTitle(existing.title);
          setTag(existing.tag);
          setBody(existing.body);
          setImageUri(existing.imageUri);
          setExistingCreatedAt(existing.createdAt);
          setExistingNotificationId(existing.notificationId);
          setReminderOption(existing.reminderOption || (existing.notificationId ? '1h' : 'none'));
        } else {
          Alert.alert('Notice', 'The requested field note could not be found.');
          router.replace('/');
        }
        isLoadedRef.current = true;
      });
    } else if (isUnlocked) {
      getDraftNote().then((draft) => {
        if (draft && isMounted) {
          if (draft.title !== undefined) setTitle(draft.title);
          if (draft.tag) setTag(draft.tag);
          if (draft.body !== undefined) setBody(draft.body);
          if (draft.imageUri !== undefined) setImageUri(draft.imageUri);
          if (draft.reminderOption) setReminderOption(draft.reminderOption);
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
      saveDraftNote({ title, tag, body, imageUri, reminderOption });
    }, 400);

    return () => clearTimeout(timer);
  }, [title, tag, body, imageUri, reminderOption, noteId, isUnlocked]);

  const handlePickPhoto = async () => {
    setPermissionError(null);
    suspendAutoLock();
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        setPermissionError('Photo library permission is required to attach images to field notes.');
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      });

      if (!pickerResult.canceled && pickerResult.assets && pickerResult.assets.length > 0) {
        setStagingImageUri(pickerResult.assets[0].uri);
      }
    } catch (err) {
      console.error('Failed to pick photo:', err);
      setPermissionError('Unable to open image library. Please verify permissions.');
    } finally {
      resumeAutoLock();
    }
  };

  const handleUseStagedPhoto = async () => {
    if (!stagingImageUri) return;

    try {
      // Determine note ID to associate persistent attachment filename
      const targetId = noteId || `note-${Date.now()}`;
      // Temporary picker URI -> Persistent Document Directory URI
      // (Temporary files are liable to OS cache deletion, while document directory files persist)
      const persistentUri = await persistAttachment(stagingImageUri, targetId);

      // If there was an old attached photo that is being replaced, clean it up
      if (imageUri && imageUri !== persistentUri) {
        await deleteAttachment(imageUri);
      }

      setImageUri(persistentUri);
      setStagingImageUri(null);
      setPermissionError(null);
    } catch (err) {
      console.error('Failed to persist photo attachment:', err);
      // Fallback: use current URI if copy fails
      setImageUri(stagingImageUri);
      setStagingImageUri(null);
    }
  };

  const handleCancelStagedPhoto = () => {
    setStagingImageUri(null);
  };

  const handleRemovePhoto = async () => {
    if (imageUri) {
      await deleteAttachment(imageUri);
    }
    setImageUri(undefined);
    setStagingImageUri(null);
  };

  const handleSelectReminder = async (opt: ReminderOption) => {
    setNotificationError(null);
    if (opt === 'none') {
      setReminderOption('none');
      return;
    }

    suspendAutoLock();
    try {
      const perm = await requestNotificationPermission();
      if (!perm.granted) {
        setNotificationError(
          'Notification permission is required to schedule check-in reminders for field notes.'
        );
        return;
      }
      setReminderOption(opt);
    } catch (err) {
      console.error('Failed to request notification permission:', err);
      setNotificationError('Unable to request notification permission. Please check system settings.');
    } finally {
      resumeAutoLock();
    }
  };

  const handleSave = async () => {
    if (saveStatus === 'saving') return;
    setSaveStatus('saving');

    const noteTitle = title.trim() || 'Untitled Note';
    const now = Date.now();
    const targetNoteId = noteId || `note-${now}-${Math.random().toString(36).substring(2, 9)}`;

    let finalNotificationId = existingNotificationId;

    try {
      if (tag === 'Check-in' && reminderOption !== 'none') {
        if (existingNotificationId) {
          await cancelScheduledNotification(existingNotificationId);
        }
        const newNotifId = await scheduleCheckinReminder(targetNoteId, reminderOption);
        finalNotificationId = newNotifId ?? undefined;
      } else {
        if (existingNotificationId) {
          await cancelScheduledNotification(existingNotificationId);
        }
        finalNotificationId = undefined;
      }

      const noteToSave: Note = {
        id: targetNoteId,
        title: noteTitle,
        tag,
        body: body.trim(),
        imageUri,
        notificationId: finalNotificationId,
        reminderOption: tag === 'Check-in' ? reminderOption : 'none',
        createdAt: existingCreatedAt ?? now,
        updatedAt: now,
      };

      await saveNote(noteToSave);
      if (!noteId) {
        await clearDraftNote();
      }
      setSaveStatus('saved');
      await success();
      setTimeout(() => {
        router.back();
      }, 450);
    } catch (error) {
      console.error('Failed to save note:', error);
      await warning();
      setSaveStatus('failed');
      // Never navigate away on failure; the draft is kept!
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
            disabled={saveStatus === 'saving'}
            hitSlop={8}
          >
            <Text
              style={[
                styles.saveText,
                saveStatus === 'saving' && styles.saveTextDisabled,
                saveStatus === 'failed' && styles.saveTextFailed,
                saveStatus === 'saved' && styles.saveTextSaved,
              ]}
            >
              {saveStatus === 'saving'
                ? 'Saving…'
                : saveStatus === 'saved'
                  ? 'Saved'
                  : 'Save'}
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
                  onPress={() => {
                    setTag(t);
                    if (t !== 'Check-in') {
                      setReminderOption('none');
                    }
                  }}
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

          {tag === 'Check-in' && (
            <View style={styles.reminderSection}>
              <Text style={styles.label}>CHECK-IN REMINDER</Text>
              <View style={styles.reminderCard}>
                <Text style={styles.reminderRationale}>
                  Configure a local check-in reminder. Notification alerts never reveal note titles or secret payload data.
                </Text>

                {notificationError && (
                  <View style={styles.permissionErrorBox}>
                    <Text style={styles.permissionErrorText}>{notificationError}</Text>
                    <Pressable
                      style={({ pressed }) => [
                        styles.settingsButton,
                        pressed && styles.buttonPressed,
                      ]}
                      onPress={() => Linking.openSettings()}
                      hitSlop={8}
                    >
                      <Text style={styles.settingsButtonText}>Open settings</Text>
                    </Pressable>
                  </View>
                )}

                <View style={styles.reminderOptionsRow}>
                  {(
                    [
                      { key: 'none', label: 'None' },
                      { key: '1h', label: 'In 1 hour' },
                      { key: 'tomorrow_9am', label: 'Tomorrow 9:00' },
                    ] as const
                  ).map((opt) => {
                    const isSelected = reminderOption === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => handleSelectReminder(opt.key)}
                        style={({ pressed }) => [
                          styles.reminderChip,
                          isSelected
                            ? styles.reminderChipActive
                            : styles.reminderChipInactive,
                          pressed && styles.buttonPressed,
                        ]}
                        hitSlop={6}
                      >
                        <Text
                          style={[
                            styles.reminderChipText,
                            isSelected
                              ? styles.reminderChipTextActive
                              : styles.reminderChipTextInactive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          <Text style={styles.label}>NOTE TITLE</Text>
          <TextInput
            style={styles.titleInput}
            placeholder="Field code or identifier"
            placeholderTextColor={theme.colors.textMuted}
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              if (saveStatus === 'failed') setSaveStatus('idle');
            }}
            maxLength={60}
          />

          <Text style={styles.label}>PAYLOAD / CONTENT</Text>
          <TextInput
            style={styles.bodyInput}
            placeholder="Enter encrypted or sensitive field notes..."
            placeholderTextColor={theme.colors.textMuted}
            value={body}
            onChangeText={(text) => {
              setBody(text);
              if (saveStatus === 'failed') setSaveStatus('idle');
            }}
            multiline
            scrollEnabled={false}
            textAlignVertical="top"
          />

          {/* Photo attachment section */}
          <Text style={styles.label}>ATTACHMENT</Text>
          <View style={styles.attachmentCard}>
            <Text style={styles.attachmentRationale}>
              Add an image attachment from your device's photo gallery to store as visual intelligence.
            </Text>

            {permissionError && (
              <View style={styles.permissionErrorBox}>
                <Text style={styles.permissionErrorText}>{permissionError}</Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.settingsButton,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => Linking.openSettings()}
                  hitSlop={8}
                >
                  <Text style={styles.settingsButtonText}>Open settings</Text>
                </Pressable>
              </View>
            )}

            {/* Staging photo preview before attaching */}
            {stagingImageUri ? (
              <View style={styles.stagingContainer}>
                <Text style={styles.previewHeader}>PREVIEW SELECTION</Text>
                <Image
                  source={{ uri: stagingImageUri }}
                  style={styles.previewImage}
                  resizeMode="cover"
                />
                <View style={styles.stagingActions}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.stagingConfirmButton,
                      pressed && styles.buttonPressed,
                    ]}
                    onPress={handleUseStagedPhoto}
                    hitSlop={8}
                  >
                    <Text style={styles.stagingConfirmText}>Use photo</Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.stagingSecondaryButton,
                      pressed && styles.buttonPressed,
                    ]}
                    onPress={handlePickPhoto}
                    hitSlop={8}
                  >
                    <Text style={styles.stagingSecondaryText}>Choose another</Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.stagingCancelButton,
                      pressed && styles.buttonPressed,
                    ]}
                    onPress={handleCancelStagedPhoto}
                    hitSlop={8}
                  >
                    <Text style={styles.stagingCancelText}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            ) : imageUri ? (
              <View style={styles.attachedContainer}>
                <Image
                  source={{ uri: imageUri }}
                  style={styles.attachedThumbnail}
                  resizeMode="cover"
                />
                <View style={styles.attachedDetails}>
                  <Text style={styles.attachedText}>Photo attached</Text>
                  <View style={styles.attachedActionsRow}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.changePhotoButton,
                        pressed && styles.buttonPressed,
                      ]}
                      onPress={handlePickPhoto}
                      hitSlop={8}
                    >
                      <Text style={styles.changePhotoText}>Change photo</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [
                        styles.removePhotoButton,
                        pressed && styles.buttonPressed,
                      ]}
                      onPress={handleRemovePhoto}
                      hitSlop={8}
                    >
                      <Text style={styles.removePhotoText}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ) : (
              <Pressable
                style={({ pressed }) => [
                  styles.attachButton,
                  pressed && styles.buttonPressed,
                ]}
                onPress={handlePickPhoto}
                hitSlop={8}
              >
                <Text style={styles.attachButtonText}>📷 Attach photo</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>

        {/* Visible status indicators for save action */}
        {saveStatus === 'failed' && (
          <View style={styles.statusBannerFailed}>
            <Text style={styles.statusBannerFailedText}>Failed to save</Text>
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.buttonPressed,
              ]}
              hitSlop={8}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        )}
        {saveStatus === 'saving' && (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>Saving…</Text>
          </View>
        )}
        {saveStatus === 'saved' && (
          <View style={styles.statusBannerSuccess}>
            <Text style={styles.statusBannerSuccessText}>Saved</Text>
          </View>
        )}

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
                  saveStatus === 'saving' && styles.actionSaveButtonDisabled,
                  saveStatus === 'failed' && styles.actionSaveButtonFailed,
                  pressed && saveStatus !== 'saving' && styles.buttonPressed,
                ]}
                onPress={handleSave}
                disabled={saveStatus === 'saving'}
              >
                <Text style={styles.actionSaveText}>
                  {saveStatus === 'saving'
                    ? 'Saving…'
                    : saveStatus === 'saved'
                      ? 'Saved'
                      : saveStatus === 'failed'
                        ? 'Retry Save'
                        : 'Update Note'}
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
                  saveStatus === 'saving' && styles.actionSaveButtonDisabled,
                  saveStatus === 'failed' && styles.actionSaveButtonFailed,
                  pressed && saveStatus !== 'saving' && styles.buttonPressed,
                ]}
                onPress={handleSave}
                disabled={saveStatus === 'saving'}
              >
                <Text style={styles.actionSaveText}>
                  {saveStatus === 'saving'
                    ? 'Saving…'
                    : saveStatus === 'saved'
                      ? 'Saved'
                      : saveStatus === 'failed'
                        ? 'Retry Save'
                        : 'Store Note'}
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
  saveTextFailed: {
    color: theme.colors.danger,
  },
  saveTextSaved: {
    color: theme.colors.success,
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
  statusBanner: {
    backgroundColor: theme.colors.surfaceMuted,
    paddingVertical: 6,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  statusBannerText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  statusBannerSuccess: {
    backgroundColor: '#052e16',
    paddingVertical: 6,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#15803d',
  },
  statusBannerSuccessText: {
    color: theme.colors.success,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
  },
  statusBannerFailed: {
    backgroundColor: '#450a0a',
    paddingVertical: 6,
    paddingHorizontal: theme.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.colors.danger,
  },
  statusBannerFailedText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
  },
  retryButton: {
    backgroundColor: theme.colors.danger,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radii.xs,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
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
  actionSaveButtonFailed: {
    backgroundColor: '#991b1b',
    borderColor: theme.colors.danger,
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
  attachmentCard: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  attachmentRationale: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textSubtle,
    lineHeight: 18,
  },
  attachButton: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
  },
  permissionErrorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: theme.colors.danger,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  permissionErrorText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.xs,
    lineHeight: 16,
  },
  settingsButton: {
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.danger,
    borderWidth: 1,
    borderRadius: theme.radii.xs,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  settingsButtonText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
  },
  stagingContainer: {
    gap: theme.spacing.sm,
    alignItems: 'center',
  },
  previewHeader: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 1,
    color: theme.colors.accent,
    alignSelf: 'flex-start',
  },
  previewImage: {
    width: '100%',
    height: 180,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surfaceMuted,
  },
  stagingActions: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
    width: '100%',
  },
  stagingConfirmButton: {
    flex: 1,
    backgroundColor: theme.colors.accent,
    borderRadius: theme.radii.xs,
    paddingVertical: theme.spacing.xs + 2,
    alignItems: 'center',
  },
  stagingConfirmText: {
    color: theme.colors.background,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
  },
  stagingSecondaryButton: {
    flex: 1,
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.xs,
    paddingVertical: theme.spacing.xs + 2,
    alignItems: 'center',
  },
  stagingSecondaryText: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  stagingCancelButton: {
    paddingHorizontal: theme.spacing.sm,
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radii.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stagingCancelText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
  },
  attachedContainer: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.sm,
  },
  attachedThumbnail: {
    width: 60,
    height: 60,
    borderRadius: theme.radii.xs,
    backgroundColor: theme.colors.surface,
  },
  attachedDetails: {
    flex: 1,
    gap: 4,
  },
  attachedText: {
    color: theme.colors.text,
    fontSize: theme.fontSizes.sm,
    fontWeight: '600',
  },
  attachedActionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  changePhotoButton: {
    paddingVertical: 2,
  },
  changePhotoText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  removePhotoButton: {
    paddingVertical: 2,
  },
  removePhotoText: {
    color: theme.colors.danger,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  reminderSection: {
    marginBottom: theme.spacing.md,
  },
  reminderCard: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  reminderRationale: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
    lineHeight: 18,
  },
  reminderOptionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
    marginTop: theme.spacing.xs,
  },
  reminderChip: {
    flex: 1,
    paddingVertical: theme.spacing.xs + 2,
    borderRadius: theme.radii.xs,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderChipInactive: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.border,
  },
  reminderChipActive: {
    backgroundColor: 'rgba(0, 255, 102, 0.15)',
    borderColor: theme.colors.accent,
  },
  reminderChipText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  reminderChipTextInactive: {
    color: theme.colors.textSubtle,
  },
  reminderChipTextActive: {
    color: theme.colors.accent,
    fontWeight: '700',
  },
});
