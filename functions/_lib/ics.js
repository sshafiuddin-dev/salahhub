// The prayer-times calendar feed (GET /api/calendar): a month of each prayer from its adhan to its iqama, with an alert at
// the adhan, Jumu'ah on Fridays and Suhoor in Ramadan. Pure, so the self-check runs it without a network.
import { NAMES, fmt, parseHM, fridayRows, ramadan, wallMs, clock, cleanTune, cleanExtra, extraTimes, extraAlertRows, reminderRows, EXTRA_ALERTS } from '../../logic.js';
import { dayRows } from '../../daytimes.js';
import { CalculationMethods } from '../../lib/CalculationMethods.js';

export const DAYS = 30;
const AR = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء', jumuah: 'الجمعة', suhoor: 'السحور' };
const RULE = /^(\+\d{1,3}|\d{1,2}:\d{2})$/;

/** The link's settings, checked field by field (it comes from anyone); null if it can't be used. */
export function readConfig(raw) {
  let c;
  try { c = JSON.parse(atob(String(raw).replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return null; }
  if (!c || typeof c !== 'object') return null;
  const num = (v, lo, hi) => (typeof v === 'number' && v >= lo && v <= hi ? v : null);
  const lat = num(c.lat, -90, 90), lng = num(c.lng, -180, 180);
  if (lat == null || lng == null || typeof c.zone !== 'string' || c.zone.length > 64) return null;
  try { new Intl.DateTimeFormat('en-US', { timeZone: c.zone }); } catch (e) { return null; }
  const iqama = {};
  for (const [k, v] of Object.entries(c.iq || {})) if (k in AR && typeof v === 'string' && RULE.test(v)) iqama[k] = v;
  return {
    lat, lng, zone: c.zone, iqama,
    method: CalculationMethods[c.method] ? c.method : 'ISNA',
    asr: c.asr === 'Hanafi' ? 'Hanafi' : 'Standard',
    tune: cleanTune(c.tune),
    defIqama: Number.isInteger(c.def) && c.def >= 0 && c.def <= 120 ? c.def : null,
    useMasjid: c.mq === true,
    khutbahs: (Array.isArray(c.jm) ? c.jm : []).slice(0, 6).map(parseHM).filter(v => v != null),
    ramadan: c.rm === true,
    hijriShift: Number.isInteger(c.hs) && Math.abs(c.hs) <= 3 ? c.hs : 0,
    imsak: Number.isInteger(c.sk) && c.sk >= 0 && c.sk <= 60 ? c.sk : 10,
    extra: cleanExtra(c.x),
    on: EXTRA_ALERTS.filter(k => Array.isArray(c.on) && c.on.includes(k)),
  };
}

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
// lines longer than 75 bytes continue on the next line after a space (RFC 5545), never splitting a character
function fold(line) {
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  return [...out, cur].join('\r\n ');
}

/** The calendar text for c from the day of `now` in c.zone; masjid: { iqama, sunday, jumuah } when c.useMasjid. */
export function calendar(c, masjid, now = Date.now()) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IqamaHub//Prayer times//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:IqamaHub prayer times', `X-WR-TIMEZONE:${c.zone}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H'];
  const khutbahs = c.khutbahs.length ? c.khutbahs : c.useMasjid ? (masjid?.jumuah || []).map(parseHM).filter(v => v != null) : [];
  const t0 = clock(new Date(now), c.zone), dtstamp = stamp(now);
  const event = (uid, title, from, to, notes, alarm = true) => L.push('BEGIN:VEVENT', `UID:${uid}@iqamahub.app`, `DTSTAMP:${dtstamp}`,
    `DTSTART:${stamp(from)}`, `DTEND:${stamp(to)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(notes)}`, 'TRANSP:TRANSPARENT',
    ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:PT0S', 'END:VALARM'] : []), 'END:VEVENT');
  const rang = (k) => c.on.includes(k);
  for (let i = 0; i < DAYS; i++) {
    const t = new Date(Date.UTC(t0.y, t0.m - 1, t0.d + i)), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    const day = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
    const ms = (min) => wallMs(y, m, d, min, c.zone);
    const v = dayRows(c, y, m, d, masjid), before = dayRows(c, y, m, d - 1, masjid);
    // Settings › More times, the items turned on. A minute below 0 is the evening before; wallMs takes it as such
    const add = (id, title, from, to, notes, alarm) => { if (Number.isFinite(from) && Number.isFinite(to)) event(`${day}-x-${id}`, title, ms(from), ms(to), notes, alarm); };
    const fajr = v.rows[0].adhan, sunset = v.rows[3].adhan;
    for (const x of extraTimes(c.extra, { sunrise: v.sunrise, noon: v.noon, sunset, maghrib: before.rows[3].adhan, nextFajr: fajr, nightShift: -1440, now: 0 })) {
      if (x.note) x.note.split(' · ').forEach((w, j) => add(`nop-${w.toLowerCase()}`, `No prayer · ${w}`, ...x.times[j], 'No voluntary prayer in this window', false));
      else if (x.label.startsWith('Tahajjud')) add('tahajjud', 'Tahajjud', x.times[0][0], fajr, 'The last third of the night, until Fajr', rang('tahajjud'));
      else { const [at] = x.times[0], id = x.label.startsWith('Ishraq') ? 'ishraq' : 'midnight'; add(id, x.label.replace(/ from$/, ''), at, at + 10, `From ${fmt((at + 1440) % 1440)}`, false); }
    }
    if (rang('sunrise')) add('sunrise', 'Sunrise: Fajr time has ended', extraAlertRows(before.rows[3].adhan, fajr, v.sunrise)[1].adhan, v.sunrise + 10, `Sunrise ${fmt(v.sunrise)}`);
    for (const r of reminderRows(y, m, d, { fajr, isha: v.rows[4].adhan, kahfMin: c.extra.kahfMin, shift: c.hijriShift, on: rang })) {
      if (!rang(r.key)) continue;
      add(r.key, r.key === 'kahf' ? 'Surah al-Kahf' : `Fasting tomorrow: ${r.note}`, r.adhan, r.adhan + 10, r.key === 'kahf' ? 'Friday reminder' : 'The Hijri date is calculated and can differ from your local sighting');
    }
    const rows = fridayRows(v.rows, t.getUTCDay() === 5 ? 'Fri' : '', khutbahs);
    const fast = c.ramadan && !!ramadan(y, m, d, c.hijriShift)?.day;
    if (fast && Number.isFinite(rows[0].adhan)) { const end = rows[0].adhan - c.imsak; event(`${day}-suhoor`, `Suhoor ends · ${AR.suhoor}`, ms(end - 30), ms(end), `Suhoor ends at ${fmt(end)}`); }
    for (const r of rows) {
      if (!Number.isFinite(r.adhan)) continue; // far north: no such time that day, so no event
      const key = r.jumuah ? 'jumuah' : r.key;
      const name = r.jumuah ? 'Jumu’ah' : r.key === 'maghrib' && fast ? 'Maghrib and Iftar' : NAMES[r.key];
      const end = r.iqama != null && r.iqama > r.adhan ? r.iqama : r.adhan + 10;
      const notes = `Adhan ${fmt(r.adhan)}` + (r.jumuah ? ` · Khutbah ${r.jumuah.map(fmt).join(', ')}` : r.iqama != null ? ` · Iqama ${fmt(r.iqama)}${r.def ? ' (default)' : ''}` : '');
      event(`${day}-${r.key}`, `${name} · ${AR[key]}`, ms(r.adhan), ms(end), notes);
    }
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
