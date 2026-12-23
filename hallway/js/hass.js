/** The panel element we live in when Home Assistant itself opened this page. */
export function host() {
  try {
    const el = window.frameElement?.parentElement;
    return el?.localName === 'hallway-panel' ? el : null;
  } catch { return null; } // framed by another site
}

/** Reads and controls the house through Home Assistant's own live, logged-in connection. */
export class HassPanel {
  constructor(el, changed) {
    this.el = el;
    el.listener = changed;
  }

  async ready() {
    while (!this.el.hass?.states) await new Promise((r) => setTimeout(r, 100));
  }

  /** The `config:` part of this panel in configuration.yaml, if there is one. */
  get config() {
    const { lights, heaters, roles, alerts, names, normal, radio, spotify } = this.el.panel?.config || {};
    return lights || heaters || roles || alerts || names || radio || spotify || normal != null ? { lights, heaters, roles, alerts, names, normal, radio, spotify } : null;
  }

  async entities(ids) {
    const { hass } = this.el;
    if (hass.connected === false) throw new Error('No contact with Home Assistant.');
    const states = ids ? ids.map((id) => hass.states[id]).filter(Boolean) : Object.values(hass.states).filter(useful);
    return states.map((s) => {
      const entry = hass.entities?.[s.entity_id];
      const area = hass.areas?.[entry?.area_id ?? hass.devices?.[entry?.device_id]?.area_id];
      const one = fromState(s);
      if (one.a.entity_id) one.a.entity_id = lampsIn(one.a.entity_id, hass.states);
      return { ...one, area: area?.name || '', floor: hass.floors?.[area?.floor_id]?.name || '' };
    });
  }

  call(action, id, data = {}) {
    const [domain, service] = action.split('.');
    return this.el.hass.callService(domain, service, data, { entity_id: id });
  }
}

const DOMAINS = ['light', 'climate', 'water_heater', 'switch', 'input_boolean', 'weather', 'media_player'];
const ALERTS = ['moisture', 'smoke', 'carbon_monoxide', 'gas', 'cold', 'heat', 'problem', 'safety', 'battery'];
const CLASSES = ['temperature', 'power', 'energy'];

function useful(s) {
  const domain = s.entity_id.split('.')[0];
  const a = s.attributes;
  // Homes have hundreds of numbers and menus; offer only those that could steer heating.
  if (domain === 'number' || domain === 'input_number') return (a.unit_of_measurement || '').includes('°') || /offset|curve|kurv|förskjut/i.test(`${s.entity_id} ${a.friendly_name}`);
  if (domain === 'select' || domain === 'input_select') return a.options?.length > 1 && a.options.length < 5 && a.options.some((o) => /heat|värm|auto|manual|boost/i.test(o));
  if (domain === 'binary_sensor') return ALERTS.includes(a.device_class);
  return DOMAINS.includes(domain) || (domain === 'sensor'
    && (CLASSES.includes(a.device_class) || /\/kwh/i.test(a.unit_of_measurement || '')));
}

/** The lamps in a group. A group may hold other groups. */
function lampsIn(ids, states, seen = new Set()) {
  return ids.flatMap((id) => {
    if (seen.has(id)) return [];
    seen.add(id);
    const inner = states[id]?.attributes.entity_id;
    return inner?.length ? lampsIn(inner, states, seen) : [id];
  });
}

const PLAIN = ['unit_of_measurement', 'device_class', 'brightness', 'is_hue_group', 'temperature',
  'current_temperature', 'min_temp', 'max_temp', 'target_temp_step', 'preset_mode', 'hvac_action', 'hue_type',
  'color_mode', 'color_temp_kelvin', 'min_color_temp_kelvin', 'max_color_temp_kelvin', 'rgb_color', 'hs_color', 'min', 'max', 'step', 'media_title', 'media_channel', 'source', 'media_artist', 'media_album_name', 'media_duration', 'media_position', 'media_position_updated_at', 'entity_picture', 'volume_level'];
const LISTS = ['hvac_modes', 'preset_modes', 'supported_color_modes', 'entity_id', 'options'];

function fromState(s) {
  const a = {};
  for (const k of PLAIN) if (s.attributes[k] != null) a[k] = s.attributes[k];
  for (const k of LISTS) if (s.attributes[k]) a[k] = [...s.attributes[k]];
  const raw = [...(s.attributes.raw_today || []), ...(s.attributes.raw_tomorrow || [])];
  if (raw.length > 1) {
    a.prices = [raw[0].start || raw[0].hour, raw[1].start || raw[1].hour, raw.map((p) => p.value ?? p.price)];
  }
  return { id: s.entity_id, name: s.attributes.friendly_name || s.entity_id, area: '', floor: '', state: s.state, a };
}
