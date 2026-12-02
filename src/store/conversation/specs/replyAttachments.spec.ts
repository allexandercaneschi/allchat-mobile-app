import { configureStore } from '@reduxjs/toolkit';
import { MAXIMUM_REPLY_ATTACHMENTS } from '@/constants';
import { pickDocuments, pickFromGallery, takePhoto } from '@/utils/mediaPickers';
import { showToast } from '@/utils/toastUtils';
import sendMessageReducer, { selectAttachments } from '../sendMessageSlice';
import { attachDocuments, attachFromCamera, attachFromGallery } from '../replyAttachments';

jest.mock('@/i18n', () => ({ t: (key: string) => key }));
jest.mock('@/utils/toastUtils', () => ({ showToast: jest.fn() }));
jest.mock('@/utils/mediaPickers', () => ({
  pickDocuments: jest.fn(),
  pickFromGallery: jest.fn(),
  takePhoto: jest.fn(),
}));

const asset = (fileName: string, fileSize = 1000) => ({
  uri: `file:///${fileName}`,
  fileName,
  type: 'image/jpeg',
  fileSize,
});

const createStore = () => configureStore({ reducer: { sendMessage: sendMessageReducer } });
type Store = ReturnType<typeof createStore>;
type Thunk = ReturnType<typeof attachFromGallery>;
const run = (store: Store, thunk: Thunk) => thunk(store.dispatch as never, store.getState as never);
const names = (store: Store) =>
  selectAttachments(store.getState() as never).map(item => item.fileName);

describe('replyAttachments', () => {
  beforeEach(() => jest.clearAllMocks());

  it('attaches everything marked in the gallery', async () => {
    (pickFromGallery as jest.Mock).mockResolvedValue([asset('a.jpg'), asset('b.jpg')]);
    const store = createStore();
    await run(store, attachFromGallery());
    expect(pickFromGallery).toHaveBeenCalledWith(MAXIMUM_REPLY_ATTACHMENTS);
    expect(names(store)).toEqual(['a.jpg', 'b.jpg']);
  });

  it('adds the photo taken to what was already attached', async () => {
    (pickFromGallery as jest.Mock).mockResolvedValue([asset('a.jpg')]);
    (takePhoto as jest.Mock).mockResolvedValue([asset('foto.jpg')]);
    const store = createStore();
    await run(store, attachFromGallery());
    await run(store, attachFromCamera());
    expect(names(store)).toEqual(['a.jpg', 'foto.jpg']);
  });

  it('leaves out files over the size limit and says so', async () => {
    (pickDocuments as jest.Mock).mockResolvedValue([
      { uri: 'file:///a', name: 'a.pdf', type: 'application/pdf', size: 10 },
      { uri: 'file:///b', name: 'b.iso', type: 'application/x-iso', size: 50 * 1024 * 1024 },
    ]);
    const store = createStore();
    await run(store, attachDocuments());
    expect(names(store)).toEqual(['a.pdf']);
    expect(showToast).toHaveBeenCalledWith({ message: 'CONVERSATION.FILE_SIZE_LIMIT' });
  });

  it('stops at the number of files the server accepts', async () => {
    const many = Array.from({ length: MAXIMUM_REPLY_ATTACHMENTS + 2 }, (_, i) => asset(`${i}.jpg`));
    (pickFromGallery as jest.Mock).mockResolvedValue(many);
    const store = createStore();
    await run(store, attachFromGallery());
    expect(names(store)).toHaveLength(MAXIMUM_REPLY_ATTACHMENTS);
    await run(store, attachFromCamera());
    expect(takePhoto).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenLastCalledWith({ message: 'CONVERSATION.TOO_MANY_ATTACHMENTS' });
  });
});
