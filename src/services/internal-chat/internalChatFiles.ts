// Downloads of the files of the internal chat. The server only serves them to somebody signed in, so
// every request carries the session headers.
import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import FileViewer from 'react-native-file-viewer';
import { SERVER } from '@/config/server';
import { getStore } from '@/store/storeAccessor';
import type { InternalChatAttachment } from '@/store/internal-chat/internalChatTypes';

// Bigger files are not copied into the app just to be opened: they go to the Downloads folder.
export const MAX_OPEN_IN_APP_BYTES = 100 * 1024 * 1024;

export type InternalChatFileRef = {
  channelId: number;
  messageId: number;
  attachment: InternalChatAttachment;
};

export const getInternalChatFileUrl = ({
  channelId,
  messageId,
  attachment,
}: InternalChatFileRef) => {
  const accountId = getStore().getState().auth.user?.account_id;
  return `${SERVER.installationUrl}api/v1/accounts/${accountId}/internal_chat/channels/${channelId}/messages/${messageId}/files/${attachment.id}`;
};

export const getInternalChatFileHeaders = (): Record<string, string> => {
  const headers = getStore().getState().auth.headers;
  if (!headers) return {};
  return { 'access-token': headers['access-token'], uid: headers.uid, client: headers.client };
};

// The name comes from whoever sent the file: no folders and no characters Android refuses.
export const getSafeFileName = (filename: string) => {
  const safe = filename
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  return safe.slice(-120) || 'arquivo';
};

// Installers cannot be opened by the app: Android installs them from the Downloads folder.
export const shouldSaveInsteadOfOpen = (attachment: InternalChatAttachment) =>
  attachment.byteSize > MAX_OPEN_IN_APP_BYTES || /\.apk$/i.test(attachment.filename);

const inFlight = new Map<string, Promise<string>>();

const fetchToCache = async (ref: InternalChatFileRef, path: string) => {
  const { fs } = ReactNativeBlobUtil;
  // Android reports the size as a string.
  if ((await fs.exists(path)) && Number((await fs.stat(path)).size) === ref.attachment.byteSize) {
    return path;
  }
  try {
    const response = await ReactNativeBlobUtil.config({ path, overwrite: true }).fetch(
      'GET',
      getInternalChatFileUrl(ref),
      getInternalChatFileHeaders(),
    );
    const { status } = response.info();
    if (status < 200 || status >= 300) throw new Error(`HTTP ${status}`);
    return path;
  } catch (error) {
    // A partial file (or the body of an error) must not pass as the attachment.
    await fs.unlink(path).catch(() => {});
    throw error;
  }
};

// Local path of the attachment, downloading it when the cache does not have it complete.
export const downloadToCache = (ref: InternalChatFileRef): Promise<string> => {
  const accountId = getStore().getState().auth.user?.account_id;
  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/internal-chat/${accountId}/${ref.attachment.id}/${getSafeFileName(ref.attachment.filename)}`;
  const running = inFlight.get(path);
  if (running) return running;
  const download = fetchToCache(ref, path).finally(() => inFlight.delete(path));
  inFlight.set(path, download);
  return download;
};

// Android 10 or newer: the system download manager saves into Downloads and shows the progress in a
// notification. It keeps going if the app is closed.
export const canSaveToDownloads = () => Platform.OS === 'android' && Number(Platform.Version) >= 29;

export const saveToDownloads = async (ref: InternalChatFileRef): Promise<void> => {
  await ReactNativeBlobUtil.config({
    addAndroidDownloads: {
      useDownloadManager: true,
      notification: true,
      storeInDownloads: true,
      mediaScannable: true,
      title: getSafeFileName(ref.attachment.filename),
      mime: ref.attachment.contentType,
    },
  }).fetch('GET', getInternalChatFileUrl(ref), getInternalChatFileHeaders());
};

export const openInternalChatFile = async (ref: InternalChatFileRef): Promise<void> => {
  const path = await downloadToCache(ref);
  await FileViewer.open(path, { showOpenWithDialog: true });
};
