import { angle, chrome, cheapText, clock, deg, dialAttrs, esc, lightAttrs, lightState, money, picked, polar, stepAttrs, ticks, watts, hh } from './ui.js';

// Interlocking blocks of flat colour. Lights are concentric circles: the inner disc grows with brightness.
const dial = (d, label) => {
  const [x, y] = polar(angle(d), 72);
  return `<div class="dial" ${dialAttrs(d, label)}><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="face" cx="100" cy="100" r="100"/><g class="ticks">${ticks(9, 76, 97)}</g><circle class="knob" cx="${x}" cy="${y}" r="22"/></svg></div>`;
};
const light = (l) => `<button class="light${l.on ? ' on' : ''}" ${lightAttrs(l)}><span class="ring"><i style="transform:scale(${l.on ? (0.3 + 0.007 * l.pct).toFixed(3) : 0})"></i></span><span class="name">${esc(l.name)}</span><span class="state">${lightState(l)}</span></button>`;
const lights = (z) => `<div class="lights">${z.lights.map(light).join('') || '<p>No lights here yet. Add them in Settings.</p>'}</div>`;
const onoff = (t, label) => (t ? `<div class="onoff" role="group" aria-label="${label}">
  <button type="button" data-act="set:${t.key}:on" aria-pressed="${t.on}"${t.gone ? ' disabled' : ''}>On</button>
  <button type="button" data-act="set:${t.key}:off" aria-pressed="${!t.on}"${t.gone ? ' disabled' : ''}>Off</button></div>` : '');
const steps = (d, what) => (d ? `<div class="steps"><button ${stepAttrs(d, -d.step, `${what} cooler`)}>−</button><button ${stepAttrs(d, d.step, `${what} warmer`)}>+</button></div>` : '');

export function panton(h, sel) {
  const [main, small] = h.houses;
  const [ground, up, cottage, spa] = h.zones;
  const e = h.energy, p = picked(e, sel), [w, wu] = watts(e.watts);
  const top = Math.max(0.01, ...e.hours.map((x) => x.price ?? 0));
  return `<div class="panton">
  <header class="block white"><h1>${clock(h.now)}</h1>
    ${h.outdoor == null ? '' : `<p><b>${deg(h.outdoor)}</b> outside</p>`}
    <button type="button" class="alloff" data-act="alloff"${h.anyLight ? '' : ' disabled'}>All lights off</button>${chrome('Panton')}</header>
  <div class="col">
    <section class="block mint grow"><h2>Main house</h2>
      <p class="huge">${deg(main.dial ? main.dial.value : main.now)}</p>
      <p class="sub">${main.dial ? `${deg(main.now)} now${main.off ? ', heating is off' : main.heating ? ', heating' : ''}` : 'now'}</p>
      ${main.dial ? dial(main.dial, 'Main house temperature') : ''}</section>
    ${main.boost ? `<section class="block brown flip"><h2>Extra heating</h2>${onoff(main.boost, 'Extra heating, main house')}</section>` : ''}
  </div>
  <div class="col">
    <section class="block pink grow"><h2>${ground.name}</h2>${lights(ground)}</section>
    <section class="block yellow flip"><h2>${up.name}</h2>${lights(up)}</section>
    <section class="block sky"><h2>Electricity</h2>
      <div class="figures"><p class="big">${w}<small>${wu}</small></p><p class="big">${money(sel == null ? e.price ?? p.price : p.price)}<small>${esc(e.unit)}${sel == null ? '' : ` at ${hh(sel)}`}</small></p></div>
      <div class="bars">${e.hours.map((x) => `<button type="button" data-act="hour:${x.hour}" class="${x.hour === (sel ?? e.hour) ? 'now' : ''}" aria-label="${hh(x.hour)}:00, ${money(x.price)} ${esc(e.unit)}"><i style="height:${x.price == null ? 0 : Math.max(3, (100 * x.price) / top).toFixed(1)}%"></i></button>`).join('')}</div>
      <p class="foot"><span>${e.kwh == null ? '' : `${e.kwh.toFixed(1)} kWh today`}</span><span>${cheapText(e)}</span></p></section>
  </div>
  <div class="col">
    <section class="block orange grow"><h2>Small house</h2>
      <div class="pair"><div><p class="huge">${deg(small.dial ? small.dial.value : small.now)}</p>
        <p class="sub">${small.dial ? `${deg(small.now)} now${small.off ? ', heating is off' : small.heating ? ', heating' : ''}` : 'now'}</p>${steps(small.dial, 'Small house')}</div>
        ${small.boost ? `<div class="extra"><h3>Extra heating</h3>${onoff(small.boost, 'Extra heating, small house')}</div>` : ''}</div>
      ${lights(cottage)}</section>
    <section class="block blue flip grow"><h2>Hot tub</h2>
      <div class="pair"><div><p class="huge">${deg(h.tub.now)}</p>
        <p class="sub">${h.tub.dial ? `set to ${deg(h.tub.dial.value)}` : 'now'}</p>${steps(h.tub.dial, 'Hot tub')}</div>
        ${h.tub.heat ? `<div class="extra"><h3>Heat up</h3>${onoff(h.tub.heat, 'Hot tub heating')}</div>` : ''}</div>
      ${lights(spa)}</section>
  </div></div>`;
}
