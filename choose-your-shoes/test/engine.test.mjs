import test from 'node:test';
import assert from 'node:assert/strict';
import { recommend, trouserWords, parseShoeTrousers, matchTrousers, cleanText, normalizeShoe, normalizeConditions } from '../engine.mjs';

const sh = (o) => ({ name: 'S', formality: 3, weather: ['dry', 'rain', 'snow'], thickSocks: null, ...o });
const day = (o) => ({ formality: 3, tempC: 15, condition: 'dry', ...o });

test('empty list and invalid input never throw', () => {
  assert.equal(recommend([], day()).status, 'no-shoes');
  assert.equal(recommend([], day()).noSuitableShoe, true);
  assert.equal(recommend(null, day()).status, 'invalid-input');
  assert.equal(recommend([sh()], null).status, 'invalid-input');
  assert.equal(recommend([sh()], { formality: 9 }).status, 'invalid-input');
  assert.equal(recommend([null, 5, 'x', []], day()).status, 'no-shoes');
  assert.equal(recommend([null, 5], day()).rejected.length, 2);
});

test('weather safety outranks formality match', () => {
  const r = recommend([
    sh({ id: 'a', name: 'Perfect formal, dry only', formality: 3, weather: ['dry'] }),
    sh({ id: 'b', name: 'Boot', formality: 1, weather: ['dry', 'rain'] }),
  ], day({ formality: 3, condition: 'rain' }));
  assert.equal(r.results[0].shoeId, 'b');
  assert.equal(r.results[1].verdict, 'poor');
  assert.equal(r.results[1].breakdown.weather.status, 'unfit');
});

test('no fully suitable shoe is flagged, not forced', () => {
  const r = recommend([sh({ weather: ['dry'] })], day({ condition: 'snow' }));
  assert.equal(r.status, 'no-suitable-shoe');
  assert.equal(r.noSuitableShoe, true);
  assert.match(r.message, /No fully suitable/);
  assert.equal(r.results.length, 1);
});

test('unknown weather is not assumed dry', () => {
  const dryOnly = recommend([sh({ weather: ['dry'] })], day({ condition: 'unknown' }));
  assert.equal(dryOnly.results[0].verdict, 'caution');
  assert.equal(dryOnly.noSuitableShoe, true);
  assert.ok(dryOnly.notes.some((n) => /not assumed/.test(n)));
  const all = recommend([sh()], day({ condition: 'unknown' }));
  assert.equal(all.results[0].verdict, 'good');
  const missing = recommend([sh({ weather: undefined })], day({ condition: undefined }));
  assert.equal(missing.results[0].verdict, 'caution');
});

test('missing weather tags are not silently suitable', () => {
  const r = recommend([sh({ weather: undefined })], day({ condition: 'rain' }));
  assert.equal(r.results[0].breakdown.weather.status, 'unknown');
  assert.equal(r.noSuitableShoe, true);
  const e = recommend([sh({ weather: [] })], day({ condition: 'dry' }));
  assert.equal(e.results[0].breakdown.weather.status, 'unfit');
});

test('thick socks: cold-only soft boost, never a penalty or exclusion', () => {
  const pair = [sh({ id: 'y', name: 'Y', thickSocks: true }), sh({ id: 'n', name: 'N', thickSocks: false })];
  const cold = recommend(pair, day({ tempC: 2 }));
  assert.equal(cold.results[0].shoeId, 'y');
  assert.equal(cold.results[0].breakdown.socks.applied, true);
  assert.equal(cold.results[1].verdict, 'good');
  const warm = recommend(pair, day({ tempC: 20 }));
  assert.equal(warm.results[0].score, warm.results[1].score);
  const unk = recommend(pair, day({ tempC: null }));
  assert.equal(unk.results[0].score, unk.results[1].score);
  assert.ok(cold.results[0].score <= 100);
});

test('freezing without snow tag adds ice caution', () => {
  const r = recommend([sh({ weather: ['dry'] })], day({ tempC: -3 }));
  assert.ok(r.results[0].cautions.some((c) => /ice/.test(c)));
  const m = recommend([sh({ weather: undefined })], day({ tempC: -3 }));
  assert.ok(m.results[0].cautions.some((c) => /not recorded/.test(c)));
});

test('formality closeness orders results', () => {
  const r = recommend([
    sh({ id: '1', name: 'Far', formality: 1 }),
    sh({ id: '2', name: 'Exact', formality: 4 }),
    sh({ id: '3', name: 'Near', formality: 3 }),
  ], day({ formality: 4 }));
  assert.deepEqual(r.results.map((x) => x.name), ['Exact', 'Near', 'Far']);
  assert.equal(r.results[2].verdict, 'poor');
});

test('trousers: optional; absent today means no trousers part and no note', () => {
  const r = recommend([sh({ trousers: 'jeans' })], day());
  assert.equal(r.results[0].breakdown.trousers, null);
  assert.equal(r.notes.some((n) => /rousers/.test(n)), false);
});

test('trousers matching: case-insensitive Unicode, whole words, no formality inference', () => {
  const m = (shoe, today) => matchTrousers(parseShoeTrousers(shoe), today);
  assert.equal(m('Jeans', 'black JEANS'), 'match');
  assert.equal(m(['chinos', 'jeans'], 'Navy chinos'), 'match');
  assert.equal(m('jeans, chinos', 'chinos'), 'match');
  assert.equal(m('kostymbyxor', 'Mörka KOSTYMBYXOR'), 'match');
  assert.equal(m('ÅKESSON-byxor', 'åkesson-byxor'), 'match');
  assert.equal(m('ＪＥＡＮＳ', 'jeans'), 'match'); // fullwidth, NFKC
  assert.equal(m('jean', 'jeans'), 'no-match'); // no stemming
  assert.equal(m('suit', 'suitcase pants'), 'no-match'); // whole words only
  assert.equal(m('black jeans', 'jeans'), 'no-match'); // shoe is narrower than today
  assert.equal(m('shorts', 'jeans'), 'no-match');
  assert.equal(m(undefined, 'jeans'), 'unrecorded');
  assert.equal(m('', 'jeans'), 'unrecorded');
  assert.equal(m('!!! ,', 'jeans'), 'unrecorded');
  assert.equal(m([42, null], 'jeans'), 'unrecorded');
  assert.deepEqual(trouserWords('  Black\u202e JEANS!  '), ['black', 'jeans']);
  assert.equal(parseShoeTrousers('a, A; b').length, 2);
});

test('two equal-formality shoes rank by their own recorded trousers', () => {
  const a = sh({ id: 'a', name: 'Aaa', formality: 3, trousers: 'shorts' });
  const b = sh({ id: 'b', name: 'Bbb', formality: 3, trousers: ['jeans', 'chinos'] });
  const r = recommend([a, b], day({ formality: 3, trousers: 'dark jeans' }));
  assert.deepEqual(r.results.map((x) => x.shoeId), ['b', 'a']); // name order would put 'a' first
  assert.equal(r.results[0].breakdown.trousers.status, 'match');
  assert.equal(r.results[0].verdict, 'good');
  assert.ok(r.results[0].score > r.results[1].score);
  assert.equal(r.results[1].breakdown.trousers.status, 'no-match');
  assert.equal(r.results[1].verdict, 'caution');
  assert.ok(r.results[1].cautions.some((c) => /Not among the trousers you recorded/.test(c)));
  // swap the day's trousers and the order flips, formality unchanged
  const r2 = recommend([a, b], day({ formality: 3, trousers: 'Shorts' }));
  assert.deepEqual(r2.results.map((x) => x.shoeId), ['a', 'b']);
});

test('unrecorded shoe trousers: honest caution, never good, ranks between match and no-match', () => {
  const shoes = [
    sh({ id: 'no', name: 'A', trousers: 'shorts' }),
    sh({ id: 'unk', name: 'B' }),
    sh({ id: 'yes', name: 'C', trousers: 'jeans' }),
  ];
  const r = recommend(shoes, day({ trousers: 'jeans' }));
  assert.deepEqual(r.results.map((x) => x.shoeId), ['yes', 'unk', 'no']);
  const unk = r.results[1];
  assert.equal(unk.breakdown.trousers.status, 'unrecorded');
  assert.equal(unk.verdict, 'caution');
  assert.ok(unk.cautions.some((c) => /No trousers recorded/.test(c)));
  assert.equal(unk.reasons.some((x) => /trousers|jeans/i.test(x)), false);
  // only unrecorded shoes: no good result, note says so
  const only = recommend([sh()], day({ trousers: 'jeans' }));
  assert.equal(only.noSuitableShoe, true);
  assert.ok(only.notes.some((n) => /No shoe has trousers recorded/.test(n)));
});

test('unknown trousers text matches nothing and says so; weather safety still wins', () => {
  const shoes = [sh({ id: 'a', trousers: 'jeans' }), sh({ id: 'b', name: 'T', trousers: 'chinos' })];
  const r = recommend(shoes, day({ trousers: 'qqq' }));
  assert.ok(r.notes.some((n) => /No shoe lists "qqq"/.test(n)));
  assert.ok(r.results.every((x) => x.breakdown.trousers.status === 'no-match' && x.verdict === 'caution'));
  // a trousers match cannot rescue a shoe that is unfit for the weather
  const w = recommend([
    sh({ id: 'm', name: 'Match', weather: ['dry'], trousers: 'jeans' }),
    sh({ id: 'safe', name: 'Safe', weather: ['dry', 'rain'], trousers: 'shorts' }),
  ], day({ condition: 'rain', trousers: 'jeans' }));
  assert.equal(w.results[0].shoeId, 'safe');
  assert.equal(w.results[1].verdict, 'poor');
  // non-string today's trousers is ignored with a note
  const ns = recommend([sh()], day({ trousers: 42 }));
  assert.equal(ns.results[0].breakdown.trousers, null);
  assert.ok(ns.notes.some((n) => /not a string/.test(n)));
});

test('deterministic ordering with ties, independent of input order and locale', () => {
  const list = [sh({ id: 'x', name: 'Åke' }), sh({ id: 'y', name: 'Zed' }), sh({ id: 'z', name: 'Adam' }), sh({ id: 'w', name: 'adam' })];
  const a = recommend(list, day()).results.map((r) => r.shoeId);
  const b = recommend([...list].reverse(), day()).results.map((r) => r.shoeId);
  // ties on name+case resolved by id, so full order is stable
  assert.deepEqual(a, b);
  assert.deepEqual(recommend(list, day()), recommend(list, day()));
});

test('duplicate/missing ids are made unique; inputs not mutated', () => {
  const list = [sh({ id: 'd', name: 'A' }), sh({ id: 'd', name: 'B' }), sh({ name: 'C' })];
  const snap = JSON.stringify(list);
  const r = recommend(list, day());
  assert.equal(new Set(r.results.map((x) => x.shoeId)).size, 3);
  assert.equal(JSON.stringify(list), snap);
});

test('unicode and hostile text are cleaned and kept as plain text', () => {
  assert.equal(cleanText('  Sko‮\u0000 \n  ✨ 靴  ', 80), 'Sko ✨ 靴');
  assert.equal(Array.from(cleanText('😀'.repeat(200), 80)).length, 80);
  assert.equal(cleanText({ toString() { return 'x'; } }, 10), '');
  const r = recommend([sh({ name: '<img src=x onerror=alert(1)> Çağrı' })], day());
  assert.equal(r.results[0].name, '<img src=x onerror=alert(1)> Çağrı'); // raw text; UI must use textContent
  assert.equal(normalizeShoe({ name: '​', formality: 3 }).ok, false);
  const proto = recommend([{ name: 'P', formality: 3, weather: ['__proto__', 'DRY', 7, 'dry'], __proto__: { x: 1 } }], day());
  assert.equal(proto.results[0].breakdown.weather.status, 'fit');
});

test('input validation of formality, temperature, condition', () => {
  assert.equal(normalizeShoe({ name: 'a', formality: '4' }).shoe.formality, 4);
  for (const f of [0, 6, 2.5, NaN, null, undefined, '3.5', 'x']) assert.equal(normalizeShoe({ name: 'a', formality: f }).ok, false);
  const n = normalizeConditions({ formality: 3, tempC: 'hot', condition: 'hail' });
  assert.equal(n.conditions.tempC, null);
  assert.equal(n.conditions.condition, 'unknown');
  assert.equal(n.notes.length, 2);
  assert.equal(normalizeConditions({ formality: 3, tempC: Infinity }).conditions.tempC, null);
  assert.equal(normalizeConditions({ formality: 3, tempC: '' }).conditions.tempC, null);
  assert.equal(normalizeConditions({ formality: 3, tempC: 0 }).conditions.tempC, 0);
});

test('scores are bounded and reasons/cautions are present', () => {
  const r = recommend([sh({ thickSocks: true, trousers: 'chinos' })], day({ formality: 3, tempC: -5, trousers: 'chinos' }));
  const x = r.results[0];
  assert.ok(x.score >= 0 && x.score <= 100);
  assert.equal(x.rank, 1);
  assert.ok(x.reasons.length > 0);
  assert.equal(r.status, 'ok');
});
