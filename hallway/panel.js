// Home Assistant loads this as a custom panel (see README). The panel itself runs in a same-origin
// iframe so its styles and Home Assistant's never meet, and borrows the logged-in connection:
// no address, no token.
class HallwayPanel extends HTMLElement {
  set hass(hass) {
    this.current = hass;
    this.listener?.(hass);
  }

  get hass() { return this.current; }

  connectedCallback() {
    if (this.firstChild) return;
    const frame = document.createElement('iframe');
    frame.src = new URL('index.html', import.meta.url).href;
    frame.title = 'Hallway';
    // Covers Home Assistant's own header and sidebar.
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:1000;background:#000';
    this.append(frame);
  }
}
if (!customElements.get('hallway-panel')) customElements.define('hallway-panel', HallwayPanel);
