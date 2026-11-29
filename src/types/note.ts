export type NoteTag = 'Field' | 'Cue' | 'Check-in' | 'Code';

export const NOTE_TAGS: readonly NoteTag[] = [
  'Field',
  'Cue',
  'Check-in',
  'Code',
] as const;

export type ReminderOption = 'none' | '1h' | 'tomorrow_9am';

export interface Note {
  id: string;
  title: string;
  tag: NoteTag;
  body: string;
  imageUri?: string;
  notificationId?: string;
  reminderOption?: ReminderOption;
  createdAt: number;
  updatedAt: number;
}
