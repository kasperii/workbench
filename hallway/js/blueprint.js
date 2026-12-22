import { FLOORS } from './plan.js';
import { angle, chrome, cheapText, clock, grip, tubCost, day, deg, dialAttrs, esc, lightAttrs, lightState, money, pickDials, picked, polar, stepAttrs, ticks, tintCss, watts, hh } from './ui.js';

// Floor plans with every lamp in its room. A brighter lamp has more rays.
const RAYS = 12;
function lamp(l) {
  const n = l.on ? Math.max(3, Math.round((l.pct / 100) * RAYS)) : 0;
  const rays = Array.from({ length: n }, (_, i) => {
    const [x1, y1] = polar((360 / n) * i, 20, 50), [x2, y2] = polar((360 / n) * i, 40, 50);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }).join('');
  return `<svg class="lamp" viewBox="0 0 100 100" aria-hidden="true"><circle class="bulb" cx="50" cy="50" r="13"/>${l.on ? '' : '<path d="M41 41L59 59M59 41L41 59"/>'}${rays}</svg>`;
}
/** The hot tub's light: bulbs on a sagging string. */
function string(l) {
  const bulbs = Array.from({ length: 9 }, (_, i) => {
    const t = (i + 0.5) / 9, x = 4 + 232 * t, y = 6 + 2 * t * (1 - t) * 44;
    const r = l.on ? 9 + (l.pct / 100) * 7 : 0;
    const rays = l.on ? [130, 180, 230].map((a) => { const [x1, y1] = polar(a, 8, 0), [x2, y2] = polar(a, r, 0); return `<line x1="${x + +x1}" y1="${y + 10 + +y1}" x2="${x + +x2}" y2="${y + 10 + +y2}"/>`; }).join('') : '';
    return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 5}"/><circle class="bulb" cx="${x}" cy="${y + 10}" r="5"/>${rays}`;
  }).join('');
  return `<svg class="string" viewBox="0 0 240 48" aria-hidden="true"><path d="M4 6Q120 50 236 6"/>${bulbs}</svg>`;
}
const room = (l) => `<button class="light${l.on ? ' on' : ''}" ${lightAttrs(l)}>${l.room === 'tub' ? string(l) : lamp(l)}<span class="name">${esc(l.name)}</span><span class="state">${lightState(l)}</span></button>`;
const pc = (n, of) => `${((100 * n) / of).toFixed(2)}%`;

function floorPlan(z) {
  const { size: [w, h], walls, windows, thin, rooms } = FLOORS[z.id];
  const win = windows.map(([x, y, dx, dy]) => `<rect x="${x - (dy ? 5 : 0)}" y="${y - (dx ? 5 : 0)}" width="${dx || 10}" height="${dy || 10}"/>`).join('');
  return `<div class="fig ${z.id}" role="group" aria-label="${z.name}"><h2>${z.name}</h2>
    <svg class="drawing" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="thin" d="${thin}"/><path class="walls" d="${walls}"/><g class="windows">${win}</g></svg>
    ${Object.entries(rooms).map(([id, [, [x, y, bw, bh]]]) => `<div class="room" style="left:${pc(x, w)};top:${pc(y, h)};width:${pc(bw, w)};height:${pc(bh, h)}">${z.lights.filter((l) => l.room === id).map(room).join('')}</div>`).join('')}</div>`;
}

const ring = (d, label, inner) => {
  const [x, y] = polar(angle(d), 76);
  return `<div class="dial" ${dialAttrs(d, label)}><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="76"/><g class="ticks">${ticks(37, 84, 92)}</g><circle class="dot" cx="${x}" cy="${y}" r="6.5"/></svg>${grip(x / 2, y / 2)}<div class="read">${inner}</div></div>`;
};
const flip = (t, label) => (t ? `<button type="button" class="switch" role="switch" aria-checked="${t.on}" data-act="set:${t.key}:${t.on ? 'off' : 'on'}"${t.gone ? ' disabled' : ''}><span>${label}</span><i><b>${t.on ? 'on' : 'off'}</b></i></button>` : '');
const card = (title, { dial: d, now, status }, toggle, extra = '') => `<section class="card"><h2>${title}</h2>${extra ? `<p class="cost">${esc(extra)}</p>` : ''}
  ${d ? ring(d, `${title} temperature`, `<strong>${deg(now)}</strong><span class="status${d.turning ? ' turning' : ''}">${status}</span>`) : `<div class="read only"><strong>${deg(now)}</strong><span>now</span></div>`}
  ${d ? `<div class="steps"><button ${stepAttrs(d, -d.step, `${title} cooler`)}>−</button><button ${stepAttrs(d, d.step, `${title} warmer`)}>+</button></div>` : ''}${toggle}</section>`;

function chart(e, sel) {
  const W = 360, H = 118, L = 30, B = 18;
  const x = (i) => L + ((W - L) * i) / 24;
  const max = Math.max(...e.hours.map((h) => h.price ?? 0));
  if (!max) return '<p class="empty">Prices appear here as they come in.</p>';
  const nice = [0.5, 1, 2, 3, 4, 5, 10, 20, 50, 100, 200, 300, 500, 1000].find((n) => n >= max) || max;
  const y = (v) => 6 + (H - B - 6) * (1 - Math.max(0, v) / nice);
  let line = '', pen = false;
  e.hours.forEach((h, i) => {
    if (h.price == null) { pen = false; return; }
    const v = y(h.price).toFixed(1);
    line += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${v}H${x(i + 1).toFixed(1)}`;
    pen = true;
  });
  const i = sel ?? e.hour, p = e.hours[i];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Electricity price through the day">
    ${[0, 0.5, 1].map((f) => `<line class="grid" x1="${L}" x2="${W}" y1="${y(nice * f)}" y2="${y(nice * f)}"/><text x="0" y="${y(nice * f) + 3}">${+(nice * f).toFixed(2)}</text>`).join('')}
    ${p.price == null ? '' : `<rect class="mark" x="${x(i)}" width="${x(1) - x(0)}" y="${y(p.price)}" height="${y(0) - y(p.price)}"/>`}
    <path class="price" d="${line}"/>
    ${[0, 6, 12, 18].map((h) => `<text x="${x(h)}" y="${H - 2}">${hh(h)}</text>`).join('')}
    ${e.hours.map((h) => `<rect class="hit" data-act="hour:${h.hour}" x="${x(h.hour)}" y="0" width="${x(1) - x(0)}" height="${H}"><title>${hh(h.hour)}:00 ${money(h.price)}</title></rect>`).join('')}</svg>`;
}

export function blueprint(h, sel) {
  const [main, small] = h.houses;
  const [ground, up, cottage, spa] = h.zones;
  const e = h.energy, p = picked(e, sel), [w, wu] = watts(e.watts);
  return `<div class="blueprint">
  <header><h1>${clock(h.now)}</h1><p>${day(h.now)}${h.outdoor == null ? '' : `<br>${deg(h.outdoor)} outside`}</p>
    <button type="button" class="alloff" data-act="alloff"${h.anyLight ? '' : ' disabled'}>All lights off</button>${chrome('Blueprint')}</header>
  <div class="figs">
    <div class="fig small" role="group" aria-label="${cottage.name}"><h2>${cottage.name}</h2><div class="hut">${cottage.lights.map(room).join('')}</div></div>
    <div class="fig sauna" role="group" aria-label="Sauna"><h2>Sauna</h2><div class="hut">${spa.lights.filter((l) => l.room === 'sauna').map(room).join('')}</div></div>
    <div class="fig tub" role="group" aria-label="Hot tub">${spa.lights.filter((l) => l.room !== 'sauna').map(room).join('')}
      <svg class="basin${h.tub.heat?.on ? ' hot' : ''}" viewBox="0 0 200 70" aria-hidden="true"><g class="steam"><path d="M72 8c-6-6 6-8 0-16M100 8c-6-6 6-8 0-16M128 8c-6-6 6-8 0-16"/></g><path d="M22 14H178L168 69H32Z"/><path d="M25 27q9-5 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 6-1"/><path d="M62 34L65 69M100 34V69M138 34L135 69"/></svg></div>
    ${floorPlan(ground)}${floorPlan(up)}
  </div>
  <div class="cards">
    ${card('Main house', main, flip(main.boost, 'Extra heating'))}
    ${card('Small house', small, flip(small.boost, 'Extra heating'))}
    ${card('Hot tub', h.tub, flip(h.tub.heat, 'Heat up'), tubCost(e, sel))}
    <section class="card power"><h2>Electricity</h2>
      <div class="figures"><p><strong>${w}</strong> ${wu}</p><p><strong>${money(sel == null ? e.price ?? p.price : p.price)}</strong> ${esc(e.unit)}${sel == null ? '' : ` at ${hh(sel)}`}</p></div>
      ${chart(e, sel)}
      <p class="foot"><span>${e.kwh == null ? '' : `${e.kwh.toFixed(1)} kWh today`}</span><span>${cheapText(e)}</span></p></section>
  </div></div>`;
}

/** Two more instruments: a ruled ring with the colours along its edge. */
export const blueprintPick = (l) => `<div class="picker"><h1>${esc(l.name)}<i class="swatch" style="background:${tintCss(l.tint)}"></i></h1>
  <div class="dials">${pickDials(l).map(({ d, label, text, arc }) => {
    const [x, y] = polar(angle(d), 76);
    return `<div class="dial" ${dialAttrs(d, label)}><span class="arc" style="background:${arc}"></span><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="76"/><g class="ticks">${ticks(37, 62, 70)}</g><circle class="dot" cx="${x}" cy="${y}" r="7"/></svg><div class="read"><b>${label}</b><span>${text}</span></div></div>`;
  }).join('')}</div><button type="button" class="done" data-do="close">Done</button></div>`;
