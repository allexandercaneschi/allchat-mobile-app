import type { Asset } from 'react-native-image-picker';
import { MAXIMUM_FILE_UPLOAD_SIZE, MAXIMUM_REPLY_ATTACHMENTS } from '@/constants';
import i18n from '@/i18n';
import type { AppDispatch, RootState } from '@/store';
import { findFileSize } from '@/utils/fileUtils';
import { toImagePickerAsset } from '@/utils/localFiles';
import { pickDocuments, pickFromGallery, takePhoto } from '@/utils/mediaPickers';
import { showToast } from '@/utils/toastUtils';
import { selectAttachments, updateAttachments } from './sendMessageSlice';

const showTooMany = () =>
  showToast({
    message: i18n.t('CONVERSATION.TOO_MANY_ATTACHMENTS', { total: MAXIMUM_REPLY_ATTACHMENTS }),
  });

const getRoom = (state: RootState) =>
  Math.max(MAXIMUM_REPLY_ATTACHMENTS - selectAttachments(state).length, 0);

// Adds files to the reply being written, leaving out the ones the server would refuse.
export const addReplyAttachments =
  (assets: Asset[]) => (dispatch: AppDispatch, getState: () => RootState) => {
    if (!assets.length) return;
    const fitting = assets.filter(
      ({ fileSize }) =>
        fileSize !== undefined && findFileSize(fileSize) <= MAXIMUM_FILE_UPLOAD_SIZE,
    );
    const added = fitting.slice(0, getRoom(getState()));
    if (added.length) dispatch(updateAttachments(added));
    if (fitting.length < assets.length) {
      showToast({
        message: i18n.t('CONVERSATION.FILE_SIZE_LIMIT', { size: MAXIMUM_FILE_UPLOAD_SIZE }),
      });
    } else if (added.length < fitting.length) {
      showTooMany();
    }
  };

export const attachFromGallery = () => async (dispatch: AppDispatch, getState: () => RootState) => {
  const room = getRoom(getState());
  if (!room) return showTooMany();
  addReplyAttachments(await pickFromGallery(room))(dispatch, getState);
};

export const attachFromCamera = () => async (dispatch: AppDispatch, getState: () => RootState) => {
  if (!getRoom(getState())) return showTooMany();
  addReplyAttachments(await takePhoto())(dispatch, getState);
};

export const attachDocuments = () => async (dispatch: AppDispatch, getState: () => RootState) => {
  if (!getRoom(getState())) return showTooMany();
  const files = await pickDocuments();
  addReplyAttachments(files.map(toImagePickerAsset))(dispatch, getState);
};
