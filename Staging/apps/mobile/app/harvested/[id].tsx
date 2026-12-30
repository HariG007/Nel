import { useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  checkDishCaption, color as colors, DISH_CAPTION_MAX, getPlant, plantSlots, radius, space,
  type HarvestResult, type MessageKey,
} from '@nel/shared';
import { failureOf, useAddDish, useHarvestResult, useMe } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { usePrefs, useToast } from '../../src/state/prefs';
import { shortDay } from '../../src/lib/dates';
import { glowFrames } from '../../src/features/harvest/frames';
import {
  Button, Card, DetailRows, ErrorState, FlowSection, GlowUp, Icon, LoadingState, MilestoneCard, NavRows, Note, Pill, Screen, Sheet,
  StatStrip, TextField, Txt, LargeTitle } from '../../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../src/ui/Smooth';

const DISH: SmoothSpec = { radius: radius.md, fill: colors.surface };

/**
 * S23 after Harvest now (PRD 5.4): the glow-up, the stats, the rewards (harvest XP, credits, First Harvest badge,
 * the certificate card, the next plant slot), the optional How I used it (7.11), Share (S40) and a one-tap next plant.
 */
export default function Harvested() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const growId = id ?? '';
  const h = useHarvestResult(growId);
  const header = <Stack.Screen options={{ title: '' }} />;
  if (h.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={5} /></Screen></>;
  if (h.isError || !h.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(h.error)} onRetry={() => h.refetch()} /></Screen></>;
  }
  return <>{header}<Reveal h={h.data} /></>;
}

function Reveal({ h }: { h: HarvestResult }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const plant = getPlant(h.plantId);
  const name = plant.name[locale];
  const next = getPlant(h.next).name[locale];
  const frames = glowFrames(h);
  const toGarden = () => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/garden');
  };
  const slots = me.data ? plantSlots(me.data.xp, me.data.harvests) : null;

  return (
    <Screen withTabBar={false} underHeader>
      {frames.length ? <GlowUp frames={frames} /> : null}
      <View style={styles.intro}>
        <LargeTitle text={t('harvest.done.title', { plant: name })} />
        <Txt tone="textMuted">{t('harvest.done.body', { days: h.days })}</Txt>
        <View style={styles.pillRow}><Pill label={`${t('harvest.stat.amount')}: ${t(`harvest.amount.${h.amount}` as MessageKey)}`} tone="accent" icon="content-cut" /></View>
      </View>

      <StatStrip
        stats={[
          { key: 'days', icon: 'calendar-outline', value: String(h.days), label: t('harvest.stat.days') },
          { key: 'checkIns', icon: 'camera-outline', value: String(h.checkIns), label: t('harvest.stat.checkIns') },
          { key: 'streak', icon: 'flame', value: String(h.streak), label: t('harvest.stat.streak') },
          { key: 'xp', icon: 'sparkles-outline', value: `+${h.xp}`, label: t('harvest.row.xp') },
        ]}
      />

      <Button label={t('harvest.share')} icon="share-outline" size="lg" full onPress={() => router.push({ pathname: '/share/[id]', params: { id: h.growId } })} />

      <FlowSection title={t('harvest.rewards')}>
        {h.firstHarvest ? (
          <MilestoneCard icon="trophy" title={t('harvest.badge.title')} body={t('harvest.badge.body')} foot={t('harvest.xp', { n: h.xp })} />
        ) : null}
        <DetailRows
          items={[
            { icon: 'wallet-outline', label: t('harvest.row.credits'), text: t('harvest.credits', { n: h.credits }) },
            ...(h.slotUnlocked && slots
              ? [{ icon: 'plant-outline' as const, label: t('harvest.row.slots'), text: t('harvest.slot.open', { n: slots }) }]
              : h.nextSlot
                ? [{ icon: 'plant-outline' as const, label: t('harvest.row.slots'), text: t('harvest.slot.next', { slot: h.nextSlot.slot, xp: h.nextSlot.xp.toLocaleString('en-IN') }) }]
                : []),
          ]}
        />
        <Card tone="tinted">
          <View style={styles.cert} accessible accessibilityLabel={`${t('harvest.cert.title')}. ${t('harvest.cert.body', { plant: name, days: h.days, date: shortDay(h.harvestedOn, locale) })}`}>
            <Icon name="shield-checkmark" size={28} tone="accentText" />
            <View style={styles.flex}>
              <Txt variant="bodyStrong">{t('harvest.cert.title')}</Txt>
              <Txt variant="small" tone="textMuted">{t('harvest.cert.body', { plant: name, days: h.days, date: shortDay(h.harvestedOn, locale) })}</Txt>
            </View>
          </View>
        </Card>
      </FlowSection>

      {h.dishOpen ? <Dish h={h} /> : null}

      <NavRows items={[{ icon: 'seedling', label: t('harvest.next', { plant: next }), sub: t('harvest.nextBody', { plant: name }), onPress: () => router.push({ pathname: '/grow-next', params: { plant: h.next } }) }]} />

      <Button label={t('harvest.toGarden')} variant="secondary" size="lg" full onPress={toGarden} />
    </Screen>
  );
}

/** How I used it (PRD 7.11): one photo and one line, optional, public to watchers. */
function Dish({ h }: { h: HarvestResult }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const add = useAddDish();
  const [photo, setPhoto] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const attempt = useRef(0);

  if (h.dish) {
    return (
      <FlowSection title={t('harvest.dish.title')}>
        <View style={styles.dishDone} accessible accessibilityLabel={t('harvest.dish.strip', { caption: h.dish.caption })}>
          <SmoothFill {...DISH} />
          {!lite ? <Image source={{ uri: h.dish.photoUri }} style={styles.dishPhoto} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
          <View style={styles.flex}>
            <Txt variant="bodyStrong">{h.dish.caption}</Txt>
            <Txt variant="small" tone="textMuted">{t('harvest.dish.posted')}</Txt>
          </View>
        </View>
      </FlowSection>
    );
  }

  const pick = async (from: 'camera' | 'library') => {
    setPicker(false);
    try {
      if (from === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { toast(t('harvest.dish.denied')); return; }
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] };
      const res = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      const uri = !res.canceled ? res.assets[0]?.uri : null;
      if (uri) { setPhoto(uri); setError(null); }
    } catch {
      toast(t('harvest.dish.denied'));
    }
  };

  const post = () => {
    const check = checkDishCaption(caption);
    const msg = !photo ? t('harvest.dish.err.photo')
      : check === 'empty' ? t('harvest.dish.err.empty')
      : check === 'too_long' ? t('harvest.dish.err.long')
      : check === 'contact' ? t('harvest.dish.err.contact')
      : null;
    setError(msg);
    if (msg || !photo) return;
    attempt.current += 1;
    add.mutate({ growId: h.growId, caption, photoUri: photo, key: `${h.growId}:dish:${attempt.current}` }, {
      onSuccess: () => toast(t('harvest.dish.posted'), 'done'),
      onError: (e) => setError(failureOf(e).message),
    });
  };

  return (
    <FlowSection title={t('harvest.dish.title')}>
      <Txt tone="textMuted">{t('harvest.dish.body')}</Txt>
      <Pressable
        onPress={() => (Platform.OS === 'web' ? pick('library') : setPicker(true))}
        accessibilityRole="button"
        accessibilityLabel={photo ? t('harvest.dish.change') : t('harvest.dish.photo')}
        style={({ pressed }) => [styles.dishPick, { opacity: pressed ? 0.8 : 1 }]}
      >
        {photo && !lite ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
        <View style={[styles.dishPickLabel, photo ? styles.dishPickOver : null]}>
          <Icon name={photo ? 'edit-outline' : 'camera-outline'} size={20} tone={photo ? 'onCamera' : 'accentText'} />
          <Txt variant="smallStrong" tone={photo ? 'onCamera' : 'accentText'}>{photo ? t('harvest.dish.change') : t('harvest.dish.photo')}</Txt>
        </View>
      </Pressable>
      <TextField
        label={t('harvest.dish.caption')}
        value={caption}
        onChangeText={(v) => { setCaption(v); if (error) setError(null); }}
        placeholder={t('harvest.dish.placeholder')}
        maxLength={DISH_CAPTION_MAX}
        helper={`${caption.trim().length}/${DISH_CAPTION_MAX}`}
        error={error}
        returnKeyType="done"
        onSubmitEditing={post}
      />
      <Button label={t('harvest.dish.post')} icon="add" loading={add.isPending} onPress={post} />
      <Txt variant="small" tone="textMuted">{t('harvest.dish.optional')}</Txt>
      <Sheet visible={picker} onClose={() => setPicker(false)} title={t('harvest.dish.photo')}>
        <NavRows
          items={[
            { icon: 'camera-outline', label: t('harvest.dish.camera'), onPress: () => { pick('camera').catch(() => undefined); } },
            { icon: 'photo-library-outline', label: t('harvest.dish.library'), onPress: () => { pick('library').catch(() => undefined); } },
          ]}
        />
      </Sheet>
      <Note icon="shield-checkmark">{t('share.privacy')}</Note>
    </FlowSection>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  intro: { gap: space.xxs },
  pillRow: { flexDirection: 'row', marginTop: space.xxs },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  cert: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  dishDone: { ...smoothBox(DISH), flexDirection: 'row', gap: space.sm, alignItems: 'center', padding: space.sm },
  dishPhoto: { width: 72, height: 72, borderRadius: radius.sm },
  dishPick: {
    height: 160, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  dishPickLabel: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dishPickOver: { position: 'absolute', bottom: space.sm, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 },
});
