// Place search via OpenStreetMap's Nominatim. Their usage policy allows at most
// one request per second, so we only search when the user presses Enter.
export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export async function geocode(query: string): Promise<Place | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const json = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  if (!json.length) return null;
  return { name: json[0].display_name.split(',')[0], lat: Number(json[0].lat), lon: Number(json[0].lon) };
}
