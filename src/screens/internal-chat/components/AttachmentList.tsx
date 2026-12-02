import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Sentry from '@sentry/react-native';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import { MESSAGE_VARIANTS } from '@/constants';
import { FileIcon } from '@/svg-icons';
import { showToast } from '@/utils/toastUtils';
import { formatFileSize } from '@/utils/localFiles';
import { AudioBubblePlayer } from '@/screens/chat-screen/components/message-components/AudioBubble';
import {
  canSaveToDownloads,
  downloadToCache,
  getInternalChatFileHeaders,
  getInternalChatFileUrl,
  openInternalChatFile,
  saveToDownloads,
  shouldSaveInsteadOfOpen,
  type InternalChatFileRef,
} from '@/services/internal-chat/internalChatFiles';
import type { InternalChatMessage } from '@/store/internal-chat/internalChatTypes';

// Voice messages up to this size are fetched as soon as they show up.
const AUTO_LOAD_AUDIO_BYTES = 10 * 1024 * 1024;

type ItemProps = {
  fileRef: InternalChatFileRef;
  isOwn: boolean;
};

// Tap opens the file; a long press saves it to the Downloads folder.
const useFileActions = (fileRef: InternalChatFileRef) => {
  const [isBusy, setIsBusy] = useState(false);

  const save = async () => {
    if (!canSaveToDownloads()) {
      await openInternalChatFile(fileRef);
      return;
    }
    showToast({ message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.DOWNLOADING') });
    await saveToDownloads(fileRef);
    showToast({ message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.SAVED') });
  };

  const open = async () => {
    if (shouldSaveInsteadOfOpen(fileRef.attachment)) {
      await save();
      return;
    }
    await openInternalChatFile(fileRef);
  };

  const run = async (action: () => Promise<void>) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await action();
    } catch (error) {
      Sentry.captureException(error);
      showToast({ message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.OPEN_FAILED') });
    } finally {
      setIsBusy(false);
    }
  };

  return { isBusy, open: () => run(open), save: () => run(save) };
};

const ImageAttachment = ({ fileRef, isSmall }: ItemProps & { isSmall: boolean }) => {
  const tailwind = useTailwind();
  const { attachment } = fileRef;
  const { isBusy, open, save } = useFileActions(fileRef);
  return (
    <Pressable
      testID={`attachment-image-${attachment.id}`}
      accessibilityRole="imagebutton"
      accessibilityLabel={attachment.filename}
      onPress={open}
      onLongPress={save}>
      <Image
        source={{ uri: getInternalChatFileUrl(fileRef), headers: getInternalChatFileHeaders() }}
        contentFit="cover"
        style={tailwind.style(
          'rounded-xl bg-gray-200',
          isSmall ? 'h-[108px] w-[108px]' : 'h-[220px] w-[220px]',
        )}
      />
      {isBusy && (
        <View style={tailwind.style('absolute inset-0 items-center justify-center')}>
          <ActivityIndicator color="white" />
        </View>
      )}
    </Pressable>
  );
};

const FileAttachment = ({ fileRef, isOwn }: ItemProps) => {
  const tailwind = useTailwind();
  const { attachment } = fileRef;
  const { isBusy, open, save } = useFileActions(fileRef);
  const color = isOwn ? 'text-white' : 'text-gray-950';
  return (
    <Pressable
      testID={`attachment-file-${attachment.id}`}
      accessibilityRole="button"
      accessibilityLabel={attachment.filename}
      onPress={open}
      onLongPress={save}
      style={tailwind.style('flex-row items-center gap-2 py-1 w-[220px]')}>
      <View style={tailwind.style('h-[28px] w-[28px] items-center justify-center')}>
        {isBusy ? (
          <ActivityIndicator size="small" color={tailwind.color(color)} />
        ) : (
          <View style={tailwind.style('h-[24px] w-[24px]')}>
            <FileIcon fill={tailwind.color(color)} />
          </View>
        )}
      </View>
      <View style={tailwind.style('flex-1')}>
        <Text
          numberOfLines={2}
          ellipsizeMode="middle"
          style={tailwind.style('text-sm font-inter-medium-24 underline', color)}>
          {attachment.filename}
        </Text>
        <Text
          style={tailwind.style(
            'text-xs font-inter-420-20',
            isOwn ? 'text-whiteA-A11' : 'text-gray-700',
          )}>
          {formatFileSize(attachment.byteSize)}
        </Text>
      </View>
    </Pressable>
  );
};

const AudioAttachment = ({ fileRef, isOwn }: ItemProps) => {
  const tailwind = useTailwind();
  const { attachment } = fileRef;
  const [path, setPath] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'failed'>('idle');
  const { channelId, messageId } = fileRef;

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setPath(await downloadToCache({ channelId, messageId, attachment }));
      setStatus('idle');
    } catch {
      setStatus('failed');
    }
    // The attachment of a message never changes: its id is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId, messageId, attachment.id]);

  useEffect(() => {
    if (attachment.byteSize <= AUTO_LOAD_AUDIO_BYTES) load();
  }, [attachment.byteSize, load]);

  const color = isOwn ? 'text-white' : 'text-gray-950';
  return (
    <View testID={`attachment-audio-${attachment.id}`} style={tailwind.style('w-[220px] py-2')}>
      {path ? (
        <View style={tailwind.style('flex-row items-center')}>
          <AudioBubblePlayer
            audioSrc={path}
            contentType={attachment.contentType}
            variant={isOwn ? MESSAGE_VARIANTS.USER : MESSAGE_VARIANTS.AGENT}
          />
        </View>
      ) : (
        <Pressable
          testID={`attachment-audio-load-${attachment.id}`}
          accessibilityRole="button"
          disabled={status === 'loading'}
          onPress={load}
          style={tailwind.style('flex-row items-center gap-2')}>
          {status === 'loading' && <ActivityIndicator size="small" color={tailwind.color(color)} />}
          <Text style={tailwind.style('text-sm font-inter-medium-24', color)}>
            {status === 'failed'
              ? i18n.t('INTERNAL_CHAT.ATTACHMENTS.AUDIO_RETRY')
              : i18n.t('INTERNAL_CHAT.ATTACHMENTS.AUDIO')}
          </Text>
        </Pressable>
      )}
    </View>
  );
};

export const AttachmentList = ({
  message,
  isOwn,
}: {
  message: InternalChatMessage;
  isOwn: boolean;
}) => {
  const tailwind = useTailwind();
  const attachments = message.attachments ?? [];
  if (!attachments.length) return null;
  const images = attachments.filter(attachment => attachment.category === 'image');
  const others = attachments.filter(attachment => attachment.category !== 'image');
  const refOf = (attachment: (typeof attachments)[number]) => ({
    channelId: message.channelId,
    messageId: message.id,
    attachment,
  });

  return (
    <View style={tailwind.style('gap-1 py-0.5')}>
      {images.length > 0 && (
        <View style={tailwind.style('flex-row flex-wrap gap-1 max-w-[220px]')}>
          {images.map(attachment => (
            <ImageAttachment
              key={attachment.id}
              fileRef={refOf(attachment)}
              isOwn={isOwn}
              isSmall={images.length > 1}
            />
          ))}
        </View>
      )}
      {others.map(attachment =>
        attachment.category === 'audio' ? (
          <AudioAttachment key={attachment.id} fileRef={refOf(attachment)} isOwn={isOwn} />
        ) : (
          <FileAttachment key={attachment.id} fileRef={refOf(attachment)} isOwn={isOwn} />
        ),
      )}
    </View>
  );
};
