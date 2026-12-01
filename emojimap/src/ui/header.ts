// Top bar: place name, centre coordinates, search, emoji atlas, and the capture bag.
import type { Collection } from '../game/capture';
import { TWEMOJI_BASE, twemojiFile } from '../emoji/sprites';

export interface HeaderHandlers {
  onSearch: (q: string) => void;
  onAtlas: () => void;
}

export function buildHeader(root: HTMLElement, h: HeaderHandlers, bag: Collection) {
  root.innerHTML = `
    <span class="hd-name"></span>
    <span class="hd-coords"></span>
    <span class="hd-weather"></span>
    <form class="hd-search"><input placeholder="Go to a place…" /></form>
    <button class="hd-atlas" title="All emojis, and where they appear">🔤 Atlas</button>
    <button class="hd-bag" title="Animals you caught">🎒 <span class="hd-count">0</span></button>
    <span class="hd-status"></span>
    <div class="hd-bagpanel" hidden></div>`;
  const name = root.querySelector<HTMLSpanElement>('.hd-name')!;
  const coords = root.querySelector<HTMLSpanElement>('.hd-coords')!;
  const status = root.querySelector<HTMLSpanElement>('.hd-status')!;
  const weather = root.querySelector<HTMLSpanElement>('.hd-weather')!;
  const count = root.querySelector<HTMLSpanElement>('.hd-count')!;
  const panel = root.querySelector<HTMLDivElement>('.hd-bagpanel')!;
  const form = root.querySelector<HTMLFormElement>('.hd-search')!;
  const input = form.querySelector('input')!;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim()) h.onSearch(input.value.trim());
    input.blur();
  };
  root.querySelector<HTMLButtonElement>('.hd-atlas')!.onclick = h.onAtlas;

  const renderBag = () => {
    const list = bag.entries();
    const found = list.filter((e) => e.n > 0).length;
    panel.innerHTML =
      `<div class="bag-title">Caught ${bag.total} animals · ${found} of ${list.length} species</div><div class="bag-grid">` +
      list
        .map((e) =>
          e.n
            ? `<div class="bag-item" title="${e.name}"><img src="${TWEMOJI_BASE + twemojiFile(e.emoji)}" alt="${e.emoji}"/><b>${e.n}</b><span>${e.name}</span></div>`
            : `<div class="bag-item unknown" title="Not caught yet"><span class="q">?</span><b></b><span>???</span></div>`,
        )
        .join('') +
      '</div><div class="bag-hint">Click an animal on the map to catch it.</div>';
  };
  root.querySelector<HTMLButtonElement>('.hd-bag')!.onclick = () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) renderBag();
  };

  return {
    setPlace(text: string) {
      if (name.textContent !== text) name.textContent = text;
    },
    setCoords(lat: number, lon: number, cellMeters: number) {
      coords.textContent = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : 'W'}  · ${Math.round(cellMeters)} m/cell`;
    },
    setWeather(text: string) {
      if (weather.textContent !== text) weather.textContent = text;
    },
    setStatus(text: string) {
      if (status.textContent !== text) status.textContent = text;
    },
    caught(n: number) {
      count.textContent = String(n);
      count.parentElement!.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 300 });
      if (!panel.hidden) renderBag();
    },
  };
}
