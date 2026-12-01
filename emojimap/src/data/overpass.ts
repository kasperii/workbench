// Landmarks from the Overpass API (live OpenStreetMap), cached in localStorage per bbox.
// Only features with a wikidata tag are fetched, which keeps the list to notable places.

export interface RawLandmark {
  lat: number;
  lon: number;
  tags: Record<string, string>;
  /** bounding box area in km² (0 for nodes) */
  areaKm2: number;
}

// Public Overpass servers; the main one is often busy (502/504), so fall back to a mirror.
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

function query(b: string): string {
  const sel = [
    `nwr["amenity"~"^(place_of_worship|townhall|theatre|university|hospital)$"]["wikidata"](${b});`,
    `nwr["historic"~"^(castle|monument|memorial|church|ship)$"]["wikidata"](${b});`,
    `nwr["building"~"^(palace|cathedral|church|government)$"]["wikidata"](${b});`,
    `nwr["tourism"~"^(museum|zoo|theme_park)$"]["wikidata"](${b});`,
    `nwr["man_made"="tower"]["wikidata"](${b});`,
    `nwr["leisure"="stadium"]["wikidata"](${b});`,
    `nwr["railway"="station"]["station"!="subway"]["wikidata"](${b});`,
    `nwr["aeroway"="aerodrome"]["wikidata"](${b});`,
    `nwr["office"="government"]["wikidata"](${b});`,
    `node["natural"~"^(volcano|peak)$"]["wikidata"]["ele"](${b});`,
  ];
  return `[out:json][timeout:25];(${sel.join('')});out tags bb;`;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  lat?: number;
  lon?: number;
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  tags?: Record<string, string>;
}

export async function fetchLandmarks(south: number, west: number, north: number, east: number): Promise<RawLandmark[]> {
  const b = [south, west, north, east].map((x) => x.toFixed(3)).join(',');
  const key = `emojimap:landmarks:v2:${b}`;
  const cached = localStorage.getItem(key);
  if (cached) return JSON.parse(cached);

  let json: { elements: OverpassElement[] } | null = null;
  let lastErr = '';
  for (const url of [...ENDPOINTS, ENDPOINTS[0]]) {
    try {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query(b) }) });
      if (res.ok) { json = await res.json(); break; }
      lastErr = `Overpass ${res.status}`;
    } catch (e) {
      lastErr = (e as Error).message;
    }
  }
  if (!json) throw new Error(lastErr);
  const out: RawLandmark[] = [];
  for (const e of json.elements) {
    if (!e.tags?.name) continue;
    if (e.type === 'node' && e.lat !== undefined && e.lon !== undefined) {
      out.push({ lat: e.lat, lon: e.lon, tags: e.tags, areaKm2: 0 });
    } else if (e.bounds) {
      const { minlat, minlon, maxlat, maxlon } = e.bounds;
      const h = (maxlat - minlat) * 111.32;
      const w = (maxlon - minlon) * 111.32 * Math.cos((((minlat + maxlat) / 2) * Math.PI) / 180);
      out.push({ lat: (minlat + maxlat) / 2, lon: (minlon + maxlon) / 2, tags: e.tags, areaKm2: w * h });
    }
  }
  try {
    localStorage.setItem(key, JSON.stringify(out));
  } catch {
    /* storage full: skip caching */
  }
  return out;
}
