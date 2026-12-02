import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Sentry from '@sentry/react-native';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import { useAppDispatch } from '@/hooks';
import type { TabBarExcludedScreenParamList } from '@/navigation/tabs/AppTabs';
import { receiveShare, type IncomingShare } from '@/services/share/incomingShare';
import { addReplyAttachments } from '@/store/conversation/replyAttachments';
import { resetSentMessage, setMessageContent } from '@/store/conversation/sendMessageSlice';
import { PillButton, ScreenHeader } from '@/screens/internal-chat/components/ScreenHeader';
import { SearchField } from '@/screens/internal-chat/components/SearchField';
import { formatFileSize, toImagePickerAsset } from '@/utils/localFiles';
import { CustomerDestinations } from './CustomerDestinations';
import { TeamDestinations } from './TeamDestinations';

type Props = NativeStackScreenProps<TabBarExcludedScreenParamList, 'ShareTarget'>;

const LISTED_FILES = 3;

type State =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; share: IncomingShare };

const SharedSummary = ({ share }: { share: IncomingShare }) => {
  const tailwind = useTailwind();
  const hidden = share.files.length - LISTED_FILES;
  const line = tailwind.style('text-sm font-inter-420-20 text-gray-950');
  const note = tailwind.style('text-xs font-inter-420-20 text-gray-700');
  return (
    <View
      testID="share-summary"
      style={tailwind.style('mx-4 mt-3 p-3 gap-1 rounded-xl bg-gray-100')}>
      {share.files.slice(0, LISTED_FILES).map(file => (
        <Text key={file.uri} numberOfLines={1} style={line}>
          {`📎 ${file.name} · ${formatFileSize(file.size)}`}
        </Text>
      ))}
      {hidden > 0 ? (
        <Text style={note}>{i18n.t('SHARE_TARGET.MORE_FILES', { total: hidden })}</Text>
      ) : null}
      {share.text ? (
        <Text numberOfLines={3} style={line}>
          {share.text}
        </Text>
      ) : null}
      {share.failed > 0 ? (
        <Text testID="share-unreadable" style={tailwind.style('text-xs text-ruby-800')}>
          {i18n.t('SHARE_TARGET.UNREADABLE', { total: share.failed })}
        </Text>
      ) : null}
      <Text style={note}>{i18n.t('SHARE_TARGET.REVIEW_HINT')}</Text>
    </View>
  );
};

// Shown when another app shares something with ALLChat: the user picks who it goes to. Nothing is
// sent from here: the conversation opens with it ready to be reviewed.
const ShareTargetScreen = ({ route }: Props) => {
  const tailwind = useTailwind();
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [audience, setAudience] = useState<'team' | 'customers'>('team');
  const [query, setQuery] = useState('');
  const hasShare = useRef(false);
  const isMounted = useRef(true);

  const close = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.dispatch(StackActions.replace('Tab'));
  }, [navigation]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // `receivedAt` changes when something else is shared while this screen is open.
  useEffect(() => {
    receiveShare()
      .then(share => {
        if (!isMounted.current) return;
        if (share) {
          hasShare.current = true;
          setState({ status: 'ready', share });
        } else if (!hasShare.current) {
          setState({ status: 'failed' });
        }
      })
      .catch(error => {
        Sentry.captureException(error);
        if (isMounted.current) setState({ status: 'failed' });
      });
  }, [route.params?.receivedAt]);

  const share = state.status === 'ready' ? state.share : null;
  const isEmpty = !!share && !share.files.length && !share.text;

  const sendToTeam = useCallback(
    (channelId: number) => {
      if (!share) return;
      navigation.dispatch(
        StackActions.replace('InternalChatConversation', {
          channelId,
          shared: { id: Date.now(), text: share.text, files: share.files },
        }),
      );
    },
    [navigation, share],
  );

  const sendToCustomer = useCallback(
    (conversationId: number) => {
      if (!share) return;
      // The reply box is one for the whole app: it starts over with what was shared.
      dispatch(resetSentMessage());
      dispatch(setMessageContent(share.text));
      dispatch(addReplyAttachments(share.files.map(toImagePickerAsset)));
      navigation.dispatch(StackActions.replace('ChatScreen', { conversationId }));
    },
    [dispatch, navigation, share],
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={tailwind.style('flex-1 bg-white')}>
      <ScreenHeader title={i18n.t('SHARE_TARGET.TITLE')} onBack={close} />
      {state.status === 'loading' ? (
        <View style={tailwind.style('flex-1 items-center justify-center gap-3')}>
          <ActivityIndicator />
          <Text style={tailwind.style('text-sm font-inter-420-20 text-gray-700')}>
            {i18n.t('SHARE_TARGET.PREPARING')}
          </Text>
        </View>
      ) : !share || isEmpty ? (
        <View style={tailwind.style('flex-1 items-center justify-center px-8')}>
          <Text
            testID="share-failed"
            style={tailwind.style('text-center text-base font-inter-420-20 text-gray-700')}>
            {i18n.t('SHARE_TARGET.FAILED')}
          </Text>
        </View>
      ) : (
        <>
          <SharedSummary share={share} />
          <View style={tailwind.style('flex-row gap-2 px-4 pt-3')}>
            <PillButton
              testID="share-to-team"
              tone={audience === 'team' ? 'primary' : 'default'}
              label={i18n.t('SHARE_TARGET.TEAM')}
              onPress={() => setAudience('team')}
            />
            <PillButton
              testID="share-to-customers"
              tone={audience === 'customers' ? 'primary' : 'default'}
              label={i18n.t('SHARE_TARGET.CUSTOMERS')}
              onPress={() => setAudience('customers')}
            />
          </View>
          <SearchField
            value={query}
            onChangeText={setQuery}
            placeholder={i18n.t('SHARE_TARGET.SEARCH')}
          />
          {audience === 'team' ? (
            <TeamDestinations query={query} onPick={sendToTeam} />
          ) : (
            <CustomerDestinations query={query} onPick={sendToCustomer} />
          )}
        </>
      )}
    </SafeAreaView>
  );
};

export default ShareTargetScreen;
