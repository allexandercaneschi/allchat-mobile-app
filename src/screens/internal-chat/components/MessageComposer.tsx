import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import {
  AttachFileIcon,
  AttachmentIcon,
  CameraIcon,
  PhotosIcon,
  SendIcon,
  VoiceNote,
} from '@/svg-icons';
import { showToast } from '@/utils/toastUtils';
import { pickDocuments, pickFromGallery, takePhoto } from '@/utils/mediaPickers';
import { fromImagePickerAsset, type LocalFile } from '@/utils/localFiles';
import { addPendingFiles, MAX_FILES_PER_MESSAGE } from '../attachmentLimits';
import type { ComposerIncoming } from '../types';
import { PendingFiles } from './PendingFiles';
import { VoiceRecorderBar } from './VoiceRecorderBar';

// Same limit as `InternalChat::MAX_MESSAGE_LENGTH` on the server.
export const MAX_MESSAGE_LENGTH = 5000;

export type ComposerDraft = {
  content: string;
  urgent: boolean;
  files: LocalFile[];
};

type MessageComposerProps = {
  // When set, the field is disabled and this text explains why (posting policy of the room).
  blockedReason?: string | null;
  // Only direct conversations can have urgent messages.
  allowUrgent?: boolean;
  // Percentage of the files already uploaded, while they are being sent.
  uploadProgress?: number | null;
  onCancelUpload?: () => void;
  // Shared by another app: added to the draft, never sent without the user.
  incoming?: ComposerIncoming;
  onIncomingTaken?: () => void;
  // Resolves true when the message was sent (the draft is cleared), false to keep the draft.
  onSend: (draft: ComposerDraft) => Promise<boolean>;
};

const MENU_OPTIONS = [
  { id: 'camera', labelKey: 'INTERNAL_CHAT.ATTACHMENTS.CAMERA', Icon: CameraIcon },
  { id: 'gallery', labelKey: 'INTERNAL_CHAT.ATTACHMENTS.GALLERY', Icon: PhotosIcon },
  { id: 'file', labelKey: 'INTERNAL_CHAT.ATTACHMENTS.FILE', Icon: AttachFileIcon },
] as const;

type MenuOptionId = (typeof MENU_OPTIONS)[number]['id'];

const showTooMany = () =>
  showToast({
    message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.TOO_MANY', { total: MAX_FILES_PER_MESSAGE }),
  });

export const MessageComposer = ({
  blockedReason,
  allowUrgent,
  uploadProgress,
  onCancelUpload,
  incoming,
  onIncomingTaken,
  onSend,
}: MessageComposerProps) => {
  const tailwind = useTailwind();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [urgent, setUrgent] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const addFiles = (added: LocalFile[]) => {
    if (!added.length) return;
    const result = addPendingFiles(files, added);
    setFiles(result.files);
    if (result.tooLarge.length) {
      showToast({
        message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.TOO_LARGE', {
          names: result.tooLarge.join(', '),
        }),
      });
    } else if (result.overflow) {
      showTooMany();
    }
  };

  const takenIncoming = useRef<number | null>(null);
  useEffect(() => {
    if (!incoming || takenIncoming.current === incoming.id) return;
    takenIncoming.current = incoming.id;
    addFiles(incoming.files);
    if (incoming.text) {
      setText(current =>
        (current ? `${current}\n${incoming.text}` : incoming.text).slice(0, MAX_MESSAGE_LENGTH),
      );
    }
    onIncomingTaken?.();
    // Only a new delivery matters; the rest is read as it is at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  if (blockedReason) {
    return (
      <View
        testID="composer-blocked"
        style={tailwind.style('px-4 py-3 border-t border-gray-200 bg-gray-50')}>
        <Text style={tailwind.style('text-sm font-inter-420-20 text-gray-700 text-center')}>
          {blockedReason}
        </Text>
      </View>
    );
  }

  const content = text.trim();
  const hasDraft = content.length > 0 || files.length > 0;
  const canSend = hasDraft && content.length <= MAX_MESSAGE_LENGTH && !isSending;
  const isUrgent = allowUrgent === true && urgent;

  const attach = async (option: MenuOptionId) => {
    setIsMenuOpen(false);
    const room = MAX_FILES_PER_MESSAGE - files.length;
    if (room <= 0) {
      showTooMany();
      return;
    }
    if (option === 'camera') addFiles((await takePhoto()).map(fromImagePickerAsset));
    if (option === 'gallery') addFiles((await pickFromGallery(room)).map(fromImagePickerAsset));
    if (option === 'file') addFiles(await pickDocuments({ copyToCache: true }));
  };

  const submit = async (draft: ComposerDraft) => {
    setIsSending(true);
    const sent = await onSend(draft);
    setIsSending(false);
    return sent;
  };

  const send = async () => {
    if (!canSend) return;
    setIsMenuOpen(false);
    if (await submit({ content, urgent: isUrgent, files })) {
      setText('');
      setFiles([]);
      setUrgent(false);
    }
  };

  // A voice message goes on its own, without touching whatever else was being written.
  const sendRecording = async (recording: LocalFile) => {
    setIsRecording(false);
    if (await submit({ content: '', urgent: isUrgent, files: [recording] })) {
      setUrgent(false);
    } else {
      // Kept as a pending file, so the recording is not lost and can be sent again.
      setFiles(current => addPendingFiles(current, [recording]).files);
    }
  };

  const isUploading = isSending && typeof uploadProgress === 'number';

  return (
    <View style={tailwind.style('px-3 pt-2 pb-2 border-t border-gray-200 bg-white gap-2')}>
      {allowUrgent && (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: urgent }}
          testID="urgent-toggle"
          onPress={() => setUrgent(value => !value)}
          style={tailwind.style(
            'self-start px-3 py-1 rounded-full border',
            urgent ? 'bg-ruby-700 border-ruby-700' : 'bg-white border-gray-300',
          )}>
          <Text
            style={tailwind.style(
              'text-xs font-inter-medium-24',
              urgent ? 'text-white' : 'text-gray-700',
            )}>
            {urgent
              ? i18n.t('INTERNAL_CHAT.CONVERSATION.URGENT_ON')
              : i18n.t('INTERNAL_CHAT.CONVERSATION.URGENT')}
          </Text>
        </Pressable>
      )}
      {files.length > 0 && (
        <PendingFiles
          files={files}
          disabled={isSending}
          onRemove={index => setFiles(current => current.filter((_, item) => item !== index))}
        />
      )}
      {isUploading && (
        <View testID="upload-progress" style={tailwind.style('flex-row items-center gap-3')}>
          <View style={tailwind.style('flex-1 h-1 rounded-full bg-gray-200 overflow-hidden')}>
            <View style={[tailwind.style('h-1 bg-blue-800'), { width: `${uploadProgress}%` }]} />
          </View>
          <Text style={tailwind.style('text-xs font-inter-420-20 text-gray-700')}>
            {i18n.t('INTERNAL_CHAT.ATTACHMENTS.SENDING', { percent: uploadProgress })}
          </Text>
          {onCancelUpload && (
            <Pressable
              testID="upload-cancel"
              accessibilityRole="button"
              hitSlop={12}
              onPress={onCancelUpload}>
              <Text style={tailwind.style('text-xs font-inter-semibold-20 text-ruby-800')}>
                {i18n.t('INTERNAL_CHAT.ATTACHMENTS.CANCEL')}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {isMenuOpen && (
        <View testID="attach-menu" style={tailwind.style('flex-row justify-around py-1')}>
          {MENU_OPTIONS.map(({ id, labelKey, Icon }) => (
            <Pressable
              key={id}
              testID={`attach-${id}`}
              accessibilityRole="button"
              onPress={() => attach(id)}
              style={tailwind.style('items-center gap-1 px-4 py-1')}>
              <View
                style={tailwind.style(
                  'h-[48px] w-[48px] rounded-full bg-gray-100 items-center justify-center',
                )}>
                <View style={tailwind.style('h-[24px] w-[24px]')}>
                  <Icon />
                </View>
              </View>
              <Text style={tailwind.style('text-xs font-inter-medium-24 text-gray-950')}>
                {i18n.t(labelKey)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {isRecording ? (
        <VoiceRecorderBar onCancel={() => setIsRecording(false)} onRecorded={sendRecording} />
      ) : (
        <View style={tailwind.style('flex-row items-end gap-2')}>
          <Pressable
            testID="composer-attach"
            accessibilityRole="button"
            accessibilityLabel={i18n.t('INTERNAL_CHAT.ATTACHMENTS.ADD')}
            accessibilityState={{ expanded: isMenuOpen, disabled: isSending }}
            disabled={isSending}
            onPress={() => setIsMenuOpen(value => !value)}
            style={tailwind.style('h-[40px] w-[32px] items-center justify-center')}>
            <View style={tailwind.style('h-[24px] w-[24px]')}>
              <AttachmentIcon stroke={tailwind.color('text-gray-950')} />
            </View>
          </Pressable>
          <TextInput
            testID="composer-input"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder={i18n.t(
              files.length
                ? 'INTERNAL_CHAT.ATTACHMENTS.CAPTION_PLACEHOLDER'
                : 'INTERNAL_CHAT.CONVERSATION.MESSAGE_PLACEHOLDER',
            )}
            placeholderTextColor={tailwind.color('text-gray-600')}
            style={tailwind.style(
              'flex-1 max-h-[120px] min-h-[40px] px-4 py-2 rounded-2xl bg-gray-100 text-base font-inter-420-20 text-gray-950',
            )}
          />
          {!content && (
            <Pressable
              testID="composer-camera"
              accessibilityRole="button"
              accessibilityLabel={i18n.t('INTERNAL_CHAT.ATTACHMENTS.CAMERA')}
              disabled={isSending}
              onPress={() => attach('camera')}
              style={tailwind.style('h-[40px] w-[32px] items-center justify-center')}>
              <View style={tailwind.style('h-[24px] w-[24px]')}>
                <CameraIcon />
              </View>
            </Pressable>
          )}
          {hasDraft || isSending ? (
            <Pressable
              testID="composer-send"
              accessibilityRole="button"
              accessibilityLabel={i18n.t('INTERNAL_CHAT.CONVERSATION.SEND')}
              accessibilityState={{ disabled: !canSend }}
              disabled={!canSend}
              onPress={send}
              style={tailwind.style(
                'h-[40px] w-[40px] rounded-full items-center justify-center p-3',
                canSend ? 'bg-blue-800' : 'bg-gray-400',
              )}>
              <SendIcon />
            </Pressable>
          ) : (
            <Pressable
              testID="composer-record"
              accessibilityRole="button"
              accessibilityLabel={i18n.t('INTERNAL_CHAT.ATTACHMENTS.RECORD')}
              onPress={() => {
                setIsMenuOpen(false);
                setIsRecording(true);
              }}
              style={tailwind.style(
                'h-[40px] w-[40px] rounded-full items-center justify-center bg-blue-800',
              )}>
              <View style={tailwind.style('h-[22px] w-[22px]')}>
                <VoiceNote stroke="white" strokeOpacity={1} />
              </View>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
};
