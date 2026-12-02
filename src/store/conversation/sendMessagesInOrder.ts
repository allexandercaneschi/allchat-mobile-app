import type { AppDispatch } from '@/store';
import { conversationActions } from './conversationActions';
import type { SendMessagePayload } from './conversationTypes';

// One at a time, so the customer receives them in the order they were attached. A message that
// fails stays in the conversation to be retried and does not hold back the next ones.
export const sendMessagesInOrder =
  (payloads: SendMessagePayload[]) => async (dispatch: AppDispatch) => {
    for (const payload of payloads) {
      await dispatch(conversationActions.sendMessage(payload));
    }
  };
