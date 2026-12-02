import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import { useAppDispatch, useAppSelector } from '@/hooks';
import { selectUserId } from '@/store/auth/authSelectors';
import { InternalChatService } from '@/services/internal-chat/internalChatService';
import { internalChatActions } from '@/store/internal-chat/internalChatActions';
import {
  selectInternalChatChannelList,
  selectInternalChatIsUnavailable,
} from '@/store/internal-chat/internalChatSelectors';
import type {
  InternalChatChannel,
  InternalChatUser,
} from '@/store/internal-chat/internalChatTypes';
import { AgentRow } from '@/screens/internal-chat/components/AgentRow';
import { ChannelListItem } from '@/screens/internal-chat/components/ChannelListItem';
import { filterAgents, getChannelTitle } from '@/screens/internal-chat/utils';
import { showToast } from '@/utils/toastUtils';

type Destination =
  | { key: string; channel: InternalChatChannel }
  | { key: string; agent: InternalChatUser };

type TeamDestinationsProps = {
  query: string;
  onPick: (channelId: number) => void;
};

// Conversations of the team chat the user can write in, then the colleagues without one yet.
export const TeamDestinations = ({ query, onPick }: TeamDestinationsProps) => {
  const tailwind = useTailwind();
  const dispatch = useAppDispatch();
  const userId = useAppSelector(selectUserId);
  const channels = useAppSelector(selectInternalChatChannelList);
  const isUnavailable = useAppSelector(selectInternalChatIsUnavailable);
  const [agents, setAgents] = useState<InternalChatUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      dispatch(internalChatActions.fetchChannels()),
      InternalChatService.getAgents().then(result => !cancelled && setAgents(result)),
    ]).then(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const destinations = useMemo<Destination[]>(() => {
    const search = query.trim().toLocaleLowerCase();
    const open = channels.filter(
      channel => channel.canPost && getChannelTitle(channel).toLocaleLowerCase().includes(search),
    );
    const talkingWith = new Set(channels.map(channel => channel.user?.id));
    const others = filterAgents(agents, userId, query).filter(agent => !talkingWith.has(agent.id));
    return [
      ...open.map(channel => ({ key: `channel-${channel.id}`, channel })),
      ...others.map(agent => ({ key: `agent-${agent.id}`, agent })),
    ];
  }, [agents, channels, query, userId]);

  const startWith = useCallback(
    async (agent: InternalChatUser) => {
      if (isOpening) return;
      setIsOpening(true);
      try {
        const channel = await dispatch(internalChatActions.openDirectChannel(agent.id)).unwrap();
        onPick(channel.id);
      } catch {
        showToast({ message: i18n.t('ERRORS.COMMON_ERROR') });
        setIsOpening(false);
      }
    },
    [dispatch, isOpening, onPick],
  );

  const pickChannel = useCallback((channel: InternalChatChannel) => onPick(channel.id), [onPick]);

  if (isLoading && !destinations.length) {
    return (
      <View style={tailwind.style('flex-1 items-center justify-center')}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <FlatList
      data={destinations}
      keyExtractor={item => item.key}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) =>
        'channel' in item ? (
          <ChannelListItem channel={item.channel} userId={userId} onPress={pickChannel} />
        ) : (
          <AgentRow agent={item.agent} onPress={startWith} />
        )
      }
      ListEmptyComponent={
        <Text
          testID="no-team-destinations"
          style={tailwind.style(
            'text-center px-8 pt-16 text-base font-inter-420-20 text-gray-700',
          )}>
          {i18n.t(isUnavailable ? 'INTERNAL_CHAT.UNAVAILABLE' : 'SHARE_TARGET.NOTHING_FOUND')}
        </Text>
      }
    />
  );
};
