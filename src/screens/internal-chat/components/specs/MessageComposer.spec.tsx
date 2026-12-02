import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { MessageComposer } from '../MessageComposer';
import { pickDocuments, pickFromGallery, takePhoto } from '@/utils/mediaPickers';
import { showToast } from '@/utils/toastUtils';

jest.mock('@/theme/appearance', () => ({ useAppAppearance: () => 'light' }));
jest.mock('@/i18n', () => ({ t: (key: string) => key }));
jest.mock('@/svg-icons', () => ({
  AttachFileIcon: 'AttachFileIcon',
  AttachmentIcon: 'AttachmentIcon',
  CameraIcon: 'CameraIcon',
  CloseIcon: 'CloseIcon',
  PhotosIcon: 'PhotosIcon',
  SendIcon: 'SendIcon',
  VoiceNote: 'VoiceNote',
}));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/utils/toastUtils', () => ({ showToast: jest.fn() }));
jest.mock('@/utils/mediaPickers', () => ({
  pickDocuments: jest.fn(),
  pickFromGallery: jest.fn(),
  takePhoto: jest.fn(),
}));
// The real bar records with native modules: the stub only exposes its callbacks.
jest.mock('../VoiceRecorderBar', () => ({ VoiceRecorderBar: 'VoiceRecorderBar' }));

const photo = (name: string) => ({
  uri: `file:///cache/${name}`,
  fileName: name,
  type: 'image/jpeg',
  fileSize: 1000,
});

const recording = {
  uri: 'file:///cache/voz.aac',
  name: 'audio.aac',
  type: 'audio/aac',
  size: 10,
};

const render = (props: Partial<React.ComponentProps<typeof MessageComposer>> = {}) => {
  const onSend = jest.fn().mockResolvedValue(true);
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<MessageComposer onSend={onSend} {...props} />);
  });
  const byId = (testID: string) => tree.root.findAllByProps({ testID });
  const press = async (testID: string) => {
    await act(async () => byId(testID)[0].props.onPress());
  };
  const type = (text: string) => act(() => byId('composer-input')[0].props.onChangeText(text));
  const pickGallery = async () => {
    await press('composer-attach');
    await press('attach-gallery');
  };
  return { tree, onSend, byId, press, type, pickGallery };
};

describe('MessageComposer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('replaces the field with the reason when the posting policy blocks the user', () => {
    const { byId } = render({
      blockedReason: 'Só administradores podem enviar mensagens nesta sala.',
    });
    expect(byId('composer-blocked').length).toBeGreaterThan(0);
    expect(byId('composer-input')).toHaveLength(0);
    expect(byId('composer-send')).toHaveLength(0);
  });

  it('offers the microphone while there is nothing to send, and Send after typing', () => {
    const { byId, type } = render();
    expect(byId('composer-send')).toHaveLength(0);
    expect(byId('composer-record').length).toBeGreaterThan(0);
    type('   ');
    expect(byId('composer-send')).toHaveLength(0);
    type('oi');
    expect(byId('composer-send')[0].props.disabled).toBe(false);
    expect(byId('composer-record')).toHaveLength(0);
  });

  it('sends the trimmed text and clears the field', async () => {
    const { byId, onSend, press, type } = render();
    type('  oi  ');
    await press('composer-send');
    expect(onSend).toHaveBeenCalledWith({ content: 'oi', urgent: false, files: [] });
    expect(byId('composer-input')[0].props.value).toBe('');
  });

  it('keeps the draft when sending fails', async () => {
    const onSend = jest.fn().mockResolvedValue(false);
    const { byId, press, type } = render({ onSend });
    type('oi');
    await press('composer-send');
    expect(byId('composer-input')[0].props.value).toBe('oi');
  });

  it('offers the urgent flag only when allowed (direct conversations)', async () => {
    expect(render({ allowUrgent: false }).byId('urgent-toggle')).toHaveLength(0);
    const { onSend, press, type } = render({ allowUrgent: true });
    await press('urgent-toggle');
    type('socorro');
    await press('composer-send');
    expect(onSend).toHaveBeenCalledWith({ content: 'socorro', urgent: true, files: [] });
  });

  it('sends several photos of the gallery together with the caption', async () => {
    (pickFromGallery as jest.Mock).mockResolvedValue([photo('a.jpg'), photo('b.jpg')]);
    const { byId, onSend, press, type, pickGallery } = render();
    await pickGallery();
    expect(pickFromGallery).toHaveBeenCalledWith(50);
    expect(byId('pending-file-1').length).toBeGreaterThan(0);
    type('fotos');
    await press('composer-send');
    expect(onSend).toHaveBeenCalledWith({
      content: 'fotos',
      urgent: false,
      files: [
        { uri: 'file:///cache/a.jpg', name: 'a.jpg', type: 'image/jpeg', size: 1000 },
        { uri: 'file:///cache/b.jpg', name: 'b.jpg', type: 'image/jpeg', size: 1000 },
      ],
    });
    expect(byId('pending-file-0')).toHaveLength(0);
  });

  it('lets a pending file be removed before sending', async () => {
    (pickFromGallery as jest.Mock).mockResolvedValue([photo('a.jpg'), photo('b.jpg')]);
    const { onSend, press, pickGallery } = render();
    await pickGallery();
    await press('pending-remove-0');
    await press('composer-send');
    expect(onSend.mock.calls[0][0].files.map((file: { name: string }) => file.name)).toEqual([
      'b.jpg',
    ]);
  });

  it('takes a photo straight from the camera button', async () => {
    (takePhoto as jest.Mock).mockResolvedValue([photo('foto.jpg')]);
    const { byId, press } = render();
    await press('composer-camera');
    expect(takePhoto).toHaveBeenCalled();
    expect(byId('pending-file-0').length).toBeGreaterThan(0);
  });

  it('refuses a file that the app cannot upload', async () => {
    (pickDocuments as jest.Mock).mockResolvedValue([
      { uri: 'file:///cache/x.iso', name: 'x.iso', type: 'application/x-iso', size: 3_000_000_000 },
    ]);
    const { byId, press } = render();
    await press('composer-attach');
    await press('attach-file');
    expect(pickDocuments).toHaveBeenCalledWith({ copyToCache: true });
    expect(byId('pending-file-0')).toHaveLength(0);
    expect(showToast).toHaveBeenCalledWith({ message: 'INTERNAL_CHAT.ATTACHMENTS.TOO_LARGE' });
  });

  it('sends a voice message on its own', async () => {
    const { tree, onSend, press } = render();
    await press('composer-record');
    const bar = tree.root.findByType('VoiceRecorderBar' as unknown as React.ElementType);
    await act(async () => bar.props.onRecorded(recording));
    expect(onSend).toHaveBeenCalledWith({ content: '', urgent: false, files: [recording] });
  });

  it('keeps a voice message that could not be sent as a pending file', async () => {
    const onSend = jest.fn().mockResolvedValue(false);
    const { tree, byId, press } = render({ onSend });
    await press('composer-record');
    const bar = tree.root.findByType('VoiceRecorderBar' as unknown as React.ElementType);
    await act(async () => bar.props.onRecorded(recording));
    expect(byId('pending-file-0').length).toBeGreaterThan(0);
  });

  it('puts what another app shared in the draft, once, without sending it', async () => {
    const incoming = { id: 1, text: 'veja', files: [recording] };
    const onIncomingTaken = jest.fn();
    const { tree, byId, onSend } = render({ incoming, onIncomingTaken });
    act(() => {
      tree.update(
        <MessageComposer onSend={onSend} incoming={{ ...incoming }} onIncomingTaken={jest.fn()} />,
      );
    });
    expect(byId('composer-input')[0].props.value).toBe('veja');
    expect(byId('pending-file-0').length).toBeGreaterThan(0);
    expect(byId('pending-file-1')).toHaveLength(0);
    expect(onIncomingTaken).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('shows the progress of the upload and lets it be cancelled', async () => {
    (pickFromGallery as jest.Mock).mockResolvedValue([photo('a.jpg')]);
    const onCancelUpload = jest.fn();
    let finish!: (sent: boolean) => void;
    const onSend = jest.fn(() => new Promise<boolean>(resolve => (finish = resolve)));
    const { byId, press, pickGallery } = render({ onSend, onCancelUpload, uploadProgress: 40 });
    await pickGallery();
    // Not awaited: the message is still going out.
    await act(async () => {
      byId('composer-send')[0].props.onPress();
    });
    expect(byId('upload-progress').length).toBeGreaterThan(0);
    await press('upload-cancel');
    expect(onCancelUpload).toHaveBeenCalled();
    await act(async () => finish(false));
    expect(byId('upload-progress')).toHaveLength(0);
    expect(byId('pending-file-0').length).toBeGreaterThan(0);
  });
});
