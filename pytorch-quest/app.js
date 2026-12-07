/* Course platform engine.
   The course itself is NOT in this file. It is read from the markdown file named in
   <body data-curriculum="..."> (curriculum.md by default); that file documents its own format.
   Sections: 1 utils · 2 parser · 3 glossary · 4 markdown + highlighting · 5 progress store
             6 game rules · 7 task types · 8 views · 9 boot                                  */
(() => {
'use strict';

/* 1 ─ utils ──────────────────────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
const pick = a => a[Math.floor(Math.random() * a.length)];
const sum = a => a.reduce((x, y) => x + y, 0);
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
function scramble(a) { if (a.length < 2) return a.slice(); let b, n = 0; do { b = shuffle(a); } while (n++ < 12 && b.every((x, i) => x === a[i])); return b; }
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const prevDay = s => { const [y, m, d] = s.split('-').map(Number); return localDay(new Date(y, m - 1, d - 1)); };

const sv = (body, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${body}</svg>`;
const ln = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const ICON = {
  close: sv('<path d="M6 6l12 12M18 6L6 18"/>', ln),
  back: sv('<path d="M15 5l-7 7 7 7"/>', ln),
  chev: sv('<path d="M9 5l7 7-7 7"/>', ln),
  arrow: sv('<path d="M5 12h14M13 6l6 6-6 6"/>', ln),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', ln),
  bulb: sv('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>', ln),
  flame: sv('<path d="M12 2.5c.7 3.2 5.5 5.4 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4.4 2.9-5.5.1 1.9 1 3.1 2.2 3.6C11.1 8.3 11.3 5.4 12 2.5z" fill="currentColor"/>'),
  star: sv('<path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/>'),
  learn: sv('<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="12" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M8.3 6.3l7.4 4.4M15.7 13.3l-7.4 4.4"/>', ln),
  book: sv('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v14H6.5A1.5 1.5 0 0 0 5 18.5zM5 18.5A1.5 1.5 0 0 0 6.5 20H19M9 7h6"/>', ln),
  medal: sv('<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.4L7 21l5-2.6 5 2.6-1.6-7.6"/>', ln),
  logo: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="10" y="2" width="15" height="15" rx="3.5" fill="currentColor" opacity=".4"/><rect x="6.5" y="6.5" width="15" height="15" rx="3.5" fill="currentColor" opacity=".7"/><rect x="3" y="11" width="15" height="15" rx="3.5" fill="currentColor"/></svg>',
};

/* 2 ─ curriculum parser ──────────────────────────────────────────────── */
const DEFAULT_XP = { read: 5, mcq: 10, predict: 15, fill: 15, bug: 15, match: 15, order: 20 };
const DEFAULT_LEVELS = ['Scalar', 'Vector', 'Matrix', 'Tensor', 'Gradient', 'Optimizer', 'Trainer', 'Researcher'];
const LEVEL_AT = [0, .05, .14, .26, .42, .6, .78, .94]; // share of all course XP needed per level

function parseAttrs(s) {
  const out = {}; const re = /([\w-]+)\s*=\s*("([^"]*)"|'([^']*)'|(\S+))/g; let m;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5];
  return out;
}
function splitHeading(text) {
  const m = text.match(/^(.*?)\s*\{([^{}]*)\}\s*$/);
  return m ? { title: m[1].trim(), attrs: parseAttrs(m[2]) } : { title: text.trim(), attrs: {} };
}
const isFence = l => /^\s{0,3}(`{3,}|~{3,})/.exec(l);
function fences(text) {
  const out = []; let cur = null, ch = '';
  for (const l of String(text).split('\n')) {
    const f = isFence(l);
    if (cur) { if (f && f[1][0] === ch && /^\s{0,3}[`~]+\s*$/.test(l)) { out.push(cur); cur = null; } else cur.lines.push(l); }
    else if (f) { ch = f[1][0]; cur = { lang: (l.match(/^\s*[`~]+\s*([\w+-]*)/) || [])[1] || '', lines: [] }; }
  }
  if (cur) out.push(cur);
  return out.map(b => ({ lang: b.lang, code: b.lines.join('\n').replace(/\s+$/, '') }));
}
const listItems = text => String(text).split('\n').map(l => l.match(/^\s*[-*+]\s+(.*\S)\s*$/)).filter(Boolean).map(m => m[1]);
const unwrap = s => { const m = String(s).trim().match(/^`([^`]+)`$/); return m ? m[1] : String(s).trim(); };
const codeLines = code => code.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim());

function parseCurriculum(src) {
  src = String(src).replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
  const meta = {}, warnings = [];
  const fm = src.match(/^\s*---\n([\s\S]*?)\n---[ \t]*\n/);
  if (fm) {
    for (const l of fm[1].split('\n')) { const m = l.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (m) meta[m[1].toLowerCase()] = m[2].replace(/^["']|["']$/g, ''); }
    src = src.slice(fm[0].length);
  }
  const gloss = [], modules = [];
  let mod = null, task = null, cur = null, fence = '';
  for (const line of src.split('\n')) {
    const f = isFence(line);
    if (fence) { if (f && f[1][0] === fence && /^\s{0,3}[`~]+\s*$/.test(line)) fence = ''; if (cur) cur.push(line); continue; }
    if (f) { fence = f[1][0]; if (cur) cur.push(line); continue; }
    const h = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (h) {
      const lvl = h[1].length, { title, attrs } = splitHeading(h[2]);
      if (lvl === 1) {
        task = null;
        if (/^glossary$/i.test(title)) { mod = null; cur = gloss; continue; }
        mod = { title, attrs, lines: [], tasks: [] }; modules.push(mod); cur = mod.lines; continue;
      }
      if (lvl === 2 && mod) { task = { title, attrs, lines: [], secs: {} }; mod.tasks.push(task); cur = task.lines; continue; }
      if (lvl === 3 && task) { const k = title.toLowerCase(); task.secs[k] = []; cur = task.secs[k]; continue; }
    }
    if (cur) cur.push(line);
  }

  const glossary = parseGlossary(gloss.join('\n'));
  const usedMods = new Set();
  const mods = modules.map((m, mi) => {
    let id = slug(m.attrs.id || m.title); while (usedMods.has(id)) id += '-' + (mi + 1); usedMods.add(id);
    const used = new Set();
    const tasks = m.tasks.map((raw, ti) => {
      let tid = slug(raw.attrs.id || raw.title); while (used.has(tid)) tid += '-' + (ti + 1); used.add(tid);
      return buildTask(raw, id, tid, m.title, warnings);
    });
    if (!tasks.length) warnings.push(`Module "${m.title}" has no tasks.`);
    return { id, title: m.title, glyph: m.attrs.glyph || String(mi + 1), intro: m.lines.join('\n').trim(), tasks };
  }).filter(m => m.tasks.length);

  const allTasks = mods.flatMap(m => m.tasks);
  const levels = meta.levels ? meta.levels.split(',').map(s => s.trim()).filter(Boolean).slice(0, LEVEL_AT.length) : DEFAULT_LEVELS;
  return {
    id: slug(meta.id || meta.title || 'course'), title: meta.title || 'Course', tagline: meta.tagline || '',
    modules: mods, glossary, allTasks, total: allTasks.length, maxXp: sum(allTasks.map(t => t.xp)) || 1,
    levels: levels.length >= 2 ? levels : DEFAULT_LEVELS, warnings,
  };
}

function buildTask(raw, modId, id, modTitle, warnings) {
  const a = raw.attrs; let type = String(a.type || 'read').toLowerCase();
  const sec = n => (raw.secs[n] || []).join('\n').trim();
  const where = `"${modTitle} › ${raw.title}"`;
  const warn = msg => warnings.push(`${where}: ${msg}`);
  if (!TYPES[type]) { warn(`unknown type "${type}", shown as a lesson card`); type = 'read'; }
  const t = {
    id, key: `${modId}/${id}`, title: raw.title, type, attrs: a,
    prompt: raw.lines.join('\n').trim(), explain: sec('explain'), why: sec('why'),
    xp: Math.max(0, parseInt(a.xp, 10) || DEFAULT_XP[type] || 10),
  };
  TYPES[type].parse(t, sec, warn);
  return t;
}

function parseGlossary(text) {
  const items = [];
  for (const l of text.split('\n')) {
    const m = l.match(/^\s*[-*+]\s+(.*)$/);
    if (m) items.push(m[1]);
    else if (l.trim() && items.length) items[items.length - 1] += ' ' + l.trim();
  }
  const used = new Set();
  return items.map(it => {
    const m = it.match(/^\*\*(.+?)\*\*\s*(?:\(([^)]*)\))?\s*:\s*([\s\S]+)$/);
    if (!m) return null;
    const tick = s => { const x = s.trim().match(/^`([^`]+)`$/); return x ? { text: x[1], code: true } : { text: s.trim(), code: false }; };
    const head = tick(m[1]);
    const aliases = (m[2] || '').split(',').map(s => s.trim()).filter(Boolean).map(tick);
    let id = slug(head.text); while (used.has(id)) id += '-x'; used.add(id);
    return { id, name: head.text, code: head.code, aliases, def: m[3].trim() };
  }).filter(Boolean);
}

/* 3 ─ glossary index ─────────────────────────────────────────────────── */
const variants = s => {
  const a = String(s).toLowerCase().replace(/`/g, '').replace(/\s+/g, ' ').trim();
  const b = a.replace(/\(\)$/, '');
  return [...new Set([a, b, b.replace(/^\./, '')])];
};
const G = {
  terms: [], byName: new Map(), byKey: new Map(),
  load(list) {
    this.terms = list; this.byName.clear(); this.byKey.clear();
    for (const t of list) {
      for (const n of [{ text: t.name, code: t.code }, ...t.aliases]) {
        for (const v of variants(n.text)) if (!this.byName.has(v)) this.byName.set(v, t);
        if (!n.code) continue;
        const m = n.text.match(/([A-Za-z_]\w*)\W*$/); if (!m) continue;
        const dotted = n.text.slice(0, m.index).includes('.');
        const prev = this.byKey.get(m[1]);
        if (!prev || (prev.dotted && !dotted)) this.byKey.set(m[1], { term: t, dotted });
      }
    }
  },
  find(s) { for (const v of variants(s)) { const t = this.byName.get(v); if (t) return t; } return null; },
  byId(id) { return this.terms.find(t => t.id === id) || null; },
  key(tok, afterDot) { const e = this.byKey.get(tok); return e && (!e.dotted || afterDot) ? e.term : null; },
  inCode(c) { const re = /[A-Za-z_]\w*/g; let m; while ((m = re.exec(c))) { const t = this.key(m[0], c[m.index - 1] === '.'); if (t) return t; } return null; },
};

/* 4 ─ markdown + python highlighting ─────────────────────────────────── */
const glAttr = t => `class="gl" role="button" tabindex="0" data-g="${esc(t.id)}"`;

function inline(src, o = {}) {
  return String(src).split(/(`[^`\n]+`)/).map(p => {
    if (p.length > 2 && p[0] === '`' && p[p.length - 1] === '`') {
      const c = p.slice(1, -1), t = o.link !== false && G.inCode(c), h = esc(c).replace(/([._])(?=\w)/g, '$1<wbr>');
      return t ? `<code ${glAttr(t)}>${h}</code>` : `<code>${h}</code>`;
    }
    let h = esc(p);
    h = h.replace(/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g, (_, term, label) => {
      const t = G.find(term); const text = label || term;
      return t && o.link !== false ? `<span ${glAttr(t)}>${text}</span>` : text;
    });
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?![\w*])/g, '$1<em>$2</em>');
    h = h.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return h;
  }).join('');
}

function md(src, o = {}) {
  const L = String(src || '').split('\n'), out = []; let i = 0;
  const startsBlock = l => isFence(l) || /^\s*([-*+]|\d+[.)])\s+/.test(l) || /^>/.test(l) || /^#{1,6}\s/.test(l) || /^\|/.test(l);
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = isFence(l))) {
      const ch = m[1][0], lang = (l.match(/^\s*[`~]+\s*([\w+-]*)/) || [])[1] || '', buf = []; i++;
      while (i < L.length && !(isFence(L[i]) && L[i].trim()[0] === ch && /^\s{0,3}[`~]+\s*$/.test(L[i]))) buf.push(L[i++]);
      i++; out.push(codeBlock(buf.join('\n'), lang, o)); continue;
    }
    if ((m = l.match(/^#{1,6}\s+(.*)$/))) { out.push(`<h4>${inline(m[1], o)}</h4>`); i++; continue; }
    if (/^>/.test(l)) { const b = []; while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${md(b.join('\n'), o)}</blockquote>`); continue; }
    if (/^\|/.test(l) && i + 1 < L.length && /^\|?\s*:?-{2,}/.test(L[i + 1])) {
      const rows = []; while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]);
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      out.push(`<div class="tbl"><table><thead><tr>${cells(rows[0]).map(c => `<th>${inline(c, o)}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map(r => `<tr>${cells(r).map(c => `<td>${inline(c, o)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if ((m = l.match(/^\s*([-*+]|\d+[.)])\s+/))) {
      const ordered = /\d/.test(m[1]), items = [];
      while (i < L.length) {
        const x = L[i], mm = x.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
        if (mm && /\d/.test(mm[1]) === ordered) { items.push(mm[2]); i++; continue; }
        if (x.trim() && /^\s{2,}/.test(x) && items.length) { items[items.length - 1] += ' ' + x.trim(); i++; continue; }
        break;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map(t => `<li>${inline(t, o)}</li>`).join('')}</${tag}>`); continue;
    }
    const b = [l]; i++;
    while (i < L.length && L[i].trim() && !startsBlock(L[i])) b.push(L[i++]);
    out.push(`<p>${inline(b.join(' '), o)}</p>`);
  }
  return out.join('');
}

function codeBlock(code, lang, o = {}) {
  const py = !lang || /^py(thon)?$/i.test(lang);
  const label = py ? 'python' : lang === 'text' ? '' : lang;
  return `<div class="code"><div class="code-h"><span>${esc(label)}</span><button type="button" class="copy" data-code="${esc(code)}">Copy</button></div><pre><code>${py ? hl(code, o.link !== false) : esc(code)}</code></pre></div>`;
}

const KW = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
const BI = new Set('print len range list dict set tuple int float str sum min max abs enumerate zip isinstance super type iter next round sorted map any all open'.split(' '));
const TOK = /(#[^\n]*)|([rbfuRBFU]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?)|(@[A-Za-z_][\w.]*)|([A-Za-z_]\w*)|(\s+)|([\s\S])/g;
function hl(code, link = true) {
  let out = '', m; TOK.lastIndex = 0;
  while ((m = TOK.exec(code))) {
    const tok = m[0];
    if (m[1]) out += `<span class="c">${esc(tok)}</span>`;
    else if (m[2]) out += `<span class="s">${esc(tok)}</span>`;
    else if (m[3]) out += `<span class="n">${esc(tok)}</span>`;
    else if (m[4]) out += `<span class="d">${esc(tok)}</span>`;
    else if (m[5]) {
      const dot = code[m.index - 1] === '.', call = /^\s*\(/.test(code.slice(TOK.lastIndex));
      const cls = KW.has(tok) ? 'k' : tok === 'self' ? 'sf' : BI.has(tok) && !dot ? 'b' : call ? 'f' : /^[A-Z]/.test(tok) ? 'cl' : '';
      let h = cls ? `<span class="${cls}">${esc(tok)}</span>` : esc(tok);
      const t = link && !KW.has(tok) && G.key(tok, dot);
      if (t) h = `<span ${glAttr(t)}>${h}</span>`;
      out += h;
    } else out += esc(tok);
  }
  return out;
}
const lineHtml = l => { const ind = l.match(/^\s*/)[0]; return (ind ? `<span class="ind">${ind}</span>` : '') + hl(l.slice(ind.length), false); };

/* 5 ─ progress store: one record per learner profile, kept in this browser ── */
// Several people can share one device: each learner profile has its own progress record.
// Keys: course-learners (shared by every course on this site) and course-progress:<course id>:<learner id>.
const Store = {
  cid: '', state: null, learners: [], current: '', onChange: null,
  blank: () => ({ v: 1, done: {}, combo: 0, bestCombo: 0, streak: { n: 0, last: '' }, explains: {}, terms: {}, badges: {}, updated: 0 }),
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable or full */ } },
  lsKey(id = this.current) { return `course-progress:${this.cid}:${id}`; },
  init(cid) {
    this.cid = cid;
    const reg = this.get('course-learners') || {};
    this.learners = Array.isArray(reg.list) ? reg.list.filter(l => l && l.id && l.name) : [];
    this.current = this.learners.some(l => l.id === reg.current) ? reg.current : '';
    // progress saved before profiles existed becomes the first learner's
    const legacy = this.get('course-progress:' + cid);
    if (legacy && !this.learners.length) { const l = this.addLearner('Learner 1', true); this.put(this.lsKey(l.id), legacy); try { localStorage.removeItem('course-progress:' + cid); } catch (e) { /* ignore */ } }
    this.state = this.read();
  },
  saveLearners() { this.put('course-learners', { list: this.learners, current: this.current }); },
  read() { const s = this.current && this.get(this.lsKey()); return s && s.v === 1 ? Object.assign(this.blank(), s) : this.blank(); },
  save() { if (!this.current) return; this.state.updated = Date.now(); this.put(this.lsKey(), this.state); },
  learner() { return this.learners.find(l => l.id === this.current) || null; },
  addLearner(name, quiet) {
    const l = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name).trim().slice(0, 30) || 'Learner' };
    this.learners.push(l); this.switchTo(l.id, quiet); return l;
  },
  switchTo(id, quiet) {
    if (!this.learners.some(l => l.id === id)) return;
    this.current = id; this.saveLearners(); this.state = this.read();
    if (!quiet && this.onChange) this.onChange('learner');
  },
  rename(id, name) { const l = this.learners.find(x => x.id === id); if (l && String(name).trim()) { l.name = String(name).trim().slice(0, 30); this.saveLearners(); } },
  remove(id) {
    try { localStorage.removeItem(this.lsKey(id)); } catch (e) { /* ignore */ }
    this.learners = this.learners.filter(l => l.id !== id);
    if (this.current === id) { this.current = ''; this.state = this.blank(); }
    this.saveLearners();
  },
  // quick summary for the learner picker, without loading the record into the game
  summary(id) { const s = this.get(this.lsKey(id)); return s && s.done ? Object.keys(s.done).length : 0; },
};

/* 6 ─ game rules ─────────────────────────────────────────────────────── */
let C = null; // the parsed curriculum
const S = () => Store.state;
const isDone = t => !!S().done[t.key];
const doneCount = () => C.allTasks.filter(isDone).length;
const xpTotal = () => sum(C.allTasks.map(t => (S().done[t.key] || {}).xp || 0));
const modDone = m => m.tasks.every(isDone);
const streakNow = () => { const s = S().streak; const d = localDay(); return s.last === d || s.last === prevDay(d) ? s.n : 0; };

function level(xp) {
  const names = C.levels, th = LEVEL_AT.slice(0, names.length).map(f => Math.round(f * C.maxXp));
  let n = 0; while (n + 1 < th.length && xp >= th[n + 1]) n++;
  const next = n + 1 < th.length ? th[n + 1] : null;
  return { n: n + 1, name: names[n], nextName: next != null ? names[n + 1] : '', toNext: next != null ? next - xp : 0, frac: next != null ? (xp - th[n]) / (next - th[n]) : 1 };
}

const LOSS0 = 2.30; // ln(10): the loss of guessing among 10 classes
const lossAt = (i, N, m = 0) => { const t = i / N; return 0.06 + 2.24 * Math.exp(-3.4 * t) + (m ? 0.16 * Math.min(m, 3) * Math.exp(-1.5 * t) : 0) + (i ? 0.035 * Math.sin(i * 2.1) * (1 - t) : 0); };
function lossSeries() {
  const ents = C.allTasks.map(t => S().done[t.key]).filter(Boolean).sort((a, b) => a.at - b.at);
  return [[0, LOSS0], ...ents.map((e, k) => [k + 1, lossAt(k + 1, C.total, e.r ? 3 : e.m)])];
}

const BADGES = [
  { id: 'first', sym: '1', name: 'First epoch', desc: 'Finish your first task', test: () => doneCount() >= 1 },
  { id: 'combo5', sym: '×5', name: 'On a roll', desc: '5 first-try answers in a row', test: () => S().bestCombo >= 5 },
  { id: 'combo10', sym: '×10', name: 'Unstoppable', desc: '10 first-try answers in a row', test: () => S().bestCombo >= 10 },
  { id: 'curious', sym: '?', name: 'Curious mind', desc: 'Open 10 explanations', test: () => Object.keys(S().explains).length >= 10 },
  { id: 'lexicon', sym: 'Aa', name: 'Lexicon', desc: 'Look up 15 glossary terms', test: () => Object.keys(S().terms).length >= 15 },
  { id: 'streak3', sym: '3d', name: 'Habit forming', desc: 'Learn 3 days in a row', test: () => S().streak.n >= 3 },
  { id: 'streak7', sym: '7d', name: 'Full week', desc: 'Learn 7 days in a row', test: () => S().streak.n >= 7 },
  { id: 'flawless', sym: '∂0', name: 'Flawless', desc: 'Finish a module without a single mistake', test: () => C.modules.some(m => m.tasks.every(t => { const d = S().done[t.key]; return d && !d.m && !d.r; })) },
  { id: 'half', sym: '½', name: 'Halfway', desc: 'Complete half of all tasks', test: () => doneCount() * 2 >= C.total },
  { id: 'grad', sym: '∇', name: 'Graduate', desc: 'Complete every module', test: () => C.modules.every(modDone) },
];
function checkBadges() {
  const got = [];
  for (const b of BADGES) if (!S().badges[b.id] && b.test()) { S().badges[b.id] = Date.now(); got.push(b); }
  return got;
}

function complete(t, mod, mistakes, revealed) {
  const s = S(), already = !!s.done[t.key], wasMod = modDone(mod), lvBefore = level(xpTotal()).n;
  let gain = 0, bonus = 0;
  if (!already) {
    if (!revealed) gain = Math.round(t.xp * (mistakes === 0 ? 1 : mistakes === 1 ? 0.5 : 0.25));
    if (t.type !== 'read') {
      s.combo = !revealed && mistakes === 0 ? s.combo + 1 : 0;
      if (s.combo >= 3) bonus = 2;
    }
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    s.done[t.key] = Object.assign({ xp: gain + bonus, m: mistakes, at: Date.now() }, revealed ? { r: 1 } : {});
    const d = localDay(); if (s.streak.last !== d) { s.streak.n = s.streak.last === prevDay(d) ? s.streak.n + 1 : 1; s.streak.last = d; }
  }
  const badges = checkBadges(); Store.save();
  const lvAfter = level(xpTotal());
  return { gain, bonus, already, badges, modComplete: !wasMod && modDone(mod), levelUp: lvAfter.n > lvBefore ? lvAfter : null };
}

/* 7 ─ task types: each parses its own sections and mounts its own interaction ── */
const norm = s => String(s).replace(/\s+/g, '');
const TYPES = {
  read: {
    label: 'Lesson', btn: 'Got it',
    parse() {},
    mount(el, t, ctx) { el.innerHTML = ''; ctx.setReady(true); return { check: () => ({ ok: true }), reveal() {}, finish() {} }; },
  },

  mcq: {
    label: 'Multiple choice',
    parse(t, sec, warn) {
      t.options = listItems(sec('options')).map(s => { const m = s.match(/^\[([ xX])\]\s*(.*)$/); return m ? { text: m[2], ok: m[1] !== ' ' } : { text: s, ok: false }; });
      t.multi = t.options.filter(o => o.ok).length > 1;
      if (t.options.length < 2) warn('needs at least two options under ### Options');
      if (!t.options.some(o => o.ok)) warn('has no option marked [x]');
    },
    mount(el, t, ctx) {
      const order = t.attrs.shuffle === 'false' ? t.options.map((_, i) => i) : scramble(t.options.map((_, i) => i));
      const sel = new Set(); let locked = false;
      const role = t.multi ? 'checkbox' : 'radio';
      el.innerHTML = (t.multi ? '<p class="note">Select all that apply.</p>' : '') +
        `<div class="opts${t.multi ? ' multi' : ''}" role="${t.multi ? 'group' : 'radiogroup'}" aria-label="Answer options">${order.map((oi, k) =>
          `<button type="button" class="opt" role="${role}" aria-checked="false" data-i="${oi}"><span class="key">${t.multi ? ICON.check : 'ABCDEFGHIJ'[k]}</span><span class="otext">${inline(t.options[oi].text, { link: false })}</span></button>`).join('')}</div>`;
      const paint = () => $$('.opt', el).forEach(o => { const on = sel.has(+o.dataset.i); o.classList.toggle('on', on); o.setAttribute('aria-checked', on); });
      el.onclick = e => {
        const b = e.target.closest('.opt'); if (!b || locked) return;
        const i = +b.dataset.i;
        if (t.multi) { if (sel.has(i)) sel.delete(i); else sel.add(i); } else { sel.clear(); sel.add(i); }
        $$('.opt', el).forEach(o => o.classList.remove('bad'));
        paint(); ctx.setReady(sel.size > 0);
      };
      return {
        check() {
          const ok = t.options.every((o, i) => o.ok === sel.has(i));
          if (ok) return { ok };
          const wrong = [...sel].filter(i => !t.options[i].ok);
          $$('.opt', el).forEach(o => o.classList.toggle('bad', wrong.includes(+o.dataset.i)));
          return { ok, msg: !t.multi ? 'That one isn’t it.' : wrong.length ? `${wrong.length} of your picks ${wrong.length > 1 ? 'are' : 'is'} off.` : 'You’re missing at least one.' };
        },
        reveal() { sel.clear(); t.options.forEach((o, i) => o.ok && sel.add(i)); paint(); },
        finish() { locked = true; el.classList.add('locked'); $$('.opt', el).forEach(o => { o.classList.remove('bad'); o.classList.toggle('ok', t.options[+o.dataset.i].ok); }); },
      };
    },
  },

  fill: {
    label: 'Finish the code',
    parse(t, sec, warn) {
      const f = fences(sec('code'))[0];
      t.segs = []; t.blanks = [];
      if (!f) { warn('needs a fenced code block under ### Code'); t.segs = ['']; return; }
      t.lang = f.lang; let last = 0, m; const re = /\{\{(.+?)\}\}/g;
      while ((m = re.exec(f.code))) { t.segs.push(f.code.slice(last, m.index)); t.blanks.push(m[1].split('|').map(s => s.trim()).filter(Boolean)); last = re.lastIndex; }
      t.segs.push(f.code.slice(last));
      t.distractors = listItems(sec('distractors')).map(unwrap);
      t.typed = t.attrs.input === 'type';
      if (!t.blanks.length) warn('has no {{blanks}} in its code');
    },
    mount(el, t, ctx) {
      const n = t.blanks.length, chips = scramble([...t.blanks.map(b => b[0]), ...t.distractors]);
      const val = Array(n).fill(null); let active = 0, locked = false;
      const py = !t.lang || /^py/i.test(t.lang);
      const seg = s => py ? hl(s) : esc(s);
      const blank = i => t.typed
        ? `<input class="blank" data-b="${i}" aria-label="Blank ${i + 1}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">`
        : `<button type="button" class="blank" data-b="${i}" aria-label="Blank ${i + 1}, empty"></button>`;
      el.innerHTML = `<div class="code ix-code"><pre><code>${t.segs.map((s, i) => seg(s) + (i < n ? blank(i) : '')).join('')}</code></pre></div>` +
        (t.typed ? '<p class="note">Type into each blank.</p>'
          : `<p class="note">Tap a word to drop it into the highlighted blank. Tap a filled blank to clear it.</p><div class="bank">${chips.map((c, i) => `<button type="button" class="word" data-c="${i}">${esc(c)}</button>`).join('')}</div>`);
      const inputs = $$('.blank', el);
      const nextEmpty = from => { for (let k = 0; k < n; k++) { const j = (from + k) % n; if (val[j] == null) return j; } return -1; };
      const paint = () => {
        inputs.forEach((b, i) => {
          const v = val[i]; b.textContent = v == null ? '' : chips[v];
          b.classList.toggle('filled', v != null); b.classList.toggle('active', i === active && !locked);
          b.classList.remove('bad', 'ok'); b.setAttribute('aria-label', `Blank ${i + 1}, ${v == null ? 'empty' : chips[v]}`);
        });
        const used = new Set(val.filter(v => v != null));
        $$('.word', el).forEach(w => { w.disabled = locked || used.has(+w.dataset.c); });
        ctx.setReady(val.every(v => v != null));
      };
      if (t.typed) {
        const fit = i => { i.style.width = `calc(${Math.max(4, i.value.length + 1)}ch + 14px)`; };
        inputs.forEach(i => {
          fit(i);
          i.addEventListener('input', () => { fit(i); i.classList.remove('bad', 'ok'); ctx.setReady(inputs.every(x => x.value.trim())); });
          i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const nx = inputs[inputs.indexOf(i) + 1]; if (nx) nx.focus(); else ctx.submit(); } });
        });
      } else {
        el.onclick = e => {
          if (locked) return;
          const b = e.target.closest('.blank');
          if (b) { const i = +b.dataset.b; val[i] = null; active = i; paint(); return; }
          const w = e.target.closest('.word');
          if (w && !w.disabled) {
            if (active < 0 || val[active] != null) active = nextEmpty(active < 0 ? 0 : active);
            if (active < 0) return;
            val[active] = +w.dataset.c; active = nextEmpty(active); paint();
          }
        };
        paint();
      }
      const got = () => t.typed ? inputs.map(i => i.value) : val.map(v => (v == null ? '' : chips[v]));
      return {
        check() {
          const g = got(); let wrong = 0;
          inputs.forEach((b, i) => { const ok = t.blanks[i].some(a => norm(a) === norm(g[i])); b.classList.toggle('bad', !ok); b.classList.toggle('ok', ok); if (!ok) wrong++; });
          return { ok: !wrong, msg: wrong ? `${wrong} blank${wrong > 1 ? 's are' : ' is'} off. The red one${wrong > 1 ? 's need' : ' needs'} another look.` : '' };
        },
        reveal() {
          if (t.typed) { inputs.forEach((i, k) => { i.value = t.blanks[k][0]; i.style.width = `calc(${Math.max(4, i.value.length + 1)}ch + 14px)`; }); return; }
          const free = new Set(chips.map((_, i) => i)); val.fill(null);
          t.blanks.forEach((b, k) => { const c = [...free].find(ci => chips[ci] === b[0]); if (c != null) { val[k] = c; free.delete(c); } });
          paint();
        },
        finish() { locked = true; active = -1; if (!t.typed) paint(); inputs.forEach(b => { b.classList.remove('bad', 'active'); b.classList.add('ok'); if (t.typed) b.disabled = true; }); },
      };
    },
  },

  order: {
    label: 'Put in order',
    parse(t, sec, warn) {
      const f = fences(sec('code'))[0];
      t.lines = f ? codeLines(f.code) : [];
      t.accepts = [t.lines, ...fences(sec('accept')).map(b => codeLines(b.code))];
      const d = fences(sec('distractors'))[0];
      t.extra = d ? codeLines(d.code) : listItems(sec('distractors')).map(unwrap);
      if (t.lines.length < 2) warn('needs at least two lines under ### Code');
    },
    mount(el, t, ctx) {
      const items = [...t.lines, ...t.extra].map((text, id) => ({ text, id }));
      const pool = scramble(items); let ans = [], locked = false;
      el.innerHTML = `<p class="note">Tap lines to add them in order. Tap a placed line to send it back.</p>
        <ol class="order-ans" aria-label="Your answer"></ol>
        <div class="order-pool" aria-label="Available lines"></div>`;
      const lineBtn = (it, cls = '') => `<button type="button" class="line ${cls}" data-id="${it.id}"><code>${lineHtml(it.text)}</code></button>`;
      const paint = (good = 0) => {
        $('.order-ans', el).innerHTML = ans.length ? ans.map((id, k) => `<li>${lineBtn(items[id], k < good ? 'ok' : '')}</li>`).join('') : '<li class="ph">Your code builds up here</li>';
        $('.order-pool', el).innerHTML = pool.filter(it => !ans.includes(it.id)).map(it => lineBtn(it)).join('');
        ctx.setReady(ans.length >= t.lines.length);
      };
      el.onclick = e => {
        const b = e.target.closest('.line'); if (!b || locked) return;
        const id = +b.dataset.id;
        ans = ans.includes(id) ? ans.filter(x => x !== id) : [...ans, id];
        paint();
      };
      paint();
      const seq = () => ans.map(id => items[id].text);
      return {
        check() {
          const s = seq();
          if (t.accepts.some(a => a.length === s.length && a.every((l, k) => l === s[k]))) return { ok: true };
          const good = Math.max(...t.accepts.map(a => { let k = 0; while (k < s.length && k < a.length && a[k] === s[k]) k++; return k; }));
          const stray = ans.some(id => id >= t.lines.length);
          paint(good);
          return { ok: false, msg: (good ? `The first ${good} line${good > 1 ? 's are' : ' is'} in the right place.` : 'The very first line is off.') + (stray ? ' At least one line doesn’t belong.' : '') };
        },
        reveal() { ans = t.lines.map((_, i) => i); paint(); },
        finish() { locked = true; paint(ans.length); el.classList.add('locked'); },
      };
    },
  },

  predict: {
    label: 'Predict the output',
    parse(t, sec, warn) {
      t.answers = listItems(sec('answer')).map(unwrap);
      t.match = ['shape', 'number', 'exact'].includes(t.attrs.match) ? t.attrs.match : 'exact';
      if (!t.answers.length) warn('needs a ### Answer list');
    },
    mount(el, t, ctx) {
      const ph = t.match === 'shape' ? '(2, 3)' : t.match === 'number' ? 'a number' : 'your answer';
      const hint = t.match === 'shape' ? 'Any format works: (2, 3), [2, 3] or torch.Size([2, 3]).' : t.match === 'number' ? 'Just the number.' : '';
      el.innerHTML = `<label class="pl" for="pa">Your answer</label><input id="pa" class="answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" inputmode="${t.match === 'number' ? 'decimal' : 'text'}" placeholder="${esc(ph)}">${hint ? `<p class="note">${esc(hint)}</p>` : ''}`;
      const inp = $('#pa', el);
      inp.addEventListener('input', () => { inp.classList.remove('bad'); ctx.setReady(!!inp.value.trim()); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ctx.submit(); } });
      const nums = s => (String(s).match(/-?\d+/g) || []).join(',');
      const num = s => { const m = String(s).replace(/_/g, '').match(/-?\d*\.?\d+(?:e-?\d+)?/i); return m ? parseFloat(m[0]) : NaN; };
      const same = (a, b) => t.match === 'shape' ? nums(a) === nums(b)
        : t.match === 'number' ? Math.abs(num(a) - num(b)) <= 1e-6 * Math.max(1, Math.abs(num(b)))
        : norm(a).replace(/^["'`]|["'`]$/g, '').toLowerCase() === norm(b).toLowerCase();
      return {
        check() { const ok = t.answers.some(a => same(inp.value, a)); inp.classList.toggle('bad', !ok); return { ok, msg: t.match === 'shape' ? 'Trace the shape one step at a time.' : 'Not that one.' }; },
        reveal() { inp.value = t.answers[0]; },
        finish() { inp.disabled = true; inp.classList.remove('bad'); inp.classList.add('ok'); },
      };
    },
  },

  bug: {
    label: 'Spot the bug',
    parse(t, sec, warn) {
      const f = fences(sec('code'))[0];
      t.lines = []; t.bugs = [];
      (f ? f.code.split('\n') : []).forEach((l, i) => { if (/\s#!\s*$|^#!\s*$/.test(l)) { t.bugs.push(i); l = l.replace(/\s*#!\s*$/, ''); } t.lines.push(l); });
      if (!t.bugs.length) warn('mark the faulty line with #! at its end');
    },
    mount(el, t, ctx) {
      let sel = null, locked = false;
      el.innerHTML = `<p class="note">Tap the line with the problem.</p><div class="bugcode" role="listbox" aria-label="Code lines">${t.lines.map((l, i) => l.trim()
        ? `<button type="button" class="bl" role="option" aria-selected="false" data-l="${i}"><span class="lnum">${i + 1}</span><code>${lineHtml(l)}</code></button>`
        : `<div class="bl sp"><span class="lnum">${i + 1}</span><code> </code></div>`).join('')}</div>`;
      const paint = () => $$('button.bl', el).forEach(b => { const on = +b.dataset.l === sel; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      el.onclick = e => {
        const b = e.target.closest('button.bl'); if (!b || locked) return;
        sel = +b.dataset.l; $$('.bl', el).forEach(x => x.classList.remove('bad')); paint(); ctx.setReady(true);
      };
      return {
        check() { const ok = t.bugs.includes(sel); if (!ok) $(`button.bl[data-l="${sel}"]`, el)?.classList.add('bad'); return { ok, msg: 'That line is fine on its own. Look again.' }; },
        reveal() { sel = t.bugs[0]; paint(); },
        finish() { locked = true; el.classList.add('locked'); $$('button.bl', el).forEach(b => { b.classList.remove('bad'); b.classList.toggle('ok', t.bugs.includes(+b.dataset.l)); }); },
      };
    },
  },

  match: {
    label: 'Match pairs', auto: true,
    parse(t, sec, warn) {
      t.pairs = listItems(sec('pairs')).map(s => s.split(/\s+::\s+/)).filter(p => p.length === 2).map(([a, b]) => ({ a: a.trim(), b: b.trim() }));
      if (t.pairs.length < 2) warn('needs at least two "left :: right" pairs under ### Pairs');
    },
    mount(el, t, ctx) {
      const L = scramble(t.pairs.map((_, i) => i)), R = scramble(t.pairs.map((_, i) => i));
      const sel = { a: null, b: null }, matched = new Map(); let locked = false;
      const cell = (side, i) => `<button type="button" class="mc" data-s="${side}" data-i="${i}">${inline(t.pairs[i][side], { link: false })}</button>`;
      el.innerHTML = `<p class="note">Tap an item on the left, then its partner on the right.</p><div class="match"><div class="mcol">${L.map(i => cell('a', i)).join('')}</div><div class="mcol">${R.map(i => cell('b', i)).join('')}</div></div>`;
      const status = () => ctx.status(`${matched.size} of ${t.pairs.length} matched`);
      const paint = () => $$('.mc', el).forEach(c => {
        const i = +c.dataset.i, side = c.dataset.s, n = matched.get(i);
        c.classList.toggle('on', sel[side] === i); c.classList.toggle('ok', n != null);
        c.disabled = n != null || locked; c.dataset.n = n != null ? n : '';
      });
      el.onclick = e => {
        const c = e.target.closest('.mc'); if (!c || c.disabled || locked) return;
        const side = c.dataset.s, i = +c.dataset.i;
        sel[side] = sel[side] === i ? null : i;
        if (sel.a != null && sel.b != null) {
          if (sel.a === sel.b) { matched.set(sel.a, matched.size + 1); sel.a = sel.b = null; paint(); status(); if (matched.size === t.pairs.length) ctx.solve(); return; }
          const bad = [$(`.mc[data-s="a"][data-i="${sel.a}"]`, el), $(`.mc[data-s="b"][data-i="${sel.b}"]`, el)];
          bad.forEach(x => x.classList.add('bad')); sel.a = sel.b = null;
          setTimeout(() => bad.forEach(x => x.classList.remove('bad')), 500);
          ctx.miss();
        }
        paint();
      };
      paint(); status();
      return {
        check: () => ({ ok: matched.size === t.pairs.length }),
        reveal() { t.pairs.forEach((_, i) => { if (!matched.has(i)) matched.set(i, matched.size + 1); }); paint(); status(); },
        finish() { locked = true; paint(); },
      };
    },
  },
};

/* 8 ─ views ──────────────────────────────────────────────────────────── */
const root = () => $('#app');
let view = { name: 'home' }, sess = null, chartObs = null;
const lastFocus = [];

function go(name, a, b) {
  closeAllSheets();
  view = { name, m: a, t: b };
  render(); window.scrollTo(0, 0);
}
function render() {
  if (chartObs) { chartObs.disconnect(); chartObs = null; }
  if (!Store.current) view = { name: 'who' };
  ({ who: viewWho, home: viewHome, module: viewModule, task: viewTask, done: viewDone, glossary: viewGlossary, me: viewMe })[view.name]();
}

const topBar = (left = '') => {
  const st = streakNow(), xp = xpTotal();
  return `<header class="top"><div class="in">${left || `<div class="brand">${ICON.logo}<span>${esc(C.title)}</span></div>`}
    <span class="chip" title="Day streak" aria-label="${st} day streak">${ICON.flame}${st}</span>
    <span class="chip" title="Experience points" aria-label="${xp} XP">${ICON.star}${xp}<small>XP</small></span>
    ${avatar(Store.learner(), 'who', 'Switch learner')}</div></header>`;
};
const tabBar = on => `<nav class="tabs" aria-label="Sections">${[['home', 'Learn', ICON.learn], ['glossary', 'Glossary', ICON.book], ['me', 'Progress', ICON.medal]]
  .map(([k, l, i]) => `<button type="button" data-act="${k}" class="${on === k ? 'on' : ''}" ${on === k ? 'aria-current="page"' : ''}>${i}<span>${l}</span></button>`).join('')}</nav>`;

const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const hue = id => [...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avatar = (l, act, label) => l ? `<button type="button" class="ava" style="--h:${hue(l.id)}" data-act="${act}" data-id="${esc(l.id)}" aria-label="${esc(label)}: ${esc(l.name)}" title="${esc(l.name)}">${esc(initials(l.name))}</button>` : '';

function viewWho() {
  const list = Store.learners, cur = Store.current;
  root().innerHTML = `<main class="wrap who">
    <div class="brand big">${ICON.logo}<span>${esc(C.title)}</span></div>
    <h1 class="pg-h">${list.length ? 'Who’s learning?' : 'Welcome!'}</h1>
    <p class="lede">${list.length ? 'Each learner keeps their own XP, streak and badges on this device.' : `${esc(C.tagline)} Pick a name so your progress is saved. If someone else uses this device later, they can add their own name.`}</p>
    ${list.length ? `<div class="learners">${list.map(l => { const n = Store.summary(l.id); return `<div class="lrow${l.id === cur ? ' cur' : ''}">
      <button type="button" class="lpick" data-act="pick-learner" data-id="${esc(l.id)}"><span class="ava" style="--h:${hue(l.id)}">${esc(initials(l.name))}</span>
        <span><b>${esc(l.name)}</b><small>${n} of ${C.total} tasks${l.id === cur ? ' · playing now' : ''}</small></span>${ICON.chev}</button>
      <button type="button" class="icon ldel" data-act="del-learner" data-id="${esc(l.id)}" aria-label="Remove ${esc(l.name)}">${ICON.close}</button></div>`; }).join('')}</div>` : ''}
    <form class="addl" id="addl"><label class="pl" for="pname">${list.length ? 'New learner' : 'Your name'}</label>
      <div class="addrow"><input id="pname" class="search" maxlength="30" autocomplete="off" enterkeyhint="go" placeholder="${list.length ? 'Name' : 'e.g. Alex'}">
      <button type="submit" class="btn primary">${list.length ? 'Add' : 'Start'}</button></div></form>
    ${cur ? '<button type="button" class="btn wide" data-act="home">Back to the course</button>' : ''}
    <p class="muted small">Progress is stored only in this browser. Nothing is sent anywhere.</p>
  </main>`;
  $('#addl').addEventListener('submit', e => { e.preventDefault(); addLearner(); });
}
function addLearner() {
  const i = $('#pname'); const name = i && i.value.trim();
  if (!name) { if (i) { i.focus(); i.classList.add('bad'); } return; }
  Store.addLearner(name, true); go('home');
  toast(`<span class="ava sm" style="--h:${hue(Store.current)}">${esc(initials(name))}</span><span><small>Saving progress for</small><b>${esc(name)}</b></span>`);
}
let delArmed = { id: '', at: 0 };
function delLearner(btn) {
  const id = btn.dataset.id, l = Store.learners.find(x => x.id === id); if (!l) return;
  if (delArmed.id !== id || Date.now() - delArmed.at > 4000) { delArmed = { id, at: Date.now() }; btn.classList.add('armed'); btn.setAttribute('aria-label', `Tap again to delete ${l.name} and their progress`); btn.innerHTML = '<span>Delete?</span>'; return; }
  delArmed = { id: '', at: 0 }; Store.remove(id); render();
  toast(`<span><small>Removed</small><b>${esc(l.name)}</b></span>`);
}

function nextTask() {
  for (let m = 0; m < C.modules.length; m++) { const t = C.modules[m].tasks.findIndex(x => !isDone(x)); if (t >= 0) return { m, t, task: C.modules[m].tasks[t] }; }
  return null;
}

function viewHome() {
  const xp = xpTotal(), lv = level(xp), nx = nextTask(), done = doneCount(), series = lossSeries(), loss = series[series.length - 1][1];
  const cur = nx ? nx.m : -1;
  root().innerHTML = topBar() + `
  <section class="hero"><div class="in">
    <div class="lvl-row"><div><span class="lvl-k">Level ${lv.n}</span><h1>${esc(lv.name)}</h1></div>
      <span class="xpline">${lv.nextName ? `${lv.toNext} XP to ${esc(lv.nextName)}` : 'Top level reached'}</span></div>
    <div class="xpbar" role="progressbar" aria-label="Progress to next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(lv.frac * 100)}"><i style="width:${(lv.frac * 100).toFixed(1)}%"></i></div>
    <div class="fig" id="lossfig"><svg role="img" aria-label="Your training curve: loss ${loss.toFixed(2)} after ${done} of ${C.total} tasks"></svg></div>
    <div class="cap"><span>training loss <b>${loss.toFixed(2)}</b></span><span>${done} of ${C.total} tasks</span></div>
    ${nx ? `<button type="button" class="cta" data-act="task" data-m="${nx.m}" data-t="${nx.t}"><span><small>${done ? 'Continue' : 'Start training'} · ${esc(C.modules[nx.m].title)}</small>${esc(nx.task.title)}</span>${ICON.arrow}</button>`
      : `<button type="button" class="cta" data-act="me"><span><small>Course complete</small>See your badges</span>${ICON.arrow}</button>`}
  </div></section>
  <main class="wrap">
    ${C.tagline ? `<p class="lede">${esc(C.tagline)}</p>` : ''}
    <h2 class="sec-h">Modules</h2>
    <ol class="mods">${C.modules.map((m, i) => {
      const d = m.tasks.filter(isDone).length, p = d / m.tasks.length, sumry = (m.intro.match(/^[^\n]*?[.!?](?=\s|$)/) || [m.intro.split('\n')[0]])[0];
      return `<li><button type="button" class="mod${i === cur ? ' cur' : ''}${p === 1 ? ' full' : ''}" data-act="module" data-m="${i}">
        <span class="ring${p === 1 ? ' full' : ''}" style="--p:${p.toFixed(3)}"><span>${p === 1 ? ICON.check : esc(m.glyph)}</span></span>
        <span class="mod-t"><b>${esc(m.title)}</b><small>${inline(sumry, { link: false })}</small></span>
        <span class="cnt">${d}/${m.tasks.length}</span></button></li>`;
    }).join('')}</ol>
  </main>` + tabBar('home');
  mountChart(series);
}

function mountChart(series) {
  const box = $('#lossfig'); if (!box) return;
  const draw = () => {
    const svg = box.firstElementChild, W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
    const N = Math.max(1, C.total), pl = 34, pr = 10, pt = 8, pb = 8;
    const X = i => pl + (W - pl - pr) * i / N, Y = v => pt + (H - pt - pb) * (1 - v / 2.4);
    const path = pts => pts.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
    const last = series[series.length - 1];
    const ghost = []; for (let i = last[0]; i <= N; i++) ghost.push([i, i === last[0] ? last[1] : lossAt(i, N)]);
    const grid = [0, 1, 2].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" stroke-opacity=".22" stroke-dasharray="2 5"/><text x="${pl - 8}" y="${Y(v) + 4.5}" text-anchor="end" font-size="13" fill="currentColor" fill-opacity=".75">${v}.0</text>`).join('');
    const area = series.length > 1 ? `<path d="${path(series)}L${X(last[0])} ${Y(0)}L${X(0)} ${Y(0)}Z" fill="currentColor" fill-opacity=".14"/>` : '';
    svg.innerHTML = grid + area +
      (ghost.length > 1 ? `<path d="${path(ghost)}" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="2" stroke-dasharray="4 6" stroke-linecap="round"/>` : '') +
      (series.length > 1 ? `<path d="${path(series)}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : '') +
      `<circle cx="${X(last[0])}" cy="${Y(last[1])}" r="12" fill="currentColor" fill-opacity=".25"/><circle cx="${X(last[0])}" cy="${Y(last[1])}" r="6" fill="currentColor"/>`;
  };
  chartObs = new ResizeObserver(draw); chartObs.observe(box); draw();
}

function viewModule(mi) {
  mi = mi ?? view.m; const m = C.modules[mi]; if (!m) return go('home');
  const d = m.tasks.filter(isDone).length, xp = sum(m.tasks.map(t => (S().done[t.key] || {}).xp || 0));
  const open = m.tasks.findIndex(t => !isDone(t));
  root().innerHTML = topBar(`<button type="button" class="icon onband" data-act="home" aria-label="Back to modules">${ICON.back}</button><div class="brand"><span>Modules</span></div>`) + `
  <section class="mhead"><div class="in">
    <span class="glyph" aria-hidden="true">${esc(m.glyph)}</span>
    <h1>${esc(m.title)}</h1>
    <div class="prose">${md(m.intro)}</div>
    <div class="xpbar" role="progressbar" aria-label="Module progress" aria-valuemin="0" aria-valuemax="${m.tasks.length}" aria-valuenow="${d}"><i style="width:${(d / m.tasks.length * 100).toFixed(1)}%"></i></div>
    <p class="mcap">${d} of ${m.tasks.length} done · ${xp} XP earned</p>
  </div></section>
  <main class="wrap pad-bar"><ol class="tasks">${m.tasks.map((t, ti) => {
    const e = S().done[t.key];
    return `<li><button type="button" class="trow" data-act="task" data-m="${mi}" data-t="${ti}">
      <span class="tdot ${e ? 'done' : ti === open ? 'next' : ''}">${e ? ICON.check : ti + 1}</span>
      <span class="tt"><b>${esc(t.title)}</b><small>${TYPES[t.type].label} · ${e ? `${e.xp} of ${t.xp} XP` : `${t.xp} XP`}</small></span>${ICON.chev}</button></li>`;
  }).join('')}</ol></main>
  <div class="bar"><div class="in"><button type="button" class="btn primary" data-act="task" data-m="${mi}" data-t="${open < 0 ? 0 : open}">${open < 0 ? 'Review from the start' : d ? 'Continue' : 'Start module'}</button></div></div>`;
}

const comboHtml = () => S().combo >= 2 ? `${ICON.flame}<span>×${S().combo}</span>` : '';

function viewTask() {
  const mi = view.m, ti = view.t, m = C.modules[mi], t = m && m.tasks[ti]; if (!t) return go('home');
  const ty = TYPES[t.type], e = S().done[t.key];
  sess = { m: mi, t: ti, task: t, mod: m, mistakes: 0, solved: false, ready: false, explained: false, status: '', api: null, res: null };
  root().innerHTML = `
  <header class="thead"><div class="in">
    <button type="button" class="icon" data-act="module" data-m="${mi}" aria-label="Close task">${ICON.close}</button>
    <div class="prog" role="progressbar" aria-label="Task ${ti + 1} of ${m.tasks.length}" aria-valuemin="1" aria-valuemax="${m.tasks.length}" aria-valuenow="${ti + 1}">${m.tasks.map((x, i) => `<i class="${i === ti ? 'c' : isDone(x) ? 'd' : ''}"></i>`).join('')}</div>
    <span class="combo" id="combo" aria-label="Combo">${comboHtml()}</span>
  </div></header>
  <main class="tmain" id="tmain">
    <div class="tmeta"><span class="kind">${ty.label}</span>${e ? `<span class="kind done">${ICON.check}Done · practice round</span>` : `<span class="xp">${ICON.star}${t.xp} XP</span>`}</div>
    <h1 class="ttitle">${esc(t.title)}</h1>
    <div class="prose">${md(t.prompt)}</div>
    <div class="ix" id="ix"></div>
  </main>
  <div class="bar" id="bar"></div>`;
  barNormal();
  const ctx = {
    setReady(b) { sess.ready = b; const c = $('#check'); if (c) c.disabled = !b; },
    submit() { if (sess.ready && !sess.solved && $('#check')) doCheck(); },
    solve() { solved(false); },
    miss() { sess.mistakes++; if (!isDone(t) && S().combo) { S().combo = 0; Store.save(); } $('#combo').innerHTML = comboHtml(); if (sess.mistakes === 2) barNormal(); },
    status(s) { sess.status = s; const el = $('#status'); if (el) el.textContent = s; },
  };
  sess.api = ty.mount($('#ix'), t, ctx);
}

function barNormal() {
  const t = sess.task, ty = TYPES[t.type], bar = $('#bar'); if (!bar) return;
  const ex = t.explain ? `<button type="button" class="btn" data-act="explain">${ICON.bulb}<span>Explain</span></button>` : '';
  const main = ty.auto
    ? `<span class="status" id="status">${esc(sess.status)}</span>${sess.mistakes >= 2 ? '<button type="button" class="btn" data-act="reveal">Show answer</button>' : ''}`
    : `<button type="button" class="btn primary" id="check" data-act="check" ${sess.ready ? '' : 'disabled'}>${ty.btn || 'Check'}</button>`;
  bar.className = 'bar'; bar.innerHTML = `<div class="in">${ex}${main}</div>`;
  fitMain();
}
function fitMain() { const b = $('#bar'), m = $('#tmain'); if (b && m) m.style.paddingBottom = `${b.offsetHeight + 28}px`; }

function doCheck() {
  if (!sess || sess.solved) return;
  const r = sess.api.check();
  if (r.ok) return solved(false);
  sess.mistakes++;
  if (!isDone(sess.task) && S().combo) { S().combo = 0; Store.save(); }
  $('#combo').innerHTML = comboHtml();
  const bar = $('#bar'), t = sess.task;
  bar.className = 'bar fb fb-bad';
  bar.innerHTML = `<div class="in col"><div class="fbh"><span class="fi">${ICON.close}</span><div><b>Not quite</b><small>${esc(r.msg || 'Have another look.')}</small></div></div>
    <div class="row">${t.explain ? `<button type="button" class="btn" data-act="explain">${ICON.bulb}<span>Explain</span></button>` : ''}${sess.mistakes >= 2 ? '<button type="button" class="btn" data-act="reveal">Show answer</button>' : ''}<button type="button" class="btn primary" data-act="retry">Try again</button></div></div>`;
  fitMain(); $('[data-act=retry]', bar).focus({ preventScroll: true });
}

function solved(revealed) {
  if (sess.solved) return; sess.solved = true;
  if (revealed) sess.api.reveal();
  sess.api.finish();
  const t = sess.task, r = complete(t, sess.mod, sess.mistakes, revealed); sess.res = r;
  $('#combo').innerHTML = comboHtml();
  $$('.prog i', root())[sess.t]?.classList.add('d');
  const title = revealed ? 'Here’s the answer' : sess.mistakes ? pick(['Got it!', 'There you go!', 'Solved!']) : t.type === 'read' ? pick(['Noted!', 'Onwards!', 'Nice.']) : pick(['Spot on!', 'Nice work!', 'Exactly right!', 'Gradient approved!', 'Clean pass!', 'Loss going down!']);
  const sub = r.already ? 'Practice round, no XP this time' : revealed ? 'No XP for this one, but it counts as seen.' : `+${r.gain + r.bonus} XP${r.bonus ? ` · includes a +${r.bonus} combo bonus` : ''}`;
  const bar = $('#bar');
  bar.className = `bar fb ${revealed ? 'fb-info' : 'fb-ok'}`;
  bar.innerHTML = `<div class="in col"><div class="fbh"><span class="fi">${revealed ? ICON.bulb : ICON.check}</span><div><b>${title}</b><small>${esc(sub)}</small></div></div>
    ${t.why && t.type !== 'read' ? `<div class="fbwhy prose">${md(t.why)}</div>` : ''}
    <button type="button" class="btn primary" data-act="next">Continue</button></div>`;
  fitMain(); $('[data-act=next]', bar).focus({ preventScroll: true });
  if (r.levelUp) toast(`<span class="medal sm lvlup">${r.levelUp.n}</span><span><small>Level up</small><b>You’re now a ${esc(r.levelUp.name)}</b></span>`);
  toastBadges(r.badges);
}

function nextAfter() {
  const { m, t, res } = sess;
  if (res && res.modComplete) return go('done', m);
  if (t + 1 < C.modules[m].tasks.length) return go('task', m, t + 1);
  go('module', m);
}

function viewDone() {
  const mi = view.m, m = C.modules[mi]; if (!m) return go('home');
  const ents = m.tasks.map(t => S().done[t.key]).filter(Boolean);
  const xp = sum(ents.map(e => e.xp)), first = ents.filter(e => !e.m && !e.r).length;
  let nm = C.modules.findIndex((x, i) => i > mi && !modDone(x)); if (nm < 0) nm = C.modules.findIndex(x => !modDone(x));
  const colors = ['#fff', '#ffd27a', '#ffb199', '#8fe3b8', '#ffe9e2'];
  const conf = Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 97) % 100}%;background:${colors[i % colors.length]};animation-delay:${(i % 9) * 0.12}s;animation-duration:${2.2 + (i % 5) * 0.35}s;transform:rotate(${i * 37}deg)"></i>`).join('');
  root().innerHTML = `<section class="done"><div class="confetti" aria-hidden="true">${conf}</div><div class="in">
    <span class="bigcheck">${ICON.check}</span><p class="kicker">Module complete</p><h1>${esc(m.title)}</h1>
    <div class="dstats"><div><b>${xp}</b><span>XP earned</span></div><div><b>${first}/${ents.length}</b><span>first try</span></div><div><b>${esc(level(xpTotal()).name)}</b><span>your level</span></div></div>
    ${nm >= 0 ? `<button type="button" class="cta" data-act="module" data-m="${nm}"><span><small>Up next</small>${esc(C.modules[nm].title)}</span>${ICON.arrow}</button>`
      : `<button type="button" class="cta" data-act="me"><span><small>Every module done</small>See your badges</span>${ICON.arrow}</button>`}
    <button type="button" class="btn onband" data-act="home">Back to modules</button>
  </div></section>`;
}

const termHead = t => t.code ? `<code>${esc(t.name)}</code>` : esc(t.name);
const aliasLine = t => { const a = t.aliases.filter(x => x.text.toLowerCase() !== t.name.toLowerCase()).map(x => x.code ? `<code>${esc(x.text)}</code>` : esc(x.text)); return a.length ? `<p class="also">Also: ${a.join(', ')}</p>` : ''; };

function viewGlossary() {
  const sortName = t => t.name.replace(/^[^A-Za-z]+/, '');
  const list = [...G.terms].sort((a, b) => sortName(a).localeCompare(sortName(b), undefined, { sensitivity: 'base' }));
  root().innerHTML = topBar() + `<main class="wrap">
    <h1 class="pg-h">Glossary</h1>
    <p class="lede">${G.terms.length} terms. In lessons, tap any dotted-underlined word or piece of code to see its entry.</p>
    <input class="search" type="search" id="gq" placeholder="Search terms" aria-label="Search the glossary" autocomplete="off" enterkeyhint="search">
    <div class="terms" id="terms"></div></main>` + tabBar('glossary');
  const paint = q => {
    q = q.trim().toLowerCase();
    const hits = list.filter(t => !q || `${t.name} ${t.aliases.map(a => a.text).join(' ')} ${t.def}`.toLowerCase().includes(q));
    $('#terms').innerHTML = hits.length ? hits.map(t => `<article class="term" id="g-${esc(t.id)}"><h3>${termHead(t)}</h3><div class="prose">${md(t.def)}</div>${aliasLine(t)}</article>`).join('') : '<p class="empty">No terms match that search.</p>';
  };
  paint(''); $('#gq').addEventListener('input', e => paint(e.target.value));
}

function viewMe() {
  const s = S(), xp = xpTotal(), lv = level(xp), done = doneCount();
  const scored = C.allTasks.filter(t => t.type !== 'read').map(t => s.done[t.key]).filter(Boolean);
  const first = scored.length ? Math.round(100 * scored.filter(e => !e.m && !e.r).length / scored.length) : 0;
  const me = Store.learner();
  root().innerHTML = topBar() + `<main class="wrap">
    <h1 class="pg-h">${esc(me.name)}’s progress</h1>
    <div class="stats">
      <div class="stat"><b>${xp}</b><span>XP · level ${lv.n}, ${esc(lv.name)}</span></div>
      <div class="stat"><b>${done}/${C.total}</b><span>tasks done</span></div>
      <div class="stat"><b>${streakNow()}</b><span>day streak</span></div>
      <div class="stat"><b>${first}%</b><span>right first try</span></div>
      <div class="stat"><b>${s.bestCombo}</b><span>best combo</span></div>
      <div class="stat"><b>${Object.keys(s.terms).length}</b><span>terms looked up</span></div>
    </div>
    <h2 class="sec-h">Badges</h2>
    <div class="badges">${BADGES.map(b => `<div class="bdg${s.badges[b.id] ? ' got' : ''}"><span class="medal">${esc(b.sym)}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div>
    <h2 class="sec-h">Learner</h2>
    <div class="lrow cur"><button type="button" class="lpick" data-act="who"><span class="ava" style="--h:${hue(me.id)}">${esc(initials(me.name))}</span>
      <span><b>${esc(me.name)}</b><small>Switch or add a learner</small></span>${ICON.chev}</button></div>
    <p class="muted small">Progress is saved in this browser, separately for each learner. Nothing is sent to a server, so it stays on this device.</p>
    <button type="button" class="btn danger" data-act="reset">Reset my progress</button>
    <h2 class="sec-h">Course file</h2>
    <p class="muted">${esc(C.title)} · ${C.modules.length} modules · ${C.total} tasks · ${G.terms.length} glossary terms.${C.file ? ` Loaded from ${esc(C.file)} for this visit only.` : ''}</p>
    <label class="btn file">Try another curriculum file<input type="file" id="cfile" accept=".md,.markdown,.txt,text/markdown,text/plain"></label>
    ${C.warnings.length ? `<details class="warn"><summary>${C.warnings.length} note${C.warnings.length > 1 ? 's' : ''} about this curriculum file</summary><ul>${C.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
  </main>` + tabBar('me');
  $('#cfile').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { start(await f.text(), f.name); toast(`<span><small>Curriculum loaded</small><b>${esc(C.title)}</b></span>`); }
    catch (err) { toast(`<span><small>Couldn’t load that file</small><b>${esc(err.message || 'Unknown error')}</b></span>`); }
  });
}

let resetArmed = 0;
function resetFlow(btn) {
  if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); btn.textContent = 'Tap again to erase all progress'; btn.classList.add('armed'); return; }
  resetArmed = 0;
  Store.state = Store.blank(); Store.save();
  render(); toast('<span><small>Progress reset</small><b>Fresh start</b></span>');
}

/* sheets, toasts */
function openSheet(html, kind, label) {
  const host = $('#sheets'), top = host.lastElementChild;
  if (top && top.dataset.kind === 'term' && kind === 'term') { $('.sheet', top).innerHTML = `<div class="grab"></div>${html}`; $('.sheet', top).scrollTop = 0; return; }
  const w = document.createElement('div'); w.className = 'layer'; w.dataset.kind = kind;
  w.innerHTML = `<div class="scrim" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1"><div class="grab"></div>${html}</div>`;
  host.appendChild(w); lastFocus.push(document.activeElement);
  document.body.classList.add('noscroll'); $('.sheet', w).focus({ preventScroll: true });
}
function closeSheet() {
  const host = $('#sheets'); if (!host.lastElementChild) return;
  host.lastElementChild.remove();
  if (!host.children.length) document.body.classList.remove('noscroll');
  const f = lastFocus.pop(); if (f && f.isConnected) f.focus({ preventScroll: true });
}
function closeAllSheets() { const h = $('#sheets'); if (h) h.innerHTML = ''; lastFocus.length = 0; document.body.classList.remove('noscroll'); }

function openTerm(id) {
  const t = G.byId(id); if (!t) return;
  if (!S().terms[t.id]) { S().terms[t.id] = 1; const nb = checkBadges(); Store.save(); toastBadges(nb); }
  openSheet(`<div class="sheet-h"><div><p class="kicker">Glossary</p><h3>${termHead(t)}</h3></div><button type="button" class="icon" data-act="close-sheet" aria-label="Close">${ICON.close}</button></div>
    <div class="prose">${md(t.def)}</div>${aliasLine(t)}`, 'term', `Glossary: ${t.name}`);
}
function openExplain() {
  const t = sess && sess.task; if (!t || !t.explain) return;
  sess.explained = true;
  if (!S().explains[t.key]) { S().explains[t.key] = 1; const nb = checkBadges(); Store.save(); toastBadges(nb); }
  openSheet(`<div class="sheet-h"><div><p class="kicker">Explain</p><h3>${esc(t.title)}</h3></div><button type="button" class="icon" data-act="close-sheet" aria-label="Close">${ICON.close}</button></div>
    <div class="prose">${md(t.explain)}</div><button type="button" class="btn primary wide" data-act="close-sheet">Back to the task</button>`, 'explain', `Explanation: ${t.title}`);
}
function toast(html) {
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = html; $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2800); setTimeout(() => el.remove(), 3300);
}
function toastBadges(list) { (list || []).forEach((b, i) => setTimeout(() => toast(`<span class="medal sm">${esc(b.sym)}</span><span><small>Badge unlocked</small><b>${esc(b.name)}</b></span>`), 400 + i * 700)); }

async function copyCode(btn) {
  try { await navigator.clipboard.writeText(btn.dataset.code); btn.textContent = 'Copied'; }
  catch (e) { btn.textContent = 'Copy blocked'; }
  setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
}

const ACTIONS = {
  home: () => go('home'), glossary: () => go('glossary'), me: () => go('me'),
  module: el => go('module', +el.dataset.m),
  task: el => go('task', +el.dataset.m, +el.dataset.t),
  check: () => doCheck(),
  retry: () => barNormal(),
  reveal: () => solved(true),
  next: () => nextAfter(),
  explain: () => openExplain(),
  'close-sheet': () => closeSheet(),
  reset: el => resetFlow(el),
  who: () => go('who'),
  'pick-learner': el => { Store.switchTo(el.dataset.id, true); go('home'); },
  'del-learner': el => delLearner(el),
};
function wire() {
  document.addEventListener('click', e => {
    const g = e.target.closest('.gl'); if (g) { e.preventDefault(); openTerm(g.dataset.g); return; }
    const cp = e.target.closest('.copy'); if (cp) { copyCode(cp); return; }
    const a = e.target.closest('[data-act]'); if (a && ACTIONS[a.dataset.act]) ACTIONS[a.dataset.act](a, e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#sheets').children.length) { closeSheet(); return; }
    const g = e.target.closest && e.target.closest('.gl'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openTerm(g.dataset.g); }
  });
}

/* 9 ─ boot ───────────────────────────────────────────────────────────── */
function start(text, file) {
  const c = parseCurriculum(text);
  if (!c.modules.length) throw new Error('No modules with tasks were found in that file.');
  G.load(c.glossary);
  // flag glossary links that point nowhere, so curriculum authors can fix them
  const texts = [...c.modules.map(m => m.intro), ...c.allTasks.flatMap(t => [t.prompt, t.explain, t.why])];
  const prose = s => String(s).replace(/^\s{0,3}(`{3,}|~{3,})[\s\S]*?^\s{0,3}\1[ \t]*$/gm, '').replace(/`[^`\n]+`/g, '');
  const missing = new Set(); texts.forEach(s => (prose(s).match(/\[\[([^\]|]+)/g) || []).forEach(x => { const n = x.slice(2); if (!G.find(n)) missing.add(n); }));
  missing.forEach(n => c.warnings.push(`Glossary link [[${n}]] has no matching term.`));
  if (c.warnings.length) console.warn('Curriculum notes:\n' + c.warnings.join('\n'));
  c.file = file || '';
  C = c; Store.init(C.id); document.title = C.title;
  view = { name: Store.current ? 'home' : 'who' }; render(); window.scrollTo(0, 0);
}
Store.onChange = () => { if (C) go('home'); };

async function boot() {
  // data-curriculum may list several files; the first one that loads wins
  // (e.g. "curriculum.md curriculum.txt" for hosts such as Jekyll that turn .md into HTML)
  const srcs = (document.body.dataset.curriculum || 'curriculum.md').split(/[\s,]+/).filter(Boolean);
  let err = null;
  for (const src of srcs) {
    try {
      const r = await fetch(src, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${src}: HTTP ${r.status}`);
      const text = await r.text();
      if (/^\s*(<!doctype html|<html)/i.test(text)) throw new Error(`${src} came back as a web page, not the raw file`);
      start(text); return;
    } catch (e) { err = e; }
  }
  const fileHint = location.protocol === 'file:' ? ' Pages opened straight from disk can’t read files; serve the folder over HTTP instead, for example with <code>python3 -m http.server</code>.' : '';
  root().innerHTML = `<main class="wrap"><h1 class="pg-h">The course didn’t load</h1><p class="lede">Couldn’t read ${srcs.map(s => `<code>${esc(s)}</code>`).join(' or ')} (${esc((err && err.message) || err)}).${fileHint}</p></main>`;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { parseCurriculum, G, md, hl, TYPES };
else { wire(); boot(); }
})();
