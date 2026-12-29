import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  pickSponsor, sponsorEligible, sponsorPageUrl, sponsorVerified, type Sponsor, type SponsorBanner, type SponsorViewer,
} from '../src/domain/sponsors.ts';
import { sampleSponsorBanners, sampleSponsors } from '../src/services/mock/data.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// Sponsor banners (founder, 29 Dec 2026): verified brands only, shown to the growers they chose, one at a time.

const TODAY = '2026-12-29';
const viewer = (o: Partial<SponsorViewer> = {}): SponsorViewer => ({
  userId: 'u_me', city: 'Bengaluru', role: 'grower', growing: ['mustard', 'coriander'], partnerSuggestions: true, hiddenSponsors: [], ...o,
});
const sp = (id: string) => sampleSponsors.find((s) => s.id === id)!;
const bn = (id: string) => sampleSponsorBanners.find((b) => b.id === id)!;

test('a brand shows only with a fitting certificate, no harmful chemicals and a check within a year', () => {
  const ok = sp('sp_mann');
  assert.ok(sponsorVerified(ok, TODAY));
  assert.equal(sponsorVerified(sp('sp_old'), TODAY), false);
  const bad: Array<Partial<Sponsor>> = [
    { certificate: null },
    { certificate: { kind: 'fco', number: '  ' } },
    { noHarmfulChemicals: false },
    { checkedOn: null },
    { checkedOn: '2027-01-05' },
    { checkedOn: '2025-12-29' },
    { certificate: { kind: 'lab', number: 'X1' } }, // fertiliser needs FCO or organic
    { kind: 'pesticide' as Sponsor['kind'] },
  ];
  for (const b of bad) assert.equal(sponsorVerified({ ...ok, ...b }, TODAY), false, JSON.stringify(b));
  assert.ok(sponsorVerified({ ...ok, checkedOn: '2025-12-30' }, TODAY));
});

test('targeting: city, plants growing now, role, dates, slot, the setting and hidden brands', () => {
  const b = bn('b_mann');
  const s = sp('sp_mann');
  assert.ok(sponsorEligible(b, s, viewer(), 'garden', TODAY));
  assert.ok(sponsorEligible(b, s, viewer(), 'watch', TODAY));
  assert.equal(sponsorEligible(b, s, viewer({ city: 'Mysuru' }), 'garden', TODAY), false);
  assert.equal(sponsorEligible(b, s, viewer({ city: null }), 'garden', TODAY), false);
  assert.equal(sponsorEligible(b, s, viewer({ growing: ['mustard'] }), 'garden', TODAY), false);
  assert.equal(sponsorEligible(b, s, viewer({ partnerSuggestions: false }), 'garden', TODAY), false);
  assert.equal(sponsorEligible(b, s, viewer({ hiddenSponsors: ['sp_mann'] }), 'garden', TODAY), false);
  assert.equal(sponsorEligible({ ...b, endsOn: '2026-12-28' }, s, viewer(), 'garden', TODAY), false);
  assert.equal(sponsorEligible({ ...b, startsOn: '2026-12-30' }, s, viewer(), 'garden', TODAY), false);
  assert.equal(sponsorEligible({ ...b, target: { roles: ['watcher'] } }, s, viewer(), 'garden', TODAY), false);
  assert.equal(sponsorEligible(bn('b_coco'), sp('sp_coco'), viewer(), 'garden', TODAY), false);
  // A banner naming another brand's id never borrows its paperwork.
  assert.equal(sponsorEligible({ ...b, sponsorId: 'sp_old' }, s, viewer(), 'garden', TODAY), false);
  assert.equal(sponsorEligible(bn('b_old'), sp('sp_old'), viewer(), 'garden', TODAY), false);
});

test('one banner a slot: the most specific wins, the pick is stable for the day, none when nothing fits', () => {
  const pick = (v: SponsorViewer, slot: 'garden' | 'watch', day = TODAY) => pickSponsor(sampleSponsorBanners, sampleSponsors, v, slot, day)?.banner.id ?? null;
  // Mustard and coriander in Bengaluru: Mannvasam (plants + city) beats Vithai (plants only).
  assert.equal(pick(viewer(), 'garden'), 'b_mann');
  assert.equal(pick(viewer({ growing: ['mustard'] }), 'garden'), 'b_vithai');
  assert.equal(pick(viewer({ growing: [] }), 'garden'), null);
  assert.equal(pick(viewer(), 'watch'), 'b_mann');
  assert.equal(pick(viewer({ growing: [] }), 'watch'), 'b_coco');
  assert.equal(pick(viewer({ partnerSuggestions: false }), 'watch'), null);
  // Equal banners rotate by person and day, but stay put within a day.
  const twins: SponsorBanner[] = ['x1', 'x2', 'x3'].map((id) => ({ ...bn('b_coco'), id }));
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const v = viewer({ userId: `u_${i}`, growing: [] });
    const a = pickSponsor(twins, sampleSponsors, v, 'watch', TODAY)!.banner.id;
    assert.equal(pickSponsor(twins, sampleSponsors, v, 'watch', TODAY)!.banner.id, a);
    seen.add(a);
  }
  assert.equal(seen.size, 3);
  assert.equal(pickSponsor([], sampleSponsors, viewer(), 'garden', TODAY), null);
});

test('the website link is built from a safe slug, and only once the site is live', () => {
  assert.equal(sponsorPageUrl(sp('sp_mann')), null);
  assert.equal(sponsorPageUrl(sp('sp_mann'), true), 'https://nel.app/partners/mannvasam-organics');
  for (const page of ['../x', 'a/b', 'A-b', 'a--b', '-a', 'a b', 'x'.repeat(61), 'evil.com']) assert.equal(sponsorPageUrl({ page }, true), null, page);
});

test('the service picks for the grower and remembers a hidden brand', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-29T05:00:00.000Z') });
  const g = await s.getSponsor('garden');
  assert.ok(g.ok && g.data);
  const id = g.data.sponsor.id;
  const h = await s.hideSponsor(id);
  assert.ok(h.ok && h.data.hidden.includes(id));
  const again = await s.getSponsor('garden');
  assert.ok(again.ok && again.data?.sponsor.id !== id);
  const bad = await s.hideSponsor('nope');
  assert.ok(!bad.ok);
  const empty = await createMockService({ latencyMs: 0, scenario: 'empty' }).getSponsor('watch');
  assert.ok(empty.ok && empty.data === null);
});
