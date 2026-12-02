import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AttachmentList } from '../AttachmentList';
import { openInternalChatFile, saveToDownloads } from '@/services/internal-chat/internalChatFiles';
import { buildMessage } from '@/store/internal-chat/specs/internalChatFixtures';
import type { InternalChatAttachment } from '@/store/internal-chat/internalChatTypes';

jest.mock('@/theme/appearance', () => ({ useAppAppearance: () => 'light' }));
jest.mock('@/i18n', () => ({ t: (key: string) => key }));
jest.mock('@/svg-icons', () => ({ FileIcon: 'FileIcon' }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/utils/toastUtils', () => ({ showToast: jest.fn() }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('@/screens/chat-screen/components/message-components/AudioBubble', () => ({
  AudioBubblePlayer: 'AudioBubblePlayer',
}));
jest.mock('@/services/internal-chat/internalChatFiles', () => ({
  canSaveToDownloads: () => true,
  downloadToCache: jest.fn().mockResolvedValue('/cache/audio.aac'),
  getInternalChatFileHeaders: () => ({ uid: 'eu' }),
  getInternalChatFileUrl: ({ attachment }: { attachment: { id: number } }) =>
    `https://allchat.test/files/${attachment.id}`,
  openInternalChatFile: jest.fn().mockResolvedValue(undefined),
  saveToDownloads: jest.fn().mockResolvedValue(undefined),
  shouldSaveInsteadOfOpen: ({ filename }: { filename: string }) => filename.endsWith('.apk'),
}));

const attachment = (overrides: Partial<InternalChatAttachment>): InternalChatAttachment => ({
  id: 1,
  filename: 'arquivo.pdf',
  contentType: 'application/pdf',
  byteSize: 2048,
  category: 'file',
  ...overrides,
});

const render = async (attachments: InternalChatAttachment[]) => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(
      <AttachmentList message={buildMessage({ id: 9, attachments })} isOwn={false} />,
    );
  });
  const byId = (testID: string) => tree.root.findAllByProps({ testID });
  const ofType = (name: string) => tree.root.findAllByType(name as unknown as React.ElementType);
  return { tree, byId, ofType };
};

describe('AttachmentList', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders nothing for a message without files', async () => {
    const { tree } = await render([]);
    expect(tree.toJSON()).toBeNull();
  });

  it('loads a picture with the session headers', async () => {
    const { ofType } = await render([attachment({ id: 3, category: 'image' })]);
    expect(ofType('Image')[0].props.source).toEqual({
      uri: 'https://allchat.test/files/3',
      headers: { uid: 'eu' },
    });
  });

  it('opens a file on tap and saves it on long press', async () => {
    const { byId } = await render([attachment({ id: 4 })]);
    await act(async () => byId('attachment-file-4')[0].props.onPress());
    expect(openInternalChatFile).toHaveBeenCalledWith(
      expect.objectContaining({ messageId: 9, channelId: 100 }),
    );
    await act(async () => byId('attachment-file-4')[0].props.onLongPress());
    expect(saveToDownloads).toHaveBeenCalledTimes(1);
  });

  it('sends an installer to the Downloads folder instead of opening it', async () => {
    const { byId } = await render([attachment({ id: 5, filename: 'setup.apk' })]);
    await act(async () => byId('attachment-file-5')[0].props.onPress());
    expect(saveToDownloads).toHaveBeenCalled();
    expect(openInternalChatFile).not.toHaveBeenCalled();
  });

  it('plays a voice message from the downloaded copy', async () => {
    const { ofType } = await render([
      attachment({ id: 6, category: 'audio', contentType: 'audio/aac', filename: 'a.aac' }),
    ]);
    expect(ofType('AudioBubblePlayer')[0].props.audioSrc).toBe('/cache/audio.aac');
  });
});
