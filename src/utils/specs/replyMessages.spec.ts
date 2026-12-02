import { INBOX_TYPES } from '@/constants';
import type { SendMessagePayload } from '@/store/conversation/conversationTypes';
import type { Inbox } from '@/types/Inbox';
import { buildCreatePayload, createPendingMessage } from '@/utils/messageUtils';
import { buildReplyMessages } from '@/utils/replyMessages';

const payload: SendMessagePayload = {
  conversationId: 1,
  message: 'segue',
  private: false,
  sender: { id: 7, thumbnail: '' },
};
const file = (fileName: string) => ({ uri: `file:///${fileName}`, fileName, type: 'image/jpeg' });
const files = [file('a.jpg'), file('b.jpg')];
const inbox = (channelType: string) => ({ channelType }) as unknown as Inbox;

const summary = (messages: SendMessagePayload[]) =>
  messages.map(message => [message.message, message.file?.fileName ?? null]);

describe('buildReplyMessages', () => {
  it('keeps a reply without files as it is', () => {
    expect(buildReplyMessages(payload, [], inbox(INBOX_TYPES.WHATSAPP))).toEqual([payload]);
  });

  it('sends all files in a single message where the channel takes them', () => {
    expect(buildReplyMessages(payload, files, inbox(INBOX_TYPES.WEB))).toEqual([
      { ...payload, files },
    ]);
    expect(buildReplyMessages(payload, [files[0]], inbox(INBOX_TYPES.WEB))).toEqual([
      { ...payload, file: files[0] },
    ]);
  });

  it('sends one message per file on WhatsApp, with the text on the first one', () => {
    expect(summary(buildReplyMessages(payload, files, inbox(INBOX_TYPES.WHATSAPP)))).toEqual([
      ['segue', 'a.jpg'],
      ['', 'b.jpg'],
    ]);
  });

  it('sends the text after the files on Instagram and TikTok, which have no captions', () => {
    for (const type of [INBOX_TYPES.INSTAGRAM, INBOX_TYPES.TIKTOK]) {
      expect(summary(buildReplyMessages(payload, files, inbox(type)))).toEqual([
        ['', 'a.jpg'],
        ['', 'b.jpg'],
        ['segue', null],
      ]);
    }
  });

  it('does not split a private note', () => {
    const note = { ...payload, private: true };
    expect(buildReplyMessages(note, files, inbox(INBOX_TYPES.WHATSAPP))).toHaveLength(1);
  });
});

describe('a message with several files', () => {
  it('uploads every one of them', () => {
    const append = jest.spyOn(FormData.prototype, 'append');
    const pending = createPendingMessage({ ...payload, files });
    buildCreatePayload(pending);
    const sent = append.mock.calls.filter(([name]) => name === 'attachments[]');
    expect(sent.map(([, value]) => (value as unknown as { name: string }).name)).toEqual([
      'a.jpg',
      'b.jpg',
    ]);
    expect(pending.attachments).toHaveLength(2);
    expect(new Set(pending.attachments?.map(attachment => attachment.id)).size).toBe(2);
    append.mockRestore();
  });
});
