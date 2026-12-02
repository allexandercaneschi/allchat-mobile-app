import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useTailwind } from '@/theme/useTailwind';
import i18n from '@/i18n';
import { CloseIcon } from '@/svg-icons';
import { formatFileSize, isImageType, isVideoType, type LocalFile } from '@/utils/localFiles';

type PendingFilesProps = {
  files: LocalFile[];
  disabled?: boolean;
  onRemove: (index: number) => void;
};

// Strip with what is about to be sent, so the user can check it and take files out.
export const PendingFiles = ({ files, disabled, onRemove }: PendingFilesProps) => {
  const tailwind = useTailwind();
  return (
    <View style={tailwind.style('gap-1')}>
      <Text
        testID="pending-files-count"
        style={tailwind.style('text-xs font-inter-medium-24 text-gray-700')}>
        {i18n.t('INTERNAL_CHAT.ATTACHMENTS.SELECTED', { total: files.length })}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={tailwind.style('gap-2 pt-1.5 pr-2')}>
        {files.map((file, index) => (
          <View key={`${file.uri}-${index}`} testID={`pending-file-${index}`}>
            {isImageType(file.type) ? (
              <Image
                source={{ uri: file.uri }}
                contentFit="cover"
                accessibilityLabel={file.name}
                style={tailwind.style('h-[72px] w-[72px] rounded-xl bg-gray-100')}
              />
            ) : (
              <View
                style={tailwind.style('h-[72px] w-[128px] rounded-xl bg-gray-100 p-2 justify-end')}>
                <Text
                  numberOfLines={2}
                  ellipsizeMode="middle"
                  style={tailwind.style('text-xs font-inter-medium-24 text-gray-950')}>
                  {file.name}
                </Text>
                <Text style={tailwind.style('text-xs font-inter-420-20 text-gray-700')}>
                  {isVideoType(file.type)
                    ? i18n.t('INTERNAL_CHAT.ATTACHMENTS.VIDEO')
                    : file.size
                      ? formatFileSize(file.size)
                      : ''}
                </Text>
              </View>
            )}
            {!disabled && (
              <Pressable
                testID={`pending-remove-${index}`}
                accessibilityRole="button"
                accessibilityLabel={i18n.t('INTERNAL_CHAT.ATTACHMENTS.REMOVE', { name: file.name })}
                hitSlop={8}
                onPress={() => onRemove(index)}
                style={tailwind.style(
                  'absolute -top-1.5 -right-1.5 h-[22px] w-[22px] rounded-full bg-gray-950 p-1',
                )}>
                <CloseIcon stroke={tailwind.color('text-white')} strokeWidth={3} />
              </Pressable>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
};
