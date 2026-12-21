import { useState } from 'react';
import { View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/KText';
import { fontSize, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { termDefinition } from '@/lib/grammar/termDefinitions';

/** The prompt line of a form task ("superlativo (Superlative) · caro"). FB861: a known grammar term is tappable and shows its definition. */
export default function FormPrompt({
  term,
  label,
  person,
  contentLang,
  style,
  color,
}: {
  /** the Spanish term as authored (item.verb) */
  term: string;
  /** the label as shown (the term, plus the interface-language name in parentheses) */
  label: string;
  person: string;
  contentLang: ContentLang;
  style: StyleProp<TextStyle>;
  color: string;
}) {
  const [open, setOpen] = useState(false);
  const definition = termDefinition(term, contentLang);
  if (!definition) {
    return (
      <Text style={style}>
        {label} · {person}
      </Text>
    );
  }
  return (
    <View>
      <Text style={style}>
        <Text testID="form-term" accessibilityRole="button" accessibilityHint={t().grammar.termHint} onPress={() => setOpen((v) => !v)} style={{ textDecorationLine: 'underline' }}>
          {label}
        </Text>
        {' · '}
        {person}
      </Text>
      {open ? (
        <Text testID="form-term-definition" style={{ color, textAlign: 'center', fontSize: fontSize.sm, marginTop: spacing.sm }}>
          {definition}
        </Text>
      ) : null}
    </View>
  );
}
