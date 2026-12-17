// Live iqama times: GET /api/iqama reads iscj.org (?masjid=<id> reads another listed masjid's site), keeps the answer 5 minutes at Cloudflare's edge and a last good copy for a day,
// so a slow or blocked iscj.org never leaves the app empty. ?fresh=1 (the Sync now button) skips the 5 minutes, at most once a minute.
import { read, newYorkDay, SOURCE } from '../_lib/parse.js';
import { MASJID_SOURCES, readMasjid } from '../_lib/masjids.js';

const FRESH_MS = 5 * 60e3, MIN_GAP_MS = 60e3, KEEP_S = 86400;
const json = (body, status, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...extra } });

// cache: a Cache-like (match/put); get: fetch. Both are passed in so the self-check can run this without a network.
export async function handle(url, cache, get, now = Date.now()) {
  const id = new URL(url).searchParams.get('masjid');
  if (id !== null && !Object.hasOwn(MASJID_SOURCES, id)) return json({ error: 'Unknown masjid.' }, 404);
  const name = id ? MASJID_SOURCES[id].name : 'ISCJ', source = id ? MASJID_SOURCES[id].url : SOURCE;
  const key = new Request(new URL(id ? `/api/iqama?masjid=${id}` : '/api/iqama', url));
  const hit = await cache.match(key);
  const saved = hit ? await hit.json() : null;
  const age = saved ? now - saved.fetched : Infinity;
  const wantFresh = new URL(url).searchParams.has('fresh');
  // a copy from before midnight in New York holds yesterday's schedule, so it is never served as current
  if (saved && saved.day === newYorkDay(now) && (wantFresh ? age < MIN_GAP_MS : age < FRESH_MS)) return json(saved, 200, { 'cache-control': 'public, max-age=60' });
  try {
    const fresh = { source, fetched: now, day: newYorkDay(now), ...await (id ? readMasjid(id, get, now) : read(get, now)) };
    await cache.put(key, new Response(JSON.stringify(fresh), { headers: { 'cache-control': `max-age=${KEEP_S}` } }));
    return json(fresh, 200, { 'cache-control': 'public, max-age=60' });
  } catch (e) {
    if (saved) return json({ ...saved, stale: true }, 200, { 'cache-control': 'no-store' });
    console.error(`iqama: no copy and ${name} failed:`, e); // the detail goes to the Worker log, not to visitors
    return json({ error: `${name} iqama times are not available right now.` }, 502, { 'cache-control': 'no-store' });
  }
}

export const onRequestGet = ({ request }) => handle(request.url, caches.default, fetch);
