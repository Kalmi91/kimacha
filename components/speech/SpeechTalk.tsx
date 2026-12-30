import { useCallback, useState } from 'react';
import SpeechTalkChat from '@/components/speech/SpeechTalkChat';
import SpeechTalkConsent from '@/components/speech/SpeechTalkConsent';
import SpeechTalkEnd from '@/components/speech/SpeechTalkEnd';
import SpeechTalkLogs from '@/components/speech/SpeechTalkLogs';
import SpeechTalkSettings from '@/components/speech/SpeechTalkSettings';
import SpeechTalkStart from '@/components/speech/SpeechTalkStart';
import type { PcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { pairOf, type Lang } from '@/lib/languagePair';
import { useNoRestart } from '@/lib/noRestart';
import type { TalkLog, TalkPrefs } from '@/lib/speech/talk/session';
import { loadConsent, loadTalkLogs, loadTalkPrefs, loadTalkState, saveConsent, saveTalkPrefs } from '@/lib/speech/talk/store';
import type { TalkFocus } from '@/lib/speech/talk/types';
import { useTalk } from '@/lib/speech/talk/useTalk';
import ScreenFeedback from '@/lib/screenFeedback';
import { useLoadOnMount } from '@/lib/useLoadOnMount';

// The AI conversation of the Speak tab: the one-time notice (S2), the start (S3), its settings (S3b), the conversation (S4), the end (S5) and the past mistake lists (S6). A saved
// conversation younger than 12 hours opens straight on S4. The logic is lib/speech/talk (engine, call, store), the hook useTalk
// orders its side effects; nothing here touches the learning data.

type Screen = 'loading' | 'consent' | 'start' | 'settings' | 'logs' | 'chat';

interface Props {
  target: PcicTarget;
  source: Lang;
  onBack: () => void;
}

export default function SpeechTalk({ target, source, onBack }: Props) {
  useNoRestart();
  const sx = t().speechTalk;
  const talk = useTalk({ target, source });
  const { resume } = talk;
  const [screen, setScreen] = useState<Screen>('loading');
  const [focus, setFocus] = useState<TalkFocus>('mixed');
  const [prefs, setPrefs] = useState<TalkPrefs | null>(null);
  const [logs, setLogs] = useState<TalkLog[]>([]);

  const load = useCallback(async () => {
    const db = getDb();
    const loaded = await loadTalkPrefs(db);
    setPrefs(loaded);
    const saved = await loadTalkState(db, Date.now());
    if (saved) {
      setFocus(saved.focus);
      setScreen('chat');
      await resume(saved);
      return;
    }
    setFocus(loaded.focus);
    setScreen((await loadConsent(db)) ? 'start' : 'consent');
  }, [resume]);
  useLoadOnMount(load);

  if (talk.result) return <SpeechTalkEnd target={target} log={talk.result.log} onBack={onBack} />;
  if (screen === 'loading') return <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard="speech-talk-start" />;

  if (screen === 'consent') {
    return (
      <SpeechTalkConsent
        target={target}
        text={sx.consent}
        onAccept={() => {
          void saveConsent(getDb());
          setScreen('start');
        }}
      />
    );
  }

  // every change on the settings sheet is saved at once and holds for the next conversation too
  const change = (next: TalkPrefs) => {
    setPrefs(next);
    void saveTalkPrefs(getDb(), { ...next, focus });
  };

  if (screen === 'settings' && prefs) {
    return (
      <SpeechTalkSettings
        target={target}
        prefs={prefs}
        onChange={change}
        onLogs={() => {
          void loadTalkLogs(getDb()).then((all) => {
            setLogs(all);
            setScreen('logs');
          });
        }}
        onClose={() => setScreen('start')}
      />
    );
  }

  if (screen === 'logs') return <SpeechTalkLogs target={target} logs={logs} onBack={() => setScreen('start')} />;

  if (screen === 'start') {
    return (
      <SpeechTalkStart
        target={target}
        focus={focus}
        onFocus={setFocus}
        onStart={() => {
          setScreen('chat');
          void talk.begin(focus);
        }}
        onSettings={() => setScreen('settings')}
        onBack={onBack}
      />
    );
  }

  return <SpeechTalkChat target={target} focus={talk.state?.focus ?? focus} talk={talk} blind={prefs?.blind ?? false} onBlind={(blind) => prefs && change({ ...prefs, blind })} onBack={onBack} />;
}
