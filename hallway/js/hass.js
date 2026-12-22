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

  async entities(ids) {
    const { hass } = this.el;
    if (hass.connected === false) throw new Error('No contact with Home Assistant.');
    const states = ids ? ids.map((id) => hass.states[id]).filter(Boolean) : Object.values(hass.states).filter(useful);
    return states.map((s) => {
      const entry = hass.entities?.[s.entity_id];
      const area = hass.areas?.[entry?.area_id ?? hass.devices?.[entry?.device_id]?.area_id];
      return { ...fromState(s), area: area?.name || '', floor: hass.floors?.[area?.floor_id]?.name || '' };
    });
  }

  call(action, id, data = {}) {
    const [domain, service] = action.split('.');
    return this.el.hass.callService(domain, service, data, { entity_id: id });
  }
}

const DOMAINS = ['light', 'climate', 'water_heater', 'switch', 'input_boolean', 'weather'];
const CLASSES = ['temperature', 'power', 'energy'];

function useful(s) {
  const domain = s.entity_id.split('.')[0];
  const a = s.attributes;
  return DOMAINS.includes(domain) || (domain === 'sensor'
    && (CLASSES.includes(a.device_class) || /\/kwh/i.test(a.unit_of_measurement || '')));
}

const PLAIN = ['unit_of_measurement', 'device_class', 'brightness', 'is_hue_group', 'temperature',
  'current_temperature', 'min_temp', 'max_temp', 'target_temp_step', 'preset_mode', 'hvac_action', 'hue_type',
  'color_mode', 'color_temp_kelvin', 'min_color_temp_kelvin', 'max_color_temp_kelvin', 'rgb_color', 'hs_color'];
const LISTS = ['hvac_modes', 'preset_modes', 'supported_color_modes', 'entity_id'];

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
