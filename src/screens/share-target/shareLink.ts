// Address expo-sharing opens the app with when something is shared to it (`allchat://expo-sharing`).
// It is not a screen: ShareReceiver takes care of it.
export const isShareLink = (url: string) => /^[a-z][a-z0-9+.-]*:\/\/expo-sharing\b/i.test(url);
