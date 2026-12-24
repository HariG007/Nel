import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { color as colors, palette, radius, space, text as typeScale, type TextVariant } from '@nel/shared';
import { useToast } from '../src/state/prefs';
import { photos } from '../src/lib/photos';
import { ServiceFailure } from '../src/services';
import {
  Icon, ICON_GLYPHS, type IconName, FeedPost, SproutStrip, Divider,
  MediaCard, StreakNudge, ActionCard, ComingSoonCard, SectionHeader, AddCard,
  Button, Card, Chip, DayScrubber, EmptyState, ErrorState, LoadingState, OfflineBanner, PartnerCard, PermissionState,
  Pill, PlantPhoto, ProgressBar, Row, Screen, Section, Segmented, Sheet, StatTile, StreakBars, Txt,
  Avatar, GlassPill, MetaChip, Panel, PhotoHero, PlantRow, TaskCard,
  CameraButton, CameraNote, CameraPill, GhostLayer, GuideFrame, ShutterButton,
  RoundButton, ListGroup, GroupRow, GroupLabel, SwitchRow,
} from '../src/ui';

const SWATCHES: Array<[string, string]> = [
  ['Pale beige', palette.beige100], ['White', palette.white], ['Black', palette.black], ['Magic Green', palette.green500],
  ['Deep green', palette.green700], ['Green tint', palette.green50], ['Lime (today)', palette.lime300], ['Amber', palette.amber500],
];

/** Staging only: every component in every state, so the design system can be reviewed on the phone. */
export default function Gallery() {
  const [seg, setSeg] = useState<'overview' | 'notes'>('overview');
  const [chip, setChip] = useState('micro');
  const [day, setDay] = useState(4);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sw, setSw] = useState(true);
  const toast = useToast((s) => s.show);

  return (
    <Screen underHeader withTabBar={false}>
      <Section title="App shell">
        <Txt variant="small" tone="textMuted">Round top-bar buttons, then a grouped list: rows 3 px apart, round outer corners, near-square inner ones.</Txt>
        <Row gap={8}>
          <RoundButton icon="menu" label="Menu (sample)" onPress={() => toast('Menu')} />
          <RoundButton icon="arrow-back" label="Back (sample)" onPress={() => toast('Back')} />
          <RoundButton icon="more" label="More (sample)" onPress={() => toast('More')} dot />
          <RoundButton icon="close" label="Close (sample)" onPress={() => toast('Close')} disabled />
        </Row>
        <GroupLabel text="Grouped list" />
        <ListGroup>
          <GroupRow icon="sparkles-outline" label="Opens a page" onPress={() => toast('Opened')} />
          <GroupRow icon="wallet-outline" label="With a value" value="120" onPress={() => toast('Opened')} />
          <GroupRow icon="inbox-outline" label="Not built yet" disabled trailing={<Pill label="Soon" />} />
          <SwitchRow icon="data-saver" label="A switch row" body="One plain-language line." value={sw} onChange={setSw} />
          <GroupRow icon="delete-outline" label="Destructive" sub="Says what happens" tone="danger" onPress={() => toast('Danger')} />
        </ListGroup>
      </Section>

      <Section title="Colours">
        <View style={styles.swatches}>
          {SWATCHES.map(([name, hex]) => (
            <View key={name} style={styles.swatch}>
              <View style={[styles.chipColor, { backgroundColor: hex }]} />
              <Txt variant="caption">{name}</Txt>
              <Txt variant="caption" tone="textMuted">{hex}</Txt>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Type">
        {(Object.keys(typeScale) as TextVariant[]).map((v) => (
          <Txt key={v} variant={v}>{v === 'hero' ? '24' : `${v}: Fresh dhania in a week`}</Txt>
        ))}
      </Section>

      <Section title="Buttons">
        <Button label="Snap now" icon="camera" full onPress={() => toast('Primary')} />
        <Button label="Start 7-day free trial" variant="accent" full onPress={() => toast('Accent')} />
        <Row wrap gap={8}>
          <Button label="See plant" variant="secondary" onPress={() => toast('Secondary')} />
          <Button label="Not now" variant="ghost" onPress={() => toast('Ghost')} />
          <Button label="Delete" variant="danger" onPress={() => toast('Danger')} />
        </Row>
        <Row wrap gap={8}>
          <Button label="Saving" loading={busy} onPress={() => { setBusy(true); setTimeout(() => setBusy(false), 1500); }} />
          <Button label="Disabled" disabled onPress={() => undefined} />
        </Row>
      </Section>

      <Section title="Pills and chips">
        <Row wrap gap={6}>
          <Pill label="Snap today" tone="today" />
          <Pill label="On track" tone="accent" />
          <Pill label="Streak at risk" tone="warning" />
          <Pill label="Rejected" tone="danger" />
          <Pill label="Partner" tone="dark" />
          <Pill label="Bengaluru" icon="location-outline" />
        </Row>
        <Row wrap gap={8}>
          {[['micro', 'Microgreens'], ['greens', 'Leafy greens'], ['herbs', 'Herbs']].map(([k, l]) => (
            <Chip key={k} label={l ?? ''} selected={chip === k} onPress={() => setChip(k ?? '')} />
          ))}
        </Row>
        <Segmented value={seg} onChange={setSeg} options={[{ key: 'overview', label: 'Overview' }, { key: 'notes', label: 'Notes' }]} />
      </Section>

      <Section title="Numbers and charts">
        <Row gap={12}>
          <StatTile label="Streak" value="12" unit="days" delta={{ text: '3 this week', up: true }} />
          <StatTile label="Moisture" value="31" unit="%" delta={{ text: '4%', up: false }} tone="tinted" />
        </Row>
        <Card>
          <Txt variant="small" tone="textMuted">Day 4 of 8</Txt>
          <ProgressBar value={0.5} label="Day 4 of 8" />
        </Card>
        <Card>
          <Txt variant="bodyStrong">Streak history</Txt>
          <StreakBars label="Streak history sample" values={[1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]} />
        </Card>
        <Card>
          <Txt variant="bodyStrong">Day {day}</Txt>
          <DayScrubber total={25} selected={day} today={12} onSelect={setDay} />
        </Card>
      </Section>

      <Section title="Home pieces">
        <View style={styles.heroBox}>
          <PhotoHero source={photos.hero} height={220} topInset={0}>
            <Row><GlassPill icon="location-outline" label="Bengaluru, India" /><View style={{ flex: 1 }} /><Avatar name="Suresh" /></Row>
            <Txt variant="hero" tone="textOnPrimary">12</Txt>
            <GlassPill icon="snow-outline" label="1 Freeze" />
          </PhotoHero>
        </View>
        <Row gap={12}>
          <TaskCard time="By 11:59 PM" title="Snap your Mustard" status="progress" active onPress={() => toast('Task')} />
          <TaskCard time="6:00 PM" title="Mist the tray" status="todo" onPress={() => toast('Task')} />
        </Row>
        <Panel>
          <PlantRow source={photos.coriander} title="Coriander" subtitle="Day 3 of 25" badge={<Pill label="Done today" tone="accent" />} meta={<><MetaChip icon="calendar-outline" label="22 days to harvest" /><MetaChip icon="sparkles-outline" label="9 cheers" /></>} onPress={() => toast('Row')} />
        </Panel>
      </Section>

      <Section title="Icons">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {(Object.keys(ICON_GLYPHS) as IconName[]).map((n) => (
            <View key={n} style={{ width: 72, alignItems: 'center', gap: 4 }}>
              <Icon name={n} size={26} />
              <Txt variant="caption" tone="textMuted" align="center" numberOfLines={2}>{n}</Txt>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Feed pieces (flat)">
        <SproutStrip label="Sprouts" items={[{ id: 'a', name: 'Karthik', source: photos.micro1 }, { id: 'b', name: 'Arjun', source: photos.coriander, seen: true }]} onOpen={() => toast('Sprout')} />
        <Divider inset={false} />
        <FeedPost
          grower="Karthik" place="Bengaluru · Within 10 km" live="Live · 7:40 am" source={photos.micro1} photoLabel="Karthik's mustard"
          title="Mustard microgreens" dayLabel="Day 5 of 8" progress={5 / 8} progressLabel="3 days to harvest"
          cheersLabel="18 cheers"
          reactions={[{ key: 'mist', label: 'Mist it', emoji: '\u{1F4A7}' }, { key: 'sprout', label: 'Sprout power', emoji: '\u{1F331}' }]}
          picked="mist" onReact={() => toast('Cheer')} cheerLabel="Cheer" cheeredLabel={(n) => `Cheered: ${n}`}
          growLabel="Grow this too" onGrow={() => toast('Grow')} onOpenGrower={() => toast('Grower')}
        />
      </Section>

      <Section title="Explore pieces">
        <SectionHeader title="Growing now" onOpen={() => toast('Section opened')} />
        <MediaCard width={280} source={photos.micro1} title="Mustard microgreens" lines={['Day 4 of 8 · Microgreens', 'Mist twice']} badge={{ label: 'Snap today', tone: 'accent' }} corner={{ icon: 'camera', label: 'Snap now', onPress: () => toast('Camera') }} onPress={() => toast('Card')} />
        <MediaCard width={280} source={photos.herb} title="Tulsi (holy basil)" lines={['About 30 days · Herb', 'Unlocks at 500 XP or 1 harvest']} locked onPress={() => toast('Locked')} />
        <AddCard width={280} label="Start a plant" sub="1 free slot" onPress={() => toast('Start')} />
        <StreakNudge title="Keep your 4-day streak" body="Snap before 11:59 pm · 6 h 12 min left" left={0.26} onPress={() => toast('Snap')} />
        <StreakNudge title="Your 4-day streak is safe" body="All snaps done for today" left={1} safe />
        <ActionCard icon="snow" title="Streak freezes" body="A freeze covers one missed day for you" accent="1 freeze ready" action="Learn more" onPress={() => toast('Freezes')} />
        <ComingSoonCard icon="bulb-outline" title="More plants are on the way" body="Harvest your first plants to unlock tulsi." />
      </Section>

      <Section title="Cards">
        <Card><Txt variant="bodyStrong">Plain card</Txt><Txt tone="textMuted">White, soft shadow, 24 px corners.</Txt></Card>
        <Card tone="tinted"><Txt variant="bodyStrong">Tinted card</Txt><Txt tone="textMuted">Good news, streak milestones.</Txt></Card>
        <Card tone="today"><Txt variant="bodyStrong">Today card</Txt><Txt>Lime is used only for today.</Txt></Card>
        <Card padded={false}>
          <PlantPhoto source={photos.micro1} label="Sample plant photo">
            <Txt variant="bodyStrong">Frosted card over a photo</Txt>
            <Txt variant="small" tone="textMuted">Used for grower names on Today's Sprouts.</Txt>
          </PlantPhoto>
        </Card>
        <PartnerCard partner="GreenLeaf Seeds (sample)" text="Seeds and coco-peat for Coriander" onBuy={() => toast('Opens partner page')} onNotInterested={() => toast('Not shown again today')} onHide={() => toast('Partner hidden')} />
      </Section>

      <Section title="Camera pieces (dark surface)">
        <View style={styles.cam}>
          <Image source={photos.micro2} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <GhostLayer source={photos.micro1} />
          <View style={[StyleSheet.absoluteFill, styles.camLayer]}>
            <View style={styles.camBar}>
              <CameraButton icon="close" label="Close" onPress={() => toast('Close')} />
              <View style={styles.camMid}><CameraPill label="Mustard microgreens" sub="Day 6 of 9" onPress={() => toast('Pick plant')} /></View>
              <CameraButton icon="eye" label="Outline" selected onPress={() => toast('Outline')} />
            </View>
            <Row wrap gap={6}>
              <CameraPill icon="lock-closed-outline" label="Live camera only" />
              <CameraPill tone="today" icon="sunny" label="Double XP" />
            </Row>
            <GuideFrame dashed={false} />
            <CameraNote sub="Bright spot · Hold steady">Line your plant up with yesterday's outline.</CameraNote>
            <Row gap={24}>
              <ShutterButton holding={false} durationMs={3000} label="Hold to take your snap" hint="Hold for 3 seconds" status="Hold for 3 seconds" onHoldStart={() => undefined} onHoldEnd={() => undefined} onActivate={() => toast('Activate')} />
              <ShutterButton holding durationMs={3000} label="Holding" hint="" status="Keep holding… 2" onHoldStart={() => undefined} onHoldEnd={() => undefined} onActivate={() => undefined} />
            </Row>
          </View>
        </View>
      </Section>

      <Section title="States">
        <OfflineBanner />
        <LoadingState rows={1} />
        <Card tone="outline"><EmptyState title="Your garden is empty" body="Start a plant to begin your own streak." action={{ label: 'Start a plant', onPress: () => toast('Empty action') }} /></Card>
        <Card tone="outline"><ErrorState failure={new ServiceFailure('server', 'Server error', true)} onRetry={() => toast('Retry')} /></Card>
        <Card tone="outline"><ErrorState failure={new ServiceFailure('offline', 'Offline', true)} onRetry={() => toast('Retry')} /></Card>
        <Card tone="outline"><ErrorState failure={new ServiceFailure('suspended', 'Your account is paused while we review a report.', false)} onRetry={() => undefined} /></Card>
        <Card tone="outline"><PermissionState kind="camera" /></Card>
      </Section>

      <Section title="Overlays">
        <Row wrap gap={8}>
          <Button label="Open sheet" variant="secondary" onPress={() => setSheet(true)} />
          <Button label="Show toast" variant="secondary" onPress={() => toast('Cheer sent to Karthik')} />
        </Row>
      </Section>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Cheer Karthik's mustard">
        <Row wrap gap={8}>
          <Chip label="Sprout" selected onPress={() => undefined} />
          <Chip label="Sunshine" onPress={() => undefined} />
          <Chip label="Water drop" onPress={() => undefined} />
        </Row>
        <Button label="Send cheer" full onPress={() => { setSheet(false); toast('Cheer sent'); }} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cam: { height: 560, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.cameraBg },
  camLayer: { padding: space.md, gap: space.sm, alignItems: 'stretch' },
  camBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  camMid: { flex: 1, alignItems: 'center' },
  heroBox: { borderRadius: 28, overflow: 'hidden' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  swatch: { width: '22%', minWidth: 72, gap: 2 },
  chipColor: { height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
});
