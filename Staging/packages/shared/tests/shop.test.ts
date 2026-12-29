import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanShop, filterShop, isSafeShopImage, isSafeShopUrl, shopPlantsOf, isShopTag, searchShop, SHOP_CATEGORIES, shopCategoriesOf, shopPicksFor, shopUrl, type ShopProduct,
} from '../src/domain/shop.ts';
import { sampleShop, SHOP_TAG } from '../src/services/mock/data.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { PLANTS } from '../src/domain/plants.ts';

// Grow shop (founder, 29 Dec 2026): Amazon links built here, never taken whole from the server; no prices anywhere.

test('only https links to Amazon India hosts may leave the app', () => {
  assert.ok(isSafeShopUrl('https://www.amazon.in/dp/B0ABCDEF12?tag=nelgrows-21'));
  assert.ok(isSafeShopUrl('https://amzn.to/3xYz'));
  for (const bad of [
    'http://www.amazon.in/dp/B0ABCDEF12',
    'https://www.amazon.in.evil.com/dp/x',
    'https://evil.com/?u=https://www.amazon.in',
    'https://user@www.amazon.in/dp/x',
    'https://www.amazon.in:8443/dp/x',
    'https://WWW.AMAZON.IN/dp/x',
    'https://www.amazon.in/dp/x#frag',
    'https://www.amazon.in/dp/ x',
    'https://www.amazon.in\\@evil.com',
    'javascript:alert(1)',
    'intent://www.amazon.in#Intent;end',
    'https://www.amazon.com/dp/x',
    `https://www.amazon.in/${'a'.repeat(2100)}`,
  ]) assert.equal(isSafeShopUrl(bad), false, bad);
});

test('links carry the tag; bad ASINs, search words or tags give no link', () => {
  assert.equal(shopUrl({ kind: 'dp', asin: 'B0ABCDEF12' }, SHOP_TAG), `https://www.amazon.in/dp/B0ABCDEF12?tag=${SHOP_TAG}`);
  assert.equal(shopUrl({ kind: 'search', q: '  cocopeat   block ' }, SHOP_TAG), `https://www.amazon.in/s?k=cocopeat%20block&tag=${SHOP_TAG}`);
  assert.equal(shopUrl({ kind: 'search', q: 'a&tag=someone-else-21#x' }, SHOP_TAG), `https://www.amazon.in/s?k=a%26tag%3Dsomeone-else-21%23x&tag=${SHOP_TAG}`);
  assert.equal(shopUrl({ kind: 'dp', asin: '../evil' }, SHOP_TAG), null);
  assert.equal(shopUrl({ kind: 'dp', asin: 'b0abcdef12' }, SHOP_TAG), null);
  assert.equal(shopUrl({ kind: 'search', q: '   ' }, SHOP_TAG), null);
  assert.equal(shopUrl({ kind: 'search', q: 'x'.repeat(61) }, SHOP_TAG), null);
  assert.equal(shopUrl({ kind: 'dp', asin: 'B0ABCDEF12' }, 'nel&x=1-21'), null);
  assert.equal(isShopTag('nelgrows-20'), false);
  assert.equal(isShopTag(SHOP_TAG), true);
});

test('a bad row is dropped, never breaking the shop', () => {
  const good = sampleShop[0]!;
  const rows = [
    good,
    { ...good },
    { ...good, id: 'x1', category: 'guns' },
    { ...good, id: 'x2', link: { kind: 'dp', asin: 'nope' } },
    { ...good, id: 'x3', name: { en: '', ta: '', kn: '' } },
    null,
  ] as unknown as ShopProduct[];
  assert.deepEqual(cleanShop(rows, SHOP_TAG).map((p) => p.id), [good.id]);
  assert.deepEqual(cleanShop(sampleShop, 'bad tag'), []);
});

test('the sample catalogue is whole: every row valid, every category stocked, names in three languages', () => {
  assert.equal(cleanShop(sampleShop, SHOP_TAG).length, sampleShop.length);
  assert.deepEqual(shopCategoriesOf(sampleShop), [...SHOP_CATEGORIES]);
  for (const p of sampleShop) {
    assert.ok(p.name.en && p.name.ta && p.name.kn, p.id);
    assert.ok(!/₹|rs\.?\s?\d|price|offer|discount|%/i.test(p.name.en), `no price talk: ${p.id}`);
  }
});

test('search finds by name, category word and any plant name; the category narrows it', () => {
  const ids = (q: string, c: Parameters<typeof searchShop>[2] = 'all') => searchShop(sampleShop, q, c).map((p) => p.id);
  assert.ok(ids('cocopeat').includes('so_coco'));
  // A plant's Tamil word in English letters finds its seeds and its kit.
  const kothamalli = ids('kothamalli');
  assert.ok(kothamalli.includes('s_coriander') && kothamalli.includes('k_herb'));
  // Tamil and Kannada names.
  assert.ok(ids('கடுகு').includes('s_mustard'));
  assert.ok(ids('ಸಾಸಿವೆ').includes('s_mustard'));
  assert.ok(ids('fertilizer').every((id) => sampleShop.find((p) => p.id === id)!.category === 'feed'));
  assert.deepEqual(ids('seeds', 'kits'), ids('seeds').filter((id) => id.startsWith('k_')));
  assert.equal(ids('', 'tools').length, sampleShop.filter((p) => p.category === 'tools').length);
  assert.deepEqual(ids('zzzz'), []);
  // A huge query is cut, not run whole.
  assert.doesNotThrow(() => searchShop(sampleShop, 'a'.repeat(100_000)));
  // The chip's label in the app's language matches too.
  assert.ok(searchShop(sampleShop, 'விதை', 'all', { seeds: 'விதைகள்' }).some((p) => p.category === 'seeds'));
});

test('picks for a plant: its kit, its seeds, then something to grow it in; one per category, at most 3', () => {
  assert.deepEqual(shopPicksFor(sampleShop, 'mustard').map((p) => p.id), ['k_micro', 's_mustard', 'so_coco']);
  assert.deepEqual(shopPicksFor(sampleShop, 'coriander').map((p) => p.id), ['k_herb', 's_coriander', 'so_mix']);
  assert.deepEqual(shopPicksFor(sampleShop, 'moong').map((p) => p.id), ['s_moong', 'so_coco', 'w_spray']);
  for (const pl of PLANTS) {
    const picks = shopPicksFor(sampleShop, pl.id);
    assert.ok(picks.length <= 3, pl.id);
    assert.equal(new Set(picks.map((p) => p.category)).size, picks.length, pl.id);
    assert.ok(picks.every((p) => p.plants.length === 0 || p.plants.includes(pl.id)), pl.id);
  }
  assert.deepEqual(shopPicksFor([], 'mustard'), []);
  assert.deepEqual(shopPicksFor(sampleShop, 'mustard', 0), []);
});

test('the service gives the city (never finer) and an empty shop in the empty state', async () => {
  const s = createMockService({ latencyMs: 0 });
  const r = await s.getShop();
  assert.ok(r.ok);
  assert.equal(r.data.city, 'Bengaluru');
  assert.equal(r.data.products.length, sampleShop.length);
  const e = await createMockService({ latencyMs: 0, scenario: 'empty' }).getShop();
  assert.ok(e.ok && e.data.products.length === 0);
  const off = await createMockService({ latencyMs: 0, scenario: 'offline' }).getShop();
  assert.ok(!off.ok && off.error.kind === 'offline');
});

test('tabs split kits from single products; the plant filter keeps its own and any-plant products, its own first', () => {
  const kits = filterShop(sampleShop, { tab: 'kits' });
  assert.ok(kits.length > 0 && kits.every((p) => p.category === 'kits'));
  const single = filterShop(sampleShop, { tab: 'products' });
  assert.equal(kits.length + single.length, sampleShop.length);
  assert.ok(single.every((p) => p.category !== 'kits'));
  // A category applies to the products tab only.
  assert.deepEqual(filterShop(sampleShop, { tab: 'kits', category: 'seeds' }).map((p) => p.id), kits.map((p) => p.id));
  assert.ok(filterShop(sampleShop, { tab: 'products', category: 'seeds' }).every((p) => p.category === 'seeds'));
  const coriander = filterShop(sampleShop, { tab: 'products', plant: 'coriander' });
  const firstAny = coriander.findIndex((p) => p.plants.length === 0);
  assert.ok(firstAny > 0 && coriander.slice(0, firstAny).every((p) => p.plants.includes('coriander')));
  assert.ok(coriander.slice(firstAny).every((p) => p.plants.length === 0));
  assert.ok(!coriander.some((p) => p.id === 's_mustard'));
  assert.deepEqual(filterShop(sampleShop, { tab: 'kits', plant: 'coriander' }).map((p) => p.id), ['k_herb']);
  const plants = shopPlantsOf(sampleShop);
  assert.ok(plants.includes('coriander') && plants.includes('moong'));
  assert.equal(new Set(plants).size, plants.length);
  assert.deepEqual(shopPlantsOf([]), []);
});

test('product photos only from Amazon\'s image host; a bad photo leaves the product with its placeholder', () => {
  assert.ok(isSafeShopImage('https://m.media-amazon.com/images/I/71abcDEF12L._SL500_.jpg'));
  for (const bad of [
    'http://m.media-amazon.com/images/I/a.jpg', 'https://evil.com/images/I/a.jpg', 'https://m.media-amazon.com.evil.com/images/a.jpg',
    'https://m.media-amazon.com/images/I/a.svg', 'https://m.media-amazon.com/images/../x.jpg?x=1', 'https://m.media-amazon.com/other/a.jpg', 'data:image/png;base64,AAAA', null, undefined,
  ]) assert.equal(isSafeShopImage(bad as string), false, String(bad));
  const p = { ...sampleShop[0]!, image: 'https://evil.com/images/x.jpg' };
  const ok = { ...sampleShop[1]!, image: 'https://m.media-amazon.com/images/I/71abc.jpg' };
  const out = cleanShop([p, ok], SHOP_TAG);
  assert.equal(out.length, 2);
  assert.equal(out[0]!.image, null);
  assert.equal(out[1]!.image, ok.image);
});
