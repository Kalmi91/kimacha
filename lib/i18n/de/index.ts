import type en from '../en';
import common from './common';
import learn from './learn';
import sentenceModes from './sentenceModes';
import listening from './listening';
import speechReview from './speechReview';
import arnoldChat from './arnoldChat';
import grammar from './grammar';
import exam from './exam';
import stats from './stats';
import settings from './settings';
import cloud from './cloud';

// complete interface translation, with every key of en/ (the English namespace files)
// (the `Strings` type enforces this: if a key is missing or its type differs, the file does not
// compile). Interface language of the de→es, de→en and de→hu pairs, informal "du", Germany
// standard German. The `usage` block (target-language toasts) is shown to people LEARNING German,
// so it is simple A1-level German; `stringsFor('de')` reads it.
type Strings = typeof en;

// The namespace files mirror lib/i18n/en/ one to one; each is typed against its English twin,
// and this assembly against the whole of en, so a missing or extra key fails the compile.
const de: Strings = {
  ...common,
  ...learn,
  ...sentenceModes,
  ...listening,
  ...speechReview,
  ...arnoldChat,
  ...grammar,
  ...exam,
  ...stats,
  ...settings,
  ...cloud,
};

export default de;
