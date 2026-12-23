// Live iqama times: GET /api/iqama reads iscj.org only when someone asks, keeps the answer 5 hours at Cloudflare's edge (so at most 5 reads a day at each
// location) and a last good copy for a day,
// so a slow or blocked iscj.org never leaves the app empty. ?fresh=1 (the Sync now button) skips the 5 hours, at most once a minute.
import { read, newYorkDay, SOURCE } from '../_lib/parse.js';

const FRESH_MS = 5 * 3600e3, RETRY_MS = 3600e3, MIN_GAP_MS = 60e3, KEEP_S = 86400;
const DOWN = { error: 'ISCJ iqama times are not available right now.' };
const json = (body, status, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...extra } });

// cache: a Cache-like (match/put); get: fetch. Both are passed in so the self-check can run this without a network.
export async function handle(url, cache, get, now = Date.now()) {
  const key = new Request(new URL('/api/iqama', url));
  const hit = await cache.match(key);
  const saved = hit ? await hit.json() : null;
  const age = saved ? now - saved.fetched : Infinity;
  const wantFresh = new URL(url).searchParams.has('fresh');
  // a copy from before midnight in New York holds yesterday's schedule, so it is never served as current
  if (saved && saved.day === newYorkDay(now) && (wantFresh ? age < MIN_GAP_MS : age < FRESH_MS)) return json(saved, 200, { 'cache-control': 'public, max-age=60' });
  // after a failed read, leave iscj.org alone for an hour instead of retrying on every request
  // a failure with no copy is remembered too (just { failed }), so a down iscj.org is not asked 9 times by every request
  if (saved && now - saved.failed < (wantFresh ? MIN_GAP_MS : RETRY_MS)) return saved.iqama ? json({ ...saved, stale: true }, 200, { 'cache-control': 'no-store' }) : json(DOWN, 502, { 'cache-control': 'no-store' });
  const keep = (copy) => cache.put(key, new Response(JSON.stringify(copy), { headers: { 'cache-control': `max-age=${KEEP_S}` } }));
  try {
    const fresh = { source: SOURCE, fetched: now, day: newYorkDay(now), ...await read(get, now) };
    await keep(fresh);
    return json(fresh, 200, { 'cache-control': 'public, max-age=60' });
  } catch (e) {
    await keep({ ...saved, failed: now });
    if (saved?.iqama) return json({ ...saved, stale: true }, 200, { 'cache-control': 'no-store' });
    console.error('iqama: no copy and iscj.org failed:', e); // the detail goes to the Worker log, not to visitors
    return json(DOWN, 502, { 'cache-control': 'no-store' });
  }
}

// Switched off until ISCJ gives written permission: nothing is read from iscj.org. To turn it on again:
// export const onRequestGet = ({ request }) => handle(request.url, caches.default, fetch);
export const onRequestGet = () => json(DOWN, 410, { 'cache-control': 'no-store' });
