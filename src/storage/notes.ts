import AsyncStorage from '@react-native-async-storage/async-storage';
import { Note } from '../types/note';

const NOTES_STORAGE_KEY = '@dead_drop_vault_notes';

export async function getNotes(): Promise<Note[]> {
  try {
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

export async function saveNote(note: Note): Promise<void> {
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
    const filteredNotes = currentNotes.filter((n) => n.id !== id);
    await AsyncStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(filteredNotes));
  } catch (error) {
    console.error('Failed to delete note from storage:', error);
    throw error;
  }
}
