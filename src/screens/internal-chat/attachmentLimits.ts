import type { LocalFile } from '@/utils/localFiles';

// Same limit as `InternalChat::MAX_ATTACHMENTS` on the server.
export const MAX_FILES_PER_MESSAGE = 50;

// The server takes files up to 10 GB, but React Native on Android measures what it uploads with a
// 32-bit integer, so the app stops a little under 2 GB. Bigger files go through the web.
export const MAX_APP_FILE_BYTES = 2_000_000_000;

export type AddFilesResult = {
  files: LocalFile[];
  // Names of the files left out because they are too big.
  tooLarge: string[];
  // True when files were left out because the message is full.
  overflow: boolean;
};

export const addPendingFiles = (current: LocalFile[], incoming: LocalFile[]): AddFilesResult => {
  const tooLarge = incoming.filter(file => file.size > MAX_APP_FILE_BYTES).map(file => file.name);
  const accepted = incoming.filter(file => file.size <= MAX_APP_FILE_BYTES);
  const files = [...current, ...accepted];
  return {
    files: files.slice(0, MAX_FILES_PER_MESSAGE),
    tooLarge,
    overflow: files.length > MAX_FILES_PER_MESSAGE,
  };
};
