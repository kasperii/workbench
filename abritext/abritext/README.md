# abritext

Layered text where AI-written layers look different. They're set in a technical monospace, give off a prismatic chromatic-aberration glow, and light passes through their glyphs as if they were glass, throwing a soft, grainy rainbow across the page. Pinching in or clicking unfolds the next layer like blinds turning, until you reach the human original. Plain JS, zero dependencies, and the CSS loads itself.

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
- copy the `abritext/` folder (four files) into your project
- once it's published to npm: `npm i abritext`, then `import 'abritext/element'`
- from a CDN: `<script type="module" src="https://cdn.jsdelivr.net/npm/abritext/abritext/abri-text.js">`

## Behaviour
- **Input:**
  - click, tap, Enter or `+` goes deeper
  - Shift-click, Esc or `-` goes back
  - one pinch gesture (trackpad or touch) moves one layer
  - clicking on the last layer folds back to the first
- **Events:** `abritext:change` fires with `detail` set to `{ index, count, kind, label, layer }`.
- **Light:** a WebGL2 shader rasterises the visible glyphs and marches light back through them, once per spectral colour along a slightly fanned angle, blurring as it goes. The light sways slowly, swings through each fold, and leans toward the pointer. Without WebGL2, a CSS gradient bloom takes its place. It renders at half resolution, runs at about 20 fps when idle, and stops when the text is off screen.
- **Without JS:** every layer stays readable. With `prefers-reduced-motion`, the change is a crossfade and the light holds still.

## Tune it
- **Attributes or options:**
  - `aberration` (px, peak)
  - `slat-duration` / `slatDuration`
  - `close-duration` / `closeDuration`
  - `overlap` (0–1)
  - `stagger`
  - `no-wrap` / `wrap: false`
  - `light` picks a light preset, and can change live: `rake` (a raking beam from the upper right), `center` (light from the middle of the text), `overhead`, `torch` (follows the pointer) or `facets` (three beams). The presets are exported as `LIGHTS`
  - `no-caustic` / `caustic: false` turns the WebGL light off and keeps the CSS bloom
- **CSS variables** on `abri-text` or `.abritext`:
  - `--abritext-ai-font` and `--abritext-human-font` set the faces
  - `--abritext-red`, `-orange`, `-amber`, `-teal`, `-blue` and `-violet` set the spectrum, and `--abritext-haze` (0–1) sets how strong the spectral bloom gets while text moves
  - `--abritext-light` (strength), `-light-angle` (degrees; 90 is straight down), `-light-length` (em), `-light-spread` (radians of spectral fan), `-light-soft`, `-light-grain` and `-light-chroma` shape the caustic. `--abritext-light-rest` on a layer (0–1) sets how much light it keeps at rest: 0.45 on AI layers, 0 on the original
  - `--abritext-rest` sets the faint glow left on AI text at rest (`0px` turns it off)
  - `--abritext-grain` (0–1) sets how strong the film grain gets while text moves. It is always gone at rest.
- **Layer text:** layers should be plain prose. Inline markup is kept at rest but flattened while a layer animates.
