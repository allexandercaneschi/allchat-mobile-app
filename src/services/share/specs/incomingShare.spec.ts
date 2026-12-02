import {
  clearSharedPayloads,
  getResolvedSharedPayloadsAsync,
  getSharedPayloads,
} from 'expo-sharing';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { isShareLink } from '@/screens/share-target/shareLink';
import { isAcceptableSource, receiveShare } from '../incomingShare';

jest.mock('expo-sharing', () => ({
  clearSharedPayloads: jest.fn(),
  getResolvedSharedPayloadsAsync: jest.fn(),
  getSharedPayloads: jest.fn(),
}));
jest.mock('react-native-blob-util', () => ({ fs: { exists: jest.fn(), stat: jest.fn() } }));

const fs = ReactNativeBlobUtil.fs as unknown as { exists: jest.Mock; stat: jest.Mock };
const pending = getSharedPayloads as jest.Mock;
const resolve = getResolvedSharedPayloadsAsync as jest.Mock;

const shared = (name: string) => ({
  value: `content://com.android.providers.media/${name}`,
  shareType: 'image',
  mimeType: 'image/jpeg',
});
const resolved = (name: string) => ({
  ...shared(name),
  contentUri: `file:/data/cache/expo-sharing/1/${name.replace(/ /g, '%20')}`,
  contentMimeType: 'image/jpeg',
  originalName: name,
});

describe('isAcceptableSource', () => {
  it('takes content served by other apps', () => {
    expect(isAcceptableSource('content://com.whatsapp.provider.media/item/1')).toBe(true);
    expect(isAcceptableSource('content://10@com.google.android.apps.photos/x')).toBe(true);
  });

  it('refuses file addresses and anything served by ALLChat itself', () => {
    expect(isAcceptableSource('file:///data/data/br.com.alltecnologias.allchat/x')).toBe(false);
    expect(isAcceptableSource('content://br.com.alltecnologias.allchat.provider/x')).toBe(false);
    expect(isAcceptableSource('content://0@br%2Ecom.alltecnologias.allchat.provider/x')).toBe(
      false,
    );
    expect(isAcceptableSource('content:///x')).toBe(false);
  });
});

describe('isShareLink', () => {
  it('recognizes the address of the share menu only', () => {
    expect(isShareLink('allchat://expo-sharing')).toBe(true);
    expect(isShareLink('allchat://new-conversation')).toBe(false);
    expect(isShareLink('https://allchat.test/app/accounts/1/conversations/2')).toBe(false);
  });
});

describe('receiveShare', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    fs.exists.mockResolvedValue(true);
    fs.stat.mockResolvedValue({ size: '2048' });
  });

  it('resolves null when nothing was shared', async () => {
    pending.mockReturnValue([]);
    await expect(receiveShare()).resolves.toBeNull();
    expect(clearSharedPayloads).not.toHaveBeenCalled();
  });

  it('hands over the text without asking the library to resolve it', async () => {
    pending.mockReturnValue([
      { value: 'https://example.com', shareType: 'url', mimeType: 'text/plain' },
    ]);
    await expect(receiveShare()).resolves.toEqual({
      text: 'https://example.com',
      files: [],
      failed: 0,
    });
    expect(resolve).not.toHaveBeenCalled();
    expect(clearSharedPayloads).toHaveBeenCalled();
  });

  it('hands over the copies of the shared files', async () => {
    pending.mockReturnValue([shared('a.jpg'), shared('foto 2.jpg')]);
    resolve.mockResolvedValue([resolved('a.jpg'), resolved('foto 2.jpg')]);
    const share = await receiveShare();
    expect(share?.files).toEqual([
      {
        uri: 'file:///data/cache/expo-sharing/1/a.jpg',
        name: 'a.jpg',
        type: 'image/jpeg',
        size: 2048,
      },
      {
        uri: 'file:///data/cache/expo-sharing/1/foto%202.jpg',
        name: 'foto 2.jpg',
        type: 'image/jpeg',
        size: 2048,
      },
    ]);
    expect(fs.exists).toHaveBeenCalledWith('/data/cache/expo-sharing/1/foto 2.jpg');
    expect(share?.failed).toBe(0);
  });

  it('counts the files that could not be read or come from a refused source', async () => {
    const own = {
      value: 'content://br.com.alltecnologias.allchat.provider/secret',
      shareType: 'file',
    };
    pending.mockReturnValue([shared('a.jpg'), shared('b.jpg'), own]);
    resolve.mockResolvedValue([resolved('a.jpg'), resolved('b.jpg'), { ...resolved('s'), ...own }]);
    fs.exists.mockImplementation(async (path: string) => !path.endsWith('b.jpg'));
    const share = await receiveShare();
    expect(share?.files.map(file => file.name)).toEqual(['a.jpg']);
    expect(share?.failed).toBe(2);
  });

  it('keeps the newest share when another one arrives while copying', async () => {
    pending.mockReturnValue([shared('old.jpg')]);
    resolve
      .mockImplementationOnce(async () => {
        pending.mockReturnValue([shared('new.jpg')]);
        return [resolved('old.jpg')];
      })
      .mockResolvedValue([resolved('new.jpg')]);
    const [first, second] = await Promise.all([receiveShare(), receiveShare()]);
    expect(first?.files[0].name).toBe('new.jpg');
    expect(second).toBe(first);
    expect(clearSharedPayloads).toHaveBeenCalledTimes(1);
  });

  it('drops a share that fails, so that it does not come back', async () => {
    pending.mockReturnValue([shared('a.jpg')]);
    resolve.mockRejectedValue(new Error('no permission'));
    await expect(receiveShare()).rejects.toThrow('no permission');
    expect(clearSharedPayloads).toHaveBeenCalled();
  });
});
