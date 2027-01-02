import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import Constants from 'expo-constants';
import { formatClock, istDayKey, LOCALE_LABEL, LOCALES, space, themeMode, type ConsentKey, type Consents, type Locale, type MessageKey, type Settings } from '@nel/shared';
import { failureOf, useConsents, useMe, useSetConsents, useSettings, useUpdateSettings } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { shortDay } from '../src/lib/dates';
import { selectFeedback } from '../src/lib/haptics';
import { LogoutSheet } from '../src/features/account/LogoutSheet';
import { readThemeHint, saveThemeHint } from '../src/theme/hint';
import { reloadApp, wantedTheme } from '../src/theme/ThemeSync';
import {
  Banner, Button, ChoiceGroup, ChoiceRow, GroupRow, ListGroup, Screen, Section, Sheet, SwitchRow, Txt, type IconName,
} from '../src/ui';

const PERMS: Array<{ key: ConsentKey; icon: IconName }> = [
  { key: 'camera', icon: 'camera-outline' },
  { key: 'location', icon: 'location-outline' },
  { key: 'notifications', icon: 'bell-outline' },
  { key: 'storage', icon: 'photo-library-outline' },
];
const LANG_SUB: Record<Locale, string | undefined> = { en: undefined, ta: 'Tamil', kn: 'Kannada' };

/**
 * S50 Settings (PRD 15.3, 15.4; Part 28): language, notifications and privacy (each its own page), how the app looks
 * and how much data it uses, what shows in your feed, the permissions you gave (withdrawn here as easily as granted),
 * your account and the grievance contact. Phone-only choices (Large text, Lite mode, Data saver, Sounds) always work;
 * the rest save to your account and say so when they cannot (offline, paused).
 */
export default function SettingsScreen() {
  const t = useT();
  const p = usePrefs();
  const me = useMe();
  const settings = useSettings();
  const consents = useConsents();
  const update = useUpdateSettings();
  const [lang, setLang] = useState(false);
  const [logout, setLogout] = useState(false);
  const s = settings.data;
  const grower = me.data?.role === 'grower';

  const save = (patch: Partial<Settings>) => {
    selectFeedback(p.lite);
    update.mutate(patch, { onError: (err) => { const f = failureOf(err); useToast.getState().show(f.kind === 'suspended' || f.kind === 'offline' ? f.message : t('st.failed'), 'problem'); } });
  };
  const pickLanguage = (l: Locale) => {
    setLang(false);
    if (l === p.locale) return;
    selectFeedback(p.lite);
    p.setLocale(l); // the phone follows at once; the account keeps it for notifications
    if (s) update.mutate({ locale: l });
  };
  const refresh = () => { settings.refetch(); consents.refetch(); me.refetch(); };
  const failed = settings.isError && !s ? failureOf(settings.error) : null;

  return (
    <>
      <Stack.Screen options={{ title: t('st.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={refresh} refreshing={settings.isRefetching}>
        {/* Offline already has its banner at the top of every screen. */}
        {failed && failed.kind !== 'offline' ? (
          <Banner
            icon={failed.kind === 'suspended' ? 'pause' : 'alert-circle-outline'}
            title={failed.kind === 'suspended' ? t('state.paused.title') : t('st.loadFailed')}
            body={failed.message}
            onPress={failed.kind === 'suspended' ? undefined : refresh}
          />
        ) : null}

        <ListGroup>
          <GroupRow
            icon="bell-outline"
            label={t('st.notifications')}
            sub={s ? t('st.notificationsSub', { time: formatClock(s.digestTime), start: formatClock(s.quietHours.start), end: formatClock(s.quietHours.end) }) : undefined}
            disabled={!s}
            onPress={() => router.push('/notifications')}
          />
          <GroupRow
            icon="lock-closed-outline"
            label={t('st.privacy')}
            sub={me.data ? t('st.privacySub', { mode: t(`profile.privacy.${me.data.privacy}`) }) : undefined}
            onPress={() => router.push('/privacy')}
          />
          <GroupRow icon="language-outline" label={t('st.language')} value={LOCALE_LABEL[p.locale]} onPress={() => setLang(true)} />
        </ListGroup>

        <Section title={t('st.display')}>
          <ListGroup>
            <NightDarkRow />
            <SwitchRow icon="text-outline" label={t('st.large')} body={t('st.largeBody')} value={p.largeText} onChange={(v) => { selectFeedback(p.lite); p.setLargeText(v); }} />
            <SwitchRow icon="flash-off-outline" label={t('st.lite')} body={t('st.liteBody')} value={p.lite} onChange={(v) => { selectFeedback(v); p.setLite(v); }} />
            <SwitchRow icon="data-saver" label={t('st.saver')} body={t('st.saverBody')} value={p.dataSaver} onChange={(v) => { selectFeedback(p.lite); p.setDataSaver(v); }} />
            <SwitchRow icon="volume-high-outline" label={t('st.sound')} body={t('st.soundBody')} value={p.sound && !p.lite} disabled={p.lite} onChange={(v) => { selectFeedback(p.lite); p.setSound(v); }} />
          </ListGroup>
        </Section>

        {s ? (
          <Section title={t('st.content')}>
            <ListGroup>
              {grower ? <SwitchRow icon="partly-sunny-outline" label={t('st.stakes')} body={t('st.stakesBody')} value={s.weatherStakes} onChange={(v) => save({ weatherStakes: v })} /> : null}
              <SwitchRow icon="storefront-outline" label={t('st.partners')} body={t('st.partnersBody')} value={s.partnerSuggestions} onChange={(v) => save({ partnerSuggestions: v })} />
            </ListGroup>
          </Section>
        ) : null}

        {consents.data ? <Permissions c={consents.data} /> : null}

        <Section title={t('st.account')}>
          <ListGroup>
            <GroupRow icon="logout" label={t('acc.logout')} onPress={() => setLogout(true)} />
            <GroupRow icon="delete-outline" label={t('acc.delete')} sub={t('acc.delete.sub')} tone="danger" onPress={() => router.push('/delete-account')} />
          </ListGroup>
        </Section>

        <Section title={t('st.about')}>
          <ListGroup>
            <GroupRow icon="mail-outline" label={t('st.grievance')} sub={t('st.grievanceBody')} />
            <GroupRow icon="document-text-outline" label={t('st.terms')} onPress={() => router.push('/legal')} />
            <GroupRow icon="help-outline" label={t('help.title')} onPress={() => router.push('/help')} />
            <GroupRow icon="info-outline" label={t('st.version')} value={`${Constants.expoConfig?.version ?? ''} · staging`} />
          </ListGroup>
        </Section>
      </Screen>

      <Sheet visible={lang} onClose={() => setLang(false)} title={t('st.language')}>
        <Txt variant="small" tone="textMuted">{t('st.languageSub')}</Txt>
        <ChoiceGroup>
          {LOCALES.map((l) => (
            <ChoiceRow key={l} label={LOCALE_LABEL[l]} sub={LANG_SUB[l]} script={l} selected={p.locale === l} onPress={() => pickLanguage(l)} />
          ))}
        </ChoiceGroup>
      </Sheet>
      <LogoutSheet visible={logout} onClose={() => setLogout(false)} />
    </>
  );
}

/** Each permission as a switch. Turning the camera off asks first, because check-ins need it. */
function Permissions({ c }: { c: Consents }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const set = useSetConsents();
  const [askCamera, setAskCamera] = useState(false);
  const apply = (key: ConsentKey, v: boolean) => {
    selectFeedback(lite);
    const next = { camera: c.camera, location: c.location, notifications: c.notifications, storage: c.storage, [key]: v };
    set.mutate(next, { onError: (err) => useToast.getState().show(failureOf(err).kind === 'suspended' ? failureOf(err).message : t('st.failed'), 'problem') });
  };
  const change = (key: ConsentKey, v: boolean) => {
    if (key === 'camera' && !v) { setAskCamera(true); return; }
    apply(key, v);
  };
  return (
    <Section title={t('st.perms')}>
      <Txt variant="small" tone="textMuted">{t('st.permsBody')}</Txt>
      <ListGroup>
        {PERMS.map((r) => (
          <SwitchRow
            key={r.key}
            icon={r.icon}
            label={t(`onb.perm.${r.key}` as MessageKey)}
            body={t(`onb.perm.${r.key}Body` as MessageKey)}
            value={c[r.key]}
            leaf
            onChange={(v) => change(r.key, v)}
          />
        ))}
      </ListGroup>
      {c.at ? <Txt variant="caption" tone="textFaint">{t('st.permLogged', { date: shortDay(istDayKey(new Date(c.at)), locale) })}</Txt> : null}
      <Sheet visible={askCamera} onClose={() => setAskCamera(false)} title={t('st.cameraOff.title')}>
        <Txt tone="textMuted">{t('st.cameraOff.body')}</Txt>
        <Button label={t('st.keep')} onPress={() => setAskCamera(false)} full size="lg" />
        <Button label={t('st.cameraOff.cta')} variant="ghost" onPress={() => { setAskCamera(false); apply('camera', false); }} full />
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  langs: { gap: space.xs },
});

/**
 * "Dark theme at night" (founder, 2 Jan 2027): on by default. The theme is picked as the app starts, so when the
 * change would switch the theme right now (it is night), the app restarts into it a moment after the switch moves;
 * by day it simply applies at night.
 */
function NightDarkRow() {
  const t = useT();
  const lite = usePrefs((p) => p.lite);
  const [on, setOn] = useState(() => readThemeHint().nightDark);
  return (
    <SwitchRow
      icon="moon-outline"
      label={t('st.nightDark')}
      body={t('st.nightDarkBody')}
      value={on}
      onChange={(v) => {
        selectFeedback(lite);
        setOn(v);
        saveThemeHint({ nightDark: v });
        if (wantedTheme() !== themeMode()) setTimeout(reloadApp, 450);
      }}
    />
  );
}
