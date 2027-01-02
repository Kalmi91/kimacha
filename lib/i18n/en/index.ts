// The English interface strings, assembled from the namespace files next to this one.
// The key names are the ones t() has always served (t().tabs.home, t().pcic.…): a namespace file
// only decides WHERE a top-level block lives, not what it is called.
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

export default {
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
