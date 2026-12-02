// Regression tests for the Grogbot engine contract. Run: node --test grogbot/test/engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pull, countAvailable } from '../js/engine.js';
import { MIX_PACKAGES, SPIRITS } from '../js/data.js';

// Deterministic seeded RNG (mulberry32).
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const many = (n, opts, seed = 1) => {
  const rng = seeded(seed);
  return Array.from({ length: n }, () => pull({ ...opts, rng }));
};
const ok = (r) => !r.empty;
// Everything user-visible about the recipe (not reel labels, which are not the recipe).
const text = (r) => [r.title, r.note, r.orderLine, r.subtitle,
  ...(r.specs || []).map((s) => (typeof s === 'string' ? s : `${s.name} ${s.amount ?? ''}`))].join(' | ').toLowerCase();
const specText = (r) => (r.specs || []).map((s) => (typeof s === 'string' ? s : s.name)).join(' | ').toLowerCase();
const rate = (rs, kind) => rs.filter((r) => ok(r) && r.matchKind === kind).length / rs.length;

test('success result has the contract fields', () => {
  for (const r of many(50, {})) {
    assert.equal(r.empty ?? false, false);
    assert.ok(['classic', 'twist', 'experimental'].includes(r.matchKind), r.matchKind);
    assert.ok(Array.isArray(r.flavorProfile));
    assert.ok(Array.isArray(r.specs) && r.specs.length > 0);
    assert.ok(r.title && r.reels && r.availableCount > 0);
  }
});

test('normal balance with gin + coupe held shows all three kinds', () => {
  const rs = many(600, { holds: { spirit: 'gin', glass: 'coupe' } }, 7);
  for (const r of rs) { assert.equal(r.reels.spirit.id, 'gin'); assert.equal(r.reels.glass.id, 'coupe'); }
  for (const k of ['classic', 'twist', 'experimental']) assert.ok(rate(rs, k) > 0, `no ${k} drinks seen`);
});

test('adventurous raises experimental share and keeps locks and preferences', () => {
  const base = { holds: { spirit: 'gin', glass: 'coupe' }, excludeAllergens: ['egg'], excludeSpirits: ['whiskey'] };
  const calm = many(600, base, 3), wild = many(600, { ...base, adventurous: true }, 3);
  assert.ok(rate(wild, 'experimental') > rate(calm, 'experimental'));
  for (const r of wild.filter(ok)) {
    assert.equal(r.reels.spirit.id, 'gin');
    assert.equal(r.reels.glass.id, 'coupe');
    assert.doesNotMatch(text(r), /\begg/);
    assert.doesNotMatch(text(r), /scotch|whisk|bourbon|\brye\b/);
  }
});

test('an unmodified exact classic is classic; a stiff nudge makes it a twist', () => {
  const holds = { spirit: 'gin', mix: 'lime-syrup' };
  const coupe = { ...holds, glass: 'coupe' };
  const plain = pull({ holds: coupe, rng: seeded(5) });
  assert.equal(plain.matchKind, 'classic');
  for (const r of many(40, { holds: coupe, nudges: { stiff: true } }, 9)) assert.equal(r.matchKind, 'twist');
  // Alt serves are a feature: an eligible rocks glass gives a twist, not the classic.
  const rocks = many(60, { holds: { ...holds, glass: 'rocks' } }, 6).filter(ok);
  assert.ok(rocks.length > 0);
  for (const r of rocks) assert.equal(r.matchKind, 'twist');
});

test('highly incompatible held pair gives an actionable no-match, no fallback', () => {
  const bad = [];
  for (const s of SPIRITS) for (const m of MIX_PACKAGES) if (!(m.spirits[s.id] > 0)) bad.push([s.id, m.id]);
  assert.ok(bad.length > 0);
  const [spirit, mix] = bad[0];
  for (const r of many(20, { holds: { spirit, mix } })) {
    assert.equal(r.empty, true);
    assert.equal(r.count ?? r.availableCount ?? 0, 0);
    assert.ok(typeof r.reason === 'string' && r.reason.length > 10);
  }
  assert.equal(countAvailable({ holds: { spirit, mix } }), 0);
});

test('excluded locked base is a no-match, not bypassed', () => {
  const o = { holds: { spirit: 'bourbon' }, excludeSpirits: ['whiskey'] };
  for (const r of many(20, o)) {
    assert.equal(r.empty, true);
    assert.equal(r.count ?? r.availableCount ?? 0, 0);
    assert.ok(typeof r.reason === 'string' && r.reason.length > 10);
  }
  assert.equal(countAvailable(o), 0);
});

// Either the combination is refused, or the recipe is clean. Never a recipe with the excluded thing.
const clean = (opts, bad, n = 200) => {
  for (const r of many(n, opts, 11)) if (ok(r)) assert.doesNotMatch(text(r), bad, text(r));
};

test('no whiskey (incl. peated scotch float) in a gin Penicillin', () => {
  // The gin Penicillin's float is really scotch, so the specific combination must be refused.
  assert.equal(countAvailable({ holds: { spirit: 'gin', mix: 'penicillin' }, excludeSpirits: ['whiskey'] }), 0);
  clean({ excludeSpirits: ['whiskey'] }, /scotch|whisk|bourbon|\brye\b/, 400);
});
test('no fish in a Worcestershire tomato mix', () => {
  clean({ holds: { mix: 'tomato-spice' }, excludeAllergens: ['fish'] }, /worcestershire|anchov|fish/);
  clean({ excludeAllergens: ['fish'] }, /worcestershire|anchov|fish/, 400);
});
test('no egg, including generated Earl Grey dry-shaken serves', () => {
  const re = /\begg|dry-shake|dry shake/;
  clean({ holds: { mix: 'earl-grey-lemon' }, excludeAllergens: ['egg'] }, re, 300);
  clean({ excludeAllergens: ['egg'] }, re, 600);
});
test('no nuts in orgeat', () => {
  clean({ holds: { mix: 'orgeat-lime' }, excludeAllergens: ['nuts'] }, /orgeat|almond|amaretto/);
  clean({ excludeAllergens: ['nuts'] }, /orgeat|almond|amaretto|hazelnut|nocino|frangelico/, 400);
});
test('no sulfites in vermouth', () => {
  clean({ holds: { mix: 'dry-vermouth' }, excludeAllergens: ['sulfites'] }, /vermouth|wine|prosecco|champagne/);
  clean({ excludeAllergens: ['sulfites'] }, /vermouth|prosecco|champagne|sherry|worcestershire/, 400);
});
test('no dairy in explicit cream', () => {
  clean({ holds: { mix: 'cream-coffee' }, excludeAllergens: ['dairy'] }, /\bcream\b|milk/);
  clean({ excludeAllergens: ['dairy'] }, /\bcream\b|milk|butter/, 400);
});

test('formerly impossible locks now find a legitimate recipe', () => {
  for (const holds of [{ method: 'thrown', spirit: 'gin' }, { mix: 'sugar-bitters', method: 'built' }]) {
    assert.ok(countAvailable({ holds }) > 0, JSON.stringify(holds));
    for (const r of many(30, { holds }, 2)) {
      assert.equal(r.empty ?? false, false, JSON.stringify(holds));
      assert.equal(r.reels.method.id, holds.method);
    }
  }
});

test('carbonated shaken recipe (French 75) says to top after, not shake it', () => {
  const rs = many(60, { holds: { spirit: 'gin', mix: 'champagne-lemon' } }, 4).filter(ok);
  assert.ok(rs.length > 0);
  for (const r of rs) {
    const t = text(r);
    assert.match(t, /top with champagne \/ sparkling wine after (shaking|stirring|rolling)/);
    assert.match(t, /do not (shake|stir|roll) sparkling drinks/);
    assert.doesNotMatch(t, /shake (it|the) (prosecco|champagne|sparkling)|shake with (prosecco|champagne)/);
  }
});

test('no immediate repeat when alternatives exist', () => {
  const rng = seeded(21);
  const opts = { holds: { spirit: 'gin' }, rng };
  assert.ok(countAvailable(opts) > 1);
  let previous = pull(opts);
  for (let i = 0; i < 150; i++) {
    const next = pull({ ...opts, previous });
    assert.notEqual(`${next.reels.spirit.id}|${next.reels.mix.id}|${next.reels.method.id}|${next.reels.glass.id}`,
      `${previous.reels.spirit.id}|${previous.reels.mix.id}|${previous.reels.method.id}|${previous.reels.glass.id}`);
    previous = next;
  }
});

test('pineapple-Campari + built has a curated experimental tall variant (not a Jungle Bird)', () => {
  const holds = { mix: 'jungle-bird', method: 'built' };
  assert.ok(countAvailable({ holds }) > 0);
  for (const adventurous of [false, true]) {
    for (const extra of [{}, { spirit: 'dark-rum' }, { glass: 'highball' }]) {
      const o = { holds: { ...holds, ...extra }, adventurous };
      assert.ok(countAvailable(o) > 0, JSON.stringify(o));
      for (const r of many(25, o, 5)) {
        assert.equal(r.empty ?? false, false);
        assert.equal(r.reels.mix.id, 'jungle-bird');
        assert.equal(r.reels.method.id, 'built');
        for (const [k, v] of Object.entries(o.holds)) assert.equal(r.reels[k].id, v);
        assert.equal(r.matchKind, 'experimental');
        assert.doesNotMatch(r.title.toLowerCase(), /jungle bird/);
        assert.match(specText(r), /campari/);
        assert.match(specText(r), /soda water/);
        assert.doesNotMatch(specText(r), /add after/);
        assert.match(r.note, /stir[\s\S]*top with cold soda[\s\S]*stir gently once[\s\S]*do not shake/i);
      }
    }
  }
});

test('the primary shaken Jungle Bird is untouched', () => {
  const rs = many(40, { holds: { spirit: 'dark-rum', mix: 'jungle-bird', method: 'shaken' } }, 3);
  assert.ok(rs.some((r) => r.title === 'Jungle Bird' && r.matchKind === 'classic'));
  for (const r of rs.filter((r) => r.title === 'Jungle Bird')) assert.doesNotMatch(specText(r), /soda/);
});

test('curated variants still respect exclusions', () => {
  const base = { holds: { mix: 'jungle-bird', method: 'built' } };
  assert.equal(countAvailable({ ...base, excludeSpirits: ['aperitivo'] }), 0);
  const r = pull({ ...base, excludeSpirits: ['rum'] });
  assert.equal(r.empty, false);
  assert.equal(r.reels.spirit.id, 'tequila');
  assert.equal(pull({ ...base, holds: { ...base.holds, spirit: 'dark-rum' }, excludeSpirits: ['rum'] }).empty, true);
  assert.match(pull({ ...base, holds: { ...base.holds, spirit: 'dark-rum' }, excludeSpirits: ['rum'] }).reason, /nothing in the book/i);
});

test('Campari & vermouth built in a highball gives a long twist', () => {
  for (const spirit of ['gin', 'bourbon']) {
    const o = { holds: { spirit, mix: 'campari-sweet', method: 'built', glass: 'highball' } };
    assert.ok(countAvailable(o) > 0);
    const r = pull({ ...o, rng: seeded(2) });
    assert.equal(r.matchKind, 'twist');
    assert.doesNotMatch(r.title, /^(Negroni|Boulevardier)$/);
    assert.match(specText(r), /soda water/);
  }
});
