/**
 * Where the audiobook catalogue is (https; scripts/audiobook-parts.mjs writes the file). Empty = there are no audiobooks and the
 * Listening screen does not show the section. A test build may name another one, also on localhost.
 */
export const AUDIOBOOK_CATALOGUE_URL: string = process.env.EXPO_PUBLIC_AUDIOBOOK_CATALOGUE ?? '';
