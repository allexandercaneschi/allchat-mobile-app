import { AVEncodingOption } from 'react-native-audio-recorder-player';

// Voice messages: AAC in an ADTS stream, which the server and the web browsers play as audio/aac.
export const VOICE_RECORDING_OPTIONS = {
  AVFormatIDKeyIOS: AVEncodingOption.aac,
  AVNumberOfChannelsKeyIOS: 2,
  AVSampleRateKeyIOS: 44100,
  AudioSourceAndroid: 1, // MIC
  OutputFormatAndroid: 6, // AAC_ADTS
  AudioEncoderAndroid: 3, // AAC
  AudioSamplingRateAndroid: 16000,
  AudioEncodingBitRateAndroid: 128000,
  AudioChannelsAndroid: 2,
};

export const VOICE_MIME_TYPE = 'audio/aac';

// Length of a recording as mm:ss.
export const formatRecordingTime = (milliseconds: number | undefined): string => {
  const totalSeconds = Math.max(0, Math.floor((milliseconds || 0) / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
};
