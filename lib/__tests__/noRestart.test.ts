// Every screen of the Speak and Listening tabs whose state a restart would lose has to hold the app's own restart back.
import { readFileSync } from 'fs';
import { join } from 'path';

it.each(['SpeechListen', 'SpeechDrill', 'SpeechIntro', 'SpeechPrep', 'SpeechPlay', 'SpeechReview', 'SpeechDone', 'SpeechTalk', 'MariaChat'])('%s holds the restart back', (name) => {
  expect(readFileSync(join(__dirname, `../../components/speech/${name}.tsx`), 'utf8')).toContain('  useNoRestart();\n');
});
