# abritext

Layered text where AI-written layers look different. They're set in a technical monospace and give off a prismatic chromatic-aberration glow. Pinching in or clicking unfolds the next layer like blinds turning, until you reach the human original. Plain JS, zero dependencies, and the CSS loads itself.

## Use it

**As a tag:** one import, then wrap your text.

```html
<script type="module" src="abritext/abri-text.js"></script>

<abri-text>
  <p data-layer="ai">Short summary</p>
  <p data-layer="ai">Longer summary</p>
  <p data-layer="human">Original text</p>
</abri-text>
```

**As a function:** for when you already have the element.

```js
import { abritext } from './abritext/abritext.js';
const a = abritext(document.querySelector('#story'), { aberration: 10 });
a.next(); a.prev(); a.go(2); a.destroy();
```

Optionally, add `abri-text:not(:defined) { opacity: 0 }` to your page CSS so the text doesn't flash before the module loads.

**Ways to get the files:**
- copy the `abritext/` folder (three files) into your project
- once it's published to npm: `npm i abritext`, then `import 'abritext/element'`
- from a CDN: `<script type="module" src="https://cdn.jsdelivr.net/npm/abritext/abritext/abri-text.js">`

## Behaviour
- **Input:**
  - click, tap, Enter or `+` goes deeper
  - Shift-click, Esc or `-` goes back
  - one pinch gesture (trackpad or touch) moves one layer
  - clicking on the last layer folds back to the first
- **Events:** `abritext:change` fires with `detail` set to `{ index, count, kind, label, layer }`.
- **Without JS:** every layer stays readable. With `prefers-reduced-motion`, the change is a crossfade.

## Tune it
- **Attributes or options:**
  - `aberration` (px, peak)
  - `slat-duration` / `slatDuration`
  - `close-duration` / `closeDuration`
  - `overlap` (0–1)
  - `stagger`
  - `no-wrap` / `wrap: false`
- **CSS variables** on `abri-text` or `.abritext`:
  - `--abritext-ai-font` and `--abritext-human-font` set the faces
  - `--abritext-red`, `-orange`, `-amber`, `-teal`, `-blue` and `-violet` set the spectrum, and `--abritext-haze` (0–1) sets how strong the spectral bloom gets while text moves
  - `--abritext-rest` sets the faint glow left on AI text at rest (`0px` turns it off)
  - `--abritext-grain` (0–1) sets how strong the film grain gets while text moves. It is always gone at rest.
- **Layer text:** layers should be plain prose. Inline markup is kept at rest but flattened while a layer animates.
