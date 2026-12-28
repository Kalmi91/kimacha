import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, Pressable, TextInput, Modal, Share, Platform, Keyboard, Image, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';
import { TitleText, themedInputStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import SlantFill from '@/components/SlantFill';
import { lookArtFor } from '@/constants/lookArt';
import { dismissKeyboardOnTap } from '@/lib/keyboardTap';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, BrutalButton, textOnFill } from '@/components/grammar/Brutal';
import TroubleCat from '@/components/TroubleCat';
import CheckMark from '@/components/CheckMark';
import { LineIcon } from '@/components/SpeakButton';
import { useSkin } from '@/lib/useSkin';
import { t } from '@/lib/i18n';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import { feedbackBuildTag } from '@/lib/appBuild';
import { IS_PLAY_BUILD, FEEDBACK_URL } from '@/lib/buildFlavor';
import { FeedbackHeaderContext } from '@/lib/feedbackHeader';
import { HEADER_CHIP } from '@/components/learn/pcicStyles';
import { loadSession } from '@/lib/cloud/session';
import { useButtonNote } from '@/lib/usageNote';
import { useWideDialog, useWideLayout } from '@/lib/useWideLayout';

// Maintainer: "if feedback comes from the web, show the account it was sent from".
// Web only: the APK has no cloud account, its rows stay as they were. A web visitor
// who has not signed in is "guest", so a web row is never mistaken for an APK row.
function feedbackUser(): string | null {
  if (Platform.OS !== 'web') return null;
  return loadSession()?.name ?? 'guest';
}

interface Props {
  level: string;
  languagePair: string;
  currentCard: string;
  // 'corner' (default, the standard): the Learn card's 💬 (the level chip's size) in the screen's top right corner, inside
  //   the screen's top edge (the root StatusBarStrip already keeps the status bar clear); a screen with its own top row keeps that row clear of it.
  // 'header': in the right end of the tab navigator's header (headerRight); with no navigator around (a test) it sits
  //   in the corner instead. 'inline': the same button in the normal layout flow, at the right end of the screen's own
  //   top row (the Learn tab, the neo-brutalist Course tab).
  placement?: 'corner' | 'header' | 'inline';
}

// `corner`: the standard top right placement, also the 'header' button of a screen without a navigator header around it.
type Slot = 'inline' | 'corner';

// The modal's box is a BrutalBox on the brutalist palette, today's card on the classic palette.
function ModalBox({ children }: { children: ReactNode }) {
  const g = useGrammarColors();
  const dialog = useWideDialog();
  if (g.brutal) {
    return (
      <BrutalBox testID="feedback-modal" style={dialog.frame} boxStyle={styles.brutalModal}>
        {children}
      </BrutalBox>
    );
  }
  return <View testID="feedback-box" style={[styles.modal, { backgroundColor: g.paper }, dialog.box]}>{children}</View>;
}

// The thanks after sending: the look's own picture across the top (an old look has none: the drawn checkmark on its main
// color), the words under it. The same two kinds of box as the form; a screen reader reads it out.
function ThanksCard() {
  const g = useGrammarColors();
  const { skin: { look }, mode } = useSkin();
  const s = t().feedback;
  const art = look && lookArtFor(look, mode);
  const content = (
    <>
      {art ? (
        <View style={[styles.thanksTop, { backgroundColor: g.bg }]}>
          {/* the night scene fills the top edge to edge, the others are cut-out figures and get air around them */}
          <Image testID="feedback-thanks-art" source={art.source} resizeMode={look === 'night' ? 'cover' : 'contain'} style={look === 'night' ? styles.thanksScene : styles.thanksFigure} accessible={false} />
        </View>
      ) : (
        <View style={[styles.thanksTop, { backgroundColor: g.a }]}>
          <CheckMark size={72} color={g.onA} thickness={11} />
        </View>
      )}
      <View style={styles.thanksBody}>
        <View style={styles.thanksTitle}>
          {art ? <CheckMark size={26} color={g.a} thickness={4} /> : null}
          <TitleText variant="title" style={[styles.thanksText, { color: g.ink }]}>{s.thanks}</TitleText>
        </View>
        <Text style={[styles.thanksNote, { color: g.mu }]}>{s.thanksNote}</Text>
      </View>
    </>
  );
  return (
    <View accessibilityLiveRegion="polite" style={styles.thanksOuter}>
      {g.brutal ? (
        <BrutalBox testID="feedback-thanks" offset={5} boxStyle={styles.thanksBox}>{content}</BrutalBox>
      ) : (
        <View testID="feedback-thanks" style={[styles.modal, styles.thanksBox, styles.thanksPlain, { backgroundColor: g.paper }]}>{content}</View>
      )}
    </View>
  );
}

// "+1 minute" in the place of the button's icon, on two lines, or on one in the old looks' low button (`low`); the button keeps its size, so the text does not follow the phone's font size.
function MinuteNote({ color, low = false }: { color: string; low?: boolean }) {
  const [count, unit] = t().usage.plusOneMinute.split(' ');
  if (low) return <Text testID="minute-note" allowFontScaling={false} numberOfLines={1} style={[styles.minuteLow, { color }]}>{t().usage.plusOneMinute}</Text>;
  return (
    <View testID="minute-note" style={styles.minute}>
      <Text allowFontScaling={false} style={[styles.minuteCount, { color }]}>{count}</Text>
      <Text allowFontScaling={false} style={[styles.minuteUnit, { color }]}>{unit}</Text>
    </View>
  );
}

function FeedbackControl({ level, languagePair, currentCard, slot }: Omit<Props, 'placement'> & { slot: Slot }) {
  const { theme } = useTheme();
  const modalInsets = useModalInsets();
  const colors = Colors[theme];
  const g = useGrammarColors();
  // The three looks: the button in the look's own shape with a line icon, on every screen.
  const look = useSkin().skin.look;
  const s = t();
  // A wide window: the corner is the window's, beside the centered column, so the button never lies on the screen's content.
  const wide = useWideLayout();
  // The mouse is over the button (a browser on a PC; a touch screen never sets it).
  const [hovered, setHovered] = useState(false);

  // A full minute of learning, on a screen with no progress bar to say it over: the button lights up in its hover colours and says it.
  const minute = useButtonNote() !== null;
  const lit = hovered || minute;
  const lookColor = lit ? (look === 'line' ? g.b : g.onA) : look === 'night' || look === 'folk' ? g.b : look === 'race' ? g.onB : look === 'sweet' || look === 'radio' ? g.a : g.ink;
  const brutalFill = !lit ? 'a' : g.b === g.a ? 'ink' : 'b';

  const [visible, setVisible] = useState(false);
  // The modal is its own window on Android: its field asks for the keyboard only once that window is up (onShow),
  // a request before that was not served and the keyboard stayed up on a dead connection (11-25).
  const [shown, setShown] = useState(false);
  const hide = () => { setVisible(false); setShown(false); };
  const inputRef = useRef<TextInput>(null);
  useFocusOnNewCard(inputRef, visible && shown, 'feedback');

  // Phone, 11-25: with the card's keyboard up, the letters typed into the opened modal reached only Gboard's
  // suggestion bar, the field stayed empty and Send grey. So that keyboard is closed first, the modal opens once it is down.
  const open = () => {
    if (!Keyboard.isVisible()) { setVisible(true); return; }
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      sub.remove();
      clearTimeout(fallback);
      setVisible(true);
    };
    const sub = Keyboard.addListener('keyboardDidHide', go);
    const fallback = setTimeout(go, 600);
    Keyboard.dismiss();
  };
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showThanks, setShowThanks] = useState(false);
  useEffect(() => {
    if (!showThanks) return;
    const timer = setTimeout(() => setShowThanks(false), THANKS_MS);
    return () => clearTimeout(timer);
  }, [showThanks]);
  const [sendError, setSendError] = useState(false);

  const handleSend = async () => {
    if (!text.trim()) return;
    setSending(true);
    setSendError(false);

    // User feedback: "set it up so that when you get feedback you can see
    // which card and which version of Kimacha it comes from". The card was
    // already sent; the build is new. It goes out twice on purpose: `appVersion`
    // is its own field for when the Apps Script grows a column, and the tag is
    // prefixed to `currentCard` so it shows up in the CURRENT sheet, whose
    // script only writes the five existing columns.
    const build = feedbackBuildTag();

    if (IS_PLAY_BUILD) {
      // Play cut: no server call (lib/buildFlavor.ts); the learner's own
      // share sheet sends the text wherever they pick (most often e-mail).
      try {
        await Share.share({ message: `${build} · ${currentCard}\n\n${text.trim()}` });
      } catch {
        // a share-sheet error ends like a dismissed sheet: there is no server answer to wait for, the form closes as after a send
      }
    } else {
      // The account rides in Current Card next to the build, for the same reason
      // (the script writes five columns); `user` is its own field for later.
      const user = feedbackUser();
      const tag = user ? `${build} · user:${user}` : build;
      const payload = {
        timestamp: new Date().toISOString(),
        level,
        languagePair,
        currentCard: `${tag} · ${currentCard}`,
        feedbackText: text.trim(),
        appVersion: build,
        ...(user ? { user } : {}),
      };

      // Offline or a non-2xx answer: keep the typed text and show an error
      // instead of the thank-you toast (the text would be lost otherwise).
      // POST body, not the query string: the free text stays out of the URL
      // (length limit, server logs). `text/plain` JSON is the Apps Script
      // `doPost(e)` way: it is a CORS-safelisted type, so no preflight (the
      // web build) that the script could not answer.
      let failed = false;
      try {
        // FEEDBACK_URL is null only in the Play flavor, which never gets here.
        const res = await fetch(FEEDBACK_URL ?? '', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) failed = true;
      } catch {
        failed = true;
      }
      if (failed) {
        setSending(false);
        setSendError(true);
        return;
      }
    }

    setSending(false);
    setText('');
    hide();
    setShowThanks(true);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.feedback.button}
        hitSlop={4}
        style={[
          styles.slot,
          slot === 'corner' && styles.corner,
          slot === 'corner' && wide && WINDOW_CORNER,
          { backgroundColor: hovered ? colors.text : colors.tint },
          g.brutal && styles.brutalSlot,
          look && styles.lookSlot,
          HOVER_MOTION,
          hovered && styles.hovered,
        ]}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPress={open}
      >
        {look ? (
          // The three looks: a line icon in the shape of the level button (One line: no box).
          <View testID="feedback-fab" style={[styles.lookBox, look !== 'line' && look !== 'race' && { backgroundColor: lit ? g.a : g.paper, borderColor: lit ? g.a : g.border, borderWidth: look === 'radio' ? 2 : 1, borderRadius: look === 'sweet' || look === 'folk' ? 24 : look === 'radio' ? 10 : 14 }]}>
            {look === 'race' ? <SlantFill color={lit ? g.a : g.b} cut={10} /> : null}
            {minute ? <MinuteNote color={lookColor} /> : <LineIcon name={look === 'sweet' ? { ios: 'heart', android: 'favorite', web: 'favorite' } : { ios: 'bubble', android: 'chat_bubble', web: 'chat_bubble' }} color={lookColor} size={24} />}
          </View>
        ) : g.brutal ? (
          // A square BrutalBox with the fill instead of the circle; the offset is the Learn level chip's, so the shadows match.
          <BrutalBox testID="feedback-fab" fill={brutalFill} offset={2} boxStyle={styles.brutalSlotBox}>
            {minute ? <MinuteNote low color={textOnFill(g, brutalFill)} /> : <Text style={styles.slotText}>💬</Text>}
          </BrutalBox>
        ) : minute ? (
          <MinuteNote low color={hovered ? colors.background : colors.onTint} />
        ) : (
          <Text style={styles.slotText}>💬</Text>
        )}
      </Pressable>

      <Modal visible={showThanks} transparent animationType="fade" onRequestClose={() => setShowThanks(false)}>
        {/* it closes by itself, or at a tap anywhere */}
        <Pressable testID="feedback-thanks-overlay" style={[styles.toastOverlay, modalInsets.overlay(24)]} onPress={() => setShowThanks(false)}>
          <ThanksCard />
        </Pressable>
      </Modal>

      <Modal visible={visible} transparent animationType="fade" onShow={() => setShown(true)}>
        {/* the dimmed area around the box is the "beside" the learner
            taps, so it closes the keyboard (the modal itself stays open, Cancel
            closes that). */}
        <Pressable style={[styles.overlay, modalInsets.overlay(24)]} onPress={dismissKeyboardOnTap}>
          <ModalBox>
            <TitleText variant="title" style={[styles.modalTitle, { color: colors.text }]}>{s.feedback.button}</TitleText>

            <TextInput
              ref={inputRef}
              style={[styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g)]}
              placeholder={s.feedback.placeholder}
              placeholderTextColor={colors.tabIconDefault}
              value={text}
              onChangeText={(v) => { setText(v); setSendError(false); }}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            {sendError && <View style={styles.sendError}><TroubleCat testID="feedback-send-error" detail={s.feedback.errorTitle} small /></View>}

            {g.brutal ? (
              <View style={styles.modalButtons}>
                <BrutalButton label={s.feedback.cancel} fill="paper" onPress={() => { hide(); setText(''); setSendError(false); }} style={styles.brutalModalBtn} />
                <BrutalButton label={sending ? '...' : s.feedback.send} fill="a" onPress={handleSend} disabled={!text.trim() || sending} style={styles.brutalModalBtn} />
              </View>
            ) : (
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: colors.border }]}
                onPress={() => { hide(); setText(''); setSendError(false); }}
              >
                <Text style={[styles.modalBtnText, { color: colors.text }]}>{s.feedback.cancel}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.modalBtn, { backgroundColor: (pressed || sending) ? colors.successFill : colors.tint, opacity: text.trim() ? 1 : 0.4 }]}
                onPress={handleSend}
                disabled={!text.trim() || sending}
              >
                <Text style={[styles.modalBtnText, { color: colors.onTint }]}>{sending ? '...' : s.feedback.send}</Text>
              </Pressable>
            </View>
            )}
          </ModalBox>
        </Pressable>
      </Modal>
    </>
  );
}

export default function FeedbackButton(props: Props) {
  const { placement = 'corner', level, languagePair, currentCard } = props;
  // Set by the tabs layout around every screen; null where there is no navigator header (a test renders the screen bare).
  const setHeaderRight = useContext(FeedbackHeaderContext);
  // these headers have the right margin themselves: the four looks', and every one on a wide window
  const hasLook = !!useSkin().skin.look;
  const plainEnd = !useWideLayout() && !hasLook;
  const inHeader = placement === 'header' && setHeaderRight !== null;

  // The control lives in the navigator's header (headerRight) and carries this screen's context (level, pair, card).
  useEffect(() => {
    if (!inHeader) return;
    setHeaderRight(() => (
      <View testID="feedback-header-end" style={[styles.headerEnd, plainEnd && styles.headerEndPlain]}>
        <FeedbackControl level={level} languagePair={languagePair} currentCard={currentCard} slot="inline" />
      </View>
    ));
  }, [inHeader, setHeaderRight, level, languagePair, currentCard, plainEnd]);
  useEffect(() => {
    if (!inHeader) return;
    return () => setHeaderRight(undefined);
  }, [inHeader, setHeaderRight]);

  if (inHeader) return null;
  return (
    <FeedbackControl
      level={level}
      languagePair={languagePair}
      currentCard={currentCard}
      slot={placement === 'inline' ? 'inline' : 'corner'}
    />
  );
}

// How long the thanks stay up: two lines to read.
const THANKS_MS = 3200;
// Browser-only styles, not in React Native's types: fixed = against the window, not the column.
const WINDOW_CORNER = { position: 'fixed', right: 16 } as unknown as ViewStyle;
const HOVER_MOTION = Platform.OS === 'web' ? ({ transitionProperty: 'transform', transitionDuration: '150ms' } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  hovered: { transform: [{ translateY: -2 }, { scale: 1.06 }] },
  sendError: { marginBottom: 8 },
  // The Learn card's button (the level chip's size, HEADER_CHIP): in the layout flow, no shadow. The brutal holder adds the box's 2 px shadow.
  slot: { width: HEADER_CHIP.width, height: HEADER_CHIP.height, borderRadius: HEADER_CHIP.height / 2, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', top: 8, right: 8, zIndex: 100 },
  // the native header has no padding at its right end (the web one does): the button's shadow would sit on the screen edge.
  headerEnd: { marginRight: Platform.OS === 'web' ? 0 : 16 },
  // the old looks' web header: the corner button's margin (the four looks have it from the tab navigator)
  headerEndPlain: { marginRight: Platform.OS === 'web' ? 8 : 16 },
  // The three looks' Learn header: as high as the level button.
  lookSlot: { width: 48, height: 48, backgroundColor: 'transparent' },
  lookBox: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  brutalSlot: { width: HEADER_CHIP.width + 2, height: HEADER_CHIP.height + 2, borderRadius: 0, backgroundColor: 'transparent' },
  brutalSlotBox: { width: HEADER_CHIP.width, height: HEADER_CHIP.height, alignItems: 'center', justifyContent: 'center' },
  slotText: { fontSize: 15 },
  minute: { alignItems: 'center', justifyContent: 'center' },
  minuteLow: { fontSize: 13, lineHeight: 16, fontWeight: '700' },
  minuteCount: { fontSize: 14, lineHeight: 14, fontWeight: '800' },
  minuteUnit: { fontSize: 11, lineHeight: 12, fontWeight: '700' },
  brutalModal: { padding: 24 },
  brutalModalBtn: { flex: 1 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modal: {
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 16,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    minHeight: 100,
    marginBottom: 16,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  modalBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    minWidth: 100,
    alignItems: 'center',
  },
  modalBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  toastOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  thanksOuter: { width: '100%', maxWidth: 380 },
  thanksBox: { overflow: 'hidden' },
  thanksPlain: { padding: 0 },
  thanksTop: { height: 170, alignItems: 'center', justifyContent: 'center' },
  thanksScene: { width: '100%', height: '100%' },
  thanksFigure: { width: '80%', height: 134 },
  thanksBody: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24, gap: 8 },
  thanksTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  thanksText: { fontSize: 24, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  thanksNote: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
