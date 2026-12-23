import { angle, chrome, cheapText, clock, grip, keys, tintCss, tubCost, warmth, wheel, zoneArea, zoneTitle, deg, dialAttrs, esc, lightAttrs, lightName, lightState, modes, money, noteLine, pickTabs, picked, polar, reading, record, scale, slider, song, swap, stepAttrs, ticks, watts, hh } from './ui.js';

// A faceplate: black knobs, hairlines, small lowercase labels. Light knobs glow in the colour of the light. Orange only ever means "heating".
const low = (s) => esc(s.toLowerCase());
function knob(d, label) {
  const span = d.max - d.min;
  const every = span > 14 ? 5 : 2;
  const marks = [];
  // An offset is marked by its distance from normal.
  const zero = d.normal || 0;
  for (let v = Math.ceil((d.min - zero) / every) * every + zero; v <= d.max; v += every) {
    const [x, y] = polar(angle({ ...d, value: v }), 95);
    marks.push(`<text x="${x}" y="${y}">${d.offset && v > zero ? `+${v - zero}` : String(v - (d.offset ? zero : 0)).replace('-', '−')}</text>`);
  }
  const [x1, y1] = polar(angle(d), 40), [x2, y2] = polar(angle(d), 56);
  return `<div class="dial" ${dialAttrs(d, label)}><svg viewBox="-6 -4 212 196" aria-hidden="true"><g class="ticks">${ticks(Math.min(49, Math.round(span * 2) + 1), 73, 82)}</g>${marks.join('')}<circle class="cap" cx="100" cy="100" r="65"/><line class="hand" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/></svg>${grip((100 * (+x2 + 6)) / 212, (100 * (+y2 + 4)) / 196)}</div>`;
}
const button = (t, label) => (t?.modes ? modes(t, label, (m) => `<i></i><span>${low(m.label)}</span>`) : t ? `<button type="button" class="push${t.on ? ' on' : ''}" aria-pressed="${t.on}" data-act="set:${t.key}:${t.on ? 'off' : 'on'}"${t.gone ? ' disabled' : ''}><i></i><span>${label}</span></button>` : '');
const pads = (d, what) => (d ? `<div class="pads"><button ${stepAttrs(d, -d.step, `${what} cooler`)}><span>cooler</span><svg viewBox="0 0 60 40" aria-hidden="true"><path d="M4 6H56L30 36Z"/></svg></button><button ${stepAttrs(d, d.step, `${what} warmer`)}><span>warmer</span><svg viewBox="0 0 60 40" aria-hidden="true"><path d="M4 34H56L30 4Z"/></svg></button></div>` : '');
const unitOf = (title, { dial: d, now, status }, toggle, extra = '') => `<section class="unit"><h2>${low(title)}</h2>
  <div class="read"><strong>${reading(now)}</strong><span class="status${d?.turning ? ' turning' : ''}">${status}</span>${extra ? `<span>${esc(extra)} to heat</span>` : ''}</div>
  ${d ? knob(d, `${title} temperature`) : ''}${toggle}${pads(d, title)}</section>`;
const light = (l) => {
  const a = -135 + 2.7 * l.pct;
  return `<button class="light${l.on ? ' on' : ''}" ${lightAttrs(l)}><svg viewBox="0 0 100 100" aria-hidden="true"${l.on ? ` style="--tint:${tintCss(l.tint)}"` : ''}><circle cx="50" cy="50" r="46"/><line x1="50" y1="12" x2="50" y2="26" transform="rotate(${a.toFixed(1)} 50 50)"/></svg>${lightName(l, low)}<span class="state">${lightState(l)}</span></button>`;
};

/** Rings of holes, as on a pocket radio. */
const SPEAKER = `<svg class="speaker" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="4.2"/>${[1, 2, 3, 4, 5, 6].map((k) => Array.from({ length: k * 6 }, (_, i) => { const [x, y] = polar((360 * i) / (k * 6), k * 15.8); return `<circle cx="${x}" cy="${y}" r="4.2"/>`; }).join('')).join('')}</svg>`;

const ROWS = 9;
export function rams(h, sel) {
  const [main, ...rest] = h.houses;
  const small = rest.filter((x) => x.shown);
  // Houses with nothing to turn share a column.
  const plain = small.filter((x) => !x.dial), house = (x) => unitOf(x.name, x, button(x.boost, 'heating'));
  const cols = 3 + small.length - Math.max(0, plain.length - 1) + (h.music ? 1 : 0);
  const columns = ['1fr', ...small.filter((x) => x.dial).map(() => '1fr'), ...(plain.length ? ['.8fr'] : []), '1fr', ...(h.music ? ['1.2fr'] : []), '1fr'].map((c) => `minmax(0,${c})`).join(' ');
  const lit = h.zones.filter((z) => z.lights.length);
  const e = h.energy, p = picked(e, sel), [w, wu] = watts(e.watts);
  const top = Math.max(0.01, ...e.hours.map((x) => x.price ?? 0));
  return `<div class="rams${cols > 4 ? ' five' : ''}">
  <header><h1>${clock(h.now)}</h1>${h.outdoor == null ? '' : `<p>${deg(h.outdoor)}<span> outside</span></p>`}${noteLine(h)}
    <button type="button" class="alloff" data-act="alloff"${h.anyLight ? '' : ' disabled'}><i></i><span>all lights off</span></button>${chrome('Rams')}</header>
  <div class="banks">${(lit.length ? lit : h.zones.slice(0, 1)).map((z) => `<section class="bank" style="--n:${Math.max(2, z.lights.length)}">${zoneTitle(z, low(z.name))}${zoneArea(z, `<div class="lights">${z.lights.map(light).join('') || '<p>no lights here yet</p>'}</div>`, light)}</section>`).join('')}</div>
  <div class="units" style="--cols:${columns}">
    ${unitOf(main.name, main, `<div class="stack">${button(main.boost, 'extra heating')}${h.eco ? button(h.eco, 'eco mode').replace('class="push', 'class="push eco') : ''}</div>`)}
    ${small.filter((x) => x.dial).map(house).join('')}${plain.length > 1 ? `<div class="shared">${plain.map(house).join('')}</div>` : plain.map(house).join('')}
    ${unitOf(h.tub.name, h.tub, button(h.tub.heat, 'heat up'), tubCost(e, sel))}
    ${h.music ? `<section class="unit music"><h2${h.music.playing ? ' class="playing"' : ''}>${h.music.playing ? 'now playing' : h.music.radio ? 'radio' : 'music'}</h2>${swap(h.music)}${song(h.music, true)}
      ${h.music.radio ? `${SPEAKER}${scale(h.music)}` : record(h.music, { arm: false })}${keys(h.music, false)}${slider(h.music)}</section>` : ''}
    <section class="unit power"><h2>electricity</h2>
      <div class="figures"><p><strong>${w}</strong><span>${wu} now</span></p><p><strong>${money(sel == null ? e.price ?? p.price : p.price)}</strong><span>${esc(e.unit)}${sel == null ? '' : ` at ${hh(sel)}`}</span></p></div>
      <div class="grille" role="group" aria-label="Electricity price through the day">${e.hours.map((x) => {
    const n = x.price == null ? 0 : Math.max(1, Math.round((ROWS * x.price) / top));
    return `<button type="button" class="${x.hour === (sel ?? e.hour) ? 'now' : ''}" data-act="hour:${x.hour}" aria-label="${hh(x.hour)}:00, ${money(x.price)} ${esc(e.unit)}">${Array.from({ length: ROWS }, (_, i) => `<i${ROWS - i <= n ? ' class="f"' : ''}></i>`).join('')}</button>`;
  }).join('')}</div>
      <div class="hours"><span>00</span><span>06</span><span>12</span><span>18</span></div>
      <p class="foot">${[e.kwh == null ? '' : `${e.kwh.toFixed(1)} kWh today`, cheapText(e).toLowerCase()].filter(Boolean).join('<br>')}</p></section>
  </div></div>`;
}

/** The same black knob, with the scale printed in the colours it chooses between. */
export const ramsPick = (l, mode) => {
  const { d, text, arc } = warmth(l);
  const [x1, y1] = polar(angle(d), 38), [x2, y2] = polar(angle(d), 54);
  return `<div class="picker"><h1>${low(l.name)}</h1>${pickTabs(l, mode)}
  ${mode === 'colour' ? wheel(l) : `<div class="dial" ${dialAttrs(d, 'Warmth')}><span class="arc" style="background:${arc}"></span><svg viewBox="0 0 200 200" aria-hidden="true"><g class="ticks">${ticks(25, 74, 82)}</g><circle class="cap" cx="100" cy="100" r="65"/><line class="hand" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/></svg></div><p class="ends"><span>warm</span><span>${text}</span><span>cool</span></p>`}
  <button type="button" class="done" data-do="close">done</button></div>`;
};
