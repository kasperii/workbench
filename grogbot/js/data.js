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
  rocks: { id: 'rocks', label: 'Rocks' },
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

export const FAMILIES = {
  sour: { method: 'shaken', glass: 'coupe', garnishes: ['lemon-twist', 'lime-wheel', 'cherry', 'none'], baseCl: 5 },
  'spirit-forward': { method: 'stirred', glass: 'coupe', garnishes: ['lemon-twist', 'orange-twist', 'cherry', 'olive', 'none'], baseCl: 5 },
  'old-fashioned': { method: 'stirred', glass: 'rocks', garnishes: ['orange-twist', 'lemon-twist', 'cherry'], baseCl: 6 },
  negroni: { method: 'stirred', glass: 'rocks', garnishes: ['orange-twist', 'orange-slice', 'lemon-twist'], baseCl: 3 },
  highball: { method: 'built', glass: 'highball', garnishes: ['lime-wheel', 'lemon-twist', 'orange-slice', 'mint', 'grapefruit-twist'], baseCl: 4.5 },
  fizz: { method: 'shaken', glass: 'highball', garnishes: ['lemon-twist', 'lime-wheel', 'cherry', 'mint'], baseCl: 4.5 },
  spritz: { method: 'built', glass: 'wine', garnishes: ['orange-slice', 'lemon-twist', 'olive'], baseCl: 0 },
  rich: { method: 'shaken', glass: 'coupe', garnishes: ['nutmeg', 'cherry', 'none'], baseCl: 4.5 },
};

// Ingredient shorthands: cl = centilitres, d = dashes, t = free text.
const cl = (name, n) => ({ name, cl: n });
const d = (name, n) => ({ name, dash: n });
const t = (name, text) => ({ name, text });

// Mix package: scores are [sweet, sour, bitter, stiff, long] (0-3).
const mix = (id, label, family, spirits, ingredients, [sweet, sour, bitter, stiff, long], tier = 'well', extra = {}) =>
  ({ id, label, family, spirits, ingredients, sweet, sour, bitter, stiff, long, allergens: [], tier, ...extra });

const SOURBASE = { gin: 3, vodka: 1, 'white-rum': 2, 'dark-rum': 2, tequila: 2, bourbon: 3, rye: 3, scotch: 2, brandy: 3, 'gin-calvados': 2, 'rum-brandy': 2 };
const WHISKEYS = { bourbon: 3, rye: 3, scotch: 2 };

export const MIX_PACKAGES = [
  // Sours
  mix('lemon-syrup', 'Lemon & simple syrup', 'sour', SOURBASE,
    [cl('Lemon juice', 2.5), cl('Simple syrup', 1.5)], [2, 2, 0, 2, 0]),
  mix('lemon-egg', 'Lemon, syrup & egg white', 'sour', { ...SOURBASE, vodka: 1 },
    [cl('Lemon juice', 2.5), cl('Simple syrup', 1.5), t('Egg white', '1 egg white')], [2, 2, 0, 2, 0], 'well',
    { method: 'dry-shake', allergens: ['egg'] }),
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
    [cl('Lemon juice', 2), cl('Maraschino liqueur', 1.5), t('Crème de violette', 'optional bar spoon')], [2, 2, 1, 2, 0], 'spec'),
  mix('penicillin', 'Lemon, honey & ginger', 'sour', { scotch: 3, bourbon: 2, rye: 2, 'dark-rum': 1, gin: 1 },
    [cl('Lemon juice', 2.25), cl('Honey-ginger syrup', 2), t('Peated scotch float', '0.75 cl')], [2, 2, 0, 2, 0], 'back',
    { glass: 'rocks', method: 'shaken', garnishes: ['lemon-twist', 'none'] }),
  mix('paper-plane', 'Amaro, Aperol & lemon', 'sour', { bourbon: 3, rye: 3, scotch: 1, brandy: 1 },
    [cl('Amaro Nonino', 2.25), cl('Aperol', 2.25), cl('Lemon juice', 2.25)], [2, 2, 2, 1, 0], 'spec', { garnishes: ['lemon-twist', 'none'] }),
  mix('jungle-bird', 'Pineapple, Campari & lime', 'sour', { 'dark-rum': 3, 'white-rum': 2, 'rum-brandy': 2, tequila: 1 },
    [cl('Pineapple juice', 4.5), cl('Campari', 1.5), cl('Lime juice', 1.5), cl('Simple syrup', 1.25)], [2, 2, 2, 1, 1], 'spec',
    { glass: 'rocks', garnishes: ['orange-slice', 'lime-wheel', 'cherry'] }),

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
    [cl('Green chartreuse', 2.25), cl('Maraschino liqueur', 2.25), cl('Lime juice', 2.25)], [2, 2, 2, 3, 0], 'spec', { garnishes: ['cherry', 'none'] }),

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
    { garnishes: ['mint', 'lemon-twist'] }),
  mix('kir', 'Crème de cassis & dry white wine', 'spritz', { aperitivo: 3 },
    [cl('Dry white wine', 9), cl('Crème de cassis', 1.5)], [2, 0, 0, 0, 2], 'back', { method: 'built', garnishes: ['lemon-twist', 'none'] }),
  mix('champagne-lemon', 'Champagne, lemon & sugar', 'fizz', { gin: 3, brandy: 3, vodka: 1, 'white-rum': 1, 'gin-calvados': 2, 'rum-brandy': 1 },
    [cl('Lemon juice', 1.5), cl('Simple syrup', 1.5), cl('Champagne / sparkling wine', 6)], [2, 2, 0, 2, 2], 'back',
    { glass: 'flute', method: 'shaken', garnishes: ['lemon-twist', 'cherry', 'none'] }),

  // Rich
  mix('coffee-liqueur', 'Coffee liqueur & espresso', 'rich', { vodka: 3, 'white-rum': 1, 'dark-rum': 1, tequila: 1, bourbon: 1 },
    [cl('Coffee liqueur', 2), cl('Espresso', 3), cl('Simple syrup', 0.5)], [2, 0, 2, 2, 0], 'back', { garnishes: ['none', 'cherry'] }),
  mix('cream-coffee', 'Cream & coffee liqueur', 'rich', { vodka: 3, 'dark-rum': 2, bourbon: 1, brandy: 1, 'rum-brandy': 1 },
    [cl('Coffee liqueur', 3), cl('Cream', 3)], [3, 0, 1, 1, 1], 'back', { glass: 'rocks', method: 'built', garnishes: ['none'], allergens: ['dairy'] }),
  mix('cream-cacao', 'Cream & crème de cacao', 'rich', { brandy: 3, gin: 2, 'dark-rum': 2, bourbon: 1, 'rum-brandy': 2 },
    [cl('Crème de cacao', 2.5), cl('Cream', 2.5)], [3, 0, 0, 2, 0], 'back', { garnishes: ['nutmeg', 'none'], allergens: ['dairy'] }),
];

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
  c('Espresso Martini', 'vodka', 'coffee-liqueur'),
  c('White Russian', 'vodka', 'cream-coffee'),
  c('Brandy Alexander', 'brandy', 'cream-cacao'), c('Alexander', 'gin', 'cream-cacao', 'Original gin version'),
];
