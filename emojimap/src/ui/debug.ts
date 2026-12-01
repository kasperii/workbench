// Small control panel: every experiment is a control here.
export type Control =
  | { key: string; label: string; kind: 'select'; options: string[]; value: string }
  | { key: string; label: string; kind: 'check'; value: boolean }
  | { key: string; label: string; kind: 'range'; min: number; max: number; step: number; value: number }
  | { key: string; label: string; kind: 'heading'; value?: undefined; button?: string };

export type Values = Record<string, string | number | boolean>;

export function buildPanel(root: HTMLElement, title: string, controls: Control[], onChange: (key: string, v: Values) => void) {
  // Initial values can be overridden from the URL, e.g. ?km=8&lineMode=ascii
  const params = new URLSearchParams(location.search);
  for (const c of controls) {
    if (c.kind === 'heading') continue;
    const p = params.get(c.key);
    if (p === null) continue;
    if (c.kind === 'check') c.value = p === '1' || p === 'true';
    else if (c.kind === 'range') c.value = Number(p);
    else c.value = p;
  }
  const values: Values = Object.fromEntries(controls.filter((c) => c.kind !== 'heading').map((c) => [c.key, c.value!]));
  const setters = new Map<string, (x: string | number | boolean) => void>();
  root.innerHTML = `<h1>${title}</h1>`;
  for (const c of controls) {
    if (c.kind === 'heading') {
      const h = document.createElement('h2');
      h.textContent = c.label;
      if (c.button) {
        const b = document.createElement('button');
        b.textContent = c.button;
        b.onclick = () => onChange(c.key, values);
        h.append(b);
      }
      root.append(h);
      continue;
    }
    const label = document.createElement('label');
    label.textContent = c.label;
    let input: HTMLInputElement | HTMLSelectElement;
    if (c.kind === 'select') {
      input = document.createElement('select');
      for (const o of c.options) input.add(new Option(o, o, false, o === c.value));
      input.onchange = () => { values[c.key] = input.value; onChange(c.key, values); };
      const sel = input;
      setters.set(c.key, (x) => { sel.value = String(x); values[c.key] = String(x); });
    } else if (c.kind === 'check') {
      const el = document.createElement('input');
      el.type = 'checkbox';
      el.checked = c.value;
      el.onchange = () => { values[c.key] = el.checked; onChange(c.key, values); };
      setters.set(c.key, (x) => { el.checked = !!x; values[c.key] = !!x; });
      input = el;
    } else {
      const el = document.createElement('input');
      el.type = 'range';
      Object.assign(el, { min: c.min, max: c.max, step: c.step, value: c.value });
      const out = document.createElement('span');
      out.textContent = String(c.value);
      el.onchange = () => { values[c.key] = Number(el.value); onChange(c.key, values); };
      el.oninput = () => (out.textContent = el.value);
      setters.set(c.key, (x) => { el.value = String(x); out.textContent = String(x); values[c.key] = Number(x); });
      label.append(out);
      input = el;
    }
    label.append(input);
    root.append(label);
  }
  const status = document.createElement('div');
  status.id = 'status';
  const inspect = document.createElement('div');
  inspect.id = 'inspect';
  inspect.textContent = 'Click a cell to inspect it.';
  root.append(status, inspect);
  /** Change a value from code (doesn't call onChange). */
  const set = (key: string, x: string | number | boolean) => setters.get(key)?.(x);
  return { values, status, inspect, set };
}
