import type { Asset } from 'react-native-image-picker';

// A file on the device that is about to be sent: picked, photographed, recorded or shared.
export type LocalFile = {
  uri: string;
  name: string;
  type: string;
  // Bytes. 0 when the source does not say.
  size: number;
};

export const DEFAULT_MIME_TYPE = 'application/octet-stream';

const nameFromUri = (uri: string) => {
  const last = uri.split('?')[0].split('/').filter(Boolean).pop() ?? '';
  try {
    return decodeURIComponent(last) || 'arquivo';
  } catch {
    return last || 'arquivo';
  }
};

export const fromImagePickerAsset = (asset: Asset): LocalFile => {
  const uri = asset.uri ?? '';
  return {
    uri,
    name: asset.fileName || nameFromUri(uri),
    type: asset.type || DEFAULT_MIME_TYPE,
    size: asset.fileSize ?? 0,
  };
};

// The reply box of the customer conversations keeps its attachments in the image picker format.
export const toImagePickerAsset = (file: LocalFile): Asset => ({
  uri: file.uri,
  fileName: file.name,
  type: file.type,
  fileSize: file.size,
});

export const isImageType = (type: string) => type.startsWith('image/');
export const isVideoType = (type: string) => type.startsWith('video/');

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace('.', ',')} ${units[unit]}`;
};
