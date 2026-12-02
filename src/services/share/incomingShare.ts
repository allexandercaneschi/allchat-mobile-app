import {
  clearSharedPayloads,
  getResolvedSharedPayloadsAsync,
  getSharedPayloads,
  type ResolvedSharePayload,
  type SharePayload,
} from 'expo-sharing';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { DEFAULT_MIME_TYPE, type LocalFile } from '@/utils/localFiles';

// What another app handed over through the "Share" menu of Android.
export type IncomingShare = {
  text: string;
  // Copies in the cache of the app.
  files: LocalFile[];
  // Files that were shared and could not be read.
  failed: number;
};

const APP_PACKAGE = 'br.com.alltecnologias.allchat';
const CONTENT_SCHEME = 'content://';

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const isFile = ({ shareType }: SharePayload) => shareType !== 'text' && shareType !== 'url';

/**
 * The address of a shared file is chosen by the other app. Only content served by a provider is
 * accepted, and never by one of ALLChat itself: otherwise an app could point to a private file of
 * ALLChat and get the user to send it to somebody.
 */
export const isAcceptableSource = (uri: string) => {
  if (!uri.startsWith(CONTENT_SCHEME)) return false;
  const [address] = uri.slice(CONTENT_SCHEME.length).split(/[/?#]/);
  // Android allows a user id before the provider: content://10@provider/...
  const provider = decode(address).split('@').pop() ?? '';
  return !!provider && provider !== APP_PACKAGE && !provider.startsWith(`${APP_PACKAGE}.`);
};

const toLocalFile = async (payload: ResolvedSharePayload): Promise<LocalFile | null> => {
  if (!payload.contentUri?.startsWith('file:')) return null;
  const encodedPath = payload.contentUri.replace(/^file:(\/\/)?/, '');
  const path = decode(encodedPath);
  // The copy is missing when the source could not be read.
  if (!(await ReactNativeBlobUtil.fs.exists(path))) return null;
  const { size } = await ReactNativeBlobUtil.fs.stat(path);
  const type = payload.contentMimeType || payload.mimeType;
  return {
    uri: `file://${encodedPath}`,
    name: payload.originalName || 'arquivo',
    type: type && !type.includes('*') ? type : DEFAULT_MIME_TYPE,
    size: Number(size),
  };
};

const read = async (payloads: SharePayload[]): Promise<IncomingShare> => {
  const shared = payloads.filter(isFile);
  const text = payloads
    .filter(payload => !isFile(payload))
    .map(payload => payload.value)
    .join('\n')
    .trim();

  // Resolving copies the files into the cache. It is never asked for plain text: for a link, the
  // library would go out to the internet to look at it.
  const resolved = shared.some(payload => isAcceptableSource(payload.value))
    ? await getResolvedSharedPayloadsAsync()
    : [];
  const copies = await Promise.all(
    resolved
      .filter(payload => isFile(payload) && isAcceptableSource(payload.value))
      .map(toLocalFile),
  );
  const files = copies.filter((file): file is LocalFile => file !== null);

  return { text, files, failed: shared.length - files.length };
};

const keyOf = (payloads: SharePayload[]) => JSON.stringify(payloads.map(payload => payload.value));

export const hasPendingShare = () => getSharedPayloads().length > 0;

const readLatest = async (): Promise<IncomingShare | null> => {
  for (;;) {
    const payloads = getSharedPayloads();
    if (!payloads.length) return null;
    let share: IncomingShare;
    try {
      share = await read(payloads);
    } catch (error) {
      // Left pending, it would bring the same failure back every time the app is opened.
      clearSharedPayloads();
      throw error;
    }
    // Another share may have arrived while the files were being copied: it replaces this one.
    if (keyOf(getSharedPayloads()) !== keyOf(payloads)) continue;
    clearSharedPayloads();
    return share;
  }
};

let reading: Promise<IncomingShare | null> | null = null;

// Takes the pending share, once. Resolves null when there is none.
export const receiveShare = () => {
  reading ??= readLatest().finally(() => {
    reading = null;
  });
  return reading;
};
