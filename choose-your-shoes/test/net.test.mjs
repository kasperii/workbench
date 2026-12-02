import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToText, safeHttpsUrl, HOSTS, isPhotoDataUrl } from '../js/safe.js';
import { weatherUrl, parseWeather, commonsSearchUrl, parseCommons, roundCoord, cleanSearchTerm } from '../js/net.js';

test('coordinates are rounded to 2 decimals in the request', () => {
  assert.equal(roundCoord(59.334591), 59.33);
  const u = new URL(weatherUrl(59.334591, 18.063240));
  assert.equal(u.origin, 'https://api.open-meteo.com');
  assert.equal(u.searchParams.get('latitude'), '59.33');
  assert.equal(u.searchParams.get('longitude'), '18.06');
});

test('weather parsing: mapping, honesty about unknowns, validation', () => {
  const mk = (c, extra = {}) => ({ timezone_abbreviation: 'CET', current: { time: '2026-12-02T14:00', temperature_2m: 3.44, weather_code: 0, rain: 0, showers: 0, snowfall: 0, precipitation: 0, ...c }, ...extra });
  assert.equal(parseWeather(mk({})).condition, 'dry');
  assert.equal(parseWeather(mk({ weather_code: 63, rain: 1.2 })).condition, 'rain');
  assert.equal(parseWeather(mk({ weather_code: 73, snowfall: 0.4 })).condition, 'snow');
  assert.equal(parseWeather(mk({ weather_code: 3, rain: 0.2 })).condition, 'rain');
  const mixed = parseWeather(mk({ weather_code: 73, snowfall: 0.4, rain: 0.3 }));
  assert.equal(mixed.condition, 'snow'); assert.match(mixed.note, /both/);
  assert.equal(parseWeather(mk({ weather_code: null, precipitation: null, rain: null, showers: null, snowfall: null })).condition, 'unknown');
  assert.equal(parseWeather(mk({})).tempC, 3.4);
  assert.equal(parseWeather(mk({})).time, '2026-12-02 14:00');
  for (const bad of [null, {}, { current: null }, mk({ temperature_2m: 'hot' }), mk({ temperature_2m: 999 })]) assert.equal(parseWeather(bad).ok, false);
});

test('htmlToText neutralises markup, entities and control characters', () => {
  assert.equal(htmlToText('<a href="javascript:alert(1)">Jane &amp; Co</a>'), 'Jane & Co');
  assert.equal(htmlToText('x<script>alert(1)</script>y'), 'x y');
  assert.equal(htmlToText('&lt;img src=x onerror=alert(1)&gt;'), '<img src=x onerror=alert(1)>'); // inert text for textContent
  assert.equal(htmlToText('a‮b\u0000c'), 'a b c');
  assert.equal(htmlToText('&#0;&#x202E;ok'), 'ok');
  assert.equal(htmlToText({}), '');
  assert.ok(htmlToText('z'.repeat(1000), 50).length <= 50);
});

test('URLs must be https and on an allowed host exactly', () => {
  const f = (u) => safeHttpsUrl(u, HOSTS.file);
  assert.equal(f('https://commons.wikimedia.org/wiki/File:A.jpg'), 'https://commons.wikimedia.org/wiki/File:A.jpg');
  assert.equal(f('//commons.wikimedia.org/wiki/File:A.jpg'), 'https://commons.wikimedia.org/wiki/File:A.jpg');
  for (const bad of ['http://commons.wikimedia.org/x', 'javascript:alert(1)', 'https://commons.wikimedia.org.evil.com/x', 'https://evil.com/?commons.wikimedia.org', 'https://user:p@commons.wikimedia.org/x', 'https://commons.wikimedia.org:8443/x', 'data:text/html,x', '', null, 5]) assert.equal(f(bad), null, String(bad));
  assert.equal(isPhotoDataUrl('data:image/svg+xml;base64,AAAA'), false);
  assert.equal(isPhotoDataUrl('data:image/jpeg;base64,AAAA'), true);
});

test('commons request carries only the search words and fixed parameters', () => {
  const u = new URL(commonsSearchUrl('  brown‮ brogue shoe '));
  assert.equal(u.origin, 'https://commons.wikimedia.org');
  assert.equal(u.searchParams.get('gsrsearch'), 'brown brogue shoe filetype:bitmap');
  assert.equal(u.searchParams.get('origin'), '*');
  assert.equal(cleanSearchTerm('x'.repeat(500)).length, 100);
});

test('commons results: bitmaps only, hosts checked, metadata sanitised, ordered', () => {
  const page = (o) => ({ title: 'File:Brown_shoe.jpg', index: 2, imageinfo: [{ mime: 'image/jpeg', thumburl: 'https://upload.wikimedia.org/x/360px-a.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Brown_shoe.jpg',
    extmetadata: { Artist: { value: '<a href="https://evil">Jo <b>Bloggs</b></a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, ImageDescription: { value: '<script>x()</script>A shoe' } }, ...o }] });
  const json = { query: { pages: [
    page({}),
    { ...page({}), title: 'File:Better.png', index: 1 },
    page({ mime: 'image/svg+xml' }),
    page({ thumburl: 'https://evil.example/a.jpg' }),
    page({ descriptionurl: 'javascript:alert(1)' }),
    { title: 'File:NoInfo.jpg' }, null,
  ] } };
  const REAL = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Chelsea_boot%2C_black.jpg/500px-Chelsea_boot%2C_black.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail';
  assert.equal(safeHttpsUrl(REAL, HOSTS.image), REAL);
  assert.equal(parseCommons({ query: { pages: [page({ thumburl: REAL })] } })[0].thumbUrl, REAL);
  for (const bad of ['https://thumb.wikimedia.org.evil.com/a.jpg', 'https://evil.com/thumb.wikimedia.org/a.jpg', 'http://thumb.wikimedia.org/a.jpg', 'https://x.thumb.wikimedia.org/a.jpg', 'https://thumb.wikimedia.org:444/a.jpg', 'https://commons.wikimedia.org/a.jpg', 'https://evil.example/a.jpg']) assert.equal(safeHttpsUrl(bad, HOSTS.image), null, bad);
  const out = parseCommons(json);
  assert.equal(out.length, 2);
  assert.equal(out[0].title, 'Better');
  assert.equal(out[1].author, 'Jo Bloggs');
  assert.equal(out[1].description, 'A shoe');
  assert.equal(out[1].licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0');
  assert.deepEqual(parseCommons({}), []);
  assert.deepEqual(parseCommons(null), []);
});
