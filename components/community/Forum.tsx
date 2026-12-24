// The Forum half of the Community tab (web only): topics, one topic with its replies, and a new topic. Anyone reads;
// writing takes a signed-in account and a nickname. Requests go out only while this half is in front of the reader.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Button, Composer, ConfirmBox, LinkButton, NickForm, Note, SignInBox, errorText } from '@/components/community/forumParts';
import { Card } from '@/components/grammar/Brutal';
import { Text } from '@/components/KText';
import { SkinBackdrop } from '@/components/skins/Slots';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing } from '@/constants/Theme';
import {
  deleteItem, fetchMe, fetchTopic, fetchTopics, postReply, postTopic, reportItem,
  type ForumFailure, type ForumKind, type ForumMe, type ForumMessage, type ForumPost, type ForumTopic, type ForumTopicRow,
} from '@/lib/cloud/forum';
import { loadSession } from '@/lib/cloud/session';
import { useHasSession } from '@/lib/cloud/useHasSession';
import { currentLanguage, t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

type TopicList = { topics: ForumTopicRow[]; more: boolean; loaded: boolean; failure: ForumFailure | null };
type TopicPage = { id: number; topic: ForumTopic | null; posts: ForumPost[]; more: boolean; failure: ForumFailure | null };
type Me = { data: ForumMe | null; failure: ForumFailure | null };
type Asking = { action: 'delete' | 'report'; kind: ForumKind; id: number };

const unique = <T extends { id: number }>(items: T[]): T[] => [...new Map(items.map((i) => [i.id, i])).values()];
const token = () => loadSession()?.token ?? null;
// a reply as the server took it, for when the list cannot be read back
const ownReply = (id: number, body: string, nick: string): ForumPost => ({ id, body, nick, official: false, createdAt: Date.now(), mine: true });

function LoadError({ failure, onRetry }: { failure: ForumFailure; onRetry: () => void }) {
  const s = t().community;
  return (
    <View testID="forum-load-error" style={styles.gap}>
      {failure.error === 'not_found' ? <Note text={errorText(failure)} /> : <TroubleCat testID="forum-trouble" detail={s.forumError} />}
      <Button testID="forum-retry" label={s.retry} onPress={onRetry} />
    </View>
  );
}

export default function Forum({ hidden }: { hidden: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().community;
  const lang = currentLanguage();
  const hasSession = useHasSession();

  const [open, setOpen] = useState<number | null>(null); // the topic in front
  const [composing, setComposing] = useState(false);
  const [list, setList] = useState<TopicList>({ topics: [], more: false, loaded: false, failure: null });
  const [page, setPage] = useState<TopicPage | null>(null);
  const [me, setMe] = useState<Me>({ data: null, failure: null });
  const [asking, setAsking] = useState<Asking | null>(null);
  const [reported, setReported] = useState<string[]>([]);

  // how many pages are on the screen, so that a reload keeps them
  const listPages = useRef(1);
  const topicPages = useRef(1);
  // only the newest request of a kind may write its answer
  const listSeq = useRef(0);
  const topicSeq = useRef(0);
  const scroll = useRef<ScrollView>(null);
  const toBottom = useRef(false);
  // what is in front now: an answer may come after the learner has moved on
  const view = useRef({ open, composing, hidden });
  useEffect(() => {
    view.current = { open, composing, hidden };
  }, [open, composing, hidden]);

  const loadMe = useCallback(async () => {
    const own = token();
    if (!own) return;
    const res = await fetchMe(own);
    setMe(res.ok ? { data: res.data, failure: null } : (cur) => ({ data: res.error === 'bad_token' ? null : cur.data, failure: res }));
  }, []);

  const loadList = useCallback(async (pages: number) => {
    const seq = ++listSeq.current;
    setList((cur) => ({ ...cur, failure: null }));
    let topics: ForumTopicRow[] = [];
    let more = false;
    let got = 0;
    do {
      const res = await fetchTopics(token(), got);
      if (seq !== listSeq.current) return;
      if (!res.ok) {
        setList((cur) => ({ ...cur, failure: res }));
        return;
      }
      topics = topics.concat(res.data.topics);
      more = res.data.more;
      got += 1;
    } while (more && got < pages);
    listPages.current = got;
    setList({ topics: unique(topics), more, loaded: true, failure: null });
  }, []);

  // `toEnd`: every page to the last one (a reply just sent is at its end).
  const loadTopic = useCallback(async (id: number, pages: number, toEnd = false): Promise<boolean> => {
    const seq = ++topicSeq.current;
    setPage((cur) => (cur?.id === id ? { ...cur, failure: null } : { id, topic: null, posts: [], more: false, failure: null }));
    let topic: ForumTopic | null = null;
    let posts: ForumPost[] = [];
    let more = false;
    let got = 0;
    do {
      const res = await fetchTopic(token(), id, got);
      if (seq !== topicSeq.current) return true;
      if (!res.ok) {
        // a deleted topic does not keep its old text on the screen
        setPage((cur) => (cur && res.error !== 'not_found' ? { ...cur, failure: res } : { id, topic: null, posts: [], more: false, failure: res }));
        return false;
      }
      topic = res.data.topic;
      posts = posts.concat(res.data.posts);
      more = res.data.more;
      got += 1;
    } while (more && (toEnd || got < pages));
    topicPages.current = got;
    setPage({ id, topic, posts: unique(posts), more, failure: null });
    return true;
  }, []);

  const reload = useCallback(() => {
    if (open === null) void loadList(listPages.current);
    else void loadTopic(open, topicPages.current);
  }, [open, loadList, loadTopic]);

  useFocusEffect(
    useCallback(() => {
      if (hidden) return;
      if (hasSession) void loadMe();
      reload();
    }, [hidden, hasSession, loadMe, reload]),
  );

  const show = (id: number | null) => {
    toBottom.current = false;
    topicPages.current = 1;
    setComposing(false);
    setOpen(id);
  };

  const topicSent = (id: number) => {
    if (view.current.composing) show(id);
    // left "New topic" meanwhile: stay, and read the list again (hidden or in a topic, the next open does it)
    else if (view.current.open === null && !view.current.hidden) void loadList(listPages.current);
  };

  const sent = async (topicId: number, replyId: number, body: string) => {
    if (view.current.open !== topicId) return;
    toBottom.current = true;
    const loaded = await loadTopic(topicId, topicPages.current, true);
    // the reload failed: the reply is on the server, so it is shown from what was sent
    if (!loaded) {
      const reply = ownReply(replyId, body, me.data?.nick ?? '');
      setPage((cur) => (cur?.id === topicId ? { ...cur, posts: unique(cur.posts.concat(reply)) } : cur));
    }
  };

  const writeFailed = (f: ForumFailure) => {
    // the server says there is no nickname yet: ask for it, the drafts stay
    if (f.error === 'no_nick') setMe({ data: { nick: null, banned: false }, failure: null });
  };

  // What stands where a message is written instead of the form: the sign-in or the nickname. null: the account may write.
  const own = token();
  const gate = (): ReactNode => {
    if (!hasSession || !own) return <SignInBox />;
    if (!me.data) {
      if (me.failure?.error === 'bad_token') return <SignInBox expired />;
      if (me.failure) return <LoadError failure={me.failure} onRetry={() => void loadMe()} />;
      return <Note text={s.loading} />;
    }
    if (me.data.banned) return <Note testID="forum-banned" text={s.banned} />;
    if (me.data.nick === null) {
      return <NickForm token={own} onSaved={(nick) => setMe({ data: { nick, banned: false }, failure: null })} onHasNick={() => void loadMe()} />;
    }
    return null;
  };

  const when = (ms: number) => new Date(ms).toLocaleString(lang, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const author = (m: ForumMessage, time: number) => (
    <View style={styles.meta}>
      {m.official ? (
        <Text testID="forum-official" style={[styles.badge, { color: colors.onTint, backgroundColor: colors.tint }]}>{m.nick}</Text>
      ) : (
        <Text style={[styles.nick, { color: colors.text }]}>{m.nick}</Text>
      )}
      <Text style={[styles.small, { color: colors.textMuted }]}>{when(time)}</Text>
    </View>
  );

  const actions = (kind: ForumKind, m: ForumMessage) => {
    if (m.mine) return <LinkButton testID={`forum-delete-${kind}-${m.id}`} label={s.remove} onPress={() => setAsking({ action: 'delete', kind, id: m.id })} danger />;
    if (m.official || !hasSession) return null;
    if (reported.includes(`${kind}:${m.id}`)) return <Note testID={`forum-reported-${kind}-${m.id}`} text={s.reported} />;
    return <LinkButton testID={`forum-report-${kind}-${m.id}`} label={s.report} onPress={() => setAsking({ action: 'report', kind, id: m.id })} />;
  };

  const message = (kind: ForumKind, m: ForumPost, title?: string) => (
    <Card key={`${kind}-${m.id}`} classicStyle={styles.card} boxStyle={styles.cardBox}>
      <View testID={`forum-${kind}-item-${m.id}`} style={styles.gapSmall}>
        {author(m, m.createdAt)}
        {title !== undefined ? <Text selectable style={[styles.title, { color: colors.text }]}>{title}</Text> : null}
        <Text selectable style={[styles.text, { color: colors.text }]}>{m.body}</Text>
        {actions(kind, m)}
      </View>
    </Card>
  );

  const current = page?.id === open ? page : null;
  const refused = composing || open !== null ? gate() : null;
  const removing = asking?.action === 'delete';

  return (
    <View testID="forum" style={[styles.screen, { backgroundColor: colors.background }, hidden && styles.hidden]}>
      <SkinBackdrop />
      <ScrollView
        key={composing ? 'new' : (open ?? 'list')}
        ref={scroll}
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (!toBottom.current) return;
          toBottom.current = false;
          scroll.current?.scrollToEnd({ animated: false });
        }}
      >
        {composing ? (
          <>
            <Button testID="forum-back" label={s.back} onPress={() => setComposing(false)} quiet />
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{s.newTopic}</Text>
            {refused ?? (
              <Composer titleKey="topic-title" bodyKey="topic-body" onSend={(title, body) => postTopic(own!, title, body)} onSent={topicSent} onFailure={writeFailed} />
            )}
          </>
        ) : open === null ? (
          <>
            {!hasSession ? (
              <SignInBox />
            ) : me.data?.banned ? (
              <Note testID="forum-banned" text={s.banned} />
            ) : (
              <Button testID="forum-new-topic" label={s.newTopic} onPress={() => setComposing(true)} />
            )}
            {list.failure ? <LoadError failure={list.failure} onRetry={reload} /> : null}
            {!list.loaded && !list.failure ? <Note text={s.loading} /> : null}
            {list.loaded && list.topics.length === 0 ? <Note testID="forum-empty" text={s.forumEmpty} /> : null}
            {list.topics.map((topic) => (
              <Pressable key={topic.id} testID={`forum-topic-${topic.id}`} accessibilityRole="button" onPress={() => show(topic.id)}>
                <Card classicStyle={styles.card} boxStyle={styles.cardBox}>
                  <Text style={[styles.title, { color: colors.text }]}>{topic.title}</Text>
                  {author(topic, topic.lastAt)}
                  <Text style={[styles.small, { color: colors.textMuted }]}>{s.replies(topic.replies)}</Text>
                </Card>
              </Pressable>
            ))}
            {list.more ? <Button testID="forum-more" label={s.more} onPress={() => void loadList(listPages.current + 1)} quiet /> : null}
          </>
        ) : (
          <>
            <Button testID="forum-back" label={s.back} onPress={() => show(null)} quiet />
            {current?.failure ? <LoadError failure={current.failure} onRetry={reload} /> : null}
            {!current?.topic ? (
              current?.failure ? null : <Note text={s.loading} />
            ) : (
              <>
                {message('topic', current.topic, current.topic.title)}
                {current.posts.map((post) => message('post', post))}
                {current.more ? <Button testID="forum-more" label={s.more} onPress={() => void loadTopic(open, topicPages.current + 1)} quiet /> : null}
                {refused ?? (
                  <Composer
                    key={open}
                    bodyKey={`reply:${open}`}
                    onSend={(_, body) => postReply(own!, open, body)}
                    onSent={(replyId, body) => void sent(open, replyId, body)}
                    onFailure={writeFailed}
                  />
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      {asking && !hidden ? (
        <ConfirmBox
          id={`confirm:${asking.kind}:${asking.id}`}
          question={removing ? s.removeAsk : s.reportAsk}
          yes={removing ? s.remove : s.report}
          onClose={() => setAsking(null)}
          request={() => (removing ? deleteItem : reportItem)(token() ?? '', asking.kind, asking.id)}
          onDone={() => {
            setAsking(null);
            if (!removing) setReported((cur) => [...cur, `${asking.kind}:${asking.id}`]);
            else if (asking.kind === 'topic') show(null);
            else reload();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  content: { padding: spacing.xl, gap: spacing.md },
  gap: { gap: spacing.md },
  gapSmall: { gap: spacing.sm },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  cardBox: { padding: spacing.lg, gap: spacing.sm },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
  nick: { flexShrink: 1, fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: fontWeight.bold },
  badge: { fontSize: fontSize.xs, lineHeight: lineHeight.xs, fontWeight: fontWeight.bold, paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  small: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold },
  text: { fontSize: fontSize.md, lineHeight: lineHeight.md },
});
