import test from 'node:test';
import assert from 'node:assert/strict';
import { load, save, enable, revoke, sanitizeShoe, sanitizeList, PREFIX, KEY_CONSENT, KEY_SHOES } from '../js/store.js';
import { recommend } from '../engine.mjs';
import { DEMO_SHOES } from '../js/demo.js';

class FakeStorage {
  constructor({ quotaBytes = Infinity, failAll = false, init = {} } = {}) { this.m = new Map(Object.entries(init)); this.quotaBytes = quotaBytes; this.failAll = failAll; this.writes = 0; }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) {
    if (this.failAll) { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; }
    const size = [...this.m].filter(([kk]) => kk !== k).reduce((a, [, vv]) => a + vv.length, 0) + String(v).length;
    if (size > this.quotaBytes) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
    this.writes++; this.m.set(k, String(v));
  }
  removeItem(k) { this.m.delete(k); }
}
const PHOTO = 'data:image/jpeg;base64,' + 'A'.repeat(2000);
const shoe = (o = {}) => ({ id: 'a1', name: 'Boot', formality: 3, weather: ['dry'], thickSocks: null, trousers: 'jeans', photo: null, ...o });

test('load never writes and ignores data without consent', () => {
  const s = new FakeStorage({ init: { [KEY_SHOES]: JSON.stringify({ v: 1, shoes: [shoe()] }) } });
  assert.deepEqual(load(s), { consent: false, shoes: [] });
  assert.equal(s.writes, 0);
});

test('enable writes consent + collection; load round-trips', () => {
  const s = new FakeStorage();
  const r = enable(s, [shoe({ photo: { src: PHOTO, source: 'upload' } })]);
  assert.equal(r.ok, true);
  const back = load(s);
  assert.equal(back.consent, true);
  assert.equal(back.shoes[0].name, 'Boot');
  assert.equal(back.shoes[0].photo.source, 'upload');
});

test('enable rolls the consent flag back when nothing can be written', () => {
  const s = new FakeStorage({ quotaBytes: 5 });
  const r = enable(s, [shoe()]);
  assert.equal(r.ok, false);
  assert.equal(s.getItem(KEY_CONSENT), null);
  const blocked = enable(new FakeStorage({ failAll: true }), []);
  assert.deepEqual([blocked.ok, blocked.error], [false, 'blocked']);
});

test('quota: retries without photos and says so; total failure is reported', () => {
  const photoShoe = shoe({ photo: { src: PHOTO, source: 'upload' } });
  const s = new FakeStorage({ quotaBytes: 600 });
  s.setItem(KEY_CONSENT, '1');
  const r = save(s, [photoShoe]);
  assert.deepEqual([r.ok, r.photosDropped], [true, true]);
  assert.equal(load(s).shoes[0].photo, null);
  const tiny = new FakeStorage({ quotaBytes: 10 });
  const r2 = save(tiny, [photoShoe]);
  assert.deepEqual([r2.ok, r2.error], [false, 'quota']);
});

test('revoke deletes only this app’s keys', () => {
  const s = new FakeStorage({ init: { [KEY_CONSENT]: '1', [KEY_SHOES]: '{}', [PREFIX + 'other']: 'x', 'someone-else': 'keep', 'kasperii.choose-your-shoes-2.k': 'keep' } });
  const r = revoke(s);
  assert.equal(r.ok, true);
  assert.equal(r.removed, 3);
  assert.deepEqual([...s.m.keys()].sort(), ['kasperii.choose-your-shoes-2.k', 'someone-else']);
});

test('stored data is untrusted: bad entries, ids, photos and credits are cleaned or dropped', () => {
  const evil = {
    v: 1, shoes: [
      shoe({ id: 'x"><img src=x onerror=1>', name: '<b>Bold‮</b>\u0000' }),
      shoe({ id: 'dup' }), shoe({ id: 'dup', name: 'Second' }),
      { name: 'No formality' }, null, 'str',
      shoe({ id: 'p1', photo: { src: 'javascript:alert(1)', source: 'upload' } }),
      shoe({ id: 'p2', photo: { src: PHOTO, source: 'commons', credit: { title: 'T', fileUrl: 'https://evil.example/x' } } }),
      shoe({ id: 'p3', photo: { src: PHOTO, source: 'commons', credit: { title: '<script>x</script>T', author: '<a href=//e>A</a>', license: 'CC BY', licenseUrl: 'javascript:alert(1)', fileUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg' } } }),
    ],
  };
  const s = new FakeStorage({ init: { [KEY_CONSENT]: '1', [KEY_SHOES]: JSON.stringify(evil) } });
  const { shoes, problem } = load(s);
  assert.equal(problem, 'partial');
  const ids = shoes.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((i) => /^[A-Za-z0-9_-]+$/.test(i)));
  assert.equal(shoes[0].name, '<b>Bold </b>'); // control/bidi chars become spaces; angle brackets stay inert text (rendered via textContent)
  assert.equal(shoes.find((x) => x.id === 'p1').photo, null);
  assert.equal(shoes.find((x) => x.id === 'p2').photo, null);
  const p3 = shoes.find((x) => x.id === 'p3').photo;
  assert.equal(p3.credit.licenseUrl, null);
  assert.equal(p3.credit.title, 'T');
  assert.equal(p3.credit.author, 'A');
});

test('unreadable JSON is reported, not thrown', () => {
  const s = new FakeStorage({ init: { [KEY_CONSENT]: '1', [KEY_SHOES]: '{nope' } });
  assert.deepEqual(load(s), { consent: true, shoes: [], problem: 'unreadable' });
});

test('single stored format: weather array|null, socks boolean|null, trousers string', () => {
  const a = sanitizeShoe({ name: 'A', formality: '4', weather: ['snow', 'bogus', 'dry'], thickSocks: 'yes', trousers: ['jeans', 5, 'chinos'] });
  assert.deepEqual([a.formality, a.weather, a.thickSocks, a.trousers], [4, ['dry', 'snow'], null, 'jeans, chinos']);
  assert.equal(sanitizeShoe({ name: 'B', formality: 2 }).weather, null);
  assert.deepEqual(sanitizeShoe({ name: 'B', formality: 2, weather: [] }).weather, []);
  assert.equal(sanitizeList(new Array(200).fill(shoe())).length, 60);
});

test('stored shoes feed the engine unchanged, including trousers', () => {
  const list = sanitizeList([shoe({ id: 'j', name: 'Jeans boot', trousers: 'jeans, chinos' }), shoe({ id: 'k', name: 'Suit shoe', trousers: 'suit trousers' })]);
  const r = recommend(list, { formality: 3, tempC: 15, condition: 'dry', trousers: 'black jeans' });
  assert.equal(r.results[0].shoeId, 'j');
  assert.equal(r.results[0].breakdown.trousers.status, 'match');
  assert.equal(r.results[1].breakdown.trousers.status, 'no-match');
});

test('demo shoes are valid for the engine and carry no photos', () => {
  assert.equal(sanitizeList(DEMO_SHOES).length, DEMO_SHOES.length);
  assert.ok(DEMO_SHOES.every((s) => s.name.startsWith('Sample')));
  assert.equal(recommend(DEMO_SHOES, { formality: 3, tempC: 4, condition: 'rain' }).status, 'ok');
});
