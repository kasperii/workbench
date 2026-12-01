# Grogbot: research and architecture plan

Grogbot is a quick drink generator. It helps a bartender or a guest land on a drink they can actually make or order, using a one-armed-bandit interface styled like a hand-drawn menu at a good wine bar.

This document covers what the data says, how the generator should work, and what to draw. Nothing here is built yet.

---

## 1. Source data

The corpus is a JSON export of **77 IBA Official Cocktails**. Each record has `name`, `glass`, `category`, `ingredients[]`, `garnish` and `preparation`.

Things to know before trusting it:

- **There are two kinds of ingredient line.** 227 lines are measured (`amount` + `unit` + `ingredient`, sometimes with a brand or style `label`). 53 lines are free-text `special` entries such as "2 dashes Angostura Bitters", "1 sugar cube", "1 raw egg white" or "6 Mint sprigs". Accents, sugar cubes, egg white and herbs live *only* in the free text, so a parser that reads only measured lines will miss every egg-white sour and every muddled drink.
- **It is an older edition of the IBA list.** It contains drinks that have since been dropped (Rose, Yellow Bird, Golden Dream) and lacks newer additions (Paloma, Penicillin, Last Word and others). That's fine as a structural corpus, but it isn't "the current IBA list".
- **Glass names are coarse.** `martini` is used for every stemmed cocktail glass (32 drinks), while the preparation text says "cocktail glass".
- **Some records are wrong or inconsistent.** Fix these by hand before anything reads them as truth:

| Drink | Problem |
|---|---|
| Pisco Sour | `glass: old-fashioned`, but the preparation says "strain into a chilled champagne flute" |
| Whiskey Sour | `glass: old-fashioned`, but the preparation defaults to a cocktail glass, with rocks as an option |
| Sea Breeze | `glass: highball`, but the preparation says "rock glass" |
| French Martini | The preparation says *stir*, with pineapple juice. Pineapple needs shaking for its foam, and most specs shake it |
| Barracuda | No preparation at all |
| Russian Spring Punch | "Top with sparkling wine" appears only in the preparation, not in the ingredients |
| Casino | Orange bitters measured as **1 cl**, which is almost certainly meant as dashes |
| Margarita | The preparation mentions "blend" (in a note about fruit margaritas), which naive parsers misread |
| 6 drinks | `category` is missing |

Every number below comes from a script run over this file. Families and roles were assigned by hand where noted.

---

## 2. Data findings

### 2.1 Drinks are small

| Measured ingredients per drink | Drinks |
|---|---|
| 1 | 4 |
| 2 | 24 |
| 3 | 31 |
| 4 | 13 |
| 5–7 | 5 |

**71% of classics have 2 or 3 measured ingredients.** Most of the rest are accents (dashes, a sugar cube, a sprig). A generator that emits 5+ measured components is already off-distribution. That's the first sign of a cursed drink.

### 2.2 Base spirits: one, almost always

| Base spirits in the drink | Drinks | Which |
|---|---|---|
| 1 | **64 (83%)** | everything else |
| 0 | 8 (10%) | wine-led (Mimosa, Bellini, Kir, Spritz), aperitivo-led (Americano), liqueur-led (Grasshopper, Golden Dream, B52) |
| 2 | 4 (5%) | Vesper (gin + vodka), Angel Face (gin + calvados), Mai Tai (white + dark rum), Between the Sheets (rum + cognac) |
| 4 | 1 | Long Island Iced Tea |

Drinks containing each base family: gin 19, vodka 17, rum 14 (white 11, dark/gold 4), brandy 12 (cognac 9, pisco, calvados, kirsch), whiskey 7, tequila 5, cachaça 1.

Base pours cluster tightly. **4.5 cl is the modal pour**, with a range of 3–6 cl when the spirit is the base. Pours of 1.5 cl appear only in split bases or the Long Island.

### 2.3 Modifiers: the "second booze" is usually not a spirit

| Modifier present | Drinks |
|---|---|
| liqueur | 36 |
| none | 31 |
| aromatised wine only (vermouth, Lillet, port) | 7 |
| bitter aperitivo + vermouth (Negroni, Americano) | 2 |
| bitter aperitivo only (Spritz) | 1 |

**46 of 77 drinks (60%) pair a base with exactly one modifier family.**

The orange liqueurs dominate: triple sec, Cointreau, Grand Marnier and curaçao together appear in **13 drinks (17%)**. The rest is a long tail: maraschino/cherry 5, Galliano 4, amaretto 3, coffee 3, crème de cassis 2, apricot brandy 2, and one each of Drambuie, Bénédictine, absinthe, crème de menthe, crème de cacao, raspberry, blackberry and peach.

Observed base-to-modifier pairings, counting drinks:

- **Gin:** dry vermouth 2, sweet vermouth 1, Campari 1, Lillet 1, triple sec/Cointreau 3, maraschino/cherry 3, apricot 2, blackberry 1, Bénédictine 1.
- **Vodka:** triple sec/Cointreau 4, coffee 2, and one each of cassis, amaretto, dry vermouth, Galliano, Lillet, peach and raspberry. Vodka takes anything, which is exactly why it's the least interesting reel stop.
- **Rum:** triple sec/curaçao 4, maraschino 2, Galliano 2.
- **Brandy:** triple sec 2, and one each of crème de cacao, crème de menthe, amaretto, apricot, absinthe, dry vermouth and port.
- **Whiskey:** sweet vermouth 1, Drambuie 1, amaretto 1.
- **Tequila:** triple sec/Cointreau 2.

### 2.4 Citrus pairing is a real rule

| Base | Lemon | Lime |
|---|---|---|
| gin | **10** | 2 |
| brandy | 3 | 0 |
| whiskey | 1 | 0 |
| rum | 3 | **7** (+1 muddled) |
| tequila | 1 | **3** |
| cachaça | 0 | 1 (muddled) |
| vodka | 4 | 3 (+1 muddled) |

**Gin, brandy and whiskey take lemon. Rum, tequila and cachaça take lime. Vodka goes either way.** The citrus should be derived from the base. It should never be spun independently.

### 2.5 Sweetness: a syrup is worth about two liqueurs

Short sours split into two sub-families with very different sweet-to-sour ratios:

- **Syrup-sweetened sours** (Daiquiri, Bacardi, Whiskey Sour, Pisco Sour, Clover Club, Tommy's): the median ratio of sweetener to citrus is **0.6**.
- **Liqueur-sweetened sours, the "daisy" branch** (Margarita, Sidecar, White Lady, Kamikaze, Lemon Drop, Cosmopolitan, Aviation and others): the median ratio of liqueur to citrus is **1.0**, with a range of 1.0–2.0.

So **1 part syrup does the sweetening work of about 1.7 parts liqueur**. The generator needs this conversion to swap "lime & sugar" for "lime & orange liqueur" without making the drink cloying.

Base-to-citrus ratio in short sours: **median 2.4** (range 1.0 for the Kamikaze to 4.0 for the Casino and Hemingway). Syrups used: plain/gomme/simple 10, grenadine 5, raspberry 1, orgeat 1.

### 2.6 Method follows structure, but it belongs to the family

Parsed from the preparation text: shake 35, build 26, stir 9, muddle 4, blend 1, layer 1, unknown 1.

The best ingredient-only rule I found agrees with IBA on **64 of 77 drinks (83%)**:

1. Egg or cream → shake.
2. At least 1.5 cl citrus (except tomato drinks) → shake.
3. A long mixer or wine → build.
4. Other juice or espresso → shake.
5. Everything else is spirit and modifier only → stir if served up, build if on rocks.

The 13 misses are the interesting part. Four are data errors or blank records, and the rest are **tradition, not chemistry**:

- **Gin Fizz vs John Collins:** near-identical specs (4.5 gin, 3 lemon, 1–1.5 syrup, soda). The Fizz is shaken and the Collins is built. Same ingredients, different drink.
- **Vesper:** shaken, because Bond said so. A rule says stir.
- **Bramble:** built over crushed ice despite its lemon and syrup.
- **Sazerac and Derby:** stirred, with the sugar or mint as an accent, not muddled.

**Conclusion: method should be a property of the drink family (template), with the ingredient rule kept only as a validator.** You can't derive "Collins" from ingredients. It's a name for a structure plus a method.

The firm physical rules worth enforcing everywhere:

- Never shake anything carbonated. Shake the base, then top up.
- Egg white means a dry shake.
- A spirit-only drink served up is stirred.
- Cream and egg are always shaken.

### 2.7 Glass follows family and serve

| Glass (as labelled) | Drinks | Measured volume, median (range) | Methods |
|---|---|---|---|
| cocktail (`martini`) | 32 | 7.5 cl (6–14) | shake 24, stir 8 |
| highball (+1 collins) | 21 | 15.5 cl (6–20.5) | build 12, shake 7, muddle 1 |
| old-fashioned / rocks | 14 | 7.0 cl (4.5–10) | build 9, muddle 2, shake 2, stir 1 |
| flute / tulip | 4 | 10–15 cl | build, shake |
| margarita, hurricane, shot, hot-drink, wine | 1–2 each | | |

**Four glass shapes cover 71 of 77 drinks (92%).** A simple rule agrees with IBA on 63 of 77 (82%):

- wine-topped → flute
- long mixer, or citrus plus bubbles → highball
- shaken or stirred → cocktail glass
- otherwise → rocks

The misses are speciality glasses and "up vs. rocks" choices (Whiskey Sour, Pisco Sour). **So glass is a function of (family, serve), where serve is "up" or "rocks". It should never be an independent spin.**

### 2.8 Garnish: half of classics don't have one

**39 of 77 (51%)** list a garnish. Six more hide it in the preparation text: nutmeg on two, a salt or sugar rim on two, and lemon-peel oils on two.

Garnished share by family:

| Family | Garnished |
|---|---|
| highball | **9/9** |
| old fashioned | **3/3** |
| tropical / punch | 4/5 |
| spirit-forward stirred | 6/8 |
| long sour | 7/10 |
| wine / sparkling | 4/6 |
| liqueur sour (daisy) | 4/12 |
| syrup sour | 1/6 |
| duo (spirit + liqueur) | 1/8 |
| juice-sweetened short | 0/4 |
| cream / flip | 0/4 |

Fruits mentioned: lemon 14, cherry 12, orange 10, lime 7, mint 4, pineapple 4. Forms: slice 21, twist 8, wedge 6. In **24 of 39** the garnish echoes an ingredient (lime wedge on a lime drink, mint on a mint drink). Most of the rest are orange-and-cherry on whiskey, brandy or tropical drinks.

The rules that fall out:

- **Long drinks are garnished.** Use a wheel or wedge of the drink's own citrus.
- **Stirred spirit-forward drinks get a twist:** lemon on gin and vodka, orange on brown spirits and Campari, an olive or cherry by tradition.
- **Shaken drinks served up are usually ungarnished.** The foam is the garnish.
- **Cherry** goes with sweet-leaning or whiskey/brandy drinks.
- **Dusting** (nutmeg) is for cream and flip drinks.

Garnish is a legitimate place for a little randomness ("flair"), but only inside the set the family allows.

### 2.9 The structural families

Every drink was assigned to one family by hand. These families are the generator's templates.

| Family | Count | Shape (cl) | Method → glass |
|---|---|---|---|
| **Sour, syrup** | 6 | base 4.5 · citrus 2–3 · syrup 1–2 (+ optional egg white) | shake → cocktail, or rocks |
| **Sour, liqueur ("daisy")** | 12 | base 4–5 · citrus 1.5–2 · liqueur 1.5–3 | shake → cocktail |
| **Long sour** (Collins, Fizz, Buck/Mule, Mojito, French 75) | 10 | sour core + 6–12 soda, ginger or sparkling wine | shake or build → highball (flute for wine) |
| **Highball** | 9 | base 4–6 · mixer 9–12 (about 1:2–1:3) · optional dash of citrus | build → highball |
| **Spirit-forward stirred** | 8 | base 5–6 · vermouth 1–2 (dry ≈ 6:1, sweet ≈ 5:2), or equal parts 1:1:1 (Negroni) · dash of bitters | stir → cocktail; Negroni is built → rocks |
| **Duo** (after dinner) | 8 | base : liqueur at 2:1 (Black Russian, Stinger, Rusty Nail) or 1:1 (Godfather, Godmother, French Connection) | build → rocks; stir → cocktail |
| **Juice-sweetened short** | 4 | base 3.5–6 · juice 1.5–6 · a few drops of grenadine or liqueur | shake → cocktail |
| **Tropical / punch** | 5 | base 4–6 · 2+ juices · citrus · syrup or liqueur | shake or blend → highball |
| **Wine / sparkling** | 6 | modifier 1–4 · wine 6–10 | build → flute, wine glass or rocks |
| **Old Fashioned** | 3 | base 4.5–6 · sugar · bitters (or mint) | muddle/build → rocks; stir → rocks |
| **Cream / flip** | 4 | equal parts base or liqueur : liqueur : cream, about 1:1:1 | shake → cocktail |
| **Oddballs** | 2 | B52 (layered), Irish Coffee (hot) | out of scope for the generator |

Strength (alcohol-bearing cl per drink): most drinks sit between **4.5 and 7 cl**. The stiffest are the Negroni, Between the Sheets and Angel Face (9 cl), then the Vesper (8.25). The lightest are wine-led (0–1 cl of spirit). This gives "stiff" and "light" an objective scale.

**Allergens and diet:** egg appears in 4 drinks (Pisco Sour, Clover Club, Ramos Fizz, Porto Flip), plus an optional egg white in the Whiskey Sour. Dairy appears in 6 (Alexander, Grasshopper, Golden Dream, Irish Coffee, Ramos Fizz, B52 via Baileys), and coconut in the Piña Colada. Almost all of this sits in the free-text lines, so it must be modelled explicitly.

---

## 3. One spirit or two?

**One base spirit, plus at most one modifier. A split base is a rare bonus, never a default.**

- The data is unambiguous: 83% of classics have a single base, and only 5 of 77 have more than one.
- The "second booze" in a good drink is almost always a **modifier** with a different job: sweetness (liqueur), bitterness (aperitivo or amaro), or aromatics and dilution (vermouth or Lillet). It is not another 4 cl of spirit.
- Split bases work only for **affine pairs**: gin + vodka, gin + calvados, white + dark rum, rum + cognac. Even then the pair takes the base volume between them (3 + 3, or 4 + 2). A split base should come from a short whitelist, show up rarely (around 5%), and be presented as a special symbol on the reel ("Gin & Calvados"). It must never be two blind spins added together.
- A **zero-spirit base** ("aperitivo & bubbles": vermouth, Aperol, Campari, sparkling wine) should be a real stop on the spirit reel. It's 10% of the corpus, and it's the natural answer to "something light".

---

## 4. The core tension: slot machine vs. orderable drink

The fun of a one-armed bandit comes from independent random reels. A drink is good only when its parts depend on each other. Five independent reels (spirit × mix × method × glass × garnish) give things like *"tequila, lemon & cream, stirred, flute, olive"*. Most of that combinatorial space is cursed.

Most of the dimensions in the brief are **consequences, not choices**:

- **The mix decides the method**, via the family. Citrus or cream means shake; spirit-only means stir; long and fizzy means build. The Collins/Fizz split shows this has to live in the family.
- **Family and serve decide the glass**, which agrees with IBA 82% of the time on a simple rule.
- **The base decides the citrus** (§2.4).
- **Family and citrus decide the garnish**, with a little room for flair.

### Recommendation: five visible reels, two real spins, one flair spin, two that lock

Keep the five reels Kasper asked for, so the bandit reads as a bandit. Only some of them roll freely:

| # | Reel | What it does | Stops |
|---|---|---|---|
| 1 | **Spirit** | **Spins freely.** Weighted by directives and holds. | gin · vodka · white rum · dark rum · tequila · whiskey · brandy · aperitivo & bubbles (+ rare split-base symbols) |
| 2 | **Mix** | **Spins, filtered and weighted by the spirit.** Each stop is a *mix package*, not a lone ingredient: "lemon & sugar", "lime & orange liqueur", "lemon & maraschino", "ginger beer & lime", "sweet vermouth & bitters", "dry vermouth", "Campari & sweet vermouth", "amaretto", "coffee liqueur", "cream & cacao", "soda & lemon", "orange juice", "pineapple & lime"… Every package belongs to exactly one family and already carries the right citrus for the base. | about 30–40 packages in total; about 8–15 valid for any one spirit |
| 3 | **Method** | **Locks.** Derived from the family, and drops into place after reel 2 stops, with a satisfying clunk. | shaken · stirred · built · muddled · shaken & topped |
| 4 | **Glass** | **Locks.** Derived from (family, serve). Where the family allows both up and rocks (sours, duos), the reel does a short constrained spin between those two only. | coupe · rocks · highball · flute · wine glass |
| 5 | **Garnish** | **Flair spin**, only within the family's allowed set. It may land on "—" (none), which is honest for half of classics. | twist · wheel · wedge · cherry · mint · olive · nutmeg · none |

Machine mechanics that map onto constraints:

- **Hold** (a fruit-machine staple) is a **hard constraint**. Hold *gin*, pull again, and you get a different gin drink. A hold on the mix reel forces the spirit reel to respin only among compatible spirits.
- **Nudge** steps one reel to the next *valid* neighbour. Use it as a "close, but not quite" button.
- **Jackpot:** when the final combination matches a real classic, the card names it: *"That's a Sidecar."* This is the main reward. It turns the gamble into something you can order by name at any bar.
- **Near-miss:** when the result is one substitution away from a classic, say so in bartender language: *"A Sidecar made with gin instead of cognac. Close to a White Lady."* This is the orderability guarantee for novel results. A guest can say exactly that to a bartender.

Spin outcomes are decided *before* the animation starts, as in real slot machines. The reels then animate to a predetermined stop, so the animation never affects correctness.

---

## 5. Generation approaches compared

### A. Family templates + affinity graph + constraint filter

- **Families** (§2.9) define slots (base, sour, sweet, modifier, lengthener, accent), a ratio range per slot, method, serve options, glass and garnish rules.
- **The affinity graph** has weighted edges base ↔ package, package ↔ garnish, and base ↔ base (for splits). It's seeded from IBA co-occurrence (§2.3) and topped up by hand where the corpus is thin. For example, tequila only shows up with orange liqueur in the data, but tequila with grapefruit and soda is obviously good.
- **The constraint layer** applies holds and directives as filters. It then does weighted sampling with a no-repeat memory.

**Pros:** every output is well-formed by construction. It's explainable ("shaken because it has citrus"). Directives map cleanly onto filters and weights. It's deterministic and testable, and it's small (all data fits in one JSON file).

**Cons:** quality depends on hand-curating affinities. Outputs can feel samey within a family. Novelty is bounded by the package list.

### B. Curated corpus + "Mr Potato Head" substitutions

Pick a real recipe, then swap one component for a same-role sibling from a substitution table: cognac → gin in a Sidecar; triple sec → maraschino; lemon → lime when the base changes.

**Pros:** the most orderable option. Every result is "a known drink, but with X". The names come free ("a Mezcal Margarita"), and bartenders understand it instantly.

**Cons:** two or more swaps compound errors fast. It needs the same role annotation as A anyway. Novelty is low. The corpus is skewed (vodka has 17 drinks, many of them 1990s disco drinks).

### C. Flavour-vector balance model

Give each ingredient numbers: sugar g/L, acid g/L, ABV, bitterness, aroma tags. Solve the amounts to hit target bands, such as sugar:acid, final ABV around 15–25% for shaken drinks, and dilution.

**Pros:** real balance maths. It's the only approach that can *compute* a spec for an unseen combination, and "sweeter / stiffer" become literal slider moves.

**Cons:** balance is necessary but not sufficient. Whether gin and Galliano belong together is an aroma-affinity question that vectors don't answer, so it can give perfectly balanced but cursed drinks. It also needs sourced numbers for every bottle, offers false precision, and is the hardest to explain on a menu card.

### (D. LLM generation, considered and rejected for the core)

An LLM would produce fluent, plausible-sounding drinks with invented names and flavour text. That is precisely the slop aesthetic we're avoiding, and it isn't deterministic, testable or offline. It might be useful later as an optional naming assistant, and nowhere else.

### Recommendation: **A as the engine, B as the anchor, C-lite as the balance check**

1. **Engine (A).** Spirit and mix packages are spun under family templates and affinity weights, so method, glass and garnish are derived.
2. **Anchor (B).** The IBA corpus, with the quirks fixed, is the source of affinity weights, the jackpot table, and near-miss explanations ("a Sidecar with gin"). Classics get a modest weight bonus in guest mode.
3. **Balance check (C-lite).** No full flavour model, just two numbers per ingredient (relative sweetness and ABV) and two checks per spec:
   - sweet:sour within the family band, using the conversion of 1 syrup ≈ 1.7 liqueur;
   - alcohol-bearing cl within the family band.

   This is also how "sweeter" and "stiffer" shift amounts *inside* a family's observed range.

**The space is small enough to enumerate, so no solver is needed.** About 8 spirits × about 35 packages gives roughly 280 pairs, of which perhaps 150–200 are valid. Add serve and garnish variants and that's still only about 1,000 drinks. Precompute the whole valid set on load, then implement holds, directives and dead-end checks as plain filters over it. This keeps the logic trivial to test: every valid drink can be listed, eyeballed and unit-checked in CI.

### Sketch of the data model

```jsonc
// ingredients.json
{ "id": "maraschino", "role": "liqueur", "sweet": 0.5, "abv": 32,
  "tags": ["cherry", "floral"], "stock": "back-bar", "contains": [] }
{ "id": "egg-white", "role": "texture", "contains": ["egg"], "stock": "well" }

// families.json
{ "id": "sour-daisy", "label": "Sour",
  "slots": { "base": [4, 5], "citrus": [1.5, 2.5], "liqueur": [1.5, 3] },
  "method": "shake", "serve": ["up"], "glass": { "up": "coupe" },
  "garnish": { "none": 0.6, "twist": 0.2, "wheel": 0.2 },
  "sweetToSour": [0.9, 1.5], "alcoholCl": [5.5, 9] }

// packages.json
{ "id": "lemon-maraschino", "label": "Lemon & maraschino", "family": "sour-daisy",
  "fill": { "citrus": "lemon", "liqueur": "maraschino" },
  "bases": { "gin": 1.0, "rum": 0.8, "brandy": 0.5, "vodka": 0.4 } }

// classics.json (from IBA, quirks fixed)
{ "name": "Aviation", "family": "sour-daisy", "base": "gin",
  "package": "lemon-maraschino", "spec": { "gin": 4.5, "maraschino": 1.5, "lemon": 1.5 } }
```

Generation: `valid = enumerate(bases × packages) where affinity > 0`, then `pool = valid ∩ holds ∩ hardFilters`, then `pick = weightedSample(pool, softWeights × classicBonus × noRepeat)`. Then compute the spec from family slot ranges nudged by directives, derive method, glass and garnish, and look up the jackpot or near-miss.

---

## 6. Directives and filters

There are two kinds of directive, and they must behave differently.

### Hard exclusions: these remove options and are never relaxed silently

- **Spirit or ingredient exclusions:** *no vodka*, *no tequila*, *no coffee*.
- **Diet and allergens:** *no egg*, *no dairy*, *vegan* (egg white and cream are both hidden in the free-text lines, so model them as `contains` tags), *no nuts* (orgeat and amaretto).
- **Equipment and stock:** *no shaker* (builds and stirs only), *no fresh citrus*, and *only what I have*, an inventory list for bartender mode.
- **Holds** on any reel.

### Soft nudges: these reweight, and shift amounts inside the family band

| Nudge | Effect on choice | Effect on spec |
|---|---|---|
| sweet ↔ dry | favour daisy/cream/tropical ↔ stirred/syrup sours | sweet:sour toward the top ↔ bottom of the band |
| stiff ↔ light | favour stirred/duo/OF ↔ highball/long/wine | alcohol-bearing cl toward the top ↔ bottom; longer mixer |
| long ↔ short | highball/long sour/tropical ↔ everything else | |
| bitter · fruity · creamy · fizzy · herbal | package tag weights | |
| before ↔ after dinner | uses IBA `category` as a prior (aperitif: stirred/bitter/wine; digestif: duo/cream) | |

### Dead ends

Because the valid set is precomputed, a dead end can be detected *before* a pull.

- After each directive change, count the pool. If it's empty, **disable the lever** and say which directive conflicts, in menu voice: *"No spirits, no wine, no citrus: the bar is closed. Drop one?"*
- If a hard filter leaves only a handful of drinks, say so: *"3 drinks left."* That's honest and useful. With so few left, the machine is closer to a menu than a game.
- Soft nudges never cause dead ends. They only reweight. If a soft nudge conflicts with the hard pool (for example *creamy* + *vegan*), it simply has no effect, and its chip shows as dimmed.
- Relax soft nudges first. Never relax a hard one without telling the user.

---

## 7. Interface: a hand-drawn menu card with a lever

### Principles (anti-slop)

Avoid:

- gradients, glassmorphism, neon, drop-shadowed cards, glowing buttons
- purple/teal "AI" palettes, sparkles, emoji, confetti
- fake handwriting fonts (Caveat, Indie Flower and the like)
- paper-texture JPEGs
- invented cocktail names and flavour poetry ("a whisper of citrus dances…")

Do:

- **Text first.** The page must look finished with *zero* illustrations. Drawings are progressive enhancement, never layout-bearing.
- **One paper colour, one ink, one accent.** Warm off-white paper (around `#f4efe6`), warm near-black ink (around `#1f1c19`), and a single oxblood or bordeaux accent used in at most two places (the jackpot name and the lever knob). All drawings are monochrome SVG with `fill="currentColor"`, so the ink colour stays in CSS and dark mode is free.
- **Bartender language.** Results read like a menu entry and an order ticket: *"Gin · lemon · maraschino — shaken, served up, no garnish. 4.5 / 1.5 / 1.5."* Use names only for real classics; otherwise use the descriptive form ("Gin Sour with Maraschino").
- **Restraint in motion.** Reels roll like a menu being reprinted, not a casino. Use a short vertical roll with a slight overshoot, staggered stops, and derived reels that drop in last with a "clunk". Respect `prefers-reduced-motion` with an instant swap or crossfade.

### Layout

- **Mobile first** (the current preview is mobile).
  - The card is a narrow centred column.
  - Each reel is a **menu line**: a small-caps label on the left ("SPIRIT"), then a dotted leader, then a value window that rolls vertically within one line height. A menu is already a stack of lines, so the reels are the menu.
  - The lever is a pull-down gesture on the card. A visible drawn lever on the right edge works the same on desktop.
- Holds are small text toggles beside each line ("hold"), not padlock icons.
- Directives sit beneath the reels as a short row of text chips in italic ("no vodka", "sweeter", "long"). They can be set and cleared with a tap.
- The result is shown below a hairline rule:
  - jackpot name or descriptive name
  - the spec in cl (or oz, as a toggle)
  - the glass drawing with its garnish
  - a one-line "how to order" for guests

### Typography

- **One serif family with real small caps and old-style figures.** Candidates: *EB Garamond*, *Libre Caslon Text* or *Newsreader*.
  - Spec numbers use old-style figures.
  - Reel labels are letter-spaced small caps.
  - Directives are italic.
- **The only "handwriting" is Kasper's actual hand.** The wordmark "Grogbot" and maybe "pull" are lettered on paper and digitised like the drawings. Dynamic text (reel values, specs) stays typeset, so it's accessible and translatable.
- Use a hairline rule, a single ornament at most (also hand-drawn), and generous margins.

---

## 8. Hand-drawn asset plan

### Minimal drawing checklist

**Required for v1: 12 drawings**

| # | Drawing | Covers |
|---|---|---|
| 1 | **Coupe** (the cocktail glass; recommended over the V-martini for the wine-bar look) | 32 IBA drinks + all "up" results |
| 2 | **Rocks / old-fashioned** | 14 + all "rocks" results |
| 3 | **Highball** (also used for collins) | 21 |
| 4 | **Flute** (also used for tulip) | 4 |
| 5 | **Wine glass** | Kir, Spritz-style, aperitivo & bubbles |
| 6 | Bottle: **gin** | |
| 7 | Bottle: **vodka** | |
| 8 | Bottle: **rum** (one shape serves white and dark; the reel text distinguishes them) | |
| 9 | Bottle: **tequila** | |
| 10 | Bottle: **whiskey** | |
| 11 | Bottle: **brandy** | |
| 12 | Bottle: **aperitivo** (a short, generic one; also used for split-base and zero-spirit stops) | |

**Optional, v1.1 or later: 9 drawings**

| # | Drawing |
|---|---|
| 13 | Lemon twist |
| 14 | Citrus wheel (one drawing; the text names lemon, lime or orange) |
| 15 | Cherry |
| 16 | Mint sprig |
| 17 | Olive (on a pick) |
| 18 | Lever / handle |
| 19 | Shaker (method reel) |
| 20 | Mixing glass + spoon (method reel) |
| 21 | Wordmark "Grogbot" |

Speciality glasses (margarita, hurricane, shot, Irish coffee) are **not** drawn. Jackpots that need them fall back to the nearest drawn glass, with the real glass named in text. Brand-specific bottles are never drawn.

Garnish drawings are positioned on the glass by anchor points (rim-left, rim-right, inside) set once per glass. That avoids drawing every glass-and-garnish combination.

### Drawing conventions (so 12 drawings look like one set)

- One pen for everything: the same fineliner or dip pen and the same nib, on the same paper.
- **Draw on a template sheet:** a grid of boxes with a common baseline and centre line in light blue pencil, which drops out at the threshold step.
  - Glasses share one baseline and are drawn at relative real-world scale: highball tallest, coupe widest, rocks squat.
  - Bottles share their own baseline and scale.
- Draw about 3–4× the display size. Use line work only, or very light hatching, and keep the amount of hatching identical across the set.
- Draw each item 2–3 times and pick the best. Wobble is the point, so don't over-correct it.

### Digitisation pipeline

1. **Capture.** Scan at 600 dpi greyscale. A phone scan app in black-and-white document mode is acceptable under flat, even light.
2. **Split and clean.** Crop to template cells and normalise levels. With ImageMagick:
   `magick cell.png -colorspace Gray -level 15%,85% -threshold 55% cell.pbm`
3. **Vectorise with potrace,** using low smoothing to keep the hand:
   `potrace cell.pbm -s --turdsize 8 --alphamax 0.8 --opttolerance 0.2 -o cell.svg`
   Inkscape's *Trace Bitmap* is an alternative.
4. **Tidy.** In Inkscape, remove specks, set a shared `viewBox` per asset type (for example 200×300 for glasses with the baseline at y = 290, and the same for bottles), and add garnish anchor points as named `<circle>` elements or a small JSON file.
5. **Optimise.** Run `svgo` with conservative settings: keep the `viewBox`, set float precision to 2 or more, and don't merge or simplify paths aggressively. Replace fills with `currentColor`.
6. **Ship** as inline SVG or one `<symbol>` sprite. Twelve assets should come to roughly 30–80 KB total.

Keep the raw scans in the source tree (or alongside it) so the set can be re-traced with different settings later.

Alternative: ship the scans as cleaned, transparent PNGs, which keeps the real ink texture. It costs size, crispness and CSS recolouring, so prefer SVG and only consider PNG if potrace flattens the character too much.

---

## 9. Pitfalls

1. **Independent reels.** This is the single biggest risk. Spinning method, glass or citrus independently gives cursed drinks no matter how good the rest is.
2. **Trusting the corpus as-is.** Fix the quirks in §1 first, and don't take the glass names, the 1990s vodka skew or the categories as gospel.
3. **Ignoring the free-text lines.** Egg white, sugar cubes, bitters and mint live there. Without them, sours come out flat, directives miss allergens, and muddled drinks vanish.
4. **Ingredient sprawl.** Every added liqueur multiplies curation work. Start with about 35 ingredients and about 35 packages, and grow from the jackpot and near-miss logs.
5. **Slop creep.** Invented names, flavour poetry, sparkles, faux-handwriting fonts. The menu voice is terse and factual.
6. **False precision.** Don't build the full flavour-vector model. Two numbers per ingredient and the family bands are enough.
7. **Orderability ≠ validity.** A drink can be balanced but need crème de violette. Tag ingredients by stock tier (well / back bar / specialty) and down-weight the specialty tier in guest mode.
8. **Drawing scope creep.** 12 drawings, one template, one pen. The UI must be finished before the first drawing arrives.

---

## 10. Open decisions

1. **Primary user: guest or bartender?** Guest mode leans on classics, stock tiers and "how to order" lines. Bartender mode allows riffs, inventory filtering and spec focus. The recommendation is guest first, with a "classics ↔ riffs" dial.
2. **Reel set.** The recommendation is five visible reels, with spirit and mix spinning, method and glass locking, and garnish as flair (§4). The alternative is fewer, fully free reels, which needs a coarser package list.
3. **Corpus and naming.** Use the 77 IBA drinks with fixes, or also add newer classics and a house list? Should non-classic results get descriptive names only (recommended), or invented names?
4. **Cocktail glass and drawing commitment.** Coupe or V-martini, and sign off on the 12-drawing v1 list so the UI can be built against placeholder boxes of the right proportions.
