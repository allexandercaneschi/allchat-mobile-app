import ReactNativeBlobUtil from 'react-native-blob-util';
import {
  downloadToCache,
  getInternalChatFileUrl,
  getSafeFileName,
  shouldSaveInsteadOfOpen,
} from '../internalChatFiles';

jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: { CacheDir: '/cache' },
    exists: jest.fn(),
    stat: jest.fn(),
    unlink: jest.fn().mockResolvedValue(undefined),
  },
  config: jest.fn(),
}));
jest.mock('react-native-file-viewer', () => ({ open: jest.fn() }));
jest.mock('@/store/storeAccessor', () => ({
  getStore: () => ({
    getState: () => ({
      auth: {
        user: { account_id: 4 },
        headers: { 'access-token': 't', uid: 'u', client: 'c' },
      },
    }),
  }),
}));

const blob = ReactNativeBlobUtil as unknown as {
  fs: { exists: jest.Mock; stat: jest.Mock; unlink: jest.Mock };
  config: jest.Mock;
};

const ref = {
  channelId: 3,
  messageId: 7,
  attachment: {
    id: 11,
    filename: 'nota.pdf',
    contentType: 'application/pdf',
    byteSize: 100,
    category: 'file' as const,
  },
};

const answerWith = (status: number) => {
  const fetch = jest.fn().mockResolvedValue({ info: () => ({ status }) });
  blob.config.mockReturnValue({ fetch });
  return fetch;
};

describe('internalChatFiles', () => {
  beforeEach(() => jest.clearAllMocks());

  it('builds the authenticated address of a file', () => {
    expect(getInternalChatFileUrl(ref)).toBe(
      'https://allchat.test/api/v1/accounts/4/internal_chat/channels/3/messages/7/files/11',
    );
  });

  it('takes folders and forbidden characters out of the name', () => {
    expect(getSafeFileName('../../etc/passwd')).toBe('_.._etc_passwd');
    expect(getSafeFileName('rela:tório?.pdf')).toBe('rela_tório_.pdf');
    expect(getSafeFileName('...')).toBe('arquivo');
  });

  it('saves installers and very big files instead of opening them', () => {
    expect(shouldSaveInsteadOfOpen(ref.attachment)).toBe(false);
    expect(shouldSaveInsteadOfOpen({ ...ref.attachment, filename: 'App.APK' })).toBe(true);
    expect(shouldSaveInsteadOfOpen({ ...ref.attachment, byteSize: 200 * 1024 * 1024 })).toBe(true);
  });

  it('downloads with the session headers and reuses a complete copy', async () => {
    blob.fs.exists.mockResolvedValue(false);
    const fetch = answerWith(200);
    const path = await downloadToCache(ref);
    expect(path).toBe('/cache/internal-chat/4/11/nota.pdf');
    expect(fetch).toHaveBeenCalledWith('GET', getInternalChatFileUrl(ref), {
      'access-token': 't',
      uid: 'u',
      client: 'c',
    });

    blob.fs.exists.mockResolvedValue(true);
    blob.fs.stat.mockResolvedValue({ size: '100' });
    await downloadToCache(ref);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('throws away the body of an error answer', async () => {
    blob.fs.exists.mockResolvedValue(false);
    answerWith(404);
    await expect(downloadToCache(ref)).rejects.toThrow('HTTP 404');
    expect(blob.fs.unlink).toHaveBeenCalledWith('/cache/internal-chat/4/11/nota.pdf');
  });
});
