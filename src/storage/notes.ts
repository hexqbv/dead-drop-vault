import AsyncStorage from '@react-native-async-storage/async-storage';
import { Note, NoteTag, ReminderOption } from '../types/note';
import { deleteAttachment } from '../services/attachments';
import { cancelScheduledNotification } from '../services/notifications';

const NOTES_STORAGE_KEY = '@dead_drop_vault_notes';
const SEEDED_FLAG_KEY = '@dead_drop_vault_seeded';
const DRAFT_STORAGE_KEY = '@dead_drop_vault_compose_draft';

export interface NoteDraft {
  title: string;
  tag: NoteTag;
  body: string;
  imageUri?: string;
  notificationId?: string;
  reminderOption?: ReminderOption;
}

export async function getDraftNote(): Promise<NoteDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as NoteDraft;
  } catch (error) {
    console.error('Failed to load compose draft:', error);
    return null;
  }
}

export async function saveDraftNote(draft: NoteDraft): Promise<void> {
  try {
    await AsyncStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch (error) {
    console.error('Failed to persist compose draft:', error);
  }
}

export async function clearDraftNote(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to clear compose draft:', error);
  }
}

export const SAMPLE_NOTES: Note[] = [
  {
    id: 'sample-field-1',
    title: 'Sector 7 Observation Post',
    tag: 'Field',
    body: 'Maintain line of sight on eastern perimeter waypoint. Report movement every 45 minutes.',
    createdAt: 1732750000000,
    updatedAt: 1732750000000,
  },
  {
    id: 'sample-cue-1',
    title: 'Signal Protocol Charlie',
    tag: 'Cue',
    body: 'Two short acoustic taps at the northern fence line signals courier handover.',
    createdAt: 1732753600000,
    updatedAt: 1732753600000,
  },
  {
    id: 'sample-checkin-1',
    title: 'Midnight Relay Status',
    tag: 'Check-in',
    body: 'Primary node active, power reserves nominal at 92%. Next sync window opens at 0400 hrs.',
    createdAt: 1732757200000,
    updatedAt: 1732757200000,
  },
  {
    id: 'sample-code-1',
    title: 'Cipher Key Fragment Beta',
    tag: 'Code',
    body: '0x9F4C-7E21-A890-DD42 // Rotate key every 72 hours following blackout procedure.',
    createdAt: 1732760800000,
    updatedAt: 1732760800000,
  },
];

export async function seedSampleNotesIfNeeded(): Promise<void> {
  try {
    const isSeeded = await AsyncStorage.getItem(SEEDED_FLAG_KEY);
    if (!isSeeded) {
      const existingRaw = await AsyncStorage.getItem(NOTES_STORAGE_KEY);
      if (!existingRaw) {
        await AsyncStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(SAMPLE_NOTES));
      }
      await AsyncStorage.setItem(SEEDED_FLAG_KEY, 'true');
    }
  } catch (error) {
    console.error('Failed to seed sample notes:', error);
  }
}

export async function getNotes(): Promise<Note[]> {
  try {
    await seedSampleNotesIfNeeded();
    const raw = await AsyncStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Note[]) : [];
  } catch (error) {
    console.error('Failed to load notes from storage:', error);
    return [];
  }
}

export async function getNoteById(id: string): Promise<Note | undefined> {
  try {
    const notes = await getNotes();
    return notes.find((n) => n.id === id);
  } catch (error) {
    console.error(`Failed to load note with id ${id}:`, error);
    return undefined;
  }
}

export async function saveNote(note: Note): Promise<void> {
  if (!note || !note.id || !note.title) {
    throw new Error('Invalid note: ID and Title are required');
  }
  try {
    const currentNotes = await getNotes();
    const existingIndex = currentNotes.findIndex((n) => n.id === note.id);
    let updatedNotes: Note[];

    if (existingIndex >= 0) {
      updatedNotes = [...currentNotes];
      updatedNotes[existingIndex] = {
        ...note,
        updatedAt: Date.now(),
      };
    } else {
      updatedNotes = [note, ...currentNotes];
    }

    await AsyncStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(updatedNotes));
  } catch (error) {
    console.error('Failed to save note to storage:', error);
    throw error;
  }
}

export async function deleteNote(id: string): Promise<void> {
  try {
    const currentNotes = await getNotes();
    const noteToDelete = currentNotes.find((n) => n.id === id);
    if (noteToDelete?.imageUri) {
      await deleteAttachment(noteToDelete.imageUri);
    }
    if (noteToDelete?.notificationId) {
      await cancelScheduledNotification(noteToDelete.notificationId);
    }
    const filteredNotes = currentNotes.filter((n) => n.id !== id);
    await AsyncStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(filteredNotes));
  } catch (error) {
    console.error('Failed to delete note from storage:', error);
    throw error;
  }
}
