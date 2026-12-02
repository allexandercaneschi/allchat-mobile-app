import { useEffect } from 'react';
import { AppState, Linking } from 'react-native';
import * as Sentry from '@sentry/react-native';
import { hasPendingShare } from '@/services/share/incomingShare';
import { navigate, navigationRef } from '@/utils/navigationUtils';
import { isShareLink } from './shareLink';

const RETRY_MS = 200;

// Opens the "Share" screen when something arrives from another app. Mounted only while logged in:
// what is shared before that waits and shows up after the login.
export const ShareReceiver = () => {
  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;

    const open = () => {
      clearTimeout(retry);
      try {
        if (!hasPendingShare()) return;
      } catch (error) {
        Sentry.captureException(error);
        return;
      }
      if (!navigationRef.current?.isReady()) {
        retry = setTimeout(open, RETRY_MS);
        return;
      }
      navigate('ShareTarget', { receivedAt: Date.now() });
    };

    // The app was opened by the share, was already open or is coming back to the front.
    open();
    const link = Linking.addEventListener('url', ({ url }) => {
      if (isShareLink(url)) open();
    });
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') open();
    });
    return () => {
      clearTimeout(retry);
      link.remove();
      appState.remove();
    };
  }, []);

  return null;
};
