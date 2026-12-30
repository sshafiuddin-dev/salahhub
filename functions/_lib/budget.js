// A soft cap on how many outside lookups one Cloudflare location starts each second. It counts requests, not senders,
// so nothing about a visitor is kept. Each location has its own count and the count is not atomic, so a burst can slip
// a few extra through and several locations add up: it slows a flood, it does not stop one.
export function budget(cache, name, perSecond, now = Date.now) {
  return async () => {
    const key = new Request(`https://budget.invalid/${name}/${Math.floor(now() / 1000)}`);
    const hit = await cache.match(key), n = hit ? Number(await hit.text()) || 0 : 0;
    if (n >= perSecond) return false;
    await cache.put(key, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=5' } }));
    return true;
  };
}
export const busy = () => new Response(JSON.stringify({ error: 'Too many lookups just now. Please try again in a moment.' }), { status: 429, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '1' } });
