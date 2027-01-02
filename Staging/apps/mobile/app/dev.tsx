import { useQueryClient } from '@tanstack/react-query';
import { DAY_PHASES, LOCALES, LOCALE_LABEL, SKY_WEATHERS, getPlant, type Scenario } from '@nel/shared';
import { router } from 'expo-router';
import { devAdjustCredits, devExport, devPollPrompt, devSetVersions, devSky, devSkyTemp, devSteps, devStreakStory, devWeatherPause, service, useMe } from '../src/services';
import { useSkyPreview } from '../src/state/skyPreview';
import { saveThemeHint } from '../src/theme/hint';
import { reloadApp } from '../src/theme/ThemeSync';
import { useSession } from '../src/state/session';
import { useSplashPreview } from '../src/state/splashPreview';
import { useQueue } from '../src/state/queue';
import { useSavedInsights } from '../src/state/insights';
import { usePartners } from '../src/state/partners';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { revealSession } from '../src/state/reveal';
import { Button, Card, Chip, Row, Screen, Section, Txt } from '../src/ui';
import { setWaterButtons, setWaterGL, useWaterButtons, useWaterGLOn } from '../src/ui/WaterButton';

const SCENARIOS: Array<{ key: Scenario; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'slow', label: 'Loading' },
  { key: 'empty', label: 'Empty' },
  { key: 'error', label: 'Error' },
  { key: 'offline', label: 'Offline' },
  { key: 'suspended', label: 'Account paused' },
  { key: 'maintenance', label: 'Maintenance' },
];

/** Staging only: flips sample-data states and accessibility settings on the phone. Removed from production builds in Phase 8. */
export default function DevPanel() {
  const qc = useQueryClient();
  const water = useWaterButtons();
  const skyPhase = useSkyPreview((s) => s.phase);
  const waterGL = useWaterGLOn();
  const p = usePrefs();
  const t = useT();
  const partners = usePartners();
  const me = useMe();
  return (
    <Screen underHeader withTabBar={false}>
      <Txt tone="textMuted">Changes apply to every screen right away. Go back and look at My Garden, Watch and Profile.</Txt>
      <Section title="Sample data state">
        <Row wrap gap={8}>
          {SCENARIOS.map((s) => <Chip key={s.key} label={s.label} selected={p.scenario === s.key} onPress={() => p.setScenario(s.key)} />)}
        </Row>
      </Section>
      <Section title="Preview time (IST)">
        <Row wrap gap={8}>
          <Chip label="Now" selected={p.clock === 'now'} onPress={() => p.setClock('now')} />
          <Chip label="7:30 am" icon="sunny" selected={p.clock === 'morning'} onPress={() => p.setClock('morning')} />
          <Chip label="9:30 pm" icon="flame-outline" selected={p.clock === 'evening'} onPress={() => p.setClock('evening')} />
        </Row>
        <Txt variant="small" tone="textMuted">Pretends it is that time today, to see the Morning Window double XP and the streak-at-risk states.</Txt>
      </Section>
      <Section title="Language">
        <Row wrap gap={8}>
          {LOCALES.map((l) => <Chip key={l} label={LOCALE_LABEL[l]} selected={p.locale === l} onPress={() => p.setLocale(l)} />)}
        </Row>
        <Txt variant="small" tone="textMuted">Tamil and Kannada are draft translations until native speakers review them.</Txt>
      </Section>
      <Section title="Accessibility">
        <Row wrap gap={8}>
          <Chip label="Large text" icon="text-outline" selected={p.largeText} onPress={() => p.setLargeText(!p.largeText)} />
          <Chip label="Lite mode" icon="flash-off-outline" selected={p.lite} onPress={() => p.setLite(!p.lite)} />
          <Chip label="Sounds" selected={p.sound} onPress={() => p.setSound(!p.sound)} />
        </Row>
      </Section>
      <Section title={t('dev.dataSaver')}>
        <Row wrap gap={8}>
          <Chip label={t('dev.dataSaver')} icon="data-saver" selected={p.dataSaver} onPress={() => p.setDataSaver(!p.dataSaver)} />
          <Chip label={t('dev.cellular')} icon="wifi-off-outline" selected={p.pretendCellular} onPress={() => p.setPretendCellular(!p.pretendCellular)} />
        </Row>
        <Txt variant="small" tone="textMuted">Data saver shows stills in Today's Sprouts and autoplays only on wifi. Settings gets the switch in Part 28.</Txt>
      </Section>
      <Section title="Account">
        <Row wrap gap={8}>
          {(['public', 'followers'] as const).map((mode) => (
            <Chip
              key={mode}
              label={mode === 'public' ? 'Public' : 'Followers-only'}
              icon={mode === 'public' ? 'people-outline' : 'lock-closed'}
              selected={me.data?.privacy === mode}
              onPress={() => {
                service.setPrivacy(mode).then(() => qc.invalidateQueries()).catch(() => undefined);
              }}
            />
          ))}
        </Row>
        <Txt variant="small" tone="textMuted">Followers-only shows the sample follow requests on the Following page (the people button on Watch). Settings gets the switch in Part 28.</Txt>
        <Row wrap gap={8}>
          <Chip label="Show one-time tips again" icon="info-outline" selected={false} onPress={() => { p.resetTips(); useToast.getState().show('One-time tips will show again'); }} />
          <Chip label={t('wl.dev.neg')} icon="shield-outline" selected={false} onPress={() => { devAdjustCredits(-200, 'Preview correction', qc); useToast.getState().show('Correction applied: −200'); }} />
          <Chip label={t('wl.dev.fix')} icon="replay" selected={false} onPress={() => { devAdjustCredits(200, 'Preview correction cleared', qc); useToast.getState().show('Correction cleared: +200'); }} />
          <Chip label="Update: none" icon="checkmark" selected={false} onPress={() => { devSetVersions('0.1.0', '0.1.0', qc); useToast.getState().show('This version is the latest'); }} />
          <Chip label="Update: optional" icon="download-outline" selected={false} onPress={() => { devSetVersions('0.1.0', '0.2.0', qc); useToast.getState().show('A newer version is out'); }} />
          <Chip label="Update: required" icon="download-outline" selected={false} onPress={() => { devSetVersions('0.2.0', '0.2.0', qc); }} />
          <Chip label="Water buttons" icon="water-outline" selected={water} onPress={() => setWaterButtons(!water)} />
          <Chip label="Water GL (reference engine)" icon="water" selected={waterGL} onPress={() => setWaterGL(!waterGL)} />
          <Chip label="Weather pause: on" icon="rainy-outline" selected={false} onPress={() => { devWeatherPause(true, qc); useToast.getState().show('A cyclone pause covers your city for 3 days'); }} />
          <Chip label="Weather pause: off" icon="sunny-outline" selected={false} onPress={() => { devWeatherPause(false, qc); useToast.getState().show('No weather pause'); }} />
          {/* Step by step (founder, 2 Jan 2027): act as a new grower, a few snaps in, or with every step open. */}
          <Chip label="Steps: new grower" icon="lock-closed" selected={false} onPress={() => { devSteps('new', qc); useToast.getState().show('Steps: a new grower, no snaps yet'); }} />
          {[1, 3, 5].map((n) => (
            <Chip key={n} label={`Steps: ${n} snaps`} icon="lock-closed" selected={false} onPress={() => { devSteps(n, qc); useToast.getState().show(`Steps: ${n} snap days`); }} />
          ))}
          <Chip label="Steps: all open" icon="lock-closed" selected={false} onPress={() => { devSteps('all', qc); useToast.getState().show('Steps: everything open'); }} />
          {/* My Garden's sky (founder, 2 Jan 2027): force the weather and the time of day to check each state. */}
          {SKY_WEATHERS.map((w) => (
            <Chip key={w} label={`Sky: ${w}`} icon="rainy-outline" selected={false} onPress={() => { devSky(w, qc); useToast.getState().show(`Sky over your city: ${w}`); }} />
          ))}
          <Chip label="Theme: night now" icon="sunny-outline" selected={false} onPress={() => { saveThemeHint({ force: 'dark' }); reloadApp(); }} />
          <Chip label="Theme: day now" icon="sunny-outline" selected={false} onPress={() => { saveThemeHint({ force: 'light' }); reloadApp(); }} />
          <Chip label="Theme: follow the sun" icon="sunny-outline" selected={false} onPress={() => { saveThemeHint({ force: null }); reloadApp(); }} />
          <Chip label="Sky: sample" icon="rainy-outline" selected={false} onPress={() => { devSky(null, qc); useToast.getState().show('Sky follows the sample reading'); }} />
          {DAY_PHASES.map((ph) => (
            <Chip key={ph} label={`Sky time: ${ph}`} icon="sunny-outline" selected={skyPhase === ph} onPress={() => useSkyPreview.getState().set(ph)} />
          ))}
          <Chip label="Sky time: the sun" icon="sunny-outline" selected={skyPhase === null} onPress={() => useSkyPreview.getState().set(null)} />
          <Chip label={t('pl.dev.prompt')} icon="checklist-outline" selected={false} onPress={() => { devPollPrompt(true, qc); useToast.getState().show('The poll card is due in My Garden'); }} />
          <Chip label={t('pv.dev.ready')} icon="download-outline" selected={false} onPress={() => { devExport('ready', qc); useToast.getState().show('Data export is ready'); }} />
          <Chip label={t('pv.dev.expired')} icon="hourglass-outline" selected={false} onPress={() => { devExport('expired', qc); useToast.getState().show('Data export link ran out'); }} />
          <Chip label={t('rv.replay')} icon="leaderboard-outline" selected={false} onPress={() => { revealSession.reset(); useToast.getState().show(t('rv.replayed'), 'done'); }} />
        </Row>
      </Section>
      <Section title="Streak splash (next snap)">
        <Row wrap>
          <Chip label="Keeps going" icon="flame-outline" selected={false} onPress={() => { devStreakStory('continue', qc); useToast.getState().show('Last snap yesterday. Take a snap to see it'); }} />
          <Chip label="Freeze saves a day" icon="snow-outline" selected={false} onPress={() => { devStreakStory('freeze', qc); useToast.getState().show('Missed yesterday, one freeze left. Take a snap'); }} />
          <Chip label="Streak ends" icon="refresh" selected={false} onPress={() => { devStreakStory('broken', qc); useToast.getState().show('Missed 2 days, no freeze. Take a snap'); }} />
          <Chip label="Streak breaks (repairable)" icon="play-circle-outline" selected={false} onPress={() => { devStreakStory('repair', qc); useToast.getState().show('Missed yesterday, no freeze. Repair it on the streak page'); }} />
          <Chip label="Next splash colour" icon="sparkles-outline" selected={false} onPress={() => { useSplashPreview.getState().next(); useToast.getState().show('The next splash uses the next colour'); }} />
          <Chip label="Back from a pause" icon="trending-up" selected={false} onPress={() => { devStreakStory('pause', qc); useToast.getState().show('The last 2 days were paused. Take a snap'); }} />
        </Row>
      </Section>
      <Section title="Harvest">
        <Row wrap>
          <Chip
            label={t('dev.harvestDay')}
            icon="scissors-outline"
            selected={false}
            onPress={() => {
              // Your own garden (onboarding makes new plants): mustard if you grow it, else the first plant.
              service.getGarden().then((r) => {
                const g = r.ok ? r.data.find((x) => x.plantId === 'mustard') ?? r.data[0] : undefined;
                if (!g) { useToast.getState().show('No growing plant to move'); return; }
                service.devSetDay(g.id, getPlant(g.plantId).cycle.min);
                qc.invalidateQueries().catch(() => undefined);
                useToast.getState().show(`${getPlant(g.plantId).name.en} is on its harvest day`);
              }).catch(() => undefined);
            }}
          />
          {/* Care nudges (founder, 2 Jan 2027): a plant on Day 3 for "Is this normal?", heat, and both shown again. */}
          <Chip
            label="Care: a plant on Day 3"
            icon="leaf"
            selected={false}
            onPress={() => {
              service.getGarden().then((r) => {
                const g = r.ok ? r.data.find((x) => x.plantId === 'mustard') ?? r.data[0] : undefined;
                if (!g) { useToast.getState().show('No growing plant to move'); return; }
                service.devSetDay(g.id, 3);
                qc.invalidateQueries().catch(() => undefined);
                useToast.getState().show(`${getPlant(g.plantId).name.en} is on Day 3`);
              }).catch(() => undefined);
            }}
          />
          <Chip label="Care: heat 38°" icon="sunny-outline" selected={false} onPress={() => { devSkyTemp(38, qc); useToast.getState().show('Sky: 38° over your city'); }} />
          <Chip label="Care: sample heat" icon="sunny-outline" selected={false} onPress={() => { devSkyTemp(null, qc); useToast.getState().show('Sky temperature follows the sample'); }} />
          <Chip label="Care: show tips again" icon="leaf" selected={false} onPress={() => { usePrefs.setState({ alertsClosed: [], notesHidden: [] }); useToast.getState().show('Care tips will show again'); }} />
        </Row>
        <Txt variant="small" tone="textMuted">Moves your mustard (or your first plant) to its earliest harvest day, keeping today's snap, so the harvest flow can be tried.</Txt>
      </Section>
      <Section title="Feature flags">
        <Row wrap>
          <Chip label={t('dev.partnerFlag')} icon="gift-outline" selected={partners.flag} onPress={() => partners.setFlag(!partners.flag)} />
        </Row>
        <Txt variant="small" tone="textMuted">Sponsored cards also need Show partner suggestions on in Settings. Off by default until the retention goals are met (PRD 22.7).</Txt>
      </Section>
      <Card tone="outline">
        <Txt variant="bodyStrong">Reset sample data</Txt>
        <Txt variant="small" tone="textMuted">Puts the sample garden, profile and feed back to the start.</Txt>
        <Button
          label="Reset"
          variant="secondary"
          onPress={() => {
            service.reset();
            useQueue.getState().reset();
            useSavedInsights.getState().reset();
            usePartners.getState().reset();
            p.setScenario('normal');
            p.setClock('now');
            qc.invalidateQueries().catch(() => undefined);
            useToast.getState().show('Sample data reset', 'done');
          }}
        />
      </Card>
      <Card tone="outline">
        <Txt variant="bodyStrong">First launch</Txt>
        <Txt variant="small" tone="textMuted">Signs out and starts again from Choose your language, the way a new user sees the app.</Txt>
        <Button
          label="Restart first launch"
          variant="secondary"
          onPress={() => {
            service.reset();
            p.setScenario('normal');
            p.setClock('now');
            qc.clear();
            useQueue.getState().reset();
            useSavedInsights.getState().reset();
            usePartners.getState().reset();
            p.setNotif({ state: 'unasked', day: null });
            useSession.getState().reset();
            router.replace('/onboarding');
          }}
        />
      </Card>
    </Screen>
  );
}
