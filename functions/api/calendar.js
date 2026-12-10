// GET /api/calendar?c=<settings>: the prayer times as a calendar to subscribe to (Settings, Adhan and alerts, iPhone calendar).
// Nothing is stored or logged: the link carries the settings, and the calendar asks again about twice a day.
import { readConfig, calendar } from '../_lib/ics.js';
import { handle as iqama } from './iqama.js';

export async function onRequestGet({ request }) {
  const c = readConfig(new URL(request.url).searchParams.get('c') || '');
  if (!c) return new Response('This calendar link is not valid. Add it again from IqamaHub, Settings, Adhan and alerts.', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  let masjid = null;
  if (c.useMasjid) {
    try { const j = await (await iqama(request.url, caches.default, fetch)).json(); if (!j.error) masjid = { iqama: j.iqama || {}, sunday: j.sunday || {}, jumuah: j.jumuah || [] }; } catch (e) {}
  }
  return new Response(calendar(c, masjid), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'public, max-age=3600', 'content-disposition': 'inline; filename="iqamahub.ics"' } });
}
