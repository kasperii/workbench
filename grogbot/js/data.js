// Grogbot v1 data model: spirits, glasses, methods, garnishes, families, mix packages, classics.

const sp = (id, label, bottleKey, tier, tags = [], split) =>
  ({ id, label, bottleKey, tier, ...(split ? { split } : {}), tags });

export const SPIRITS = [
  sp('gin', 'Gin', 'gin', 'well'),
  sp('vodka', 'Vodka', 'vodka', 'well'),
  sp('white-rum', 'White rum', 'rum', 'well'),
  sp('dark-rum', 'Dark / aged rum', 'rum', 'back'),
  sp('tequila', 'Tequila', 'tequila', 'well'),
  sp('bourbon', 'Bourbon', 'whiskey', 'well'),
  sp('rye', 'Rye', 'whiskey', 'back'),
  sp('scotch', 'Scotch', 'whiskey', 'back'),
  sp('brandy', 'Cognac / brandy', 'brandy', 'back'),
  sp('aperitivo', 'Aperitivo & bubbles', 'aperitivo', 'well', ['low-abv']),
  sp('gin-calvados', 'Gin & calvados', 'aperitivo', 'back', ['split'], true),
  sp('rum-brandy', 'Rum & brandy', 'aperitivo', 'back', ['split'], true),
];

export const GLASSES = {
  coupe: { id: 'coupe', label: 'Coupe' },
  // Display label only: the id stays 'rocks' (artwork, holds and canonical glass values key off it).
  rocks: { id: 'rocks', label: 'Lowball' },
  highball: { id: 'highball', label: 'Highball' },
  flute: { id: 'flute', label: 'Flute' },
  wine: { id: 'wine', label: 'Wine glass' },
};

export const METHODS = {
  shaken: { id: 'shaken', label: 'Shaken' },
  stirred: { id: 'stirred', label: 'Stirred' },
  built: { id: 'built', label: 'Built over ice' },
  thrown: { id: 'thrown', label: 'Thrown / rolled' },
  'dry-shake': { id: 'dry-shake', label: 'Dry-shaken & shaken' },
};

export const GARNISHES = [
  ['none', 'No garnish'], ['lemon-twist', 'Lemon twist'], ['lime-wheel', 'Lime wheel'],
  ['orange-twist', 'Orange twist'], ['orange-slice', 'Orange slice'], ['cherry', 'Cocktail cherry'],
  ['olive', 'Olive'], ['mint', 'Mint sprig'], ['salt-rim', 'Salt rim'],
  ['nutmeg', 'Grated nutmeg'], ['grapefruit-twist', 'Grapefruit twist'],
].map(([id, label]) => ({ id, label }));

// ---- Ingredient metadata: allergens and spirit groups, estimated from ingredient names ----
// These are conservative name-based ESTIMATES, not allergy guarantees. Brands, house-made syrups and cross-contact
// are not modelled; the UI should say so. Only the five switches below are tracked; nothing else is checked.
export const ALLERGENS = ['egg', 'dairy', 'fish', 'nuts', 'sulfites'];
export const ALLERGEN_NOTE = 'Allergen flags are estimates from ingredient names (egg, dairy, fish, nuts, sulfites only), not an allergy guarantee. Check labels and ask the bar.';
const ALLERGEN_RE = {
  egg: /\begg/i,
  dairy: /\bcream\b|milk|butter|yogh?urt|cheese|whey/i,           // explicit cream, not "crème de cacao"
  fish: /worcestershire|anchov|fish/i,
  nuts: /orgeat|almond|amaretto|hazelnut|nocino|walnut|pistachio|pecan|frangelico|\bnut\b|\bnuts\b/i,
  sulfites: /wine|vermouth|prosecco|champagne|sparkling|sherry|\bport\b|vinegar|shrub|worcestershire|hot sauce|\bcava\b|lillet/i,
};
// Spirit groups the UI can exclude. Ingredients count too (e.g. the peated scotch float is whiskey on any base).
export const SPIRIT_GROUP_NAMES = ['whiskey', 'rum', 'gin', 'vodka', 'tequila', 'brandy', 'aperitivo'];
const GROUP_RE = {
  whiskey: /scotch|whisk(e)?y|bourbon|\brye\b/i,
  rum: /\brum\b|rhum|cacha[cç]a/i,
  gin: /\bgin\b/i,
  vodka: /vodka/i,
  tequila: /tequila|mezcal/i,
  brandy: /brandy|cognac|calvados|armagnac|pisco/i,
  aperitivo: /campari|aperol|aperitivo|suze|cynar|amaro|fernet/i,   // bitter liqueurs count; Prosecco alone does not
};
export const SPIRIT_GROUPS = {
  gin: ['gin'], vodka: ['vodka'], 'white-rum': ['rum'], 'dark-rum': ['rum'], tequila: ['tequila'],
  bourbon: ['whiskey'], rye: ['whiskey'], scotch: ['whiskey'], brandy: ['brandy'], aperitivo: ['aperitivo'],
  'gin-calvados': ['gin', 'brandy'], 'rum-brandy': ['rum', 'brandy'],
};
export const allergensIn = (ings) => ALLERGENS.filter((a) => ings.some((i) => ALLERGEN_RE[a].test(i.name)));
export const groupsIn = (ings) => SPIRIT_GROUP_NAMES.filter((g) => ings.some((i) => GROUP_RE[g].test(i.name)));
// Fizzy ingredients are never shaken or rolled: they are topped after.
export const CARBONATED = /soda|tonic|ginger beer|ginger ale|cola|prosecco|champagne|sparkling/i;
// Garnish / glass pairings that make no sense (nothing else is banned; pools are already curated per mix).
export const GLASS_GARNISH_BAN = { flute: ['salt-rim', 'olive', 'nutmeg', 'orange-slice'], wine: ['salt-rim', 'nutmeg'] };

export const FAMILIES = {
  sour: { method: 'shaken', glass: 'coupe', altGlasses: ['rocks'], garnishes: ['lemon-twist', 'lime-wheel', 'cherry', 'none'], baseCl: 5 },
  'spirit-forward': { method: 'stirred', glass: 'coupe', altGlasses: ['rocks'], garnishes: ['lemon-twist', 'orange-twist', 'cherry', 'olive', 'none'], baseCl: 5 },
  'old-fashioned': { method: 'stirred', glass: 'rocks', garnishes: ['orange-twist', 'lemon-twist', 'cherry'], baseCl: 6 },
  negroni: { method: 'stirred', glass: 'rocks', garnishes: ['orange-twist', 'orange-slice', 'lemon-twist', 'grapefruit-twist'], baseCl: 3 },
  highball: { method: 'built', glass: 'highball', garnishes: ['lime-wheel', 'lemon-twist', 'orange-slice', 'mint', 'grapefruit-twist'], baseCl: 4.5 },
  fizz: { method: 'shaken', glass: 'highball', garnishes: ['lemon-twist', 'lime-wheel', 'cherry', 'mint'], baseCl: 4.5 },
  spritz: { method: 'built', glass: 'wine', altGlasses: ['highball'], garnishes: ['orange-slice', 'lemon-twist', 'olive'], baseCl: 3 },
  rich: { method: 'shaken', glass: 'coupe', altGlasses: ['rocks'], garnishes: ['nutmeg', 'cherry', 'none'], baseCl: 4.5 },
};

// Ingredient shorthands: cl = centilitres, d = dashes, t = free text.
const cl = (name, n) => ({ name, cl: n });
const d = (name, n) => ({ name, dash: n });
const t = (name, text) => ({ name, text });

// Mix package: scores are [sweet, sour, bitter, stiff, long] (0-3).
// extra: method/glass/garnishes/altGlasses overrides, kind ('twist'|'experimental' for curated mixes), type (name suffix),
// twistOf / blurb (honest one-line description), noBase (drink has no base-spirit line).
const mix = (id, label, family, spirits, ingredients, [sweet, sour, bitter, stiff, long], tier = 'well', extra = {}) => {
  const { allergens: more = [], ...rest } = extra;
  return {
    id, label, family, spirits, ingredients, sweet, sour, bitter, stiff, long, tier, ...rest,
    allergens: [...new Set([...allergensIn(ingredients), ...more])], contains: groupsIn(ingredients),
  };
};

const SOURBASE = { gin: 3, vodka: 1, 'white-rum': 2, 'dark-rum': 2, tequila: 2, bourbon: 3, rye: 3, scotch: 2, brandy: 3, 'gin-calvados': 2, 'rum-brandy': 2 };
const WHISKEYS = { bourbon: 3, rye: 3, scotch: 2 };

export const MIX_PACKAGES = [
  // Sours
  mix('lemon-syrup', 'Lemon & simple syrup', 'sour', SOURBASE,
    [cl('Lemon juice', 2.5), cl('Simple syrup', 1.5)], [2, 2, 0, 2, 0], 'well', { garnishes: ['lemon-twist', 'orange-slice', 'cherry', 'none'] }),
  mix('lemon-egg', 'Lemon, syrup & egg white', 'sour', { ...SOURBASE, vodka: 1 },
    [cl('Lemon juice', 2.5), cl('Simple syrup', 1.5), t('Egg white', '1 egg white')], [2, 2, 0, 2, 0], 'well',
    { method: 'dry-shake' }),
  mix('lime-syrup', 'Lime & simple syrup', 'sour', { 'white-rum': 3, gin: 3, vodka: 2, 'dark-rum': 2, tequila: 2, 'rum-brandy': 1 },
    [cl('Lime juice', 2.5), cl('Simple syrup', 1.5)], [2, 2, 0, 2, 0]),
  mix('lime-agave', 'Lime & agave', 'sour', { tequila: 3, 'white-rum': 1, 'dark-rum': 1, gin: 1 },
    [cl('Lime juice', 2.5), cl('Agave syrup', 1.5)], [2, 2, 0, 2, 0], 'well', { garnishes: ['lime-wheel', 'salt-rim', 'none'] }),
  mix('lemon-honey', 'Lemon & honey', 'sour', { gin: 3, bourbon: 3, rye: 2, scotch: 1, brandy: 2, 'white-rum': 1 },
    [cl('Lemon juice', 2.5), cl('Honey syrup', 2)], [2, 2, 0, 2, 0], 'well'),
  mix('lemon-triple', 'Lemon & triple sec', 'sour', { brandy: 3, gin: 3, vodka: 2, 'white-rum': 2, 'rum-brandy': 2, 'gin-calvados': 1 },
    [cl('Lemon juice', 2.5), cl('Triple sec', 2.5)], [2, 2, 0, 2, 0], 'back'),
  mix('lime-triple', 'Lime & triple sec', 'sour', { tequila: 3, vodka: 3, gin: 1, 'white-rum': 1 },
    [cl('Lime juice', 2.5), cl('Triple sec', 2.5)], [2, 2, 0, 2, 0], 'back', { garnishes: ['lime-wheel', 'salt-rim', 'none'] }),
  mix('lemon-maraschino', 'Lemon & maraschino', 'sour', { gin: 3, 'gin-calvados': 2, 'white-rum': 2, bourbon: 1, rye: 2, brandy: 1 },
    [cl('Lemon juice', 2), cl('Maraschino liqueur', 1.5), t('Crème de violette', 'optional bar spoon')], [2, 2, 1, 2, 0], 'spec', { altGlasses: [] }),
  mix('penicillin', 'Lemon, honey & ginger', 'sour', { scotch: 3, bourbon: 2, rye: 2, 'dark-rum': 1, gin: 1 },
    [cl('Lemon juice', 2.25), cl('Honey-ginger syrup', 2), t('Peated scotch float', '0.75 cl')], [2, 2, 0, 2, 0], 'back',
    { glass: 'rocks', method: 'shaken', altGlasses: [], garnishes: ['lemon-twist', 'none'] }),
  mix('paper-plane', 'Amaro, Aperol & lemon', 'sour', { bourbon: 3, rye: 3, scotch: 1, brandy: 1 },
    [cl('Amaro Nonino', 2.25), cl('Aperol', 2.25), cl('Lemon juice', 2.25)], [2, 2, 2, 1, 0], 'spec', { altGlasses: [], garnishes: ['lemon-twist', 'none'] }),
  mix('jungle-bird', 'Pineapple, Campari & lime', 'sour', { 'dark-rum': 3, 'white-rum': 2, 'rum-brandy': 2, tequila: 1 },
    [cl('Pineapple juice', 4.5), cl('Campari', 1.5), cl('Lime juice', 1.5), cl('Simple syrup', 1.25)], [2, 2, 2, 1, 1], 'spec',
    { glass: 'rocks', altGlasses: [], garnishes: ['orange-slice', 'lime-wheel', 'cherry'] }),

  // Spirit-forward
  mix('dry-vermouth', 'Dry vermouth', 'spirit-forward', { gin: 3, vodka: 3, 'gin-calvados': 1 },
    [cl('Dry vermouth', 1), d('Orange bitters', 1)], [0, 0, 1, 3, 0], 'well'),
  mix('sweet-vermouth', 'Sweet vermouth & Angostura', 'spirit-forward', { ...WHISKEYS, gin: 2, brandy: 2, 'dark-rum': 1, 'rum-brandy': 1 },
    [cl('Sweet vermouth', 2.5), d('Angostura bitters', 2)], [1, 0, 1, 3, 0], 'well', { garnishes: ['cherry', 'orange-twist', 'lemon-twist'] }),
  mix('sugar-bitters', 'Sugar & Angostura bitters', 'old-fashioned', { ...WHISKEYS, brandy: 2, 'dark-rum': 3, 'white-rum': 1, tequila: 2, 'rum-brandy': 2 },
    [t('Sugar cube / syrup', '0.5 cl syrup'), d('Angostura bitters', 3), t('Water', 'splash')], [1, 0, 1, 3, 0], 'well'),
  mix('campari-sweet', 'Campari & sweet vermouth', 'negroni', { gin: 3, bourbon: 2, rye: 2, scotch: 1, 'dark-rum': 1, brandy: 1, tequila: 1, aperitivo: 3 },
    [cl('Campari', 3), cl('Sweet vermouth', 3)], [2, 0, 3, 2, 0], 'well'),
  mix('campari-dry', 'Campari & dry vermouth', 'negroni', { gin: 3, vodka: 1, 'white-rum': 1, tequila: 1, 'gin-calvados': 1 },
    [cl('Campari', 3), cl('Dry vermouth', 3)], [1, 0, 3, 2, 0], 'back'),
  mix('amaro-bitters', 'Amaro & bitters', 'spirit-forward', { rye: 3, bourbon: 3, brandy: 2, scotch: 1, 'dark-rum': 1 },
    [cl('Amaro Averna', 2), d('Angostura bitters', 1), d('Orange bitters', 1)], [2, 0, 2, 3, 0], 'spec', { garnishes: ['cherry', 'orange-twist', 'none'] }),
  mix('chartreuse-maraschino', 'Green chartreuse, maraschino & lime', 'sour', { gin: 3, 'gin-calvados': 2, 'white-rum': 1, rye: 1, tequila: 1 },
    [cl('Green chartreuse', 2.25), cl('Maraschino liqueur', 2.25), cl('Lime juice', 2.25)], [2, 2, 2, 3, 0], 'spec', { altGlasses: [], garnishes: ['cherry', 'none'] }),

  // Highballs
  mix('tonic', 'Tonic & lime / lemon', 'highball', { gin: 3, vodka: 2, tequila: 1, 'white-rum': 1, aperitivo: 1 },
    [cl('Tonic water', 12), cl('Lime juice', 0.5)], [1, 1, 1, 0, 3], 'well'),
  mix('ginger-beer', 'Ginger beer & lime', 'highball', { vodka: 3, 'dark-rum': 3, brandy: 1, bourbon: 1, 'white-rum': 1, tequila: 1, gin: 1, 'rum-brandy': 1 },
    [cl('Ginger beer', 12), cl('Lime juice', 1.5)], [2, 1, 0, 1, 3], 'well'),
  mix('grapefruit-soda', 'Grapefruit & soda', 'highball', { tequila: 3, gin: 1, vodka: 1, 'white-rum': 1 },
    [cl('Grapefruit juice', 6), cl('Lime juice', 1), cl('Soda water', 6), t('Pinch of salt', 'pinch')], [1, 2, 1, 1, 3], 'well',
    { garnishes: ['grapefruit-twist', 'lime-wheel', 'salt-rim'] }),
  mix('soda-lemon', 'Soda & lemon', 'highball', { gin: 3, vodka: 2, bourbon: 1, rye: 1, scotch: 2, 'white-rum': 1, brandy: 1, tequila: 1 },
    [cl('Soda water', 12), cl('Lemon juice', 1.5)], [0, 1, 0, 1, 3], 'well'),
  mix('cola-lime', 'Cola & lime', 'highball', { 'white-rum': 3, 'dark-rum': 2, bourbon: 2, vodka: 1, tequila: 1, brandy: 1, scotch: 1, 'rum-brandy': 1 },
    [cl('Cola', 12), cl('Lime juice', 1)], [2, 1, 0, 1, 3], 'well'),
  mix('cranberry-lime', 'Cranberry & lime', 'highball', { vodka: 3, gin: 1, 'white-rum': 1, tequila: 1 },
    [cl('Cranberry juice', 9), cl('Lime juice', 1.5)], [2, 2, 0, 1, 2], 'well'),
  mix('tomato-spice', 'Tomato juice & spice', 'highball', { vodka: 3, gin: 1, tequila: 2 },
    [cl('Tomato juice', 12), cl('Lemon juice', 1.5), d('Worcestershire sauce', 3), d('Hot sauce', 3), t('Salt & pepper', 'pinch')], [0, 1, 1, 1, 3], 'back',
    { garnishes: ['lemon-twist', 'olive', 'none'] }),

  // Fizzes
  mix('lemon-sugar-soda', 'Lemon, sugar & soda', 'fizz', { gin: 3, vodka: 1, bourbon: 2, rye: 1, 'white-rum': 1, brandy: 2, tequila: 1, 'rum-brandy': 1 },
    [cl('Lemon juice', 2.5), cl('Simple syrup', 1.5), cl('Soda water', 8)], [2, 2, 0, 1, 3], 'well'),
  mix('mint-lime-soda', 'Mint, lime, sugar & soda', 'fizz', { 'white-rum': 3, 'dark-rum': 1, gin: 1, vodka: 1, tequila: 1, bourbon: 1 },
    [t('Mint leaves', '8–10 leaves'), cl('Lime juice', 2.5), cl('Simple syrup', 1.5), cl('Soda water', 6)], [2, 2, 0, 1, 3], 'well',
    { method: 'built', garnishes: ['mint', 'lime-wheel'] }),

  // Spritzes & bubbles
  mix('aperol-spritz', 'Prosecco, Aperol & soda', 'spritz', { aperitivo: 3 },
    [cl('Prosecco', 6), cl('Aperol', 4), cl('Soda water', 2)], [2, 0, 1, 0, 3], 'well'),
  mix('campari-spritz', 'Prosecco & Campari', 'spritz', { aperitivo: 3 },
    [cl('Prosecco', 6), cl('Campari', 4), cl('Soda water', 2)], [1, 0, 3, 0, 3], 'well'),
  mix('elderflower-spritz', 'Prosecco & elderflower', 'spritz', { aperitivo: 3, gin: 1, vodka: 1 },
    [cl('Prosecco', 6), cl('Elderflower liqueur', 4), cl('Soda water', 2), t('Mint leaves', '3–4 leaves')], [2, 0, 0, 0, 3], 'back',
    { altGlasses: [], garnishes: ['mint', 'lemon-twist'] }),
  mix('kir', 'Crème de cassis & dry white wine', 'spritz', { aperitivo: 3 },
    [cl('Dry white wine', 9), cl('Crème de cassis', 1.5)], [2, 0, 0, 0, 2], 'back', { method: 'built', altGlasses: [], garnishes: ['lemon-twist', 'none'] }),
  mix('champagne-lemon', 'Champagne, lemon & sugar', 'fizz', { gin: 3, brandy: 3, vodka: 1, 'white-rum': 1, 'gin-calvados': 2, 'rum-brandy': 1 },
    [cl('Lemon juice', 1.5), cl('Simple syrup', 1.5), cl('Champagne / sparkling wine', 6)], [2, 2, 0, 2, 2], 'back',
    { glass: 'flute', method: 'shaken', altGlasses: [], garnishes: ['lemon-twist', 'cherry', 'none'] }),

  // Rich
  mix('coffee-liqueur', 'Coffee liqueur & espresso', 'rich', { vodka: 3, 'white-rum': 1, 'dark-rum': 1, tequila: 1, bourbon: 1 },
    [cl('Coffee liqueur', 2), cl('Espresso', 3), cl('Simple syrup', 0.5)], [2, 0, 2, 2, 0], 'back', { garnishes: ['none', 'cherry'] }),
  mix('cream-coffee', 'Cream & coffee liqueur', 'rich', { vodka: 3, 'dark-rum': 2, bourbon: 1, brandy: 1, 'rum-brandy': 1 },
    [cl('Coffee liqueur', 3), cl('Cream', 3)], [3, 0, 1, 1, 1], 'back', { glass: 'rocks', method: 'built', altGlasses: [], garnishes: ['none'] }),
  mix('cream-cacao', 'Cream & crème de cacao', 'rich', { brandy: 3, gin: 2, 'dark-rum': 2, bourbon: 1, 'rum-brandy': 2 },
    [cl('Crème de cacao', 2.5), cl('Cream', 2.5)], [3, 0, 0, 2, 0], 'back', { altGlasses: [], garnishes: ['nutmeg', 'none'] }),

  // ---- Curated twists: a classic's structure with one honest change. Never named as the classic. ----
  mix('maple-lemon', 'Lemon & maple', 'sour', { bourbon: 3, rye: 3, scotch: 2, 'dark-rum': 2, brandy: 2, 'rum-brandy': 1, gin: 1, 'white-rum': 1 },
    [cl('Lemon juice', 2.5), cl('Maple syrup', 1.5)], [2, 2, 0, 2, 0], 'back',
    { kind: 'twist', type: 'Maple Sour', twistOf: 'the sour template with maple in place of simple syrup', garnishes: ['lemon-twist', 'orange-slice', 'cherry', 'none'] }),
  mix('orgeat-lime', 'Lime & orgeat', 'sour', { 'white-rum': 3, 'dark-rum': 3, tequila: 2, brandy: 2, bourbon: 2, 'rum-brandy': 2, gin: 1 },
    [cl('Lime juice', 2.25), cl('Orgeat', 1.75)], [2, 2, 0, 2, 0], 'back',
    { kind: 'twist', type: 'Orgeat Sour', twistOf: 'the sour template with almond orgeat as the sweetener', garnishes: ['lime-wheel', 'mint', 'none'] }),
  mix('maple-bitters', 'Maple & bitters', 'old-fashioned', { bourbon: 3, rye: 3, scotch: 2, 'dark-rum': 2, brandy: 2, tequila: 2, 'rum-brandy': 1 },
    [cl('Maple syrup', 0.75), d('Angostura bitters', 2), d('Orange bitters', 1)], [1, 0, 1, 3, 0], 'back',
    { kind: 'twist', type: 'Maple Old Fashioned', twistOf: 'the old fashioned with maple syrup in place of sugar', garnishes: ['orange-twist', 'cherry', 'none'] }),
  mix('cynar-sweet', 'Cynar & sweet vermouth', 'negroni', { gin: 3, bourbon: 2, rye: 2, tequila: 1, 'dark-rum': 1 },
    [cl('Cynar', 3), cl('Sweet vermouth', 3)], [2, 0, 3, 2, 0], 'back',
    { kind: 'twist', type: 'Cynar Negroni', twistOf: 'the Negroni with Cynar in place of Campari', garnishes: ['orange-twist', 'orange-slice', 'grapefruit-twist'] }),
  mix('tonic-grapefruit', 'Tonic & grapefruit', 'highball', { gin: 3, vodka: 2, tequila: 2, 'white-rum': 1, aperitivo: 1 },
    [cl('Tonic water', 9), cl('Grapefruit juice', 3), cl('Lime juice', 0.5)], [1, 2, 1, 0, 3], 'well',
    { kind: 'twist', type: 'Grapefruit Tonic', twistOf: 'the gin & tonic with grapefruit juice added', garnishes: ['grapefruit-twist', 'lime-wheel', 'mint'] }),
  mix('apple-ginger', 'Apple, ginger beer & lemon', 'highball', { bourbon: 3, 'gin-calvados': 3, brandy: 3, rye: 2, 'dark-rum': 2, vodka: 1, gin: 1 },
    [cl('Apple juice', 6), cl('Ginger beer', 6), cl('Lemon juice', 1)], [2, 1, 0, 1, 3], 'back',
    { kind: 'twist', type: 'Apple Mule', twistOf: 'a mule with apple juice in the mix', garnishes: ['lemon-twist', 'orange-slice', 'mint'] }),
  mix('cynar-spritz', 'Prosecco & Cynar', 'spritz', { aperitivo: 3 },
    [cl('Prosecco', 6), cl('Cynar', 4), cl('Soda water', 2)], [1, 0, 3, 0, 3], 'back',
    { kind: 'twist', twistOf: 'the Aperol Spritz formula with Cynar', garnishes: ['orange-slice', 'lemon-twist'] }),
  mix('bianco-bitters', 'Bianco vermouth & orange bitters', 'spirit-forward', { gin: 3, 'white-rum': 2, tequila: 2, 'gin-calvados': 2, vodka: 1, brandy: 1, bourbon: 1 },
    [cl('Bianco vermouth', 2.5), d('Orange bitters', 2)], [1, 0, 1, 3, 0], 'back',
    { kind: 'twist', twistOf: 'a stirred vermouth drink, bianco instead of dry or sweet', garnishes: ['lemon-twist', 'orange-twist', 'olive', 'none'] }),
  mix('fino-bitters', 'Fino sherry, dry vermouth & bitters', 'spirit-forward', { gin: 3, 'gin-calvados': 2, vodka: 1, tequila: 1, 'white-rum': 1 },
    [cl('Fino sherry', 1.5), cl('Dry vermouth', 1), d('Orange bitters', 1)], [0, 0, 1, 3, 0], 'spec',
    { kind: 'twist', twistOf: 'a dry Martini with fino sherry added', garnishes: ['lemon-twist', 'olive', 'none'] }),
  mix('flip', 'Whole egg & sugar flip', 'rich', { brandy: 3, 'dark-rum': 3, bourbon: 2, rye: 2, 'rum-brandy': 2, scotch: 1, gin: 1 },
    [t('Whole egg', '1 whole egg'), cl('Simple syrup', 1.5)], [2, 0, 0, 2, 0], 'back',
    { kind: 'twist', type: 'Flip', method: 'dry-shake', altGlasses: [], twistOf: 'the old flip template: spirit, whole egg, sugar, grated nutmeg', garnishes: ['nutmeg', 'none'] }),

  // ---- Tiki: rum-led drinks built on our standard family quantities (4.5 cl base for highball and fizz, 5 cl for sours).
  // The real tiki classics differ in detail, so they are listed as 'close to' (ca) and never named as exact; other bases
  // get honest generic names. `prep` is method-specific advice shown only on the mix's own method (never on generated
  // method variants); `caveat` is always shown. Both exist because close-to notes suppress twistOf. ----
  mix('mai-tai', 'Orgeat, orange curaçao & lime', 'sour', { 'dark-rum': 3, 'white-rum': 2, 'rum-brandy': 2, brandy: 1, tequila: 1 },
    [cl('Lime juice', 2), cl('Orange curaçao', 1.5), cl('Orgeat', 1.5)], [2, 2, 0, 2, 0], 'back',
    { kind: 'twist', type: 'Orgeat-Curaçao Sour', glass: 'rocks', altGlasses: [], garnishes: ['mint', 'lime-wheel', 'cherry'],
      twistOf: 'the sour template with orange curaçao and almond orgeat',
      prep: 'Shake with ice, then strain over fresh crushed ice if you have it.' }),
  mix('painkiller', 'Pineapple, orange & cream of coconut', 'highball', { 'dark-rum': 3, 'white-rum': 2, 'rum-brandy': 1 },
    [cl('Pineapple juice', 9), cl('Orange juice', 3), cl('Cream of coconut', 3)], [3, 1, 0, 1, 2], 'back',
    { kind: 'twist', type: 'Pineapple-Orange-Coconut Cooler', method: 'shaken', garnishes: ['nutmeg', 'orange-slice', 'cherry'],
      twistOf: 'a tall rum cooler with pineapple, orange and cream of coconut',
      prep: 'Shake with ice, then strain over fresh ice.',
      caveat: "The dairy flag is a conservative name match on 'cream'. Cream of coconut is a coconut product, not dairy cream, but check the label." }),
  mix('pina-colada', 'Pineapple & cream of coconut', 'highball', { 'white-rum': 3, 'dark-rum': 2, 'rum-brandy': 1, vodka: 1 },
    [cl('Pineapple juice', 9), cl('Cream of coconut', 3), cl('Lime juice', 0.5)], [3, 1, 0, 1, 2], 'back',
    { kind: 'twist', type: 'Pineapple-Coconut Cooler', method: 'shaken', garnishes: ['cherry', 'orange-slice', 'none'],
      twistOf: 'a tall rum cooler with pineapple, cream of coconut and a little lime, in the spirit of the Piña Colada',
      prep: 'Shake with ice, then strain over fresh ice. Not blended.',
      caveat: "The dairy flag is a conservative name match on 'cream'. Cream of coconut is a coconut product, not dairy cream, but check the label." }),
  mix('navy-grog', 'Lime, grapefruit, honey & soda', 'sour', { 'dark-rum': 3, 'white-rum': 2, 'rum-brandy': 2, bourbon: 1 },
    [cl('Lime juice', 2), cl('Grapefruit juice', 2), cl('Honey syrup', 1.5), cl('Soda water', 3)], [2, 2, 0, 2, 1], 'spec',
    { kind: 'twist', type: 'Honey-Grapefruit Sour', glass: 'rocks', altGlasses: [], garnishes: ['lime-wheel', 'mint', 'orange-slice'],
      twistOf: 'a grog-style sour: spirit, lime, grapefruit, honey, a splash of soda',
      prep: 'Shake the rest with ice, then strain over fresh crushed ice if you have it.' }),
  mix('rum-swizzle', 'Lime, demerara, mint & bitters', 'fizz', { 'dark-rum': 3, 'white-rum': 2, 'rum-brandy': 1, gin: 1 },
    [t('Mint leaves', '8 leaves'), cl('Lime juice', 2.5), cl('Demerara syrup', 1.5), d('Angostura bitters', 4)], [1, 2, 1, 2, 2], 'back',
    { kind: 'twist', type: 'Swizzle', method: 'built', garnishes: ['mint', 'lime-wheel'],
      twistOf: 'a swizzle-style drink: mint, lime, demerara and bitters over crushed ice',
      prep: 'Add everything to the glass, fill with crushed ice and churn (swizzle) with a swizzle stick or bar spoon until the outside frosts, then top up with more crushed ice.' }),

  // ---- Curated experiments: credible, proportioned, but no classic behind them. Order by spec. ----
  mix('pineapple-chili', 'Pineapple, lime & chili agave', 'sour', { tequila: 3, 'white-rum': 2, vodka: 1, gin: 1, 'dark-rum': 1, 'rum-brandy': 1 },
    [cl('Pineapple juice', 3), cl('Lime juice', 2), cl('Chili-agave syrup', 1.5)], [2, 2, 0, 2, 0], 'spec',
    { kind: 'experimental', type: 'Pineapple-Chili Sour', garnishes: ['salt-rim', 'lime-wheel', 'none'] }),
  mix('cucumber-basil', 'Cucumber, basil & lime', 'sour', { gin: 3, vodka: 2, tequila: 2, 'white-rum': 1 },
    [t('Cucumber slices', '3 slices, muddled'), t('Basil leaves', '4 leaves'), cl('Lime juice', 2.25), cl('Simple syrup', 1.5)], [1, 2, 0, 2, 0], 'back',
    { kind: 'experimental', type: 'Cucumber-Basil Sour', garnishes: ['mint', 'lime-wheel', 'none'] }),
  mix('earl-grey-lemon', 'Lemon & Earl Grey syrup', 'sour', { gin: 3, bourbon: 2, brandy: 2, 'gin-calvados': 2, 'dark-rum': 1, rye: 1, vodka: 1 },
    [cl('Lemon juice', 2.25), cl('Earl Grey syrup', 1.75)], [2, 2, 0, 2, 0], 'back',
    { kind: 'experimental', type: 'Earl Grey Sour', garnishes: ['lemon-twist', 'orange-twist', 'none'] }),
  mix('passion-vanilla', 'Passion fruit, lime & vanilla', 'sour', { 'white-rum': 3, 'dark-rum': 2, tequila: 2, vodka: 2, 'rum-brandy': 1, gin: 1 },
    [cl('Passion fruit purée', 3), cl('Lime juice', 2), cl('Vanilla syrup', 1.25)], [2, 2, 0, 2, 0], 'spec',
    { kind: 'experimental', type: 'Passion Sour', garnishes: ['lime-wheel', 'mint', 'none'] }),
  mix('pear-honey', 'Pear, lemon & honey', 'sour', { gin: 3, brandy: 3, 'gin-calvados': 3, bourbon: 2, vodka: 1, 'white-rum': 1 },
    [cl('Pear juice', 3), cl('Lemon juice', 1.5), cl('Honey syrup', 1.5)], [2, 2, 0, 2, 0], 'back',
    { kind: 'experimental', type: 'Pear-Honey Sour', garnishes: ['lemon-twist', 'none'] }),
  mix('espresso-tonic', 'Espresso & tonic', 'highball', { vodka: 2, 'dark-rum': 3, bourbon: 2, brandy: 1, 'white-rum': 1, tequila: 1 },
    [cl('Espresso', 3), cl('Tonic water', 9)], [1, 0, 2, 1, 3], 'spec',
    { kind: 'experimental', type: 'Espresso Tonic', garnishes: ['orange-twist', 'lemon-twist', 'none'] }),
  mix('amaro-cola', 'Amaro, cola & lemon', 'highball', { bourbon: 3, 'dark-rum': 3, rye: 2, brandy: 2, scotch: 1 },
    [cl('Amaro Averna', 2), cl('Cola', 10), cl('Lemon juice', 0.5)], [2, 1, 2, 1, 3], 'spec',
    { kind: 'experimental', type: 'Amaro & Cola', garnishes: ['orange-slice', 'lemon-twist', 'cherry'] }),
  mix('grapefruit-campari', 'Grapefruit, Campari & soda', 'highball', { gin: 3, tequila: 3, vodka: 1, 'white-rum': 1 },
    [cl('Grapefruit juice', 5), cl('Campari', 1.5), cl('Lime juice', 0.5), cl('Soda water', 6)], [1, 2, 3, 1, 3], 'spec',
    { kind: 'experimental', type: 'Bitter Grapefruit Highball', garnishes: ['grapefruit-twist', 'lime-wheel', 'orange-slice'] }),
  mix('shrub-soda', 'Berry shrub & soda', 'highball', { gin: 3, bourbon: 2, vodka: 2, 'white-rum': 2, rye: 1, brandy: 1, tequila: 1 },
    [cl('Berry shrub (berries, sugar, cider vinegar)', 3), cl('Soda water', 9)], [2, 2, 0, 1, 3], 'back',
    { kind: 'experimental', type: 'Shrub Highball', garnishes: ['mint', 'lemon-twist', 'lime-wheel'] }),
  mix('iced-tea', 'Black tea, lemon & honey', 'highball', { bourbon: 3, 'dark-rum': 2, gin: 2, brandy: 2, vodka: 1, scotch: 1, 'white-rum': 1 },
    [cl('Cold black tea', 9), cl('Lemon juice', 1.5), cl('Honey syrup', 1.25)], [2, 1, 1, 1, 3], 'back',
    { kind: 'experimental', type: 'Iced Tea Highball', garnishes: ['lemon-twist', 'mint', 'orange-slice'] }),
  mix('cacao-bitters', 'Crème de cacao & bitters', 'old-fashioned', { 'dark-rum': 3, bourbon: 3, brandy: 3, rye: 2, tequila: 2, 'rum-brandy': 2, scotch: 1 },
    [cl('Crème de cacao', 0.75), d('Angostura bitters', 1), d('Orange bitters', 2)], [2, 0, 1, 3, 0], 'spec',
    { kind: 'experimental', type: 'Cacao Old Fashioned', garnishes: ['orange-twist', 'cherry', 'none'] }),
  mix('chartreuse-vermouth', 'Green chartreuse & sweet vermouth', 'spirit-forward', { brandy: 3, 'gin-calvados': 3, gin: 3, rye: 2, bourbon: 2, 'dark-rum': 1, tequila: 1 },
    [cl('Green chartreuse', 1.5), cl('Sweet vermouth', 2), d('Orange bitters', 1)], [2, 0, 1, 3, 0], 'spec',
    { kind: 'experimental', garnishes: ['orange-twist', 'cherry', 'none'] }),
  mix('amaro-espresso', 'Amaro, espresso & maple', 'rich', { bourbon: 2, 'dark-rum': 3, brandy: 2, vodka: 2, rye: 1 },
    [cl('Amaro Averna', 2.5), cl('Espresso', 3), cl('Maple syrup', 1)], [2, 0, 3, 2, 0], 'spec',
    { kind: 'experimental', altGlasses: [], garnishes: ['none', 'cherry'] }),
  mix('bianco-spritz', 'Prosecco, bianco vermouth & soda', 'spritz', { aperitivo: 3, gin: 2, vodka: 1 },
    [cl('Prosecco', 6), cl('Bianco vermouth', 4), cl('Soda water', 2)], [2, 0, 1, 0, 3], 'back',
    { kind: 'experimental', type: 'Bianco Spritz', garnishes: ['lemon-twist', 'olive', 'orange-slice'] }),
];

// ---- Method / service variants of a mix ----
// A variant is a different way to make the same mix (different technique or length), not a different glass or garnish.
// Each is limited to mixes where it is a real bar practice. `factor` is its sampling weight against the standard version.
// Carbonated ingredients are never shaken or rolled: variants that shake or roll top them afterwards.
export const VARIANTS = [
  { id: 'built', label: 'built in the glass', method: 'built', families: ['old-fashioned', 'negroni'], glasses: ['rocks'], factor: 0.35 },
  { id: 'rolled', label: 'rolled', method: 'thrown', glasses: ['highball'], factor: 0.45,
    mixes: ['tomato-spice', 'cranberry-lime', 'iced-tea', 'apple-ginger', 'grapefruit-soda', 'grapefruit-campari', 'shrub-soda'] },
  { id: 'short', label: 'short', method: 'built', glasses: ['rocks'], factor: 0.35, scaleFizz: 0.5, adj: { long: -2 },
    mixes: ['tonic', 'ginger-beer', 'cola-lime', 'soda-lemon', 'tonic-grapefruit', 'apple-ginger', 'amaro-cola'] },
  { id: 'long', label: 'long, topped with soda', method: 'shaken', glasses: ['highball'], factor: 0.4, add: [cl('Soda water', 6)], adj: { long: 3 },
    mixes: ['maple-lemon', 'orgeat-lime', 'earl-grey-lemon', 'passion-vanilla', 'pear-honey', 'pineapple-chili', 'cucumber-basil'] },
  { id: 'egg', label: 'with egg white', method: 'dry-shake', glasses: ['coupe'], factor: 0.4, add: [t('Egg white', '1 egg white')],
    garnishes: ['none', 'lemon-twist'], mixes: ['maple-lemon', 'orgeat-lime', 'earl-grey-lemon', 'passion-vanilla', 'pear-honey'] },
  // Curated gap fillers: explicit variants that carry their own kind/type/blurb, so the engine needs no per-mix branches.
  // `spirits` limits the bases the variant is credible for; ingredients (and so exclusions) are still computed from the mix.
  { id: 'pineapple-campari-long', label: 'built tall with soda', method: 'built', glasses: ['highball'], factor: 0.3,
    mixes: ['jungle-bird'], spirits: ['dark-rum', 'white-rum', 'tequila'], add: [cl('Chilled soda water', 6)], adj: { long: 2, sweet: -1 },
    kind: 'experimental', type: 'Pineapple-Campari Long Drink',
    blurb: 'A lighter, tall riff on the pineapple-Campari sour, not the Jungle Bird. Build over ice: stir the spirit, pineapple, lime, Campari and syrup in the glass, then top with cold soda and stir gently once. Do not shake.' },
  { id: 'campari-vermouth-long', label: 'built tall with soda', method: 'built', glasses: ['highball'], factor: 0.3,
    mixes: ['campari-sweet'], spirits: ['gin', 'bourbon', 'rye'], add: [cl('Chilled soda water', 6)], adj: { long: 2 },
    kind: 'twist', type: 'Long Campari-Vermouth Highball',
    blurb: 'A lengthened Negroni-style drink, not the classic. Build over ice: stir the spirit, Campari and sweet vermouth in the glass, then top with cold soda and stir gently once. Do not shake.' },
  { id: 'long-egg', label: 'long, with egg white', method: 'dry-shake', glasses: ['highball'], factor: 0.25,
    add: [t('Egg white', '1 egg white'), cl('Soda water', 6)], adj: { long: 3 }, garnishes: ['none', 'lemon-twist'],
    mixes: ['maple-lemon', 'earl-grey-lemon', 'pear-honey'] },
];

// Classics that are also correctly served in a second glass (every other classic keeps its one canonical glass).
export const CLASSIC_ALT_GLASSES = {
  'bourbon|lemon-syrup': ['rocks'], 'rye|lemon-syrup': ['rocks'], 'tequila|lime-triple': ['rocks'], 'tequila|lime-agave': ['rocks'],
};


// Exact (spirit, mix) pairs → classic names. glassOverride swaps the glass for the classic.
const c = (name, spirit, mix, note, glassOverride) =>
  ({ name, spirit, mix, ...(note ? { note } : {}), ...(glassOverride ? { glassOverride } : {}) });

// Classics whose stored spec differs from the real recipe: kept as "close to", never named as the exact classic.
const ca = (name, spirit, mix, why) => ({ name, spirit, mix, approx: why });

export const CLASSICS = [
  c('Whiskey Sour', 'bourbon', 'lemon-syrup'), c('Whiskey Sour', 'rye', 'lemon-syrup', 'Rye version'),
  c('Gin Sour', 'gin', 'lemon-syrup'), c('Brandy Sour', 'brandy', 'lemon-syrup'),
  c('Rum Sour', 'white-rum', 'lemon-syrup'),
  c('Gin Sour with egg white', 'gin', 'lemon-egg', 'Often just called a Gin Sour in bars'),
  c('Whiskey Sour (egg white)', 'bourbon', 'lemon-egg', 'Boston sour'),
  c('Brandy Sour (egg white)', 'brandy', 'lemon-egg', 'Brandy standing in for pisco'),
  c('Daiquiri', 'white-rum', 'lime-syrup'), c('Gimlet', 'gin', 'lime-syrup'),
  c('Vodka Gimlet', 'vodka', 'lime-syrup'), c('Aged Daiquiri', 'dark-rum', 'lime-syrup'),
  c("Tommy's Margarita", 'tequila', 'lime-agave'),
  c("Bee's Knees", 'gin', 'lemon-honey'), c('Gold Rush', 'bourbon', 'lemon-honey'),
  c('Rye Gold Rush', 'rye', 'lemon-honey'),
  c('Sidecar', 'brandy', 'lemon-triple'), c('White Lady', 'gin', 'lemon-triple'),
  c('Lemon Drop', 'vodka', 'lemon-triple', 'Sugar rim optional'),
  c('Margarita', 'tequila', 'lime-triple', 'Salt rim', undefined),
  c('Kamikaze', 'vodka', 'lime-triple'),
  c('Aviation', 'gin', 'lemon-maraschino'), ca('Casino', 'gin', 'lemon-maraschino', 'the classic uses Old Tom gin'),
  c('Penicillin', 'scotch', 'penicillin'),
  c('Paper Plane', 'bourbon', 'paper-plane'),
  c('Jungle Bird', 'dark-rum', 'jungle-bird'),
  c('Dry Martini', 'gin', 'dry-vermouth'), c('Vodka Martini', 'vodka', 'dry-vermouth'),
  c('Manhattan', 'rye', 'sweet-vermouth'), c('Bourbon Manhattan', 'bourbon', 'sweet-vermouth'),
  c('Rob Roy', 'scotch', 'sweet-vermouth'), c('Martinez', 'gin', 'sweet-vermouth'),
  c('Brandy Manhattan', 'brandy', 'sweet-vermouth'),
  c('Old Fashioned', 'bourbon', 'sugar-bitters'), c('Rye Old Fashioned', 'rye', 'sugar-bitters'),
  c('Rum Old Fashioned', 'dark-rum', 'sugar-bitters'), c('Scotch Old Fashioned', 'scotch', 'sugar-bitters'),
  c('Negroni', 'gin', 'campari-sweet'), c('Boulevardier', 'bourbon', 'campari-sweet'),
  c('Rye Boulevardier', 'rye', 'campari-sweet'), ca('Americano', 'aperitivo', 'campari-sweet', 'the classic is topped with soda'),
  ca('White Negroni', 'gin', 'campari-dry', 'the real one uses Suze, not Campari'),
  c('Black Manhattan', 'rye', 'amaro-bitters'),
  c('Last Word', 'gin', 'chartreuse-maraschino'),
  c('Gin & Tonic', 'gin', 'tonic'), c('Vodka Tonic', 'vodka', 'tonic'),
  c('Moscow Mule', 'vodka', 'ginger-beer'), c('Dark & Stormy', 'dark-rum', 'ginger-beer'),
  ca("Horse's Neck", 'brandy', 'ginger-beer', 'the classic is built with ginger ale and a long lemon peel'),
  c('Paloma', 'tequila', 'grapefruit-soda'),
  ca('Gin Rickey', 'gin', 'soda-lemon', 'the classic uses lime, not lemon'), c('Highball', 'scotch', 'soda-lemon'),
  c('Cuba Libre', 'white-rum', 'cola-lime'), c('Whiskey & Coke', 'bourbon', 'cola-lime'),
  c('Cape Codder', 'vodka', 'cranberry-lime'),
  ca('Cosmopolitan', 'vodka', 'cranberry-lime', 'the classic adds triple sec and is shaken'),
  c('Bloody Mary', 'vodka', 'tomato-spice'), c('Bloody Maria', 'tequila', 'tomato-spice'),
  c('Tom Collins', 'gin', 'lemon-sugar-soda'), c('Whiskey Collins', 'bourbon', 'lemon-sugar-soda'),
  c('Mojito', 'white-rum', 'mint-lime-soda'),
  c('Aperol Spritz', 'aperitivo', 'aperol-spritz'), c('Campari Spritz', 'aperitivo', 'campari-spritz'),
  c('Hugo', 'aperitivo', 'elderflower-spritz', 'Elderflower, mint, prosecco'),
  c('Kir', 'aperitivo', 'kir'),
  c('French 75', 'gin', 'champagne-lemon'), c('French 75 (cognac)', 'brandy', 'champagne-lemon', 'Cognac version, old-school'),
  ca('Mai Tai', 'dark-rum', 'mai-tai', 'published recipes vary, but are usually more rum-forward, with less orgeat and curaçao than this spec'),
  ca('Painkiller', 'dark-rum', 'painkiller', 'published recipes vary in rum amount and proportions; this is a generic shaken version with a 4.5 cl base'),
  ca('Piña Colada', 'white-rum', 'pina-colada', 'the classic is usually blended with ice and has no lime; this one is shaken with a little lime added'),
  ca('Navy Grog', 'dark-rum', 'navy-grog', 'published recipes vary, but often blend several rums and are served over crushed ice; this uses one base'),
  ca("Queen's Park Swizzle", 'dark-rum', 'rum-swizzle', 'published recipes vary in rum amount and sweetener; this one is built and churned with demerara syrup'),
  c('Espresso Martini', 'vodka', 'coffee-liqueur'),
  c('White Russian', 'vodka', 'cream-coffee'),
  c('Brandy Alexander', 'brandy', 'cream-cacao'), c('Alexander', 'gin', 'cream-cacao', 'Original gin version'),
];
