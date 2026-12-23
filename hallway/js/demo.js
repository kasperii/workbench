// A made-up home with the same interface as the real transports.
const attrs = (id, pct, kelvin, colour) => ({
  supported_color_modes: colour ? ['color_temp', 'xy'] : ['color_temp'], color_mode: 'color_temp',
  color_temp_kelvin: kelvin, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500,
  ...(pct ? { brightness: Math.round(pct * 2.55) } : {}),
});
const light = (id, name, area, floor, pct, kelvin = 2700, colour = false) => ({ id: `light.${id}`, name, area, floor, state: pct ? 'on' : 'off', a: attrs(id, pct, kelvin, colour) });
/** A Hue room and its lamps. */
const group = (id, name, area, floor, pct, lamps, kelvin, colour) => {
  const all = lamps.map((n, i) => light(`${id}_${i + 1}`, `${name} ${n}`, area, floor, pct, kelvin, colour));
  const g = light(id, name, area, floor, pct, kelvin, colour);
  Object.assign(g.a, { is_hue_group: true, hue_type: 'room', entity_id: all.map((l) => l.id) });
  return [g, ...all];
};
const sensor = (id, name, state, unit, device_class, extra = {}) => ({
  id: `sensor.${id}`, name, area: '', floor: '', state: String(state), a: { unit_of_measurement: unit, device_class, ...extra },
});

const SONGS = [['Blue in Green', 'Miles Davis', 'Kind of Blue'], ['Take Five', 'The Dave Brubeck Quartet', 'Time Out'], ['Dancing Queen', 'ABBA', 'Arrival']]
  .map(([media_title, media_artist, media_album_name], i) => ({ media_title, media_artist, media_album_name, media_duration: 240, entity_picture: new URL(`../covers/${i + 1}.svg`, import.meta.url).pathname }));
const PRICES = [0.62, 0.55, 0.48, 0.44, 0.47, 0.58, 0.96, 1.62, 1.88, 1.54, 1.21, 1.08, 0.99, 0.97, 1.12, 1.43, 1.97, 2.34, 2.12, 1.66, 1.24, 0.98, 0.81, 0.7];
const USE = [1.1, 1, 1, 0.9, 1, 1.3, 2.4, 3.1, 2.2, 1.6, 1.4, 1.5, 1.9, 1.5, 1.4, 1.7, 2.8, 3.9, 4.2, 3.3, 2.6, 2.2, 1.7, 1.3];

/** Stations for the tuning scale; in the demo they make no sound. */
export const RADIO = { P1: 'P1', P2: 'P2', P3: 'P3', P4: 'P4', Jazz: 'Jazz', Classical: 'Classical' };
/** What the demo home puts in configuration.yaml: the numbers that steer heating are never guessed. */
export const HEATERS = { 'number.heat_pump_offset': 'main', 'input_number.tub_target': 'spa' };

export class Demo {
  constructor() {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const at = (h) => new Date(midnight.getTime() + h * 36e5).toISOString();
    const hour = new Date().getHours();
    this.use = USE;
    this.list = [
      ...group('hall', 'Hall', 'Hall', 'Ground floor', 80, ['ceiling 1', 'ceiling 2', 'shelf'], 3200),
      ...group('bath_down', 'Bathroom', 'Bathroom', 'Ground floor', 0, ['ceiling', 'mirror']),
      ...group('bed2', 'Bedroom 2', 'Bedroom 2', 'Ground floor', 0, ['ceiling', 'bedside']),
      ...group('bed3', 'Bedroom 3', 'Bedroom 3', 'Ground floor', 30, ['ceiling', 'bedside'], 2100),
      ...group('bed4', 'Bedroom 4', 'Bedroom 4', 'Ground floor', 0, ['ceiling', 'bedside']),
      ...group('hall_up', 'Upper hall', 'Hall', 'Upper floor', 40, ['ceiling', 'stairs']),
      ...group('kitchen', 'Kitchen', 'Kitchen', 'Upper floor', 100, ['ceiling 1', 'ceiling 2', 'counter'], 4600),
      ...group('dining', 'Dining', 'Dining', 'Upper floor', 45, ['pendant']),
      ...group('living', 'Living room', 'Living room', 'Upper floor', 60, ['floor lamp', 'window', 'shelf'], 2700, true),
      ...group('bath_up', 'Bathroom', 'Bathroom', 'Upper floor', 70, ['ceiling', 'mirror'], 6000),
      ...group('bed1', 'Bedroom 1', 'Bedroom 1', 'Upper floor', 0, ['left', 'right']),
      light('loft', 'Loft', 'Loft', 'Upper floor', 25),
      ...group('facade', 'Facade', 'Garden', 'Outdoors', 40, ['left', 'right']),
      light('parking', 'Parking', 'Garden', 'Outdoors', 0),
      light('tub', 'Hot tub', 'Hot tub', 'Spa', 60),
      light('sauna', 'Sauna', 'Sauna', 'Spa', 0),
      // The main house has a heat pump, which is only nudged up or down.
      sensor('indoor_temperature', 'Main house indoor temperature', 20.5, '°C', 'temperature'),
      { id: 'number.heat_pump_offset', name: 'Heat pump curve offset', area: '', floor: '', state: '1', a: { min: -10, max: 10, step: 1 } },
      // The small houses are for guests: a thermometer and a heater on a plug, nothing else.
      sensor('cottage_temperature', 'Small house temperature', 6.5, '°C', 'temperature'),
      sensor('studio_temperature', 'Small house 2 temperature', 17.5, '°C', 'temperature'),
      { id: 'input_boolean.eco', name: 'Eco mode', area: '', floor: '', state: 'off', a: {} },
      { id: 'media_player.speaker', name: 'Speaker', area: '', floor: '', state: 'playing', a: { ...SONGS[0], media_position: 60, media_position_updated_at: new Date().toISOString(), volume_level: 0.24 } },
      sensor('tub_temperature', 'Hot tub temperature', 34, '°C', 'temperature'),
      { id: 'input_number.tub_target', name: 'Hot tub target', area: '', floor: 'Spa', state: '38', a: { min: 30, max: 45, step: 0.5, unit_of_measurement: '°C' } },
      { id: 'input_select.tub_mode', name: 'Hot tub mode', area: '', floor: 'Spa', state: 'Heating', a: { options: ['Off', 'Pump', 'Heating'] } },
      { id: 'binary_sensor.leak', name: 'Water leak, utility room', area: '', floor: '', state: 'off', a: { device_class: 'moisture' } },
      { id: 'switch.main_boost', name: 'Main house extra heating', area: '', floor: 'Ground floor', state: 'off', a: {} },
      { id: 'switch.studio_boost', name: 'Small house 2 extra heating', area: '', floor: 'Small house 2', state: 'on', a: {} },
      { id: 'switch.cottage_boost', name: 'Small house extra heating', area: '', floor: 'Small house', state: 'off', a: {} },
      sensor('outdoor_temperature', 'Outdoor temperature', -2, '°C', 'temperature'),
      sensor('home_power', 'Home power', USE[hour] * 1000, 'W', 'power'),
      sensor('energy_today', 'Energy today', USE.slice(0, hour + 1).reduce((a, b) => a + b, 0).toFixed(1), 'kWh', 'energy'),
      sensor('electricity_price', 'Electricity price', PRICES[hour], 'SEK/kWh', undefined, { prices: [at(0), at(1), [...PRICES, ...PRICES.map((p) => +(p * 0.9).toFixed(2))]] }),
    ];
  }

  async entities(ids) {
    // The tub warms and cools a hundred times faster than a real one, to show what that looks like.
    const get = (id) => this.list.find((e) => e.id === id);
    const tub = get('sensor.tub_temperature');
    const goal = get('input_select.tub_mode').state === 'Heating' ? +get('input_number.tub_target').state : 24;
    if (ids) tub.state = String(+tub.state + Math.sign(goal - tub.state) * 0.5);
    return structuredClone(ids ? this.list.filter((e) => ids.includes(e.id)) : this.list);
  }

  async call(action, id, data = {}) {
    const members = this.list.find((x) => x.id === id).a.entity_id;
    if (members) for (const m of members) this.apply(action, m, data);
    this.apply(action, id, data);
    // A group is as bright as its lit lamps on average, as in Hue.
    for (const g of this.list.filter((x) => x.a.entity_id?.includes(id))) {
      const lit = this.list.filter((x) => g.a.entity_id.includes(x.id) && x.state === 'on');
      g.state = lit.length ? 'on' : 'off';
      if (lit.length) g.a.brightness = lit.reduce((sum, x) => sum + x.a.brightness, 0) / lit.length; else delete g.a.brightness;
    }
  }

  apply(action, id, data) {
    const e = this.list.find((x) => x.id === id);
    const service = action.split('.')[1];
    if (service === 'turn_off') { e.state = 'off'; delete e.a.brightness; }
    if (service === 'turn_on') {
      e.state = 'on';
      if (id.startsWith('light.')) {
        if (data.brightness_pct || !e.a.brightness) e.a.brightness = Math.round((data.brightness_pct ?? 100) * 2.55);
        if (data.color_temp_kelvin) Object.assign(e.a, { color_mode: 'color_temp', color_temp_kelvin: data.color_temp_kelvin });
        if (data.hs_color) Object.assign(e.a, { color_mode: 'xy', hs_color: data.hs_color });
      }
    }
    if (service === 'play_media') {
      e.state = 'playing';
      e.a = data.media_content_id === 'spotify'
        ? { volume_level: e.a.volume_level, ...SONGS[0], media_position: 0, media_position_updated_at: new Date().toISOString() }
        : { volume_level: e.a.volume_level, media_channel: data.media_content_id };
    }
    if (service === 'media_stop') e.state = 'idle';
    if (service === 'media_play' || service === 'media_next_track' || service === 'media_previous_track') {
      e.state = 'playing';
      if (!e.a.media_duration) Object.assign(e.a, SONGS[0], { media_position: 0, media_position_updated_at: new Date().toISOString(), media_channel: undefined });
    }
    if (service === 'media_pause') e.state = 'paused';
    if (service === 'media_next_track' || service === 'media_previous_track') Object.assign(e.a, SONGS[(SONGS.findIndex((s) => s.media_title === e.a.media_title) + (service === 'media_next_track' ? 1 : SONGS.length - 1)) % SONGS.length], { media_position: 0, media_position_updated_at: new Date().toISOString() });
    if (service === 'volume_set') e.a.volume_level = data.volume_level;
    if (service === 'set_value') e.state = String(data.value);
    if (service === 'select_option') e.state = data.option;
  }
}
