// Top bar: place name, centre coordinates, weather, search, the capture bag and a short status.
import type { Collection } from '../game/capture';
import { TWEMOJI_BASE, twemojiFile } from '../emoji/sprites';

export interface HeaderHandlers {
  onSearch: (q: string) => void;
}

export function buildHeader(root: HTMLElement, h: HeaderHandlers, bag: Collection) {
  root.innerHTML = `
    <span class="hd-name"></span>
    <span class="hd-coords"></span>
    <span class="hd-weather"></span>
    <button class="hd-search-btn hd-icon" title="Search for a place" aria-label="Search">🔍</button>
    <form class="hd-search"><input placeholder="Go to a place…" enterkeyhint="search" /></form>
    <button class="hd-bag hd-icon" title="Your bag: animals and food you caught" aria-label="Bag">🎒</button>
    <span class="hd-status"></span>
    <div class="hd-bagpanel" hidden></div>`;
  const name = root.querySelector<HTMLSpanElement>('.hd-name')!;
  const coords = root.querySelector<HTMLSpanElement>('.hd-coords')!;
  const status = root.querySelector<HTMLSpanElement>('.hd-status')!;
  const weather = root.querySelector<HTMLSpanElement>('.hd-weather')!;
  const panel = root.querySelector<HTMLDivElement>('.hd-bagpanel')!;
  const form = root.querySelector<HTMLFormElement>('.hd-search')!;
  const input = form.querySelector('input')!;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim()) h.onSearch(input.value.trim());
    input.blur();
    root.classList.remove('searching');
  };
  // On phones the search field hides behind 🔍 and opens below the bar.
  root.querySelector<HTMLButtonElement>('.hd-search-btn')!.onclick = () => {
    const open = root.classList.toggle('searching');
    if (open) input.focus();
  };
  const bagBtn = root.querySelector<HTMLButtonElement>('.hd-bag')!;

  let bagTab = 0;
  const renderBag = () => {
    const all = bag.entries();
    const item = (e: (typeof all)[number]) =>
      e.n
        ? `<div class="bag-item" title="${e.name}"><img src="${TWEMOJI_BASE + twemojiFile(e.emoji)}" alt="${e.emoji}"/><b>${e.n}</b><span>${e.name}</span></div>`
        : `<div class="bag-item unknown" title="Not caught yet"><span class="q">?</span><b></b><span>???</span></div>`;
    const tabs: [string, typeof all][] = [['Animals', all.filter((e) => !e.food)], ['Food', all.filter((e) => e.food)]];
    const tab = (k: number) => {
      const [, list] = tabs[k];
      const found = list.filter((e) => e.n > 0);
      return `<div class="bag-grid">${[...found, ...list.filter((e) => !e.n)].map(item).join('')}</div>`; // caught first
    };
    panel.innerHTML =
      `<div class="bag-tabs">${tabs
        .map(([t, list], k) => `<button data-k="${k}" class="${k === bagTab ? 'on' : ''}">${t} ${list.filter((e) => e.n).length}/${list.length}</button>`)
        .join('')}</div>` +
      tab(bagTab) +
      '<div class="bag-hint">Click animals and food on the map to catch them. Food turns up in towns, local to each part of the world.</div>';
    panel.querySelectorAll<HTMLButtonElement>('.bag-tabs button').forEach((b) => (b.onclick = () => { bagTab = Number(b.dataset.k); renderBag(); }));
  };
  bagBtn.onclick = () => {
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
    caught() {
      bagBtn.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 300 });
      if (!panel.hidden) renderBag();
    },
  };
}
