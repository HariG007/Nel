import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { checkNickname, cityName, color as colors, HUBS, MASCOT_GROUPS, mascotGroup, radius, space, type MascotGroup, type MascotId, type MessageKey } from '@nel/shared';
import { failureOf, useSetMascot, useUpdateProfile } from '../../services';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { usePrefs, useToast } from '../../state/prefs';
import { Button, Icon, Mascot, MascotFace, Segmented, SelectField, Sheet, TextField, Txt } from '../../ui';

type T = ReturnType<typeof useT>;

export const mascotName = (t: T, id: MascotId) => t(`mascot.${id}` as MessageKey);

const PREVIEW = 112, FACE = 64;
const GROUPS: MascotGroup[] = ['animals', 'men', 'women'];
const STATES = ['Karnataka', 'Tamil Nadu'] as const;
const STATE_KEY: Record<(typeof STATES)[number], MessageKey> = { Karnataka: 'place.state.karnataka', 'Tamil Nadu': 'place.state.tamilnadu' };

/**
 * Edit profile (S46): your character, then your nickname and city. The character: animals, men or women, three of
 * each; the one you have is ringed, a tap switches at once (everyone sees it on your next post, list or profile)
 * and the large one at the top lets you try it; the picker opens on your own character's group. Name and city
 * (founder, 24 Dec 2026): the nickname as on sign-up (3 to 20 letters, never like a phone number) and the city as
 * one of the pilot cities, the only place anyone ever sees (a dropdown grouped by state, 25 Dec 2026). Done saves them together and says what is wrong.
 */
export const MascotSheet = memo(function MascotSheet({ visible, current, nickname, city, onClose }: {
  visible: boolean; current: MascotId; nickname: string; city: string; onClose: () => void;
}) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const set = useSetMascot();
  const save = useUpdateProfile();
  const [group, setGroup] = useState<MascotGroup>(mascotGroup(current));
  const [name, setName] = useState(nickname);
  const [place, setPlace] = useState(city);
  const [tried, setTried] = useState(false);
  // Each time it opens, start on the group of the character you have, with your name and city as they are.
  useEffect(() => {
    if (!visible) return;
    setGroup(mascotGroup(current)); setName(nickname); setPlace(city); setTried(false);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const check = checkNickname(name);
  const nameError = !check.ok && (tried || [...name.trim()].length > 20)
    ? t(check.reason === 'too_short' ? 'onb.nick.short' : check.reason === 'too_long' ? 'onb.nick.long' : check.reason === 'looks_like_phone' ? 'onb.nick.phone' : 'onb.nick.chars')
    : null;
  const done = () => {
    if (save.isPending) return;
    const patch: { nickname?: string; city?: string } = {};
    if (check.ok && check.value !== nickname) patch.nickname = check.value;
    if (place !== city && HUBS.some((h) => h.city === place)) patch.city = place;
    if (!check.ok) { setTried(true); return; }
    if (!patch.nickname && !patch.city) { onClose(); return; }
    save.mutate(patch, {
      onSuccess: () => { toast(t('profile.edit.saved'), 'done'); onClose(); },
      onError: (e) => toast(failureOf(e).message, 'problem'),
    });
  };
  const pick = (id: MascotId) => {
    if (id === current) return;
    selectFeedback(lite);
    set.mutate(id, { onError: (e) => toast(failureOf(e).message, 'problem') });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('profile.edit.title')}>
      <View style={styles.preview}>
        <View style={styles.previewFrame}>
          <Mascot key={current} id={current} size={PREVIEW} interactive label={t('profile.mascotA11y', { name: mascotName(t, current) })} hint={t('profile.mascotHint')} testID="mascot-preview" />
        </View>
        <Txt variant="small" tone="textMuted" align="center">{t('mascot.body')}</Txt>
      </View>
      <Segmented options={GROUPS.map((g) => ({ key: g, label: t(`mascot.group.${g}` as MessageKey) }))} value={group} onChange={(g) => { selectFeedback(lite); setGroup(g); }} />
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t(`mascot.group.${group}` as MessageKey)}>
        {MASCOT_GROUPS[group].map((id) => {
          const on = id === current;
          return (
            <Pressable
              key={id}
              onPress={() => pick(id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              aria-checked={on}
              accessibilityLabel={mascotName(t, id)}
              testID={`mascot-${id}`}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.face, on && styles.faceOn]}>
                <MascotFace id={id} size={FACE} />
              </View>
              {on ? <View style={styles.tick}><Icon name="checkmark" size={12} tone="textOnPrimary" /></View> : null}
              <Txt variant={on ? 'smallStrong' : 'small'} tone={on ? 'text' : 'textMuted'} align="center" numberOfLines={1}>{mascotName(t, id)}</Txt>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.rule} />
      <TextField
        label={t('profile.edit.name')}
        value={name}
        onChangeText={setName}
        maxLength={24}
        autoComplete="off"
        returnKeyType="done"
        error={nameError}
        helper={nameError ? undefined : t('onb.nick.helper')}
      />
      <SelectField
        label={t('profile.edit.city')}
        value={place}
        onChange={setPlace}
        groups={STATES.map((st) => ({ title: t(STATE_KEY[st]), options: HUBS.filter((h) => h.state === st).map((h) => ({ key: h.city, label: cityName(h.city, locale) })) }))}
        helper={t('profile.edit.cityNote')}
        testID="city-select"
      />
      <Button label={t('mascot.done')} full loading={save.isPending} onPress={done} />
    </Sheet>
  );
});

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: space.sm, marginBottom: space.md },
  previewFrame: { width: PREVIEW, height: PREVIEW, borderRadius: PREVIEW / 2, overflow: 'hidden', backgroundColor: colors.bg },
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.md, marginTop: space.md, marginBottom: space.lg, minHeight: FACE + 40 },
  tile: { width: 92, alignItems: 'center', gap: space.xs, paddingVertical: space.xxs, borderRadius: radius.md },
  face: { width: FACE + 8, height: FACE + 8, borderRadius: (FACE + 8) / 2, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: colors.bg },
  faceOn: { borderColor: colors.accent },
  tick: {
    position: 'absolute', top: space.xxs + FACE - 10, right: 12, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
