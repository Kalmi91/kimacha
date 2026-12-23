// The vote page about the looks. Nothing about the user goes into the address, only the interface language.
import { Linking } from 'react-native';

import { currentLanguage } from '@/lib/i18n';

export const VOTE_URL = 'https://kimacha-looks.kichata.workers.dev/';

export function openVotePage(): void {
  const lang = currentLanguage();
  const url = ['en', 'es', 'hu'].includes(lang) ? `${VOTE_URL}?lang=${lang}` : VOTE_URL;
  Linking.openURL(url).catch(() => {});
}
