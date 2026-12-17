// <abri-text>: the abritext effect as a custom element.
//
//   <script type="module" src="abritext/abri-text.js"></script>
//
//   <abri-text aberration="10">
//     <p data-layer="ai">Short summary</p>
//     <p data-layer="ai">Longer summary</p>
//     <p data-layer="human">Original</p>
//   </abri-text>
//
// Attributes map to options (kebab-case): aberration, slat-duration,
// close-duration, overlap, stagger, no-wrap, no-caustic, light
// (rake, center, overhead, torch or facets; it can change live). The element exposes next(),
// prev(), go(i) and index, and fires abritext:change like the function API.
// Light DOM on purpose: your page's fonts and colours reach the text.

import { abritext } from './abritext.js';

const NUMERIC = ['aberration', 'slatDuration', 'closeDuration', 'overlap', 'stagger', 'closeStagger'];
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

class AbriText extends HTMLElement {
  static observedAttributes = ['light'];
  attributeChangedCallback(name, _, value) {
    if (name === 'light') this._abritext?.setLight(value);
  }
  connectedCallback() {
    if (this._abritext) return;
    const opts = {};
    for (const key of NUMERIC) {
      const v = this.getAttribute(kebab(key));
      if (v != null && v !== '') opts[key] = Number(v);
    }
    if (this.hasAttribute('no-wrap')) opts.wrap = false;
    if (this.hasAttribute('no-caustic')) opts.caustic = false;
    if (this.hasAttribute('light')) opts.light = this.getAttribute('light');
    this._abritext = abritext(this, opts);
  }
  disconnectedCallback() {
    this._abritext?.destroy();
    this._abritext = null;
  }
  next() { return this._abritext?.next(); }
  prev() { return this._abritext?.prev(); }
  go(i) { return this._abritext?.go(i); }
  get index() { return this._abritext?.index ?? 0; }
}

if (!customElements.get('abri-text')) customElements.define('abri-text', AbriText);
export { AbriText };
