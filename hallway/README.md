# Hallway

A wall panel for Home Assistant in three designs: Panton, Blueprint and Rams. It controls lights and heating in two houses and a hot tub, and shows electricity use and price.

Plain HTML, CSS and JavaScript. No build step and no dependencies.

## Try it

Serve the folder and open it in a browser. Outside Home Assistant it always shows a made-up home and controls nothing.

    python3 -m http.server 8000     # http://localhost:8000/#panton, #blueprint or #rams

`test/ha.html` loads the real panel code with a pretend Home Assistant.

## Install in Home Assistant

These steps are written so that an assistant with access to the Home Assistant machine can follow them. Check the `panel_custom` documentation for the installed version first, and back up `configuration.yaml` before editing it.

1. Copy this folder to `<config>/www/hallway/`, where `<config>` is the folder holding `configuration.yaml`. `test/` and this README can be left out. `<config>/www/hallway/panel.js` must exist afterwards.
2. Add this to `configuration.yaml`. If there is already a `panel_custom:` key, add the list item to it.

   ```yaml
   panel_custom:
     - name: hallway-panel
       url_path: hallway
       sidebar_title: Hallway
       sidebar_icon: mdi:tablet-dashboard
       module_url: /local/hallway/panel.js
   ```

   `name` must stay `hallway-panel`; it is the element that `panel.js` defines.
3. Check the configuration, then restart Home Assistant. Ask the owner before restarting.
4. Open `/hallway`. The first time, a settings sheet shows which light, thermostat and sensor was matched to what. Correct it and save. The choices are kept per browser, so do this on the tablet itself.

### The tablet

- Create a separate Home Assistant user for it: not an administrator, local network only.
- Log in with that user in the Home Assistant app and make Hallway its default panel.
- Set Auto-Lock to Never and use Guided Access to keep the app in front.

### Updating

Copy the folder again and clear the app's frontend cache (in the app: Settings, Companion app, Debugging), or the old files may stay for a while.

## Security

- The panel uses the login Home Assistant already has. It needs no token, address or MCP key. **Never add one to these files:** everything under `www/` can be read without logging in.
- The page's Content Security Policy blocks all outgoing requests, so it cannot send anything elsewhere.
- Do not commit real entity names, addresses or keys.

## How it fits together

| File | Does |
|---|---|
| `panel.js` | The element Home Assistant loads. Puts `index.html` in a full-screen iframe and passes on `hass` |
| `js/hass.js` | Reads states and calls services through `hass` |
| `js/demo.js` | The made-up home, with the same two methods |
| `js/model.js` | Guesses which entity is what, and turns states into the home the designs draw |
| `js/plan.js` | The placeholder house Blueprint draws, and the rooms lights can be put in. Edit it to draw another house |
| `js/panton.js`, `js/blueprint.js`, `js/rams.js` | One function each: home in, HTML out. Styles in `css/` |
| `js/ui.js` | Gestures, dials, formatting |
| `js/app.js` | Ties it together: updates, commands, settings |

What it expects from Home Assistant:

- **Lights:** any `light` entity. Tap to switch, drag sideways to dim, press and hold to choose warmth or colour. Names such as "Kitchen" or "Sovrum 2" place a light in its room; Settings can move it. Hue rooms and other light groups are what the designs show; the triangle by a floor's name lists the single lights in them. A light in no group is shown among the groups. Hue zones are hidden at first.
- **Heating:** `climate` or `water_heater` entities. One dial moves all thermostats in a house by the same amount.
- **Extra heating:** a `switch`, an `input_boolean`, or a `climate` entity with a `boost` preset. If the real thing is a script or something else, wrap it in a template switch.
- **Hot tub:** a `climate` or `water_heater` for a temperature dial, or a plain `switch` for on and off only. In Panton, bubbles rise in the tub's block from 30°. The cost per hour assumes 3 kW; change `TUB_KW` in `js/model.js`.
- **Price:** a sensor with a unit such as `SEK/kWh`. The day's curve and the cheapest hours need `raw_today` and `raw_tomorrow` attributes, as the custom Nordpool integration has. Without them the curve fills in hour by hour.

Font: Spline Sans Mono, SIL Open Font License (`fonts/OFL.txt`).
