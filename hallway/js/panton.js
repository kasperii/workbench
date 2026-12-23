import { angle, chrome, cheapText, clock, grip, tubCost, warmth, wheel, zoneArea, zoneTitle, deg, dialAttrs, esc, lightAttrs, inkOn, keys, lightName, lightState, minus, modes, money, noteLine, pickTabs, picked, plus, polar, reading, record, scale, song, stepAttrs, swap, ticks, tintCss, watts, hh } from './ui.js';

// Blocks of flat colour. Lights are concentric circles: the inner disc grows with brightness
// and has the colour of the light.
const dial = (d, label) => {
  const [x, y] = polar(angle(d), 72);
  return `<div class="dial" ${dialAttrs(d, label)}><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="face" cx="100" cy="100" r="100"/><g class="ticks">${ticks(9, 76, 97)}</g><circle class="knob" cx="${x}" cy="${y}" r="22"/></svg>${grip(x / 2, y / 2)}</div>`;
};
const light = (l) => `<button class="light${l.on ? ' on' : ''}" ${lightAttrs(l)}><span class="ring"><i style="transform:scale(${l.on ? (0.3 + 0.0058 * l.pct).toFixed(3) : 0});background:${tintCss(l.tint)}"></i></span>${lightName(l)}<span class="state">${lightState(l)}</span></button>`;
const lights = (z) => zoneArea(z, `<div class="lights">${z.lights.map(light).join('') || '<p>No lights here yet. Add them in Settings.</p>'}</div>`, light);
const onoff = (t, label) => (t?.modes ? modes(t, label).replace('class="modes"', 'class="onoff modes"') : t ? `<div class="onoff" role="group" aria-label="${esc(label)}">
  <button type="button" data-act="set:${t.key}:on" aria-pressed="${t.on}"${t.gone ? ' disabled' : ''}>On</button>
  <button type="button" data-act="set:${t.key}:off" aria-pressed="${!t.on}"${t.gone ? ' disabled' : ''}>Off</button></div>` : '');
const steps = (d, what) => (d ? `<div class="steps"><button ${stepAttrs(d, -d.step, `${what} cooler`)}>${minus}</button><button ${stepAttrs(d, d.step, `${what} warmer`)}>${plus}</button></div>` : '');

// Hot water: nothing below 30°, a few bubbles from there, and slightly more up to 42°.
// Each bubble keeps its own place and pace, so a change in temperature only adds or removes some.
const bubbles = (t) => {
  const n = t == null || t < 30 ? 0 : Math.round(4 + (10 * (Math.min(42, t) - 30)) / 12);
  return `<div class="bubbles" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="left:${(6 + i * 61.8) % 90 + 4}%;--size:${(0.3125 + ((i * 7) % 5) * 0.09).toFixed(3)}rem;--rise:${7 + ((i * 5) % 7)}s;--wait:-${(i * 3.7) % 13}s"></i>`).join('')}</div>`;
};

const sub = (x) => `<p class="sub${x.dial?.turning ? ' turning' : ''}">${x.status}</p>`;

/** A small house: one across the column, or two narrow ones side by side. */
const spare = (x, colour) => `<section class="block ${colour} spare"><h2>${esc(x.name)}</h2>
      <div><p class="huge">${reading(x.now)}</p>
      ${x.boost ? `<button type="button" class="heat" role="switch" aria-checked="${x.boost.on}" aria-label="Heating, ${esc(x.name)}" data-act="set:${x.boost.key}:${x.boost.on ? 'off' : 'on'}"${x.boost.gone ? ' disabled' : ''}>Heat<br>${x.boost.on ? 'on' : 'off'}</button>` : ''}</div></section>`;
const cottage = (x, z, colour) => (!x.dial && !x.boost?.modes && !z.lights.length ? spare(x, colour) : `<section class="block ${colour} grow">${zoneTitle({ ...z, name: x.name })}
      <div class="pair"><div><p class="huge">${reading(x.now)}</p>
        ${sub(x)}${steps(x.dial, x.name)}</div>
        ${x.boost ? `<div class="extra"><h3>Heating</h3>${onoff(x.boost, `Heating, ${x.name}`)}</div>` : ''}</div>
      ${z.lights.length ? lights(z) : ''}</section>`);

export function panton(h, sel) {
  const [main, ...rest] = h.houses;
  const small = rest.filter((x) => x.shown);
  const zone = (id) => h.zones.find((z) => z.id === id);
  const ground = zone('ground'), up = zone('up'), spa = zone('spa'), out = zone('out');
  const e = h.energy, p = picked(e, sel), [w, wu] = watts(e.watts);
  const top = Math.max(0.01, ...e.hours.map((x) => x.price ?? 0));
  return `<div class="panton">
  <header class="block white"><h1>${clock(h.now)}</h1>
    ${h.outdoor == null ? '' : `<p><b>${deg(h.outdoor)}</b><span> outside</span></p>`}${noteLine(h)}
    <button type="button" class="alloff" data-act="alloff"${h.anyLight ? '' : ' disabled'}>All lights off</button>${chrome('Panton')}</header>
  <div class="col">
    <section class="block mint grow"><h2>${esc(main.name)}</h2>
      <p class="huge">${reading(main.now)}</p>
      <div class="set">${sub(main)}${steps(main.dial, 'Main house')}</div>
      ${main.dial ? dial(main.dial, 'Main house temperature') : ''}</section>
    ${h.eco ? `<section class="block lime"><h2>Eco mode</h2>${onoff(h.eco, 'Eco mode')}</section>` : ''}
    ${main.boost ? `<section class="block brown"><h2>Extra heating</h2>${onoff(main.boost, 'Extra heating, main house')}</section>` : ''}
  </div>
  <div class="col">
    <section class="block pink grow">${zoneTitle(ground)}${lights(ground)}</section>
    <section class="block yellow">${zoneTitle(up)}${lights(up)}</section>
    <section class="block sky"><h2>Electricity</h2>
      <div class="figures"><p class="big">${w}<small>${wu}</small></p><p class="big">${money(sel == null ? e.price ?? p.price : p.price)}<small>${esc(e.unit)}${sel == null ? '' : ` at ${hh(sel)}`}</small></p></div>
      <div class="bars">${e.hours.map((x) => `<button type="button" data-act="hour:${x.hour}" class="${x.hour === (sel ?? e.hour) ? 'now' : ''}" aria-label="${hh(x.hour)}:00, ${money(x.price)} ${esc(e.unit)}"><i style="height:${x.price == null ? 0 : Math.max(3, (100 * x.price) / top).toFixed(1)}%"></i></button>`).join('')}</div>
      <p class="foot"><span>${e.kwh == null ? '' : `${e.kwh.toFixed(1)} kWh today`}</span><span>${cheapText(e)}</span></p></section>
  </div>
  <div class="col">
    ${small.length ? `<div class="cottages${small.length > 1 ? ' two' : ''}">${small.map((x, i) => cottage(x, zone(x.id), i ? 'lilac' : 'orange')).join('')}</div>` : ''}
    <section class="block blue flip grow">${bubbles(h.tub.now)}${zoneTitle(spa, esc(h.tub.name))}
      <div class="pair"><div><p class="huge">${reading(h.tub.now)}</p>
        ${sub(h.tub)}${steps(h.tub.dial, h.tub.name)}</div>
        ${h.tub.heat ? `<div class="extra">${h.tub.heat.modes ? '' : '<h3>Heat up</h3>'}${onoff(h.tub.heat, 'Hot tub heating')}${tubCost(e, sel) ? `<p class="cost">${esc(tubCost(e, sel))} to heat</p>` : ''}</div>` : ''}</div>
      ${spa.lights.length ? lights(spa) : ''}</section>
    ${out.lights.length ? `<section class="block sand">${zoneTitle(out)}${lights(out)}</section>` : ''}
    ${h.music ? `<section class="block teal${h.music.radio ? ' radio' : ''}" aria-label="${esc(h.music.name)}">${h.music.radio ? '' : record(h.music)}<div class="side">${swap(h.music)}${song(h.music)}${h.music.radio ? scale(h.music) : ''}${keys(h.music)}</div></section>` : ''}
  </div></div>`;
}

/** A block in the light's own colour, with the same round dials. */
export const pantonPick = (l, mode) => {
  const { d, text, arc } = warmth(l);
  const [x, y] = polar(angle(d), 72);
  return `<div class="picker" style="--c:${tintCss(l.tint)};--on:${inkOn(l.tint)}"><h1>${esc(l.name)}</h1>${pickTabs(l, mode)}
  ${mode === 'colour' ? wheel(l) : `<div class="dial" style="background:${arc}" ${dialAttrs(d, 'Warmth')}><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="knob" cx="${x}" cy="${y}" r="22"/></svg></div><p>${text}</p>`}
  <button type="button" class="done" data-do="close">Done</button></div>`;
};
