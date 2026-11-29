import { File, Directory, Paths } from 'expo-file-system';

/**
 * Service managing persistent photo attachments for notes.
 *
 * Temporary vs Persistent URI Distinction:
 * - Temporary URI: `pickerResult.assets[0].uri` (e.g. cache/ImagePicker/...)
 *   Temporary picker files can be deleted by the operating system at any time when disk space is low.
 * - Persistent URI: `file://.../attachments/<noteId>-<timestamp>.jpg` in document directory.
 *   Files stored in the app's document directory persist indefinitely until explicitly deleted by the user or application.
 */

const ATTACHMENTS_DIR_NAME = 'attachments';

function getAttachmentsDirectory(): Directory {
  const dir = new Directory(Paths.document, ATTACHMENTS_DIR_NAME);
  if (!dir.exists) {
    try {
      dir.create({ idempotent: true });
    } catch {
      // Ignore if exists
    }
  }
  return dir;
}

/**
 * Copies a picked photo from temporary cache storage into permanent document storage.
 * Stores ONLY the persistent URI in the note.
 *
 * @param tempUri Temporary URI provided by the image picker
 * @param noteId Unique ID of the associated note
 * @returns Persistent document URI
 */
export async function persistAttachment(tempUri: string, noteId: string): Promise<string> {
  const attachmentsDir = getAttachmentsDirectory();
  const filename = `${noteId}-${Date.now()}.jpg`;
  const destinationFile = new File(attachmentsDir, filename);

  const sourceFile = new File(tempUri);
  await sourceFile.copy(destinationFile);

  return destinationFile.uri;
}

/**
 * Deletes an attached photo file from permanent storage if it exists.
 *
 * @param uri Persistent URI of the photo to remove
 */
export async function deleteAttachment(uri?: string | null): Promise<void> {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.error('Failed to delete attachment file:', error);
  }
}

/**
 * Checks whether an attachment file actually exists on the filesystem.
 *
 * @param uri Persistent URI of the attachment
 * @returns boolean true if file exists, false otherwise
 */
export function checkAttachmentExists(uri?: string | null): boolean {
  if (!uri) return false;
  try {
    const file = new File(uri);
    return file.exists;
  } catch {
    return false;
  }
}
