// Emoji atlas: every base emoji, grouped by category, showing which ones the map uses
// and where. Click an emoji to note where it could appear; notes live in localStorage
// and can be copied out as JSON.
import { emojiRegistry, normEmoji, type Source, type Use } from '../emoji/registry';
import { TWEMOJI_BASE, twemojiFile } from '../emoji/sprites';

interface EmojiInfo {
  name: string;
  group: string;
  emoji_version: string;
}

const NOTES_KEY = 'emojimap:suggestions:v1';
const SOURCE_COLOR: Record<Source, string> = {
  area: '#4c9a4c',
  line: '#7a6a5a',
  landmark: '#b5651d',
  poi: '#8e44ad',
  animal: '#d4a017',
  vehicle: '#c0392b',
  effect: '#2e86c1',
  nature: '#2f8f6f',
  weather: '#5d6d7e',
};

type Filter = 'all' | 'used' | 'unused' | 'noted';

function loadNotes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(NOTES_KEY) ?? '{}');
  } catch {
    return {};
  }
}

let root: HTMLDivElement | null = null;

export async function openAtlas() {
  if (root) { root.style.display = 'flex'; return; }
  const data = (await import('unicode-emoji-json/data-by-emoji.json')).default as Record<string, EmojiInfo>;
  const reg = emojiRegistry();
  const notes = loadNotes();
  const all = Object.entries(data).map(([emoji, info]) => ({ emoji, ...info, uses: reg.get(normEmoji(emoji)) ?? [] }));
  const groups = [...new Set(all.map((e) => e.group))];
  let filter: Filter = 'all';
  let query = '';
  let selected: (typeof all)[number] | null = null;

  root = document.createElement('div');
  root.id = 'atlas';
  root.innerHTML = `
    <div class="atlas-bar">
      <strong>Emoji atlas</strong>
      <span class="atlas-count"></span>
      <span class="atlas-filters">
        ${(['all', 'used', 'unused', 'noted'] as Filter[]).map((f) => `<button data-f="${f}">${f}</button>`).join('')}
      </span>
      <input class="atlas-search" placeholder="search name…" />
      <span class="atlas-legend">${Object.entries(SOURCE_COLOR).map(([s, c]) => `<i style="background:${c}"></i>${s}`).join(' ')}</span>
      <button class="atlas-copy">Copy suggestions</button>
      <button class="atlas-close" title="Close (Esc)">✕</button>
    </div>
    <div class="atlas-main">
      <div class="atlas-body"></div>
      <div class="atlas-detail"><p class="atlas-hint">Click an emoji to see where it's used, or to suggest where it could appear.</p></div>
    </div>`;
  document.body.append(root);
  const body = root.querySelector<HTMLDivElement>('.atlas-body')!;
  const detail = root.querySelector<HTMLDivElement>('.atlas-detail')!;
  const count = root.querySelector<HTMLSpanElement>('.atlas-count')!;
  const copyBtn = root.querySelector<HTMLButtonElement>('.atlas-copy')!;

  const used = all.filter((e) => e.uses.length).length;
  const updateCount = () => {
    const n = Object.keys(notes).length;
    count.textContent = `${used} of ${all.length} used (${Math.round((used / all.length) * 100)}%) · ${n} suggestion${n === 1 ? '' : 's'}`;
    copyBtn.textContent = `Copy suggestions (${n})`;
  };

  const visible = (e: (typeof all)[number]) =>
    (filter === 'all' || (filter === 'used' ? e.uses.length > 0 : filter === 'unused' ? e.uses.length === 0 : !!notes[e.emoji])) &&
    (!query || e.name.includes(query));

  const tile = (e: (typeof all)[number]) => {
    const b = document.createElement('button');
    b.className = 'atlas-tile' + (e.uses.length ? ' used' : '') + (notes[e.emoji] ? ' noted' : '');
    b.title = e.name;
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = e.emoji;
    img.src = TWEMOJI_BASE + twemojiFile(e.emoji);
    b.append(img);
    if (e.uses.length) {
      const dots = document.createElement('span');
      dots.className = 'atlas-dots';
      for (const s of new Set(e.uses.map((u) => u.source))) {
        const d = document.createElement('i');
        d.style.background = SOURCE_COLOR[s];
        dots.append(d);
      }
      b.append(dots);
    }
    b.onclick = () => select(e);
    return b;
  };

  const render = () => {
    const frag = document.createDocumentFragment();
    for (const g of groups) {
      const items = all.filter((e) => e.group === g);
      const shown = items.filter(visible);
      if (!shown.length) continue;
      const h = document.createElement('h2');
      const u = items.filter((e) => e.uses.length).length;
      h.textContent = `${g} · ${u}/${items.length} used`;
      const grid = document.createElement('div');
      grid.className = 'atlas-grid';
      for (const e of shown) grid.append(tile(e));
      frag.append(h, grid);
    }
    body.replaceChildren(frag);
    root!.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    updateCount();
  };

  const usesHtml = (uses: Use[]) =>
    uses.length
      ? `<ul>${uses.map((u) => `<li><i style="background:${SOURCE_COLOR[u.source]}"></i>${u.source}: ${u.detail}</li>`).join('')}</ul>`
      : '<p class="atlas-hint">Not used on the map yet.</p>';

  const select = (e: (typeof all)[number]) => {
    selected = e;
    detail.innerHTML = `
      <img class="atlas-big" src="${TWEMOJI_BASE + twemojiFile(e.emoji)}" alt="${e.emoji}" />
      <h3>${e.name}</h3>
      <p class="atlas-meta">${e.group} · Emoji ${e.emoji_version}</p>
      ${usesHtml(e.uses)}
      <label>Where could it appear?</label>
      <textarea rows="5" placeholder="e.g. at bakeries; in mountains above 1500 m; on frozen lakes in winter"></textarea>
      <p class="atlas-hint">Saved automatically.</p>`;
    const ta = detail.querySelector('textarea')!;
    ta.value = notes[e.emoji] ?? '';
    ta.oninput = () => {
      const v = ta.value.trim();
      if (v) notes[e.emoji] = v;
      else delete notes[e.emoji];
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
      updateCount();
      body.querySelectorAll<HTMLButtonElement>('.atlas-tile').forEach((t) => {
        if (t.title === e.name) t.classList.toggle('noted', !!v);
      });
    };
    ta.focus();
  };

  root.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f as Filter; render(); }));
  root.querySelector<HTMLInputElement>('.atlas-search')!.oninput = (ev) => {
    query = (ev.target as HTMLInputElement).value.trim().toLowerCase();
    render();
  };
  root.querySelector<HTMLButtonElement>('.atlas-close')!.onclick = closeAtlas;
  copyBtn.onclick = async () => {
    const out = Object.entries(notes).map(([emoji, note]) => ({ emoji, name: data[emoji]?.name, note }));
    await navigator.clipboard.writeText(JSON.stringify(out, null, 2));
    copyBtn.textContent = 'Copied ✓';
    setTimeout(updateCount, 1200);
  };
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && root?.style.display !== 'none' && document.activeElement?.tagName !== 'TEXTAREA') closeAtlas();
  });
  void selected;
  render();
}

export function closeAtlas() {
  if (root) root.style.display = 'none';
}
