import { angle, chrome, cheapText, clock, day, deg, dialAttrs, esc, lightAttrs, lightState, money, picked, polar, stepAttrs, ticks, watts, hh } from './ui.js';

// A section drawing of the property. Every room holds its lamp; a brighter lamp draws more rays.
function lamp(l) {
  const n = l.on ? Math.max(2, Math.round(l.pct / 9)) : 0;
  const rays = Array.from({ length: n }, (_, i) => {
    const f = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    return `<line x1="${(50 + f * 20).toFixed(1)}" y1="52" x2="${(50 + f * 46).toFixed(1)}" y2="92"/>`;
  }).join('');
  return `<svg viewBox="0 0 100 94" aria-hidden="true"><path d="M50 0V20M50 20L43 30M50 20L57 30"/><path d="M26 46a24 17 0 0 1 48 0Z"/><path class="bulb" d="M43 46a7 6 0 0 0 14 0Z"/><g class="rays">${rays}</g></svg>`;
}
const room = (l) => `<button class="room${l.on ? ' on' : ''}" ${lightAttrs(l)}>${lamp(l)}<span class="name">${esc(l.name)}</span><span class="state">${lightState(l)}</span></button>`;
const floor = (z) => `<div class="floor" role="group" aria-label="${z.name}">${z.lights.map(room).join('') || '<p>No lights here yet</p>'}</div>`;
const roof = (chimney) => `<svg class="roof" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="${chimney ? 'M286 25V4H312V33' : ''}M0 59.5L200 1L400 59.5"/></svg>`;

const ring = (d, label, inner) => {
  const [x, y] = polar(angle(d), 64);
  return `<div class="dial" ${dialAttrs(d, label)}><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="76"/><g class="ticks">${ticks(37, 84, 92)}</g><circle class="dot" cx="${x}" cy="${y}" r="4.5"/></svg><div class="read">${inner}</div></div>`;
};
const flip = (t, label) => (t ? `<button type="button" class="switch" role="switch" aria-checked="${t.on}" data-act="set:${t.key}:${t.on ? 'off' : 'on'}"${t.gone ? ' disabled' : ''}><span>${label}</span><i><b>${t.on ? 'on' : 'off'}</b></i></button>` : '');
const card = (title, d, now, note, toggle) => `<section class="card"><h2>${title}</h2>
  ${d ? ring(d, `${title} temperature`, `<span>${note}</span><strong>${deg(d.value)}</strong><span>${deg(now)} now</span>`) : `<div class="read only"><strong>${deg(now)}</strong><span>now</span></div>`}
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
  const state = (x) => (x.off ? 'off' : x.heating ? 'heating to' : 'set to');
  return `<div class="blueprint">
  <header><h1>${clock(h.now)}</h1><p>${day(h.now)}${h.outdoor == null ? '' : `<br>${deg(h.outdoor)} outside`}</p>
    <button type="button" class="alloff" data-act="alloff"${h.anyLight ? '' : ' disabled'}>All lights off</button>${chrome('Blueprint')}</header>
  <div class="section">
    <div class="house main" style="--n:${Math.max(3, up.lights.length, ground.lights.length)}">${roof(true)}${floor(up)}${floor(ground)}</div>
    <div class="house small" style="--n:${Math.max(2, cottage.lights.length)}">${roof(false)}${floor(cottage)}</div>
    <div class="house tub" style="--n:${Math.max(2, spa.lights.length)}">${floor(spa)}
      <svg class="basin${h.tub.heat?.on ? ' hot' : ''}" viewBox="0 0 200 96" aria-hidden="true"><g class="steam"><path d="M72 26c-8-8 8-12 0-22M100 26c-8-8 8-12 0-22M128 26c-8-8 8-12 0-22"/></g><path d="M18 34H182L170 95H30Z"/><path d="M22 50q9-6 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 14-1"/><path d="M56 58L60 95M100 58V95M144 58L140 95"/></svg></div>
  </div>
  <div class="cards">
    ${card('Main house', main.dial, main.now, state(main), flip(main.boost, 'Extra heating'))}
    ${card('Small house', small.dial, small.now, state(small), flip(small.boost, 'Extra heating'))}
    ${card('Hot tub', h.tub.dial, h.tub.now, 'set to', flip(h.tub.heat, 'Heat up'))}
    <section class="card power"><h2>Electricity</h2>
      <div class="figures"><p><strong>${w}</strong> ${wu}</p><p><strong>${money(sel == null ? e.price ?? p.price : p.price)}</strong> ${esc(e.unit)}${sel == null ? '' : ` at ${hh(sel)}`}</p></div>
      ${chart(e, sel)}
      <p class="foot"><span>${e.kwh == null ? '' : `${e.kwh.toFixed(1)} kWh today`}</span><span>${cheapText(e)}</span></p></section>
  </div></div>`;
}
