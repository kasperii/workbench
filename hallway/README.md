# Hallway

A wall panel for Home Assistant in three designs: Panton, Blueprint and Rams. It controls lights and heating in a main house, up to two small houses and a hot tub, and shows electricity use and price.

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

### Settings in configuration.yaml

Optional, and the best way for homes with many entities. Add `config:` to the panel's entry. Home Assistant only gives it to logged-in users, unlike the files in `www/`.

```yaml
panel_custom:
  - name: hallway-panel
    url_path: hallway
    module_url: /local/hallway/panel.js
    config:
      names: { small: Guest house, small2: Studio }   # main, small, small2, tub, ground, up, spa, out, music
      lights:                                         # floor/room, see js/plan.js
        light.kitchen: up/kitchen
        light.hallway: ground/hall
      normal: 0                                       # the heat pump offset that counts as normal heat
        light.facade: out
        light.old_duplicate: hide
      heaters:                                        # main, small, small2 or spa
        number.heat_pump_offset: main
        input_number.tub_target: spa
      roles:                                          # all roles: ROLES in js/model.js
        tempMain: sensor.living_room_temperature
        eco: input_boolean.eco_mode
        boostSmall: switch.guest_house_heater
        music: media_player.living_room
        tubHeat: input_select.tub_mode
        sauna: sensor.sauna_power
      radio:                                          # stations on the tuning scale, in order
        Station one: media-source://radio_browser/<station uuid>
        Station two: FV:2/31                          # a Sonos favourite, id from sensor.sonos_favorites
        Station three: https://example.com/stream.mp3
      spotify: FV:2/12                                # what to start when changing from radio to Spotify
      alerts:                                         # entity: the words to show while it is on
        binary_sensor.cellar_leak: Water in the cellar
```

A section that is present replaces the guess for that section: what it leaves out is not shown. Lights are the exception, so that none goes missing: a group that is left out is hidden, but a lamp follows its group, and a lamp in no shown group appears where its name or area suggests. Write `hide` to leave one out. Changes made in the panel's own Settings hold on that tablet until this part changes. Restart Home Assistant after editing it.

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
| `covers/` | Made-up record covers for the demo home |
| `js/demo.js` | The made-up home, with the same two methods |
| `js/model.js` | Guesses which entity is what, and turns states into the home the designs draw |
| `js/plan.js` | The placeholder house Blueprint draws, and the rooms lights can be put in. Edit it to draw another house |
| `js/panton.js`, `js/blueprint.js`, `js/rams.js` | One function each: home in, HTML out. Styles in `css/` |
| `js/ui.js` | Gestures, dials, formatting |
| `js/app.js` | Ties it together: updates, commands, settings |

What it expects from Home Assistant:

- **Lights:** any `light` entity. Tap to switch, drag sideways to dim, press and hold to choose warmth or colour. Names such as "Kitchen" or "Sovrum 2" place a light in its room; Settings can move it. Hue rooms and other light groups are what the designs show; the triangle by a floor's name lists the single lights in them. A light in no group is shown among the groups. Hue zones are hidden at first, and so are groups whose lamps are all in smaller groups. Groups may hold other groups.
- **Heating:** `climate` or `water_heater` entities. One dial moves all thermostats in a house by the same amount.
- **Heat pump without a thermostat:** a `number` or `input_number` that can go below zero and has no degree unit is treated as a curve offset. The dial then moves it up to 5 steps either way from normal heat, which is 0 unless `normal:` says otherwise. All other numbers are treated as target temperatures. Numbers are never guessed; choose them in Settings or `config:`.
- **Eco mode:** a `switch` or `input_boolean` for the main house.
- **Music:** one `media_player`: cover, song, band, play, skip and volume. The record turns while it plays. Only covers that Home Assistant serves itself are shown. With stations under `radio:` there is also a tuning scale: drag it, or skip, to change station. Keep the names short. The Spotify/Radio switch changes what is playing, or only the view when it is silent. `spotify:` is a Sonos favourite or a Spotify link, since a speaker that has played radio has nothing to resume; without it the panel asks you to start Spotify from a phone.
- **Small houses:** each has its own lights, temperature, dial and heating. With only a thermometer and a heater switch, it shrinks to a temperature and one button. One with nothing working in it is left out.
- **Extra heating:** a `switch`, an `input_boolean`, a `select` such as Off/Auto/On, or a `climate` entity with a `boost` preset. If the real thing is a script or something else, wrap it in a template switch.
- **Hot tub:** a `climate` or `water_heater` for a temperature dial, a plain `switch` for on and off only, or a `select` such as Off/Pump/Heating, which gets one button per option. Turning the dial never starts the heating. In Panton, bubbles rise in the tub's block from 30°. The cost per hour assumes 3 kW; change `TUB_KW` in `js/model.js`.
- **Sauna:** a switch, thermostat or power sensor. The panel only says "Sauna is on"; it never switches it.
- **Warnings:** `binary_sensor` entities that are on when something is wrong. They take one line at the top, and nothing when all is well. For anything else, such as freezing risk, make a template binary sensor.
- **Price:** a sensor with a unit such as `SEK/kWh`. The day's curve and the cheapest hours need `raw_today` and `raw_tomorrow` attributes, as the custom Nordpool integration has. Without them the curve fills in hour by hour.

Font: Spline Sans Mono, SIL Open Font License (`fonts/OFL.txt`).
