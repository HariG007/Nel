import { useState } from 'react';
import { cityLabel } from '../src/lib/place';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  canRequestExport, color as colors, EXPORT_PARTS, exportView, istDayKey, onPublicBoards, PRIVACY_MODES, space,
  type ExportRequest, type MessageKey, type PersonRef, type PrivacyCenter, type PrivacyMode, type Settings,
} from '@nel/shared';
import {
  failureOf, useClearHistory, usePrivacyCenter, useRequestExport, useSetPrivacy, useSettings, useUnhide, useUpdateSettings,
} from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { shortDay } from '../src/lib/dates';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import {
  Avatar, Button, Card, ChoiceGroup, ChoiceRow, ErrorState, GroupRow, Icon, ListGroup, LoadingState, Note, Screen, Section, Sheet, SwitchRow, Txt,
  type IconName,
} from '../src/ui';

const MODE_ICON: Record<PrivacyMode, IconName> = { public: 'people-outline', followers: 'lock-closed-outline', private: 'lock-closed' };

/**
 * S51 Privacy and data (PRD 15.4, 15.7, 16.1; Part 28): who sees your garden (public, followers only, private), what
 * others see (public boards, your city, location use), the people you blocked or muted, and your data: download it
 * (prepared within 3 days, a link for 7), clear your watch history, or delete the account. Exact place, distance,
 * phone number and device are never shown, whatever you pick.
 */
export default function PrivacyScreen() {
  const t = useT();
  const center = usePrivacyCenter();
  const settings = useSettings();
  const c = center.data;
  const refresh = () => { center.refetch(); settings.refetch(); };
  return (
    <>
      <Stack.Screen options={{ title: t('pv.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={refresh} refreshing={center.isRefetching}>
        {center.isPending ? (
          <LoadingState rows={5} />
        ) : center.isError && !c ? (
          <ErrorState failure={failureOf(center.error)} onRetry={refresh} />
        ) : c ? (
          <Body c={c} s={settings.data} />
        ) : null}
      </Screen>
    </>
  );
}

function Body({ c, s }: { c: PrivacyCenter; s: Settings | undefined }) {
  const t = useT();
  const lite = usePrefs((st) => st.lite);
  const setMode = useSetPrivacy();
  const update = useUpdateSettings();
  const [people, setPeople] = useState<null | 'blocked' | 'muted'>(null);
  const [clearing, setClearing] = useState(false);
  const fail = (err: unknown) => { const f = failureOf(err); useToast.getState().show(f.kind === 'suspended' || f.kind === 'offline' ? f.message : t('st.failed'), 'problem'); };
  const pick = (m: PrivacyMode) => {
    if (m === c.mode || setMode.isPending) return;
    selectFeedback(lite);
    setMode.mutate(m, { onSuccess: () => useToast.getState().show(t('pv.modeSaved', { mode: t(`pv.${m}`) }), 'done'), onError: fail });
  };
  const save = (patch: Partial<Settings>) => { selectFeedback(lite); update.mutate(patch, { onError: fail }); };
  const boards = s ? s.publicBoards : c.publicBoards;
  return (
    <>
      <Section title={t('pv.who')}>
        <ChoiceGroup>
          {PRIVACY_MODES.map((m) => (
            <ChoiceRow
              key={m}
              label={t(`pv.${m}`)}
              sub={t(`pv.${m}Body` as MessageKey)}
              selected={c.mode === m}
              onPress={() => pick(m)}
              left={<View style={[styles.modeIcon, c.mode === m && styles.modeIconOn]}><Icon name={MODE_ICON[m]} size={18} tone={c.mode === m ? 'accentText' : 'textMuted'} /></View>}
            />
          ))}
        </ChoiceGroup>
        <Note icon="shield-checkmark">{t('pv.never')}</Note>
      </Section>

      <Section title={t('pv.controls')}>
        <ListGroup>
          <SwitchRow
            icon="leaderboard-outline"
            label={t('pv.boards')}
            body={c.mode === 'private' ? t('pv.boardsPrivate') : t('pv.boardsBody')}
            value={onPublicBoards(c.mode, boards)}
            disabled={c.mode === 'private' || !s}
            onChange={(v) => save({ publicBoards: v })}
          />
          <SwitchRow icon="eye-off-outline" label={t('pv.hideArea')} body={t('pv.hideAreaBody')} value={s ? s.hideArea : c.hideArea} disabled={!s} onChange={(v) => save({ hideArea: v })} />
          <SwitchRow icon="location-off-outline" label={t('pv.pauseLoc')} body={t('pv.pauseLocBody')} value={s ? s.locationPaused : c.locationPaused} disabled={!s} onChange={(v) => save({ locationPaused: v })} />
        </ListGroup>
      </Section>

      <Section title={t('pv.people')}>
        <ListGroup>
          <GroupRow icon="ban-outline" label={t('pv.blocked')} sub={t('pv.blockedSub')} value={c.blocked.length ? String(c.blocked.length) : t('pv.none')} onPress={() => setPeople('blocked')} />
          <GroupRow icon="volume-off-outline" label={t('pv.muted')} sub={t('pv.mutedSub')} value={c.muted.length ? String(c.muted.length) : t('pv.none')} onPress={() => setPeople('muted')} />
        </ListGroup>
      </Section>

      <Section title={t('pv.data')}>
        <ExportCard req={c.export} />
        <ListGroup>
          <GroupRow
            icon="history"
            label={t('pv.history')}
            sub={c.historyCount ? t('pv.historyBody', { count: c.historyCount }) : t('pv.historyEmpty')}
            disabled={!c.historyCount}
            onPress={() => setClearing(true)}
          />
          <GroupRow icon="delete-outline" label={t('acc.delete')} sub={t('acc.delete.sub')} tone="danger" onPress={() => router.push('/delete-account')} />
        </ListGroup>
        <Txt variant="caption" tone="textFaint">{t('st.grievanceBody')}</Txt>
      </Section>

      <PeopleSheet what={people} list={people ? c[people] : []} onClose={() => setPeople(null)} />
      <ClearSheet visible={clearing} onClose={() => setClearing(false)} />
    </>
  );
}

/** Download my data: ask, then wait (ready within 3 days), then download for 7 days. */
function ExportCard({ req }: { req: ExportRequest | null }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const ask = useRequestExport();
  const [open, setOpen] = useState(false);
  const today = istDayKey(new Date());
  const v = exportView(req, today);
  const can = canRequestExport(req, today).ok;
  const status = v.state === 'preparing' ? t('pv.exportPreparing', { date: shortDay(v.byDay, locale) })
    : v.state === 'ready' ? t('pv.exportReady', { date: shortDay(v.until, locale) })
    : v.state === 'expired' ? t('pv.exportExpired')
    : null;
  const request = () => {
    if (!can || ask.isPending) return;
    tapFeedback('light', lite);
    ask.mutate(undefined, {
      onSuccess: () => useToast.getState().show(t('pv.exportAsked'), 'done'),
      onError: (err) => { const f = failureOf(err); useToast.getState().show(f.code?.startsWith('export_') || f.kind === 'suspended' || f.kind === 'offline' ? f.message : t('st.failed'), 'problem'); },
    });
  };
  return (
    <Card style={styles.exportCard}>
      <View style={styles.exportHead}>
        <View style={[styles.modeIcon, styles.modeIconOn]}><Icon name={v.state === 'preparing' ? 'hourglass-outline' : 'download-outline'} size={18} tone="accentText" /></View>
        <View style={styles.flex}>
          <Txt variant="bodyStrong">{t('pv.export')}</Txt>
          <Txt variant="small" tone="textMuted">{t('pv.exportBody')}</Txt>
        </View>
      </View>
      {status ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <View style={[styles.dot, v.state === 'ready' ? styles.dotReady : v.state === 'preparing' ? styles.dotWait : styles.dotOff]} />
          <Txt variant="smallStrong" tone={v.state === 'ready' ? 'accentText' : 'textMuted'} style={styles.flex}>{status}</Txt>
        </View>
      ) : null}
      {v.state === 'ready' ? (
        <Button label={t('pv.exportDownload')} icon="download-outline" variant="secondary" onPress={() => { tapFeedback('light', lite); setOpen(true); }} full />
      ) : v.state !== 'preparing' ? (
        <Button label={t('pv.exportAsk')} variant="secondary" onPress={request} loading={ask.isPending} full />
      ) : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('pv.exportSheet')}>
        <Txt variant="smallStrong" tone="textMuted">{t('pv.exportIncludes')}</Txt>
        {EXPORT_PARTS.map((part) => (
          <View key={part} style={styles.part}>
            <Icon name="checkmark" size={16} tone="accentText" />
            <Txt style={styles.flex}>{t(`pv.part.${part}` as MessageKey)}</Txt>
          </View>
        ))}
        <Note icon="info-outline">{t('pv.exportPreview')}</Note>
        <Button label={t('pv.exportDownload')} icon="download-outline" onPress={() => setOpen(false)} full size="lg" />
      </Sheet>
    </Card>
  );
}

function PeopleSheet({ what, list, onClose }: { what: null | 'blocked' | 'muted'; list: PersonRef[]; onClose: () => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const unhide = useUnhide();
  const undo = (p: PersonRef) => {
    if (!what) return;
    selectFeedback(lite);
    unhide.mutate({ id: p.id, what }, {
      onSuccess: () => useToast.getState().show(t(what === 'blocked' ? 'pv.unblocked' : 'pv.unmuted', { name: p.nickname }), 'done'),
      onError: () => useToast.getState().show(t('st.failed'), 'problem'),
    });
  };
  return (
    <Sheet visible={!!what} onClose={onClose} title={what === 'muted' ? t('pv.muted') : t('pv.blocked')}>
      <Txt variant="small" tone="textMuted">{what === 'muted' ? t('pv.mutedSub') : t('pv.blockedSub')}</Txt>
      {list.length ? (
        <ListGroup>
          {list.map((p) => (
            <View key={p.id} style={styles.person}>
              <Avatar name={p.nickname} size={36} />
              <View style={styles.flex}>
                <Txt variant="bodyStrong" numberOfLines={1}>{p.nickname}</Txt>
                {p.city ? <Txt variant="small" tone="textMuted" numberOfLines={1}>{cityLabel(p.city)}</Txt> : null}
              </View>
              <Button
                label={what === 'muted' ? t('pv.unmute') : t('pv.unblock')}
                variant="secondary"
                onPress={() => undo(p)}
                accessibilityLabel={`${what === 'muted' ? t('pv.unmute') : t('pv.unblock')}, ${p.nickname}`}
              />
            </View>
          ))}
        </ListGroup>
      ) : (
        <Txt tone="textMuted" align="center" style={styles.none}>{t('pv.none')}</Txt>
      )}
    </Sheet>
  );
}

function ClearSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const clear = useClearHistory();
  const go = () => {
    if (clear.isPending) return;
    clear.mutate(undefined, {
      onSuccess: () => { tapFeedback('medium', lite); useToast.getState().show(t('pv.history.done'), 'done'); onClose(); },
      onError: (err) => { const f = failureOf(err); useToast.getState().show(f.kind === 'suspended' || f.kind === 'offline' ? f.message : t('st.failed'), 'problem'); },
    });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pv.history.title')}>
      <Txt tone="textMuted">{t('pv.history.sheet')}</Txt>
      <Button label={t('pv.history.cta')} icon="history" onPress={go} loading={clear.isPending} full size="lg" />
      <Button label={t('pv.cancel')} variant="ghost" onPress={onClose} full />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  modes: { gap: space.xs },
  modeIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  modeIconOn: { backgroundColor: colors.accentSoft },
  exportHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  exportCard: { gap: space.sm },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 48 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotReady: { backgroundColor: colors.accent },
  dotWait: { backgroundColor: colors.warning },
  dotOff: { backgroundColor: colors.borderStrong },
  part: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: space.md, paddingVertical: 10 },
  none: { paddingVertical: space.lg },
});
