Third-party code, bundled with esbuild (minified, licence headers kept):

- `astronomy.js`: [Astronomy Engine](https://github.com/cosinekitty/astronomy) 2.1.19, ESM build. MIT.
- `geomag.js`: [geomagnetism](https://github.com/naturalatlas/geomagnetism) 0.2.0 with the WMM2025
  coefficients only, wrapped as `declination(lat, lon, date)`. Apache-2.0 (`LICENSE-geomagnetism`).
  The World Magnetic Model itself is public domain (NOAA/BGS).
