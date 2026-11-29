export type NoteTag = 'Field' | 'Cue' | 'Check-in' | 'Code';

export const NOTE_TAGS: readonly NoteTag[] = [
  'Field',
  'Cue',
  'Check-in',
  'Code',
] as const;

export interface Note {
  id: string;
  title: string;
  tag: NoteTag;
  body: string;
  imageUri?: string;
  createdAt: number;
  updatedAt: number;
}
