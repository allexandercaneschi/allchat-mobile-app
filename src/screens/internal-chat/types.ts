import type { LocalFile } from '@/utils/localFiles';

// Content put in the message field from outside of it. A new `id` is a new delivery.
export type ComposerIncoming = {
  id: number;
  text: string;
  files: LocalFile[];
};

// Routes of the internal chat. The list lives in a tab ("InternalChat"); the other screens are on
// the root stack (like ChatScreen), so the tab bar does not cover the message field.
export type InternalChatRootParamList = {
  // `shared` is what came from another app, to be put in the message field.
  InternalChatConversation: { channelId: number; shared?: ComposerIncoming };
  InternalChatNewChat: undefined;
  // Prefilled when the help request is started from a conversation.
  InternalChatHelpRequest: { recipientId?: number; teamId?: number } | undefined;
};
