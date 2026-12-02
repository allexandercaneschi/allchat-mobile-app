import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AudioRecorderPlayer from 'react-native-audio-recorder-player';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { PERMISSIONS, request, RESULTS } from 'react-native-permissions';
import * as Sentry from '@sentry/react-native';
import { format } from 'date-fns';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import { SendIcon, Trash } from '@/svg-icons';
import { showToast } from '@/utils/toastUtils';
import { showPermissionBlocked } from '@/utils/mediaPickers';
import type { LocalFile } from '@/utils/localFiles';
import {
  formatRecordingTime,
  VOICE_MIME_TYPE,
  VOICE_RECORDING_OPTIONS,
} from '@/screens/chat-screen/components/audio-recorder/recordingOptions';

type VoiceRecorderBarProps = {
  onCancel: () => void;
  onRecorded: (file: LocalFile) => void;
};

// Starts recording as soon as it shows up; the user then sends or throws away the voice message.
export const VoiceRecorderBar = ({ onCancel, onRecorded }: VoiceRecorderBarProps) => {
  const tailwind = useTailwind();
  const [recorder] = useState(() => new AudioRecorderPlayer());
  const [elapsed, setElapsed] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const path = useRef('');
  // The recorder is running and nobody asked it to stop yet.
  const isRunning = useRef(false);
  const isGone = useRef(false);
  // The parent recreates its callbacks on every render: the effect below must run only once.
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  const stop = useCallback(async () => {
    if (!isRunning.current) return false;
    isRunning.current = false;
    recorder.removeRecordBackListener();
    await recorder.stopRecorder();
    return true;
  }, [recorder]);

  useEffect(() => {
    isGone.current = false;
    const start = async () => {
      const permission = await request(PERMISSIONS.ANDROID.RECORD_AUDIO);
      if (isGone.current) return;
      if (permission !== RESULTS.GRANTED) {
        if (permission === RESULTS.BLOCKED) {
          showPermissionBlocked(i18n.t('ATTACHMENT_PICKER.MICROPHONE_BLOCKED'));
        }
        cancel.current();
        return;
      }
      path.current = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/voz-${Date.now()}.aac`;
      recorder.addRecordBackListener(meta => setElapsed(meta.currentPosition));
      await recorder.startRecorder(path.current, VOICE_RECORDING_OPTIONS);
      isRunning.current = true;
      // The bar was closed while the recorder was still starting.
      if (isGone.current) await stop();
      else setIsRecording(true);
    };
    start().catch(error => {
      Sentry.captureException(error);
      showToast({ message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.RECORD_FAILED') });
      cancel.current();
    });
    return () => {
      isGone.current = true;
      stop().catch(() => {});
    };
  }, [recorder, stop]);

  const send = async () => {
    try {
      if (!(await stop())) return;
      const { size } = await ReactNativeBlobUtil.fs.stat(path.current);
      onRecorded({
        uri: `file://${path.current}`,
        name: `audio-${format(new Date(), 'yyyyMMdd-HHmmss')}.aac`,
        type: VOICE_MIME_TYPE,
        // Android reports the size as a string.
        size: Number(size),
      });
    } catch (error) {
      Sentry.captureException(error);
      showToast({ message: i18n.t('INTERNAL_CHAT.ATTACHMENTS.RECORD_FAILED') });
      onCancel();
    }
  };

  return (
    <View testID="voice-recorder" style={tailwind.style('flex-row items-center gap-2')}>
      <Pressable
        testID="voice-discard"
        accessibilityRole="button"
        accessibilityLabel={i18n.t('INTERNAL_CHAT.ATTACHMENTS.DISCARD_AUDIO')}
        onPress={onCancel}
        style={tailwind.style('h-[40px] w-[40px] items-center justify-center p-2')}>
        <Trash />
      </Pressable>
      <View
        style={tailwind.style(
          'flex-1 h-[40px] px-4 rounded-2xl bg-gray-100 flex-row items-center gap-2',
        )}>
        <View style={tailwind.style('h-[10px] w-[10px] rounded-full bg-ruby-700')} />
        <Text style={tailwind.style('flex-1 text-sm font-inter-420-20 text-gray-950')}>
          {i18n.t('INTERNAL_CHAT.ATTACHMENTS.RECORDING')}
        </Text>
        <Text style={tailwind.style('text-sm font-inter-medium-24 text-gray-950')}>
          {formatRecordingTime(elapsed)}
        </Text>
      </View>
      <Pressable
        testID="voice-send"
        accessibilityRole="button"
        accessibilityLabel={i18n.t('INTERNAL_CHAT.CONVERSATION.SEND')}
        disabled={!isRecording}
        onPress={send}
        style={tailwind.style(
          'h-[40px] w-[40px] rounded-full items-center justify-center p-3',
          isRecording ? 'bg-blue-800' : 'bg-gray-400',
        )}>
        <SendIcon />
      </Pressable>
    </View>
  );
};
