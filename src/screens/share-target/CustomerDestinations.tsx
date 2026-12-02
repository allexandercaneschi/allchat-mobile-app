import React from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import { Avatar } from '@/components-next/common/avatar';
import { useAppSelector } from '@/hooks';
import { selectAllInboxes } from '@/store/inbox/inboxSelectors';
import { PillButton } from '@/screens/internal-chat/components/ScreenHeader';
import { useCustomerConversations, type CustomerConversation } from './useCustomerConversations';

type CustomerDestinationsProps = {
  query: string;
  onPick: (conversationId: number) => void;
};

export const CustomerDestinations = ({ query, onPick }: CustomerDestinationsProps) => {
  const tailwind = useTailwind();
  const inboxes = useAppSelector(selectAllInboxes);
  const { conversations, status, retry } = useCustomerConversations(query);

  const renderItem = ({ item }: { item: CustomerConversation }) => {
    const contact = item.meta?.sender;
    const name = contact?.name || `#${item.id}`;
    const inboxName = item.inbox?.name || inboxes.find(inbox => inbox.id === item.inboxId)?.name;
    return (
      <Pressable
        testID={`customer-${item.id}`}
        accessibilityRole="button"
        accessibilityLabel={name}
        onPress={() => onPick(item.id)}
        style={({ pressed }) =>
          tailwind.style('flex-row items-center px-4 py-3 gap-3', pressed && 'bg-gray-50')
        }>
        <Avatar
          size="lg"
          name={name}
          src={contact?.thumbnail ? { uri: contact.thumbnail } : undefined}
        />
        <View style={tailwind.style('flex-1')}>
          <Text
            numberOfLines={1}
            style={tailwind.style('text-base font-inter-medium-24 text-gray-950')}>
            {name}
          </Text>
          <Text numberOfLines={1} style={tailwind.style('text-xs font-inter-420-20 text-gray-700')}>
            {[`#${item.id}`, inboxName].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Pressable>
    );
  };

  if (status === 'loading') {
    return (
      <View style={tailwind.style('flex-1 items-center justify-center')}>
        <ActivityIndicator />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={tailwind.style('flex-1 items-center pt-16 px-8 gap-3')}>
        <Text style={tailwind.style('text-center text-base font-inter-420-20 text-gray-700')}>
          {i18n.t('SHARE_TARGET.CUSTOMERS_FAILED')}
        </Text>
        <PillButton testID="customers-retry" label={i18n.t('SHARE_TARGET.RETRY')} onPress={retry} />
      </View>
    );
  }

  return (
    <FlatList
      data={conversations}
      keyExtractor={item => String(item.id)}
      keyboardShouldPersistTaps="handled"
      renderItem={renderItem}
      ListEmptyComponent={
        <Text
          testID="no-customer-destinations"
          style={tailwind.style(
            'text-center px-8 pt-16 text-base font-inter-420-20 text-gray-700',
          )}>
          {i18n.t('SHARE_TARGET.NOTHING_FOUND')}
        </Text>
      }
    />
  );
};
