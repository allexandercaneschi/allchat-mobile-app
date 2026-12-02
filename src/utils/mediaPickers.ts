import { Alert, Linking } from 'react-native';
import {
  errorCodes as documentPickerErrorCodes,
  isErrorWithCode,
  keepLocalCopy,
  pick,
  types as documentPickerTypes,
} from '@react-native-documents/picker';
import { Asset, launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { PERMISSIONS, request, RESULTS } from 'react-native-permissions';
import i18n from '@/i18n';
import { showToast } from '@/utils/toastUtils';
import { DEFAULT_MIME_TYPE, type LocalFile } from '@/utils/localFiles';

export const showPermissionBlocked = (message: string) => {
  Alert.alert(i18n.t('ATTACHMENT_PICKER.PERMISSION_TITLE'), message, [
    { text: i18n.t('ATTACHMENT_PICKER.CANCEL'), style: 'cancel' },
    { text: i18n.t('ATTACHMENT_PICKER.OPEN_SETTINGS'), onPress: () => Linking.openSettings() },
  ]);
};

const showPickFailed = () => showToast({ message: i18n.t('ATTACHMENT_PICKER.FAILED') });

// Opens the camera of the device and returns the photo taken (empty when the user gives up).
export const takePhoto = async (): Promise<Asset[]> => {
  const permission = await request(PERMISSIONS.ANDROID.CAMERA);
  if (permission === RESULTS.BLOCKED) {
    showPermissionBlocked(i18n.t('ATTACHMENT_PICKER.CAMERA_BLOCKED'));
    return [];
  }
  if (permission !== RESULTS.GRANTED) return [];
  const result = await launchCamera({ mediaType: 'photo', quality: 1 });
  if (result.errorCode) showPickFailed();
  return result.assets ?? [];
};

// Android photo picker: the user marks as many photos and videos as wanted (up to `limit`).
export const pickFromGallery = async (limit: number): Promise<Asset[]> => {
  const result = await launchImageLibrary({
    mediaType: 'mixed',
    quality: 1,
    selectionLimit: limit,
  });
  if (result.errorCode === 'permission') {
    showPermissionBlocked(i18n.t('ATTACHMENT_PICKER.GALLERY_BLOCKED'));
  } else if (result.errorCode) {
    showPickFailed();
  }
  return result.assets ?? [];
};

type PickDocumentsOptions = {
  // Copies each file into the app cache. Needed for big uploads: files that live in cloud
  // providers do not report their size when read straight from the picker.
  copyToCache?: boolean;
};

export const pickDocuments = async ({ copyToCache }: PickDocumentsOptions = {}): Promise<
  LocalFile[]
> => {
  try {
    const picked = await pick({ type: [documentPickerTypes.allFiles], allowMultiSelection: true });
    const files: LocalFile[] = picked.map(document => ({
      uri: document.uri,
      name: document.name || 'arquivo',
      type: document.type || DEFAULT_MIME_TYPE,
      size: document.size ?? 0,
    }));
    if (!copyToCache) return files;

    const [first, ...rest] = files.map(file => ({ uri: file.uri, fileName: file.name }));
    const copies = await keepLocalCopy({ files: [first, ...rest], destination: 'cachesDirectory' });
    const copied = files.flatMap((file, index) => {
      const copy = copies[index];
      return copy?.status === 'success' ? [{ ...file, uri: copy.localUri }] : [];
    });
    if (copied.length < files.length) showPickFailed();
    return copied;
  } catch (error) {
    if (isErrorWithCode(error) && error.code === documentPickerErrorCodes.OPERATION_CANCELED) {
      return [];
    }
    showPickFailed();
    return [];
  }
};
