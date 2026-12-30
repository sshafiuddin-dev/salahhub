// Place name for a GPS fix: GET /api/place?lat=..&lng=.. answers {name} such as "Edison, New Jersey", so the app can show a town
// instead of "Your location". The device talks only to this site; this function asks OpenStreetMap's Nominatim, with the position
// rounded to 2 decimals (about 1 km) and the answer kept at Cloudflare's edge for 30 days, so repeat asks never leave the edge.
// Nothing is logged or stored here. Nominatim asks for at most 1 request a second and a named User-Agent; the cache keeps us far below it.

const json = (body, status, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...extra } });
const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');
const KEEP_S = 30 * 86400;
export const NOMINATIM = 'https://nominatim.openstreetmap.org/reverse';
const USER_AGENT = 'iqama-hub (+https://iqamahub.app/)';

// Nominatim's address object -> "Town, Region" (or "Town, Country" outside places that have a region), null when it names nothing.
export function nameFrom(address) {
  if (!address || typeof address !== 'object') return null;
  const town = clean(address.city) || clean(address.town) || clean(address.village) || clean(address.hamlet) || clean(address.suburb) || clean(address.municipality) || clean(address.county);
  const area = clean(address.state) || clean(address.country);
  const name = [town, town ? area : ''].filter(Boolean).join(', ');
  return name || null;
}

import { budget, busy } from '../_lib/budget.js';

// get: fetch; cache: a Cache-like (match/put); allow: says whether a new outside lookup may start. All passed in so the self-check can run this without a network.
export async function handle(url, cache, get, allow = async () => true) {
  const q = new URL(url).searchParams;
  const lat = Number(q.get('lat')), lng = Number(q.get('lng'));
  if (!q.get('lat') || !q.get('lng') || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'lat and lng are needed' }, 400, { 'cache-control': 'no-store' });
  const la = lat.toFixed(2), lo = lng.toFixed(2);
  const key = new Request(`https://place.invalid/${la},${lo}`); // the position is the cache key, never a visitor's address
  const hit = await cache.match(key);
  if (hit) { const b = await hit.json(); return b.name ? json(b, 200, { 'cache-control': 'public, max-age=86400' }) : json({ error: 'No place name here' }, 404, { 'cache-control': 'public, max-age=3600' }); }
  if (!(await allow())) return busy(); // Nominatim asks for at most 1 request a second
  try {
    const r = await get(`${NOMINATIM}?format=jsonv2&zoom=12&addressdetails=1&accept-language=en&lat=${la}&lon=${lo}`, { headers: { 'user-agent': USER_AGENT } });
    if (!r.ok) throw new Error(`nominatim ${r.status}`);
    const name = nameFrom((await r.json()).address);
    if (!name) { await cache.put(key, new Response('{}', { headers: { 'cache-control': 'max-age=3600' } })); return json({ error: 'No place name here' }, 404, { 'cache-control': 'public, max-age=3600' }); }
    const body = { name };
    await cache.put(key, new Response(JSON.stringify(body), { headers: { 'cache-control': `max-age=${KEEP_S}` } }));
    return json(body, 200, { 'cache-control': 'public, max-age=86400' });
  } catch (e) {
    console.error('place: lookup failed:', e); // the detail goes to the Worker log, not to visitors
    return json({ error: 'Place names are not available right now.' }, 502, { 'cache-control': 'no-store' });
  }
}

export const onRequestGet = ({ request }) => handle(request.url, caches.default, fetch, budget(caches.default, 'place', 1));
