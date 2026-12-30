import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { checkIntroField, INTRO_CARD_MAX, INTRO_CARDS, INTRO_MAX_LINES, space, type IntroCard, type IntroStory, type MessageKey } from '@nel/shared';
import { failureOf, useGarden, useSaveIntro } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback, tapFeedback } from '../../lib/haptics';
import { STORY_WHO, STORY_WHY } from '../../state/session';
import { storyText } from '../onboarding/story';
import { Button, Chip, Sheet, SheetScrollView, TextField, Txt } from '../../ui';

type Draft = Record<IntroCard, string>;
type FieldError = 'link' | 'contact' | 'markup' | null;

const ERR_KEY: Record<Exclude<FieldError, null>, MessageKey> = { link: 'intro.err.link', contact: 'intro.err.contact', markup: 'intro.err.markup' };

function fromStory(story: IntroStory | null | undefined): Draft {
  const c = story && story.kind === 'cards' ? story.cards : {};
  return { who: c.who ?? '', why: c.why ?? '', what: c.what ?? '' };
}

/**
 * Typing guard for one answer: at most INTRO_MAX_LINES lines (extra breaks fold into spaces) and INTRO_CARD_MAX
 * characters. A change that brings in a link, a contact or markup (typed or pasted) is not taken: the field keeps
 * what it had and says why. Plain words always go through.
 */
function guard(prev: string, next: string): { value: string; error: FieldError } {
  let breaks = 0;
  let v = next.replace(/\r\n?/g, '\n').replace(/\n/g, () => (++breaks < INTRO_MAX_LINES ? '\n' : ' '));
  v = [...v].slice(0, INTRO_CARD_MAX).join('');
  const c = checkIntroField(v);
  if (!c.ok && c.reason !== 'too_long') return { value: prev, error: c.reason };
  return { value: v, error: null };
}

/**
 * Edit your intro (founder, 30 Dec 2026): Who I am, Why I grow, What I'm growing, each a few lines of your own
 * words (4 lines, 140 characters). No links, numbers, handles or markup, typed or pasted; the server checks the same
 * rules again. An empty answer shows a few quiet suggestions to start from (tap one to fill it in). Saving all empty
 * clears the intro.
 */
export function IntroSheet({ visible, story, city, onClose }: { visible: boolean; story: IntroStory | null | undefined; city: string | null; onClose: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const garden = useGarden();
  const save = useSaveIntro();
  const [draft, setDraft] = useState<Draft>(() => fromStory(story));
  const [errors, setErrors] = useState<Record<IntroCard, FieldError>>({ who: null, why: null, what: null });
  // Each opening starts from what is saved now.
  useEffect(() => {
    if (!visible) return;
    setDraft(fromStory(story));
    setErrors({ who: null, why: null, what: null });
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const plants = useMemo(() => [...new Set((garden.data ?? []).filter((g) => g.status !== 'harvested' && g.status !== 'failed').map((g) => g.plantId))], [garden.data]);
  const suggestions: Record<IntroCard, string[]> = useMemo(() => ({
    who: STORY_WHO.slice(0, 4).map((k) => storyText(t, locale, { who: k, why: null }, city, null).who ?? '').filter(Boolean),
    why: STORY_WHY.slice(0, 4).map((k) => storyText(t, locale, { who: null, why: k }, null, null).why ?? '').filter(Boolean),
    what: plants.length ? [storyText(t, locale, null, null, plants).what ?? ''].filter(Boolean) : [],
  }), [t, locale, city, plants]);

  const saved = fromStory(story);
  const changed = INTRO_CARDS.some((k) => draft[k].trim() !== saved[k].trim());
  const ready = changed && !save.isPending && INTRO_CARDS.every((k) => checkIntroField(draft[k]).ok);

  const set = (k: IntroCard, v: string) => {
    const g = guard(draft[k], v);
    setDraft((d) => ({ ...d, [k]: g.value }));
    setErrors((e) => (e[k] === g.error ? e : { ...e, [k]: g.error }));
  };
  const submit = () => {
    if (!ready) return;
    const cleared = INTRO_CARDS.every((k) => !draft[k].trim());
    save.mutate({ who: draft.who, why: draft.why, what: draft.what }, {
      onSuccess: () => { tapFeedback('light', lite); useToast.getState().show(cleared ? t('intro.cleared') : t('intro.saved'), 'done'); onClose(); },
      onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
    });
  };

  return (
    <Sheet visible={visible} onClose={() => { if (!save.isPending) onClose(); }} title={t('intro.title')} scroll={false}>
      <SheetScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Txt variant="small" tone="textMuted">{t('intro.body')}</Txt>
        {INTRO_CARDS.map((k) => {
          const n = [...draft[k]].length;
          return (
            <View key={k} style={styles.field}>
              <TextField
                label={t(`grower.intro.${k}` as MessageKey)}
                value={draft[k]}
                onChangeText={(v) => set(k, v)}
                placeholder={t(`intro.ph.${k}` as MessageKey)}
                multiline
                autoCapitalize="sentences"
                error={errors[k] ? t(ERR_KEY[errors[k]!]) : null}
                counter={n > INTRO_CARD_MAX - 30 ? `${n}/${INTRO_CARD_MAX}` : undefined}
                over={n >= INTRO_CARD_MAX}
                testID={`intro-${k}`}
              />
              {!draft[k].trim() && suggestions[k].length ? (
                <View style={styles.chips} accessibilityLabel={t('intro.suggest')}>
                  {suggestions[k].map((s) => (
                    <Chip key={s} label={s} accessibilityLabel={`${t('intro.suggest')}: ${s}`} onPress={() => { selectFeedback(lite); set(k, s); }} />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </SheetScrollView>
      <View testID="intro-save"><Button label={t('intro.save')} full disabled={!ready} loading={save.isPending} onPress={submit} /></View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: space.md, paddingBottom: space.sm },
  field: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
