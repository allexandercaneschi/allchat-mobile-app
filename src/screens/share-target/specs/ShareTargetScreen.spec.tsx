import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ShareTargetScreen from '../ShareTargetScreen';
import { receiveShare } from '@/services/share/incomingShare';
import { addReplyAttachments } from '@/store/conversation/replyAttachments';

const mockDispatch = jest.fn();
const mockNavigation = { dispatch: jest.fn(), goBack: jest.fn(), canGoBack: () => true };

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  StackActions: { replace: (name: string, params?: object) => ({ name, params }) },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('@/theme/appearance', () => ({ useAppAppearance: () => 'light' }));
jest.mock('@/i18n', () => ({ t: (key: string) => key }));
jest.mock('@/hooks', () => ({ useAppDispatch: () => mockDispatch }));
jest.mock('@/services/share/incomingShare', () => ({ receiveShare: jest.fn() }));
jest.mock('@/store/conversation/replyAttachments', () => ({
  addReplyAttachments: jest.fn(assets => ({ type: 'attach', assets })),
}));
jest.mock('@/store/conversation/sendMessageSlice', () => ({
  resetSentMessage: () => ({ type: 'reset' }),
  setMessageContent: (text: string) => ({ type: 'text', text }),
}));
jest.mock('@/screens/internal-chat/components/ScreenHeader', () => ({
  ScreenHeader: 'ScreenHeader',
  PillButton: 'PillButton',
}));
jest.mock('@/screens/internal-chat/components/SearchField', () => ({
  SearchField: 'SearchField',
}));
// The lists have their own sources of data: the stubs only expose the choice.
jest.mock('../TeamDestinations', () => ({ TeamDestinations: 'TeamDestinations' }));
jest.mock('../CustomerDestinations', () => ({ CustomerDestinations: 'CustomerDestinations' }));

const file = { uri: 'file:///cache/a.pdf', name: 'a.pdf', type: 'application/pdf', size: 10 };
const share = { text: 'veja', files: [file], failed: 0 };

const render = async () => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(
      <ShareTargetScreen
        {...({ route: { params: { receivedAt: 1 } } } as unknown as React.ComponentProps<
          typeof ShareTargetScreen
        >)}
      />,
    );
  });
  const byId = (testID: string) => tree.root.findAllByProps({ testID });
  const ofType = (name: string) => tree.root.findByType(name as unknown as React.ElementType);
  return { byId, ofType };
};

describe('ShareTargetScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (receiveShare as jest.Mock).mockResolvedValue(share);
  });

  it('opens the chosen team conversation with what was shared', async () => {
    const { ofType } = await render();
    act(() => ofType('TeamDestinations').props.onPick(7));
    expect(mockNavigation.dispatch).toHaveBeenCalledWith({
      name: 'InternalChatConversation',
      params: { channelId: 7, shared: expect.objectContaining({ text: 'veja', files: [file] }) },
    });
  });

  it('puts the content in the reply box of the chosen customer, without sending', async () => {
    const { byId, ofType } = await render();
    act(() => byId('share-to-customers')[0].props.onPress());
    act(() => ofType('CustomerDestinations').props.onPick(31));
    expect(mockDispatch.mock.calls.map(([action]) => action.type)).toEqual([
      'reset',
      'text',
      'attach',
    ]);
    expect(addReplyAttachments).toHaveBeenCalledWith([
      { uri: file.uri, fileName: 'a.pdf', type: 'application/pdf', fileSize: 10 },
    ]);
    expect(mockNavigation.dispatch).toHaveBeenCalledWith({
      name: 'ChatScreen',
      params: { conversationId: 31 },
    });
  });

  it('says when nothing could be received', async () => {
    (receiveShare as jest.Mock).mockRejectedValue(new Error('x'));
    const { byId } = await render();
    expect(byId('share-failed').length).toBeGreaterThan(0);
  });
});
