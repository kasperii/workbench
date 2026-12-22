// A made-up home with the same interface as the real transports.
const light = (id, name, area, floor, pct) => ({
  id: `light.${id}`, name, area, floor, state: pct ? 'on' : 'off',
  a: { supported_color_modes: ['color_temp', 'xy'], color_mode: 'color_temp', color_temp_kelvin: { kitchen: 4600, study: 6000, hall: 3200, landing: 2100 }[id] || 2700, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, ...(pct ? { brightness: Math.round(pct * 2.55) } : {}) },
});
const climate = (id, name, floor, now, target, min, max, on = true) => ({
  id: `climate.${id}`, name, area: '', floor, state: on ? 'heat' : 'off',
  a: { current_temperature: now, temperature: target, min_temp: min, max_temp: max, target_temp_step: 0.5, hvac_modes: ['off', 'heat'], hvac_action: on ? (now < target ? 'heating' : 'idle') : 'off' },
});
const sensor = (id, name, state, unit, device_class, extra = {}) => ({
  id: `sensor.${id}`, name, area: '', floor: '', state: String(state), a: { unit_of_measurement: unit, device_class, ...extra },
});

const PRICES = [0.62, 0.55, 0.48, 0.44, 0.47, 0.58, 0.96, 1.62, 1.88, 1.54, 1.21, 1.08, 0.99, 0.97, 1.12, 1.43, 1.97, 2.34, 2.12, 1.66, 1.24, 0.98, 0.81, 0.7];
const USE = [1.1, 1, 1, 0.9, 1, 1.3, 2.4, 3.1, 2.2, 1.6, 1.4, 1.5, 1.9, 1.5, 1.4, 1.7, 2.8, 3.9, 4.2, 3.3, 2.6, 2.2, 1.7, 1.3];

export class Demo {
  constructor() {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const at = (h) => new Date(midnight.getTime() + h * 36e5).toISOString();
    const hour = new Date().getHours();
    this.use = USE;
    this.list = [
      light('hall', 'Hall', 'Hall', 'Ground floor', 80),
      light('kitchen', 'Kitchen', 'Kitchen', 'Ground floor', 100),
      light('dining', 'Dining table', 'Kitchen', 'Ground floor', 45),
      light('living', 'Living room', 'Living room', 'Ground floor', 60),
      light('porch', 'Porch', 'Porch', 'Ground floor', 0),
      light('landing', 'Landing', 'Landing', 'Upper floor', 30),
      light('bedroom', 'Bedroom', 'Bedroom', 'Upper floor', 0),
      light('study', 'Study', 'Study', 'Upper floor', 70),
      light('bathroom', 'Bathroom', 'Bathroom', 'Upper floor', 0),
      light('cottage_room', 'Room', 'Small house', 'Small house', 0),
      light('cottage_loft', 'Loft', 'Small house', 'Small house', 25),
      light('tub', 'Hot tub', 'Hot tub', 'Spa', 0),
      light('sauna', 'Sauna', 'Sauna', 'Spa', 0),
      climate('main', 'Main house', 'Ground floor', 20.5, 21, 10, 28),
      climate('cottage', 'Small house', 'Small house', 15.5, 16, 8, 28),
      climate('tub', 'Hot tub', 'Spa', 24, 38, 15, 40, false),
      { id: 'switch.main_boost', name: 'Main house extra heating', area: '', floor: 'Ground floor', state: 'off', a: {} },
      { id: 'switch.cottage_boost', name: 'Small house extra heating', area: '', floor: 'Small house', state: 'off', a: {} },
      sensor('outdoor_temperature', 'Outdoor temperature', -2, '°C', 'temperature'),
      sensor('home_power', 'Home power', USE[hour] * 1000, 'W', 'power'),
      sensor('energy_today', 'Energy today', USE.slice(0, hour + 1).reduce((a, b) => a + b, 0).toFixed(1), 'kWh', 'energy'),
      sensor('electricity_price', 'Electricity price', PRICES[hour], 'SEK/kWh', undefined, { prices: [at(0), at(1), [...PRICES, ...PRICES.map((p) => +(p * 0.9).toFixed(2))]] }),
    ];
  }

  async entities(ids) {
    return structuredClone(ids ? this.list.filter((e) => ids.includes(e.id)) : this.list);
  }

  async call(action, id, data = {}) {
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
    if (service === 'set_temperature') e.a.temperature = data.temperature;
    if (service === 'set_hvac_mode') e.state = data.hvac_mode;
    if (e.a.hvac_action) e.a.hvac_action = e.state === 'off' ? 'off' : e.a.current_temperature < e.a.temperature ? 'heating' : 'idle';
  }
}
