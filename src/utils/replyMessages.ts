import { INBOX_TYPES } from '@/constants';
import type { AttachmentFile, SendMessagePayload } from '@/store/conversation/conversationTypes';
import type { Inbox } from '@/types/Inbox';
import { isAnInstagramChannel, isAWhatsAppChannel } from '@/utils/inboxUtils';

/**
 * Turns a reply and its files into the messages to send, following the rule of the web dashboard:
 * WhatsApp, Instagram and TikTok take one file per message; elsewhere a single message takes them
 * all. On WhatsApp the text is the caption of the first file; Instagram and TikTok have no
 * captions, so the text follows as a message of its own. Private notes never leave ALLChat and are
 * not split.
 */
export const buildReplyMessages = (
  payload: SendMessagePayload,
  files: AttachmentFile[],
  inbox: Inbox | undefined,
): SendMessagePayload[] => {
  if (!files.length) return [payload];

  const hasNoCaptions = isAnInstagramChannel(inbox) || inbox?.channelType === INBOX_TYPES.TIKTOK;
  const isOneFilePerMessage = !payload.private && (hasNoCaptions || !!isAWhatsAppChannel(inbox));

  if (!isOneFilePerMessage) {
    return [files.length === 1 ? { ...payload, file: files[0] } : { ...payload, files }];
  }

  const messages: SendMessagePayload[] = files.map((file, index) => ({
    ...payload,
    file,
    message: index === 0 && !hasNoCaptions ? payload.message : '',
  }));
  if (hasNoCaptions && payload.message) messages.push({ ...payload });
  return messages;
};
