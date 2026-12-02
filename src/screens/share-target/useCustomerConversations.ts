import { useCallback, useEffect, useState } from 'react';
import { transformSearchConversation } from '@/screens/search/utils/transformers';
import { ConversationService } from '@/store/conversation/conversationService';
import { SearchService } from '@/store/search/searchService';
import type { Conversation } from '@/types/Conversation';

const SEARCH_DELAY_MS = 400;

// Search results carry the inbox with them; the list carries only its id.
export type CustomerConversation = Conversation & { inbox?: { name?: string } };

const fetchRecent = async () => {
  const { conversations } = await ConversationService.getConversations({
    status: 'open',
    assigneeType: 'all',
    sortBy: 'latest',
    page: 1,
  });
  return conversations as CustomerConversation[];
};

const search = async (q: string, signal: AbortSignal) => {
  const { items } = await SearchService.searchSection(
    'search/conversations',
    data =>
      ((data as { payload?: { conversations?: unknown[] } }).payload?.conversations ?? []).map(
        transformSearchConversation,
      ),
    { q },
    signal,
  );
  return items as CustomerConversation[];
};

// Latest open conversations with customers, or the ones matching what is being searched.
export const useCustomerConversations = (query: string) => {
  const [conversations, setConversations] = useState<CustomerConversation[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(
      () => {
        (term ? search(term, controller.signal) : fetchRecent())
          .then(result => {
            if (controller.signal.aborted) return;
            setConversations(result);
            setStatus('ready');
          })
          .catch(() => {
            if (!controller.signal.aborted) setStatus('error');
          });
      },
      term ? SEARCH_DELAY_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, attempt]);

  const retry = useCallback(() => setAttempt(current => current + 1), []);

  return { conversations, status, retry };
};
