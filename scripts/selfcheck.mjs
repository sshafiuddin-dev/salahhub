// Run with: node scripts/selfcheck.mjs
import assert from 'node:assert/strict';
import { parse, fromSchedule, read } from '../functions/_lib/parse.js';
import { handle, onRequestGet as iqamaRoute } from '../functions/api/iqama.js';
import { handle as alertsHandle, pick as pickAlerts } from '../functions/api/alerts.js';
import { handle as feedbackHandle, sender } from '../functions/api/feedback.js';
import { budget } from '../functions/_lib/budget.js';
import { where as whereFrom, handle as whereHandle } from '../functions/api/where.js';
import { nameFrom, handle as placeHandle, NOMINATIM } from '../functions/api/place.js';
import { HISN, HISN_CATS } from '../hisn.js';
import { normalizeItem, normalizeChapter, check, keepSkipped, parseLoose, repairJson, parseChapterJson } from './fetch-hisn.mjs';
import { fetchWeather, weatherHtml } from '../weather.js';
import { cleanSilence, silenceWindows, parseAddress, addressOf, MASJIDS, NEAR_MILES, NEAR_KM, nearestMasjid, wallMs, safeToReload, PRAYERS, cardWindow, fridayRows, outlook, dayName, parseHM, iqamaAt, fmt, fmtSpan, nextEvent, km, alertsBetween, alertMoments, cleanStep, weatherKind, dayKind, uvLevel, aqiLevel, compass, clock, burnShift, prayerWeather, shareDayText, untilText, skyParams, esc, beepWav, alertLogText, cleanKhutbahTimes, pastKeys, prevEventAt, progressOf, bellState, hasSky } from '../logic.js';
import { dayRows } from '../daytimes.js';

// Page parser, against markup shaped like iscj.org's prayer times block
const page = `<nav>Fajr Institute</nav><style>.x{}</style><div><span>Fajr</span><b>5:12 AM</b><i>Iqama</i> 5:45</div>
  <div>Sunrise 6:41 AM</div><div>Dhuhr 1:10 PM <i>Iqama</i>&nbsp;12:30</div><div>Asr 4:50 PM Iqama 2:45</div>
  <div>Maghrib 7:58 PM Iqama <em>On Time</em></div><div>Isha 9:24 PM Iqama 8:00</div>
  <h3>Jumu'ah Khutbahs</h3><p>12:00 PM</p><p>1:10 PM</p>`;
assert.deepEqual(parse(page), { iqama: { fajr: '05:45', dhuhr: '12:30', asr: '14:45', maghrib: '+0', isha: '20:00' }, jumuah: ['12:00', '13:10'] });
// iscj.org's own dated schedule (copied from its page script): the HTML shows the old one until ISCJ rebuilds, the script switches by date
const script = 'let n={periods:[{from:"2026-11-01",iqamah:{Fajr:"5:45 AM",Dhuhr:"12:30 PM",Asr:"2:45 PM",Maghrib:"On Time",Isha:"8:00 PM"},sunday:{Dhuhr:"1:10 PM"}},{from:"2026-11-16",iqamah:{Fajr:"6:00 AM",Dhuhr:"12:30 PM",Asr:"2:45 PM",Maghrib:"On Time",Isha:"8:00 PM"},sunday:{Dhuhr:"1:10 PM"}}],jumuah:["12:00 PM","1:10 PM"]},s="x"';
assert.equal(fromSchedule(script, '2026-11-15').iqama.fajr, '05:45', 'the day before the change');
assert.deepEqual(fromSchedule(script, '2026-11-16'), { iqama: { fajr: '06:00', dhuhr: '12:30', asr: '14:45', maghrib: '+0', isha: '20:00' }, jumuah: ['12:00', '13:10'], sunday: { dhuhr: '13:10' } }, 'the day of the change, with its Sunday Dhuhr');
assert.deepEqual(fromSchedule(script.replaceAll('sunday:{Dhuhr:"1:10 PM"}', 'x:1'), '2026-11-16').sunday, undefined, 'no Sunday times: none returned');
assert.throws(() => fromSchedule(script.replaceAll('sunday:{Dhuhr:"1:10 PM"}', 'sunday:{Dhuhr:"3:10 AM"}'), '2026-11-16'), /Implausible dhuhr/);
assert.equal(fromSchedule('no schedule here', '2026-11-16'), null);
assert.throws(() => fromSchedule(script, '2026-10-01'), /No ISCJ schedule/);
assert.throws(() => fromSchedule(script.replace('"6:00 AM"', '"9:00 AM"'), '2026-11-16'), /Implausible fajr/);
{ // the page's HTML still says 5:45, its script says 6:00: the script wins
  const html = page + '<script src="/_next/static/chunks/app/page-abc.js"></script><script src="/_next/static/chunks/other.js"></script>';
  const get = async (u) => new Response(u.endsWith('page-abc.js') ? script : u.endsWith('other.js') ? 'nothing' : html);
  assert.equal((await read(get, Date.parse('2026-11-16T15:00:00Z'))).iqama.fajr, '06:00');
  assert.equal((await read(get, Date.parse('2026-11-16T03:00:00Z'))).iqama.fajr, '05:45', 'still the 15th in New York');
  await assert.rejects(read(async (u) => (u.endsWith('.js') ? new Response('', { status: 404 }) : new Response(html)), 1e12), /did not load/, 'script unreachable: no guess from the HTML');
  assert.equal((await read(async (u) => new Response(u.endsWith('.js') ? 'nothing' : html), 1e12)).iqama.fajr, '05:45', 'scripts load but hold no schedule: the HTML');
}
// Self-update only at a quiet moment
assert.equal(safeToReload({ audio: false, alert: false, idleMs: 90e3, minToEvent: 40 }), true);
assert.equal(safeToReload({ audio: true, alert: false, idleMs: 90e3, minToEvent: 40 }), false, 'sound playing');
assert.equal(safeToReload({ audio: false, alert: true, idleMs: 90e3, minToEvent: 40 }), false, 'alert showing');
assert.equal(safeToReload({ audio: false, alert: false, idleMs: 20e3, minToEvent: 40 }), false, 'someone just touched it');
assert.equal(safeToReload({ audio: false, alert: false, idleMs: 90e3, minToEvent: 1.5 }), false, 'adhan or iqama about to start');
assert.equal(safeToReload({ audio: false, alert: false, idleMs: 90e3, minToEvent: null }), true, 'no event ahead');
// Live function: 5 minute cache, Sync now at most once a minute, last good copy when iscj.org fails
{
  const store = new Map(), cache = { match: async (r) => (store.has(r.url) ? new Response(store.get(r.url)) : undefined), put: async (r, res) => { store.set(r.url, await res.text()); } };
  let calls = 0, ok = true;
  const get = async () => { calls++; return ok ? new Response(page) : new Response('no', { status: 503 }); };
  const at = (q, t) => handle('https://x.test/api/iqama' + q, cache, get, t).then(async r => [r.status, await r.json()]);
  const T0 = Date.parse('2026-12-17T06:00:00-05:00'); // early in a New York day, so the 5 hours do not cross midnight
  const [s1, b1] = await at('', T0);
  assert.deepEqual([s1, calls, b1.iqama.fajr, b1.fetched], [200, 1, '05:45', T0]);
  const H = 3600e3;
  await at('', T0 + 5 * H - 1e3); assert.equal(calls, 1, 'cached for 5 hours');
  await at('?fresh=1', T0 + 30e3); assert.equal(calls, 1, 'Sync now is held to once a minute');
  await at('?fresh=1', T0 + 90e3); assert.equal(calls, 2, 'Sync now reads iscj.org again');
  await at('', T0 + 90e3 + 5 * H + 1e3); assert.equal(calls, 3, 'refetched after 5 hours');
  ok = false;
  const t = T0 + 90e3 + 11 * H;
  const [s2, b2] = await at('', t);
  assert.deepEqual([s2, b2.stale, b2.iqama.fajr], [200, true, '05:45'], 'last good copy when iscj.org fails');
  const tried = calls;
  assert.equal((await at('', t + H - 1e3))[1].stale, true); assert.equal(calls, tried, 'no retry within an hour of a failure');
  await at('?fresh=1', t + 5e3); assert.equal(calls, tried, 'Sync now does not hammer iscj.org during a failure');
  await at('?fresh=1', t + 70e3); assert.ok(calls > tried, 'Sync now tries again after a minute');
  const tried2 = calls;
  await at('', t + H + 71e3); assert.ok(calls > tried2, 'tries again after an hour');
  ok = true;
  await at('?fresh=1', T0 + 17 * 3600e3); // 11 PM
  const before = calls;
  await at('', T0 + 18 * 3600e3 + 60e3); assert.equal(calls, before + 1, 'an hour later it is a new day, so it reads again');
  ok = false;
  const [s3] = await handle('https://x.test/api/iqama', { match: async () => undefined, put: async () => {} }, get, 1e6).then(async r => [r.status]);
  assert.equal(s3, 502, 'no copy and no iscj.org is an error');
  store.clear(); // an edge location that has never held a copy
  const none = (q, t) => handle('https://x.test/api/iqama' + q, cache, get, t).then(r => r.status);
  assert.equal(await none('', T0), 502); const asked = calls;
  assert.equal(await none('', T0 + 5 * 60e3), 502); assert.equal(calls, asked, 'with no copy, a failure is not retried on every request');
  assert.equal(await none('?fresh=1', T0 + 70e3), 502); assert.ok(calls > asked, 'Sync now tries again after a minute');
  ok = true; assert.equal(await none('', T0 + H + 71e3), 200, 'it recovers once iscj.org answers');
}
for (const q of ['&#8217;', '&rsquo;', '&#039;']) assert.deepEqual(parse(page.replace("Jumu'ah", `Jumu${q}ah`)).jumuah, ['12:00', '13:10'], `apostrophe written as ${q}`);
assert.deepEqual(parse(`<a>Jumu'ah</a><p>Friday Jumu&rsquo;ah prayer with a weekly khutbah</p>` + page).jumuah, ['12:00', '13:10'], 'menu mentions of Jumuah come first');
assert.equal(parse(page.replace('Iqama</i>&nbsp;12:30', 'Iqama</i> 11:45')).iqama.dhuhr, '11:45');
assert.throws(() => parse(page.replace('Iqama 8:00', '')), /isha/);
assert.throws(() => parse(page.replace('Iqama</i> 5:45', 'Iqama</i> 9:45')), /Implausible fajr/);

// Time logic
// UTC offset feeds every prayer time: New York is -5 in winter and -4 in summer, India keeps its half hour
assert.equal(clock(new Date(Date.UTC(2026, 0, 15, 17)), 'America/New_York').offset, -5);
assert.equal(clock(new Date(Date.UTC(2026, 6, 15, 17)), 'America/New_York').offset, -4);
assert.equal(clock(new Date(Date.UTC(2026, 0, 15, 17)), 'Asia/Kolkata').offset, 5.5);
assert.deepEqual((({ y, m, d, weekday, sec }) => ({ y, m, d, weekday, sec }))(clock(new Date(Date.UTC(2026, 0, 15, 4, 30, 5)), 'America/New_York')),
  { y: 2026, m: 1, d: 14, weekday: 'Wed', sec: 23 * 3600 + 30 * 60 + 5 }, 'a time just before midnight UTC-5 is still the day before');
{
  // the generated beep is a valid WAV: right header and length, never clips, fades to silence
  const w = beepWav(), v = new DataView(w.buffer), tag = (at) => String.fromCharCode(...w.slice(at, at + 4));
  assert.deepEqual([tag(0), tag(8), tag(36), v.getUint32(24, true), v.getUint32(40, true)], ['RIFF', 'WAVE', 'data', 22050, w.length - 44]);
  const samples = Array.from({ length: (w.length - 44) / 2 }, (_, i) => v.getInt16(44 + i * 2, true));
  assert.ok(Math.max(...samples.map(Math.abs)) < 0.36 * 32767 && Math.abs(samples.at(-1)) < 0.05 * 32767, 'beep stays soft and ends quietly');
}
assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
// The log under Settings that explains a missed alert
assert.equal(alertLogText(null, ''), 'No alert has gone off on this device yet.');
assert.equal(
  alertLogText({ last: { what: 'Fajr adhan', when: 'Nov 13, 5:24 AM', result: 'message shown, sound played' }, gaps: [{ from: 'Nov 12, 11:12 PM', to: 'Nov 13, 6:40 AM' }] }, 'Nov 13, 7:05 AM'),
  'Last alert: Fajr adhan, Nov 13, 5:24 AM: message shown, sound played.\nThis page’s clock stopped, so alerts in between were skipped: Nov 12, 11:12 PM to Nov 13, 6:40 AM.\nThis page started Nov 13, 7:05 AM.');
assert.equal(alertLogText({ last: 5, gaps: 'x' }, ''), 'No alert has gone off on this device yet.', 'a damaged save is ignored');
assert.ok(alertLogText({ gaps: [{}, 1, null, { from: 'a', to: 'b' }, { from: 'c', to: 'd' }, { from: 'e', to: 'f' }, { from: 'g', to: 'h' }] }, '').includes('a to b; c to d; e to f.'), 'at most three stopped periods');
assert.equal(parseHM('05:45'), 345);
assert.equal(parseHM('25:00'), null);
assert.equal(iqamaAt('+10', 300), 310);
assert.equal(iqamaAt('14:45', 800), 885);
assert.equal(iqamaAt(undefined, 800), null);
assert.equal(iqamaAt('<b>', 800), null);
assert.deepEqual([0, 345, 720, 885, 1439].map(fmt), ['12:00 AM', '5:45 AM', '12:00 PM', '2:45 PM', '11:59 PM']);
assert.deepEqual([4805, 65].map(fmtSpan), ['1h 21m', '1m 05s']);
// Countdown rounds up, so it agrees with the adhan time shown: 9:50:30 PM to a 5:29 AM Fajr is 7h 38m 30s, shown "7h 39m"
assert.equal(fmtSpan((1440 + 329) * 60 - (21 * 3600 + 50 * 60 + 30)), '7h 39m');
assert.equal(fmtSpan(7 * 3600 + 39 * 60), '7h 39m', 'on the minute');
assert.deepEqual([3600, 3599, 59.2, 0, -5].map(fmtSpan), ['1h 00m', '59m 59s', '1m 00s', '0m 00s', '0m 00s']);
// Real time to a wall-clock time: New York, 2026
const NY = 'America/New_York';
assert.equal(wallMs(2026, 11, 17, 329, NY), Date.parse('2026-11-17T10:29:00Z'), 'standard time, UTC-5');
assert.equal(wallMs(2026, 7, 1, 329, NY), Date.parse('2026-07-01T09:29:00Z'), 'daylight time, UTC-4');
assert.equal(wallMs(2026, 11, 16, 1440 + 329, NY), Date.parse('2026-11-17T10:29:00Z'), 'tomorrow by minutes past 1440');
// The night clocks go back (1 Nov 2026, 2 AM): from 9:50 PM on 31 Oct to a 6:20 AM Fajr is 9h 30m of real time, not 8h 30m
assert.equal(fmtSpan((wallMs(2026, 10, 31, 1440 + 380, NY) - wallMs(2026, 10, 31, 21 * 60 + 50, NY)) / 1e3), '9h 30m');
// ...and the night they go forward (8 Mar 2026): 7h 30m
assert.equal(fmtSpan((wallMs(2026, 3, 7, 1440 + 380, NY) - wallMs(2026, 3, 7, 21 * 60 + 50, NY)) / 1e3), '7h 30m');
const rows = [{ key: 'fajr', adhan: 312, iqama: 345 }, { key: 'isha', adhan: 1090, iqama: null }];
assert.deepEqual(nextEvent(rows, 313, 300), { key: 'fajr', kind: 'adhan', at: 312 });
assert.deepEqual(nextEvent(rows, 313, 320), { key: 'fajr', kind: 'iqama', at: 345 });
assert.deepEqual(nextEvent(rows, 313, 400), { key: 'isha', kind: 'adhan', at: 1090 });
// Times gone by, for fading: everything before the next event; a called adhan waiting for its iqama is not past
assert.deepEqual([...pastKeys({ key: 'fajr', kind: 'iqama', at: 345 }, false)], []);
assert.deepEqual([...pastKeys({ key: 'sunrise', kind: '', at: 400 }, false)], ['fajr']);
assert.deepEqual([...pastKeys({ key: 'asr', kind: 'adhan', at: 870 }, false)], ['fajr', 'sunrise', 'dhuhr']);
assert.deepEqual([...pastKeys({ key: 'fajr', kind: 'adhan', at: 1440 + 312 }, false)].length, 6, 'after Isha, all of today');
assert.deepEqual([...pastKeys({ key: 'fajr', kind: 'adhan', at: 1440 + 312 }, true)], [], 'tomorrow sheet: nothing past');
// Where the wait began, for the progress bar
const day5 = [{ key: 'fajr', adhan: 334, iqama: 360 }, { key: 'dhuhr', adhan: 705, iqama: 750 }, { key: 'asr', adhan: 856, iqama: 885 },
  { key: 'maghrib', adhan: 996, iqama: 996 }, { key: 'isha', adhan: 1075, iqama: 1200 }];
assert.equal(prevEventAt(day5, { key: 'dhuhr', kind: 'iqama', at: 750 }, 413), 705, 'waiting for the iqama: since the adhan');
assert.equal(prevEventAt(day5, { key: 'asr', kind: 'adhan', at: 856 }, 413), 750, 'waiting for Asr: since the Dhuhr iqama');
assert.equal(prevEventAt(day5, { key: 'dhuhr', kind: 'adhan', at: 705 }, 413), 413, 'waiting for Dhuhr: since sunrise');
assert.equal(prevEventAt(day5, { key: 'sunrise', kind: '', at: 413 }, 413), 360, 'waiting for sunrise: since the Fajr iqama');
assert.equal(prevEventAt(day5, { key: 'isha', kind: 'adhan', at: 1075 }, 413), 996, 'Maghrib on time: since its adhan');
assert.equal(prevEventAt(day5, { key: 'fajr', kind: 'adhan', at: 1440 + 334 }, 413), 1200, 'after Isha: since its iqama');
assert.equal(prevEventAt(day5, { key: 'fajr', kind: 'adhan', at: 334 }, 413), 1200 - 1440, 'before Fajr: since last night');
const fri = day5.map(r => (r.key === 'dhuhr' ? { ...r, iqama: 720, jumuah: [790, 720] } : r));
assert.equal(prevEventAt(fri, { key: 'dhuhr', kind: 'iqama', at: 790, n: 2, of: 2 }, 413), 720, 'second khutbah: since the first');
assert.equal(prevEventAt(fri, { key: 'asr', kind: 'adhan', at: 856 }, 413), 790, 'Asr on a Friday: since the last khutbah');
assert.equal(progressOf(730, 705, 750).toFixed(3), '0.556');
assert.equal(progressOf(800, 705, 750), 1);
assert.equal(progressOf(600, 705, 750), 0);
// The bell beside each prayer
const st = (on, type = 'message') => ({ on, type, min: 5 });
assert.equal(bellState({ on: true, adhan: st(true), before: st(false), iqama: st(true) }, false), 'msg');
assert.equal(bellState({ on: true, adhan: st(true, 'adhan'), before: st(false), iqama: st(true) }, false), 'sound');
assert.equal(bellState({ on: true, adhan: st(false, 'adhan'), before: st(false), iqama: st(true) }, false), 'msg', 'a sound on a step that is off does not count');
assert.equal(bellState({ on: true, adhan: st(true, 'adhan'), before: st(false), iqama: st(false) }, true), 'off', 'everything muted');
assert.equal(bellState({ on: false, adhan: st(true, 'adhan'), before: st(true), iqama: st(true) }, false), 'off');
assert.equal(bellState({ on: true, adhan: st(false), before: st(false), iqama: st(false) }, false), 'off', 'no step on');
assert.equal(bellState({ on: true, before: st(true, 'beep'), times: [] }, false, true), 'sound', "Jumu'ah: the step before the khutbah");
const dy = (date, max, pop, kind = 'clear') => ({ date, max, pop, kind });
assert.equal(dayName('2026-11-12'), 'Thursday');
assert.equal(outlook([dy('2026-11-11', 55, 10), dy('2026-11-12', 48, 70, 'rain'), dy('2026-11-13', 46, 20)], 'F'), 'Next two days: turning colder, rain tomorrow.');
assert.equal(outlook([dy('2026-11-11', 55, 10), dy('2026-11-12', 56, 10), dy('2026-11-13', 58, 60, 'rain')], 'F'), 'Next two days: staying mild, rain Friday.');
assert.equal(outlook([dy('2026-11-11', 20, 0), dy('2026-11-12', 24, 0), dy('2026-11-13', 25, 0)], 'C'), 'Next two days: turning warmer, mostly dry.');
assert.equal(outlook([dy('2026-11-11', 20, 0)], 'C'), '');
const five = [312, 700, 860, 1000, 1090].map((adhan, i) => ({ key: PRAYERS[i], adhan, iqama: adhan + 20 }));
assert.deepEqual([399, 400, 699, 700, 999, 1000, 1089, 1090].map(n => cardWindow(n, five, 400)), [null, 'morning', 'morning', null, null, 'evening', 'evening', null]);
// Burn-in shift: a step every 2 minutes on a 9-point path (an 18-minute cycle), up to 4 px from centre, or 6 px on a dark screen
const path = Array.from({ length: 10 }, (_, i) => burnShift(i * 120));
assert.deepEqual(path[0], [0, 0]); assert.deepEqual(path[9], [0, 0]);
assert.deepEqual(burnShift(119), [0, 0]); assert.deepEqual(burnShift(120), [4, 0]); assert.deepEqual(burnShift(120, 6), [6, 0]);
assert.ok(path.every(([x, y]) => Math.abs(x) <= 4 && Math.abs(y) <= 4) && new Set(path.slice(0, 9).map(String)).size === 9);
assert.ok(Array.from({ length: 9 }, (_, i) => burnShift(i * 120, 6)).every(([x, y]) => Math.abs(x) <= 6 && Math.abs(y) <= 6));
// Weather at the next prayer, from hourly rows starting at the current hour
const hrs = [[true, 11, 45, 61, 80], [true, 12, 44, 3, 40], [true, 13, 46, 2, 5], [false, 5, 30, 71, 70]].map(([today, h, temp, code, pop]) => ({ today, min: h * 60, temp, code, pop }));
assert.deepEqual(prayerWeather(hrs, 703), { temp: 45, words: 'rain likely', pop: 80 });
assert.deepEqual(prayerWeather(hrs, 750), { temp: 44, words: 'chance of rain', pop: 40 });
{ // the shared message: place, masjid, a line per prayer with its forecast; no weather or masjid when there is none
  const rows = [{ name: 'Fajr', adhan: 336, iqama: 360 }, { name: 'Dhuhr', adhan: 705, iqama: null }];
  const wx = (m) => (m === 336 ? { temp: 34.4, words: 'clear', pop: null } : m === 705 ? { temp: 45, words: 'rain likely', pop: 80 } : null);
  assert.equal(shareDayText({ date: 'Wed, Nov 25', place: 'Edison, NJ', iqamaFrom: 'ISCJ', rows, khutbah: '12:00 PM, 1:10 PM', units: 'F', wx }),
    "Prayer times for Wed, Nov 25 (Edison, NJ · iqama from ISCJ)\nFajr: 5:36 AM, iqama 6:00 AM · 34°F, clear\nDhuhr: 11:45 AM · 45°F, rain likely (80%)\nJumu'ah khutbah: 12:00 PM, 1:10 PM");
  assert.equal(shareDayText({ date: 'Wed, Nov 25', place: 'Edison, NJ', rows, units: 'C' }),
    'Prayer times for Wed, Nov 25 (Edison, NJ)\nFajr: 5:36 AM, iqama 6:00 AM\nDhuhr: 11:45 AM');
}
assert.deepEqual(prayerWeather(hrs, 790), { temp: 46, words: 'partly cloudy', pop: null });
assert.deepEqual(prayerWeather(hrs, 1440 + 329), { temp: 30, words: 'snow likely', pop: 70 }, 'tomorrow Fajr uses tomorrow’s hour');
assert.equal(prayerWeather(hrs, 1200), null, 'no forecast hour, no line');

{ // the Weather tab keeps a prayer that passed just after the weather loaded: loaded 3:50 PM, Maghrib 4:00 PM, next due 25 hours on
  const time = Array.from({ length: 168 }, (_, i) => `2026-11-${25 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  const reply = { current: { time: '2026-11-25T15:50', temperature_2m: 50, weather_code: 0 }, hourly: { time, temperature_2m: time.map(() => 50) } };
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => reply });
  const html = weatherHtml(await fetchWeather(0, 0, 'F'), 'F', [{ name: 'Maghrib', min: 960, today: false }]);
  globalThis.fetch = real;
  assert.match(html, /<th scope="row">Maghrib<\/th><td>4:00 PM tomorrow/);
  assert.equal(html.match(/class="wx-h"/g).length, 24, 'the hourly strip stays at 24');
}

// Warning end times, in the place's zone (New York, UTC-5 in November)
const nov17 = new Date('2026-11-17T15:00:00Z');
assert.equal(untilText('2026-11-17T19:00:00-05:00', nov17, 'America/New_York'), 'until 7:00 PM');
assert.equal(untilText('2026-11-18T13:00:00-05:00', nov17, 'America/New_York'), 'until 1:00 PM Wed');
assert.equal(untilText(null, nov17, 'America/New_York'), 'until further notice');

// /api/alerts: picks real, current alerts, most severe first, one per event; caches; outside the US and failures give []
const nwsF = (event, severity, ends, extra = {}) => ({ properties: { status: 'Actual', messageType: 'Alert', event, severity, ends, senderName: 'NWS Mount Holly NJ', ...extra } });
const feats = [nwsF('Wind Advisory', 'Moderate', '2026-11-17T23:00:00-05:00'), nwsF('Winter Storm Warning', 'Severe', '2026-11-18T19:00:00-05:00'),
  nwsF('Wind Advisory', 'Moderate', '2026-11-17T21:00:00-05:00'), nwsF('Test Message', 'Minor', null, { status: 'Test' }),
  nwsF('Frost Advisory', 'Minor', '2026-11-17T08:00:00-05:00'), nwsF('Flood Watch', 'Severe', null, { messageType: 'Cancel' })];
assert.deepEqual(pickAlerts(feats, nov17.getTime()).map(a => a.event), ['Winter Storm Warning', 'Wind Advisory']);
assert.equal(pickAlerts(feats, nov17.getTime())[1].until, '2026-11-17T23:00:00-05:00', 'the later-ending copy of a repeated advisory');
assert.deepEqual(pickAlerts([nwsF('Wind Advisory', 'Moderate', null, { description: ' * WHAT...Gusts to 50 mph. ', instruction: undefined })], nov17.getTime()).map(a => [a.text, a.todo]), [['* WHAT...Gusts to 50 mph.', '']], 'the NWS text comes through, trimmed; a missing part is empty');
{
  const store = new Map(), cache = { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => { store.set(k.url, r); } };
  let calls = 0, asked = null;
  const nws = async (u, o) => { calls++; asked = [u, o.headers['user-agent']]; return new Response(JSON.stringify({ features: feats })); };
  const ask = (q, get = nws) => alertsHandle('https://x.test/api/alerts' + q, cache, get, nov17.getTime()).then(async r => [r.status, await r.json()]);
  assert.equal((await ask(''))[0], 400);
  const [st, body] = await ask('?lat=40.3841&lng=-74.5633');
  assert.equal(st, 200); assert.equal(body.alerts.length, 2);
  assert.equal(asked[0], 'https://api.weather.gov/alerts/active?point=40.38,-74.56'); assert.ok(asked[1].includes('salahhub'), 'NWS gets a named User-Agent');
  await ask('?lat=40.38&lng=-74.56'); assert.equal(calls, 1, 'second ask in 5 minutes comes from the cache');
  assert.deepEqual((await ask('?lat=51.5&lng=-0.12', async () => new Response('{}', { status: 400 })))[1], { alerts: [], outside: true });
  const quiet = console.error; console.error = () => {};
  assert.deepEqual((await ask('?lat=1&lng=1', async () => { throw new Error('offline'); }))[1], { alerts: [], unavailable: true });
  assert.equal((await ask('?lat=&lng='))[0], 400, 'empty lat and lng are refused');
  console.error = quiet;
}
// /api/feedback: checks the form, sends one email through Resend with the screenshot attached, limits bursts
{
  const store = new Map(), cache = { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => { store.set(k.url, r); } };
  const env = { RESEND_API_KEY: 're_test', FEEDBACK_TO: 'owner@example.com' };
  let sent = [];
  const resend = async (u, o) => { sent.push([u, o.headers.authorization, JSON.parse(o.body)]); return new Response('{"id":"1"}'); };
  const post = (fields, e = env, send = resend, ip = '1.2.3.4') => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    return feedbackHandle(new Request('https://x.test/api/feedback', { method: 'POST', body: fd, headers: { 'cf-connecting-ip': ip } }), e, cache, send).then(async r => [r.status, await r.json()]);
  };
  const png = new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], 's.png', { type: 'image/png' });
  assert.equal((await post({ kind: 'problem', message: 'x' }, {}))[0], 503, 'not set up until the key and address are added');
  assert.equal((await post({ kind: 'problem', message: '  ' }))[0], 400, 'a message is needed');
  assert.equal((await post({ kind: 'nonsense', message: 'x' }))[0], 400);
  assert.equal((await post({ kind: 'idea', message: 'x', contact: 'not an email' }))[0], 400);
  assert.equal((await post({ kind: 'idea', message: 'x', screenshot: new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }) }))[0], 400, 'only PNG, JPEG or WebP');
  assert.deepEqual(await post({ kind: 'idea', message: 'x', website: 'http://spam' }), [200, { ok: true }]); assert.equal(sent.length, 0, 'the honeypot sends nothing');
  const [st] = await post({ kind: 'problem', message: 'No sound at Asr\nOn the Fire tablet', contact: 'me@example.com', details: JSON.stringify({ version: 'iqama-v35', 'bad key!': 'x', look: 'paper', nested: { a: 1 } }), screenshot: png });
  assert.equal(st, 200); assert.equal(sent.length, 1);
  const [url, auth, mail] = sent[0];
  assert.equal(url, 'https://api.resend.com/emails'); assert.equal(auth, 'Bearer re_test');
  assert.deepEqual(mail.to, ['owner@example.com']); assert.equal(mail.reply_to, 'me@example.com');
  assert.equal(mail.subject, 'IqamaHub feedback: No sound at Asr');
  assert.equal(mail.attachments[0].filename, 'screenshot.png'); assert.equal(mail.attachments[0].content, Buffer.from([137, 80, 78, 71, 1, 2, 3]).toString('base64'));
  assert.ok(mail.text.includes('version: iqama-v35') && mail.text.includes('look: paper') && !mail.text.includes('bad key') && !mail.text.includes('nested'), 'only plain details are kept');
  assert.ok(!mail.html.includes('<script') && (await post({ kind: 'other', message: '<script>x</script>' }, env, resend, '9.9.9.9'))[0] === 200 && sent.at(-1)[2].html.includes('&lt;script&gt;'), 'the message is escaped in the email');
  for (let i = 0; i < 4; i++) await post({ kind: 'idea', message: `more ${i}` });
  assert.equal((await post({ kind: 'idea', message: 'one too many' }))[0], 429, 'at most 5 an hour from one sender');
  const quiet = console.error; console.error = () => {};
  assert.equal((await post({ kind: 'idea', message: 'x' }, env, async () => new Response('bad', { status: 422 }), '5.5.5.5'))[0], 502);
  console.error = quiet;
  // limits: a foreign website, a huge body, one IPv6 owner with many addresses, and a daily total
  const raw = (headers) => { const fd = new FormData(); fd.append('kind', 'idea'); fd.append('message', 'hi'); return feedbackHandle(new Request('https://x.test/api/feedback', { method: 'POST', body: fd, headers }), env, cache, resend).then(r => r.status); };
  assert.equal(await raw({ origin: 'https://evil.example' }), 403, 'another website cannot post the form');
  assert.equal(await raw({ origin: 'https://x.test', 'cf-connecting-ip': '7.7.7.7' }), 200, 'the site itself can');
  assert.equal(await raw({ 'content-length': String(50 * 1024 * 1024) }), 413, 'a huge body is refused before it is read');
  assert.equal(sender('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), sender('2001:DB8:1:2::9'), 'one /64 is one sender');
  assert.equal(sender('2001:db8::1'), '2001:db8:0:0'); assert.equal(sender('1.2.3.4'), '1.2.3.4');
  for (let i = 0; i < 5; i++) await raw({ 'cf-connecting-ip': `2001:db8:5:5:${i}::1` });
  assert.equal(await raw({ 'cf-connecting-ip': '2001:db8:5:5:ffff::1' }), 429, 'addresses in one IPv6 /64 share the hourly limit');
  const used = [...store.keys()].find(k => k.includes('feedback.limit/day/'));
  store.set(used, new Response('100'));
  assert.equal(await raw({ 'cf-connecting-ip': '8.8.8.8' }), 429, 'a daily cap for this location');
}
// A soft cap on outside lookups per second (place names, weather warnings)
{
  const store = new Map(), cache = { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => { store.set(k.url, r); } };
  const allow = budget(cache, 'x', 2, () => 5000);
  assert.deepEqual([await allow(), await allow(), await allow()], [true, true, false], 'two a second, then refused');
  const later = budget(cache, 'x', 2, () => 6000);
  assert.equal(await later(), true, 'the next second starts fresh');
  assert.equal((await placeHandle('https://x.test/api/place?lat=40.38&lng=-74.56', { match: async () => undefined, put: async () => {} }, async () => { throw new Error('must not be asked'); }, async () => false)).status, 429, 'place: no lookup when refused');
  assert.equal((await alertsHandle('https://x.test/api/alerts?lat=40.38&lng=-74.56', { match: async () => undefined, put: async () => {} }, async () => { throw new Error('must not be asked'); }, 0, async () => false)).status, 429, 'alerts: no lookup when refused');
}
// The moving sky: weather and time of day become the numbers the sky is drawn from
{
  const day = { now: 631, sunrise: 407, maghrib: 999 }, sky = (w, t = day, h = 7) => skyParams(w, t, h);
  const rain = (mm) => sky({ kind: 'rain', cloud: 70, sky: { rain: mm } }).rain;
  assert.deepEqual([rain(0), rain(.3), rain(1.2), rain(4), rain(12)], [.4, .3, .5, .75, 1], 'rain strength follows mm an hour (drizzle, light, moderate, heavy)');
  assert.equal(sky({ kind: 'storm', sky: { rain: .2 } }).rain, .8, 'a storm always rains hard');
  assert.equal(sky({ kind: 'rain', cloud: 30 }).cover, .85, 'rain means a mostly covered sky whatever the cloud figure says');
  assert.equal(sky({ kind: 'clear', cloud: 0 }).cover, 0);
  assert.equal(sky({ kind: 'snow', sky: { snow: 3 } }).snow, 1);
  assert.equal(sky({ kind: 'storm', sky: { hail: true } }).hail, .7, 'a thunderstorm with hail (WMO 96, 99) brings hail');
  assert.equal(sky({ kind: 'rain', sky: { hail: true } }).hail, 0, 'hail only comes with a thunderstorm');
  assert.equal(sky({ kind: 'clear', sky: { temp: 30 } }).heat, 0, 'no haze below 32 °C');
  assert.equal(sky({ kind: 'clear', sky: { temp: 38 } }).heat, 1, 'full haze at 38 °C by day');
  assert.equal(sky({ kind: 'clear', sky: { temp: 40 } }, { now: 1100, sunrise: 407, maghrib: 999 }).heat, 0, 'no haze at night');
  assert.equal(sky({ kind: 'rain', sky: { temp: 36 } }).heat, 0, 'no haze in the rain');
  assert.equal(sky({ kind: 'clear' }).heat, 0, 'no haze without a temperature');
  assert.equal(sky({ kind: 'fog' }).fog, .8); assert.equal(sky({ kind: 'clear', vis: 600 }).fog, .5);
  assert.equal(sky({ kind: 'clear', dir: 270, sky: { wind: 40 } }).wind, 1, 'a west wind (from 270°) blows the rain to the right, full lean at 40 km/h');
  assert.equal(sky({ kind: 'clear', dir: 90, sky: { wind: 20 } }).wind, -.5);
  const noon = sky({ kind: 'clear' }, { ...day, now: 703 });
  assert.ok(noon.sun[1] > .89 && noon.day === 1 && !noon.night && noon.dawn === 0, 'midday: sun high, full day');
  const night = sky({ kind: 'clear' }, { ...day, now: 1270 });
  assert.ok(night.night && night.sun === null && night.day === 0);
  assert.ok(sky({ kind: 'clear' }, { ...day, now: 1000 }).night, 'night begins at Maghrib, when the realistic sky turns the page dark');
  assert.ok(sky({ kind: 'clear' }, { ...day, now: 380 }).dawn > .5 && sky({ kind: 'clear' }, { ...day, now: 990 }).dawn > .5, 'warm light around sunrise and Maghrib');
  assert.equal(sky(null).kind, 'plain', 'no weather yet: a plain sky');
  assert.ok(Math.abs(sky({ kind: 'clear' }, day, 15).moon - .49) < .02 && sky({ kind: 'clear' }, day, 1).moon < .03, 'the moon follows the Hijri day');
}
const { renderTimes } = await import('../clocks.js');
const tm = (now, sec) => renderTimes({ sec, now, rows: five, sunrise: 400, next: nextEvent(five, 313, now, 400), tomorrowFajr: five[0], card: null });
assert.match(tm(340, 340 * 60), /sh-nm">Sunrise<[\s\S]*sh-kind">in</, 'sunrise countdown after the Fajr iqama'); // the board draws the name and "in" as separate elements
// from 15 minutes out the countdown sits on a highlighter mark; in the last 3 minutes the mark blinks (clocks.js soon())
assert.ok(tm(390, 390 * 60).includes('ck-hl') && !tm(390, 390 * 60).includes('ck-blink') && tm(398, 398 * 60).includes('ck-blink') && !tm(340, 340 * 60).includes('ck-hl'), 'the mark from 15 minutes out, blinking in the last 3');
assert.deepEqual(nextEvent(rows, 313, 350, 400), { key: 'sunrise', kind: '', at: 400 });
assert.deepEqual(nextEvent(rows, 313, 320, 400), { key: 'fajr', kind: 'iqama', at: 345 });
assert.deepEqual(nextEvent(rows, 313, 400, 400), { key: 'isha', kind: 'adhan', at: 1090 });
assert.deepEqual(nextEvent(rows, 313, 1100), { key: 'fajr', kind: 'adhan', at: 1753 });

// Distance rule for a masjid's iqama times: the nearest masjid on the list within 10 miles (16.1 km)
assert.equal(NEAR_MILES, 10);
assert.ok(Math.abs(NEAR_KM - 16.09) < 0.01, '10 miles is 16.09 km');
const iscj = MASJIDS.find(m => m.id === 'iscj');
assert.ok(iscj && iscj.source === '/api/iqama' && iscj.daily === 'iqama.json', 'ISCJ is on the list with its timetable sources');
const open = MASJIDS.map(m => ({ ...m, off: false })); // the distance rules, as they apply once a masjid is on
assert.equal(nearestMasjid({ lat: 40.384, lng: -74.563 }), null, 'a masjid that is off is never used');
assert.equal(nearestMasjid({ lat: 40.388, lng: -74.531 }, open)?.id, 'iscj', 'Dayton (about 2 miles) is near ISCJ');
assert.equal(nearestMasjid({ lat: 40.454, lng: -74.482 }, open)?.id, 'iscj', 'North Brunswick (about 6 miles) is near ISCJ');
assert.equal(nearestMasjid({ lat: 40.486, lng: -74.452 }, open)?.id, 'iscj', 'New Brunswick (about 9 miles) is near ISCJ');
assert.equal(nearestMasjid({ lat: 40.518, lng: -74.412 }, open), null, 'Edison (about 12 miles) is outside 10 miles');
assert.equal(nearestMasjid({ lat: 40.222, lng: -74.762 }, open), null, 'Trenton (about 15 miles) is outside 10 miles');
assert.equal(nearestMasjid({ lat: 40.713, lng: -74.006 }, open), null, 'Manhattan is not near any masjid');
const two = [{ id: 'far', lat: 40.45, lng: -74.45 }, { id: 'close', lat: 40.39, lng: -74.55 }];
assert.equal(nearestMasjid({ lat: 40.384, lng: -74.563 }, two)?.id, 'close', 'with two masjids in range, the nearest one is used');
assert.ok(Math.abs(km({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 111.2) < 0.5);

// Approximate location (/api/where): Cloudflare's guess of the city, or 404 with none
assert.deepEqual(whereFrom({ latitude: '40.52260', longitude: '-74.41216', city: 'Edison', region: 'New Jersey', country: 'US', timezone: 'America/New_York' }),
  { lat: 40.523, lng: -74.412, name: 'Edison, New Jersey', zone: 'America/New_York' });
assert.equal(whereFrom({ latitude: '51.5', longitude: '-0.12', country: 'GB' }).name, 'GB', 'no city or region: the country');
assert.equal(whereFrom(undefined), null, 'run without Cloudflare: no guess');
assert.equal(whereFrom({ latitude: '0', longitude: '0' }), null, 'a null island guess is no guess');
assert.equal((await whereHandle({ cf: undefined })).status, 404);
{ const r = await whereHandle({ cf: { latitude: '40.5', longitude: '-74.4', city: 'Edison' } }); assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /no-store/, 'the guess is never cached by the server'); }

// Place name for a GPS fix (/api/place): town and region from Nominatim, position rounded and cached, bad input refused
assert.equal(nameFrom({ town: 'Monmouth Junction', state: 'New Jersey', country: 'United States' }), 'Monmouth Junction, New Jersey');
assert.equal(nameFrom({ city: 'London', country: 'United Kingdom' }), 'London, United Kingdom', 'no region: the country');
assert.equal(nameFrom({ state: 'New Jersey' }), null, 'a region alone names no place');
assert.equal(nameFrom(null), null);
{
  const store = new Map();
  const cache = { match: async (k) => { const v = store.get(k.url); return v ? new Response(v) : undefined; }, put: async (k, r) => { store.set(k.url, await r.text()); } };
  const asked = [];
  const nom = async (u, o) => { asked.push([u, o]); return new Response(JSON.stringify({ address: { town: 'Monmouth Junction', state: 'New Jersey' } })); };
  const ask = async (q, get = nom) => { const r = await placeHandle('https://x.test/api/place' + q, cache, get); return [r.status, await r.json()]; };
  assert.deepEqual(await ask('?lat=40.3712&lng=-74.5231'), [200, { name: 'Monmouth Junction, New Jersey' }]);
  assert.ok(asked[0][0].startsWith(NOMINATIM) && asked[0][0].includes('lat=40.37&lon=-74.52'), 'Nominatim gets the position rounded to 2 decimals');
  assert.ok(asked[0][1].headers['user-agent'].includes('iqama'), 'Nominatim gets a named User-Agent');
  assert.deepEqual(await ask('?lat=40.3749&lng=-74.5199'), [200, { name: 'Monmouth Junction, New Jersey' }]);
  assert.equal(asked.length, 1, 'a second fix in the same square comes from the cache');
  assert.equal((await ask('?lat=abc&lng=1'))[0], 400); assert.equal((await ask('?lat=91&lng=1'))[0], 400); assert.equal((await ask(''))[0], 400);
  assert.equal((await ask('?lat=10&lng=10', async () => new Response(JSON.stringify({ address: {} }))))[0], 404, 'open sea: no name');
  const n0 = asked.length; await ask('?lat=10&lng=10'); assert.equal(asked.length, n0, 'open sea: the no-name answer is cached too');
  assert.equal((await ask('?lat=11&lng=11', async () => { throw new Error('offline'); }))[0], 502);
  assert.equal((await ask('?lat=12&lng=12', async () => new Response('x', { status: 429 })))[0], 502, 'rate-limited: no name, nothing cached');
}

// Per-prayer alerts: Dhuhr adhan 11:40, iqama 12:00; adhan recording, beep 10 min before adhan, message 5 min before iqama
const dhuhr = [{ key: 'dhuhr', adhan: 700, iqama: 720 }];
const cfg = { dhuhr: { on: true, adhan: 'adhan', before: { type: 'beep', min: 10 }, iqama: { type: 'message', min: 5 } } };
const tick = (rows, c, min) => alertsBetween(rows, c, min * 60 - 1, min * 60);
assert.deepEqual(tick(dhuhr, cfg, 690), [{ kind: 'before', key: 'dhuhr', type: 'beep', min: 10 }]);
assert.deepEqual(tick(dhuhr, cfg, 700), [{ kind: 'adhan', key: 'dhuhr', type: 'adhan', min: undefined }]);
assert.deepEqual(tick(dhuhr, cfg, 715), [{ kind: 'iqama', key: 'dhuhr', type: 'message', min: 5 }]);
assert.deepEqual(alertsBetween(dhuhr, cfg, 0, 700 * 60 + 100), [], 'stale alerts are dropped');
assert.deepEqual(tick(dhuhr, { dhuhr: { ...cfg.dhuhr, on: false } }, 700), [], 'prayer switched off');
assert.deepEqual(tick(dhuhr, { dhuhr: { ...cfg.dhuhr, adhan: 'off' } }, 700), [], 'alert type off');
assert.deepEqual(tick([{ key: 'isha', adhan: 1100, iqama: null }], { isha: cfg.dhuhr }, 1095), [], 'no iqama alert without an iqama time');
assert.deepEqual(tick(dhuhr, {}, 690), [], 'no settings for the prayer');
// Every moment of a day at once, for the Android app's alarms: seconds after midnight, silent steps left out
assert.deepEqual(alertMoments(dhuhr, cfg).map(a => [a.sec / 60, a.kind, a.type]), [[700, 'adhan', 'adhan'], [690, 'before', 'beep'], [715, 'iqama', 'message']]);
assert.deepEqual(alertMoments([{ key: 'dhuhr', adhan: 0, iqama: null }], cfg).map(a => a.sec / 60), [0, -10], 'as offsets from the adhan, no iqama');
assert.deepEqual(alertMoments(dhuhr, { dhuhr: { ...cfg.dhuhr, adhan: 'off' } }).map(a => a.kind), ['before', 'iqama']);
// Jumu'ah: only a "before" alert, keyed like any other row
assert.deepEqual(tick([{ key: 'jumuah', adhan: 720, iqama: null }], { jumuah: { on: true, before: { type: 'message', min: 15 } } }, 705), [{ kind: 'before', key: 'jumuah', type: 'message', min: 15 }]);

// Each alert step has its own switch and sound; saves from before that are read as they behaved
{
  const steps = { dhuhr: { on: true, adhan: { on: true, type: 'makkah' }, before: { on: false, type: 'beep', min: 10 }, iqama: { on: true, type: 'aqsa', min: 5 } } };
  assert.deepEqual(tick(dhuhr, steps, 700), [{ kind: 'adhan', key: 'dhuhr', type: 'makkah', min: undefined }], 'a named recording at adhan');
  assert.deepEqual(tick(dhuhr, steps, 690), [], 'a step switched off keeps its sound but does not fire');
  assert.deepEqual(tick(dhuhr, steps, 715), [{ kind: 'iqama', key: 'dhuhr', type: 'aqsa', min: 5 }]);
  const sounds = ['message', 'beep', 'adhan', 'makkah'], def = { on: false, type: 'beep', min: 10 };
  assert.deepEqual(cleanStep('adhan', { on: true, type: 'message' }, sounds, false), { on: true, type: 'adhan' }, 'old adhan setting: a bare type');
  assert.deepEqual(cleanStep('off', { on: true, type: 'message' }, sounds, false), { on: false, type: 'message' }, 'old adhan setting: off');
  assert.deepEqual(cleanStep({ type: 'off', min: 20 }, def, sounds, true), { on: false, type: 'beep', min: 20 }, 'old step: off keeps its minutes');
  assert.deepEqual(cleanStep({ type: 'message', min: 7 }, def, sounds, true), { on: true, type: 'message', min: 7 }, 'old step: a type meant on');
  assert.deepEqual(cleanStep({ on: false, type: 'makkah', min: 3 }, def, sounds, true), { on: false, type: 'makkah', min: 3 });
  assert.deepEqual(cleanStep({ on: true, type: 'nonsense', min: 99 }, def, sounds, true), { on: true, type: 'beep', min: 10 }, 'unknown sound and minutes fall back');
  assert.deepEqual(cleanStep(null, def, sounds, true), def);
}

// Quran player: catalogue, search, queue, saved state and playlists
{
  // Save to phone: file names, CRC-32 and a stored ZIP (checked by reading its directory back)
  {
    const { crc32, fileSafe, zipBlob } = await import('../quran-logic.js');
    assert.equal(crc32(0, new TextEncoder().encode('123456789')), 0xCBF43926, 'the standard CRC-32 test value');
    assert.equal(crc32(crc32(0, new TextEncoder().encode('1234')), new TextEncoder().encode('56789')), 0xCBF43926, 'a CRC-32 can go on chunk by chunk');
    assert.equal(fileSafe("Hafs A'n Assem · Murattal"), "Hafs A'n Assem - Murattal", 'the riwayah name keeps its words');
    assert.equal(fileSafe('a/b:c*?"<>|d'), 'abcd', 'characters a file name cannot hold are dropped');
    const bytes = new TextEncoder().encode('hello fatihah');
    const zip = new Uint8Array(await zipBlob([{ name: 'Reciter/Hafs - Murattal/001 Al-Fatihah.mp3', blob: new Blob([bytes]), crc: crc32(0, bytes), size: bytes.length }]).arrayBuffer());
    const v = new DataView(zip.buffer), end = zip.length - 22;
    assert.equal(v.getUint32(end, true), 0x06054b50, 'ends with the end-of-directory record');
    assert.equal(v.getUint16(end + 10, true), 1, 'one entry');
    const cd = v.getUint32(end + 16, true), nameLen = v.getUint16(cd + 28, true);
    assert.equal(v.getUint32(cd, true), 0x02014b50, 'the directory starts where the end record says');
    assert.equal(new TextDecoder().decode(zip.slice(cd + 46, cd + 46 + nameLen)), 'Reciter/Hafs - Murattal/001 Al-Fatihah.mp3', 'the folders are in the file name');
    assert.equal(v.getUint32(cd + 16, true), crc32(0, bytes), 'the CRC is stored');
  }
  const Q = await import('../quran-logic.js');
  const suwar = { suwar: [{ id: 1, name: 'Al-Fatihah ', makkia: 1 }, { id: 2, name: 'Al-Baqarah ', makkia: 0 }, { id: 18, name: 'Al-Kahf', makkia: 1 }, { id: 114, name: 'An-Nas', makkia: 1 }] };
  const reciters = { reciters: [
    { id: 102, name: 'Maher Al Meaqli', letter: 'M', moshaf: [
      { id: 102, name: "Rewayat Hafs A'n Assem - Murattal", rewaya_id: 1, server: 'https://cdn.example/maher/r1/', surah_list: '1,2,18,114' },
      { id: 133, name: "Rewayat Hafs A'n Assem - Almusshaf Al Mojawwad", rewaya_id: 1, server: 'http://cdn.example/maher/r3', surah_list: '18,1,1,999,x' }] },
    { id: 5, name: "Abdul'aziz Al-Ahmad", letter: 'A', moshaf: [{ id: 50, name: "Rewayat Warsh A'n Nafi' - Murattal", rewaya_id: 2, server: 'https://cdn.example/aziz/', surah_list: '2,114' }] },
    { id: 9, name: 'Nobody', letter: 'N', moshaf: [{ id: 90, name: 'Empty', rewaya_id: 1, server: '', surah_list: '1' }] }] };
  const riwayat = { riwayat: [{ id: 1, name: "Rewayat Hafs A'n Assem" }, { id: 2, name: "Rewayat Warsh A'n Nafi'" }, { id: 3, name: 'Rewayat Khalaf' }] };
  const cat = Q.buildCatalog(suwar, reciters, riwayat);
  assert.deepEqual(cat.reciters.map(r => r.name), ["Abdul'aziz Al-Ahmad", 'Maher Al Meaqli'], 'sorted by name; a reciter with nothing playable is left out');
  assert.deepEqual(cat.riwayat, [{ id: 1, name: "Hafs A'n Assem", count: 2 }, { id: 2, name: "Warsh A'n Nafi'", count: 1 }], 'only riwayat that have a recitation');
  assert.deepEqual(cat.moshaf.get(133).surahs, [1, 18], 'surah list is cleaned and sorted');
  assert.equal(cat.moshaf.get(133).server, 'https://cdn.example/maher/r3/', 'https and a closing slash');
  assert.equal(cat.moshaf.get(102).style, "Hafs A'n Assem · Murattal");
  assert.equal(cat.surahs.get(1).name, 'Al-Fatihah');
  assert.deepEqual(Q.trackInfo(cat, '102:18'), { id: '102:18', n: 18, title: 'Al-Kahf', reciter: 'Maher Al Meaqli', style: "Hafs A'n Assem · Murattal", url: 'https://cdn.example/maher/r1/018.mp3' });
  assert.equal(Q.trackInfo(cat, '133:2'), null, 'a surah the recitation does not have');
  assert.equal(Q.trackInfo(cat, '7:1'), null);
  assert.deepEqual(Q.recitersFor(cat, 2).map(r => r.id), [5], 'riwayah filter');
  assert.deepEqual(Q.moshafOf(cat, cat.reciters[1], 1).map(m => m.id), [102, 133]);
  assert.deepEqual(Q.search(cat, 'abdulaziz').reciters.map(r => r.id), [5], 'search ignores apostrophes');
  assert.deepEqual(Q.search(cat, 'al fatiha').surahs.map(s => s.n), [1], 'search ignores hyphens and case');
  assert.deepEqual(Q.search(cat, '18').surahs.map(s => s.n), [18], 'search by surah number');
  assert.deepEqual(Q.search(cat, 'maher', 2).reciters, [], 'search respects the riwayah filter');
  assert.deepEqual(Q.search(cat, 'Muaiqly').reciters.map(r => r.id), [102], 'a common spelling finds the listed one');
  assert.deepEqual(Q.search(cat, 'mua').reciters.map(r => r.id), [102], 'and so does its start, while typing');
  assert.deepEqual(Q.search(cat, '  '), { reciters: [], surahs: [] });
  assert.deepEqual([0, 59.9, 61, 3600, 3725, NaN].map(Q.fmtTime), ['0:00', '0:59', '1:01', '1:00:00', '1:02:05', '0:00']);
  // a dropped connection: waits grow and stop growing; offline never gives up; a broken file is not retried for ever
  assert.deepEqual([-1, 0, 1, 2, 3, 4, 5, 9, NaN].map(Q.retryWait), [2, 2, 5, 10, 20, 30, 60, 60, 2]);
  assert.equal(Q.shouldRetry(2, 50, false), true, 'offline: keep waiting');
  assert.equal(Q.shouldRetry(2, 7, true), true);
  assert.equal(Q.shouldRetry(2, 8, true), false, 'network fault: give up after 8 tries');
  assert.equal(Q.shouldRetry(0, 3, true), true, 'a stall counts like a network fault');
  assert.equal(Q.shouldRetry(4, 0, true), true, 'a file that will not play: one more try');
  assert.equal(Q.shouldRetry(4, 1, true), false);
  assert.equal(Q.shouldRetry(3, 1, undefined), false, 'unknown connection state counts as online');
  // recitations kept on the device
  const sv = Q.cleanSaved({
    'https://server8.mp3quran.net/afs/001.mp3': { id: '102:1', title: '1. Al-Fatihah', sub: 'Afasy', bytes: 800000, at: 5, kind: 'played' },
    'https://cdn.mp3quran.net/x/002.mp3': { id: '102:2', bytes: 9e6, at: 1, kind: 'download' },
    'https://cdn.mp3quran.net/x/018.mp3': { id: '102:18', bytes: 4e6, at: 3, kind: 'weird' },
    'https://evil.example/001.mp3': { id: '102:1' }, 'https://cdn.mp3quran.net/x/003.mp3?a=1': { id: '102:3' },
    'https://cdn.mp3quran.net/x/004.mp3': { id: 'nope' },
  });
  assert.deepEqual(Object.keys(sv), ['https://server8.mp3quran.net/afs/001.mp3', 'https://cdn.mp3quran.net/x/002.mp3', 'https://cdn.mp3quran.net/x/018.mp3'], 'only mp3quran.net files with a track id');
  assert.equal(sv['https://cdn.mp3quran.net/x/018.mp3'].kind, 'played', 'an unknown kind counts as played');
  assert.deepEqual(Q.cleanSaved('junk'), {});
  const MB = 1e6;
  assert.deepEqual(Q.toEvict(sv, 5 * MB, 500 * MB, 300 * MB), [], 'room enough: nothing goes');
  assert.deepEqual(Q.toEvict(sv, 5 * MB, 304 * MB, 300 * MB), ['https://cdn.mp3quran.net/x/018.mp3'], 'longest unplayed first, and no more than needed');
  assert.deepEqual(Q.toEvict(sv, 5 * MB, 300 * MB, 300 * MB), ['https://cdn.mp3quran.net/x/018.mp3', 'https://server8.mp3quran.net/afs/001.mp3'], 'a download is never removed');
  assert.deepEqual(Q.toEvict(sv, 5 * MB, 300 * MB, 300 * MB, ['https://cdn.mp3quran.net/x/018.mp3']), ['https://server8.mp3quran.net/afs/001.mp3'], 'what is playing is kept');
  // every adhan recording the app offers is one the service worker keeps for offline
  {
    const { readFileSync, readdirSync } = await import('node:fs');
    const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    const kept = JSON.parse(/const ADHAN_FILES = (\[[^\]]*\])/.exec(sw)[1].replace(/'/g, '"'));
    const onDisk = readdirSync(new URL('../audio/', import.meta.url)).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4));
    assert.deepEqual([...kept].sort(), onDisk.sort(), 'sw.js ADHAN_FILES matches audio/');
  }

  const ids = ['102:1', '102:2', '102:18', '102:114'];
  let q = Q.makeQueue(ids, 2);
  assert.equal(Q.current(q), '102:18');
  assert.deepEqual([Q.stepPos(q, 1, 'off'), Q.stepPos(q, -1, 'off')], [3, 1]);
  q.pos = 3;
  assert.deepEqual([Q.stepPos(q, 1, 'off'), Q.stepPos(q, 1, 'one'), Q.stepPos(q, 1, 'all')], [-1, -1, 0], 'Next stops at the end unless the list repeats');
  assert.deepEqual([Q.afterEnd(q, 'off'), Q.afterEnd(q, 'one'), Q.afterEnd(q, 'all')], [-1, 'again', 0]);
  q.pos = 0;
  assert.deepEqual([Q.stepPos(q, -1, 'off'), Q.stepPos(q, -1, 'all')], [-1, 3]);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sh = Q.makeQueue(ids, 2, true, rnd);
  assert.equal(Q.current(sh), '102:18', 'shuffle starts on the chosen surah');
  assert.deepEqual([...sh.order].sort(), [0, 1, 2, 3], 'shuffle plays every surah once');
  sh.pos = 2;
  const un = Q.reshuffle(sh, false);
  assert.deepEqual([un.order, Q.current(un)], [[0, 1, 2, 3], Q.current(sh)], 'turning shuffle off keeps the surah that is playing');
  assert.equal(Q.current(Q.makeQueue([], 0)), null);

  assert.equal(Q.hafsId(cat), 1, 'Hafs from Asim is found by name');
  assert.equal(Q.hafsId({ riwayat: [{ id: 2, name: "Warsh A'n Nafi'" }] }), 'all', 'no Hafs: everything');
  assert.equal(Q.cleanStore({ v: 2, riwaya: 'all' }).riwaya, 'hafs', 'the old default All becomes Hafs once');
  assert.equal(Q.cleanStore({ v: 3, riwaya: 'all' }).riwaya, 'all', 'All picked since then is kept');
  const blank = Q.cleanStore(null);
  assert.deepEqual(blank, { v: 3, last: null, riwaya: 'hafs', favR: [], favT: [], lists: [], repeat: 'off', shuffle: false, vol: 1, rate: 1, knowsBack: false });
  const old = Q.cleanStore({ reciter: "Maher Al Meaqli (Rewayat Hafs A'n Assem - Almusshaf Al Mojawwad)", surah: 18 });
  assert.deepEqual(old.legacy, { reciter: "Maher Al Meaqli (Rewayat Hafs A'n Assem - Almusshaf Al Mojawwad)", surah: 18 }, 'the old player\'s save is kept for carrying over');
  assert.equal(Q.legacyTrack(cat, old.legacy), '133:18');
  assert.equal(Q.legacyTrack(cat, { reciter: "Abdul'aziz Al-Ahmad", surah: 2 }), '50:2');
  assert.equal(Q.legacyTrack(cat, { reciter: 'Gone', surah: 2 }), null);
  const dirty = Q.cleanStore({ last: { id: '102:18', t: 93.5, title: 'x', sub: 'y', url: 'javascript:alert(1)', queue: ['102:1', 'bad', '102:1'] }, riwaya: 2, favR: [102, '5', 102], favT: ['102:18', 7, '102:18'],
    lists: [{ id: 'a', name: '  Morning   set ', tracks: ['102:1', 'nope'] }, { id: 'b', name: '   ' }, null], repeat: 'forever', shuffle: 'yes', vol: 4, rate: 9 });
  assert.deepEqual(dirty, { v: 3, last: { id: '102:18', t: 93.5, title: 'x', sub: 'y', queue: ['102:1'], url: '', d: 0, w: 0 }, riwaya: 2, favR: [102], favT: ['102:18'],
    lists: [{ id: 'a', name: 'Morning set', tracks: ['102:1'] }], repeat: 'off', shuffle: false, vol: 1, rate: 1, knowsBack: false }, 'anything malformed falls back');
  assert.equal(Q.cleanStore({ last: { id: '102:18', url: 'https://cdn.example/maher/r1/018.mp3' } }).last.url, 'https://cdn.example/maher/r1/018.mp3');
  assert.deepEqual([Q.nextRepeat('off'), Q.nextRepeat('all'), Q.nextRepeat('one')], ['all', 'one', 'off']);
  assert.deepEqual([Q.toggle([1, 2], 2), Q.toggle([1], 2)], [[1], [1, 2]]);

  let lists = Q.addList([], '  Friday  ', 'p1');
  assert.deepEqual(lists, [{ id: 'p1', name: 'Friday', tracks: [] }]);
  assert.equal(Q.addList(lists, '   '), lists, 'a playlist needs a name');
  lists = Q.addToList(Q.addToList(Q.addToList(lists, 'p1', '102:18'), 'p1', '102:1'), 'p1', '102:18');
  assert.deepEqual(lists[0].tracks, ['102:18', '102:1'], 'no surah twice in one playlist');
  lists = Q.addToList(lists, 'p1', '50:114');
  assert.deepEqual(Q.moveInList(lists, 'p1', 2, 0)[0].tracks, ['50:114', '102:18', '102:1']);
  assert.equal(Q.moveInList(lists, 'p1', 0, 9)[0], lists[0], 'a move off the end is ignored');
  assert.deepEqual(Q.setListOrder(lists, 'p1', ['102:1', '50:114', '102:18'])[0].tracks, ['102:1', '50:114', '102:18']);
  assert.equal(Q.setListOrder(lists, 'p1', ['102:1', '102:1', '102:18'])[0], lists[0], 'a reorder must keep the same surahs');
  assert.deepEqual(Q.removeFromList(lists, 'p1', '102:18')[0].tracks, ['102:1', '50:114']);
  assert.equal(Q.renameList(lists, 'p1', 'Jumu’ah')[0].name, 'Jumu’ah');
  assert.equal(Q.renameList(lists, 'p1', ' ')[0].name, 'Friday');
  assert.deepEqual(Q.removeList(lists, 'p1'), []);
  assert.equal(lists[0].tracks.length, 3, 'the earlier list is never changed in place');
}

// Weather labels
assert.deepEqual([0, 2.9, 3, 7.9, 10, 11].map(uvLevel), ['low', 'low', 'moderate', 'high', 'very high', 'extreme']);
assert.deepEqual([42, 51, 101, 151, 201, 301].map(aqiLevel), ['good', 'moderate', 'unhealthy for sensitive groups', 'unhealthy', 'very unhealthy', 'hazardous']);
assert.deepEqual([0, 44, 90, 200, 315, 359, -45].map(compass), ['N', 'NE', 'E', 'SSW', 'NW', 'N', 'NW']);

// Weather codes
assert.deepEqual(weatherKind(63), { kind: 'rain', label: 'Rain' });
assert.equal(weatherKind(75).kind, 'snow');
assert.equal(weatherKind(999).kind, 'plain');
assert.equal(dayKind(73, 0.4, 6).kind, 'rain'); // a little snow on a rainy day is rain
assert.equal(dayKind(73, 5, 0.5).kind, 'snow');
assert.equal(dayKind(73, null, null).kind, 'snow');
assert.equal(dayKind(61, 9, 0).kind, 'rain');
// Adhkar set for the time of day (ISCJ, Nov 10): Fajr 5:21/5:45, sunrise 6:39, Dhuhr 11:42/12:30, Asr 2:24/2:45, Maghrib 4:45, Isha 6:03/8:00
const { SETS, pickSet } = await import('../adhkar.js');
const day = [{ adhan: 321, iqama: 345 }, { adhan: 702, iqama: 750 }, { adhan: 864, iqama: 885 }, { adhan: 1005, iqama: 1005 }, { adhan: 1083, iqama: 1200 }];
const at = (h, m, wd = 'Tue') => pickSet(h * 60 + m, day, 399, wd).key;
assert.equal(at(5, 30), 'adhan', 'between Fajr adhan and iqama');
assert.equal(at(5, 50), 'prayer', 'just after Fajr iqama');
assert.equal(at(6, 10), 'morning');
assert.equal(at(9, 0), 'general');
assert.equal(at(9, 0, 'Fri'), 'friday');
assert.equal(at(14, 30), 'adhan', 'between Asr adhan and iqama');
assert.equal(at(15, 30), 'evening');
assert.equal(at(16, 50), 'prayer', 'Maghrib iqama is on time');
assert.equal(at(18, 30), 'adhan', 'between Isha adhan and iqama');
assert.equal(at(21, 0), 'sleep');
assert.equal(at(3, 0), 'sleep');
// Ramadan: the hour before Iftar and a quarter hour after it are for breaking the fast, and so is the rest of the time from Asr
{
  const fast = (h, m) => pickSet(h * 60 + m, day, 399, 'Tue', true).key;
  assert.equal(fast(15, 30), 'iftar', 'from Asr, in place of the evening adhkar');
  assert.equal(fast(16, 40), 'iftar', 'at Iftar, over the adhan set');
  assert.equal(fast(14, 30), 'adhan', 'the Asr adhan set still comes first');
  assert.equal(fast(21, 0), 'sleep');
}
// Ramadan texts: the Laylat al-Qadr dua in the last ten nights after Isha and on to Fajr, the hadith of the day for "Dua for today"
{
  const { hadithDay } = await import('../adhkar.js');
  const { HADITH, QADR, THIRDS } = await import('../ramadan-texts.js');
  assert.equal(HADITH.length, 30); assert.equal(THIRDS.length, 3);
  for (const h of [...HADITH, QADR]) assert.ok(h.ar && h.en && h.ref && !/حَدَّثَنَا|أَخْبَرَنَا/.test(h.ar), `complete and without its chain: ${h.ref}`);
  hadithDay(12);
  const r = (h, m, d, last = 30, wd = 'Tue') => pickSet(h * 60 + m, day, 399, wd, true, d, last).key;
  assert.equal(r(9, 0, 12), 'hadith', 'in place of Dua for today');
  assert.equal(r(9, 0, 12, 30, 'Fri'), 'friday', 'Friday keeps its own');
  assert.equal(r(21, 0, 19), 'sleep', 'night 20: not yet');
  assert.equal(r(21, 0, 20), 'qadr', 'night 21, after Isha');
  assert.equal(r(3, 0, 21), 'qadr', 'and on until Fajr');
  assert.equal(r(21, 0, 29, 29), 'sleep', 'the night after the last fast is Eid night');
  assert.equal(r(15, 30, 25), 'iftar', 'the iftar duas still come first in the afternoon');
}
assert.equal(pickSet(600, day.map(r => ({ ...r, iqama: null })), 399, 'Tue').key, 'general', 'no iqama times set');
// Today-tab duas point into hisn-text.json by chapter and entry. If the monthly copy ever reorders entries, this fails
// (the workflow runs it again after fetching), so the card can never show the wrong dua.
{
  const { fillSets } = await import('../adhkar.js');
  { // Home's daily card: the dua for today, then an-Nawawi's hadith of the day, a new one of each every day
    const { dailyDay } = await import('../adhkar.js');
    dailyDay(2026, 12, 8);
    assert.equal(SETS.daily.items.length, 2);
    assert.equal(SETS.daily.items[1].title, 'Hadith of the day');
    assert.match(SETS.daily.items[1].src, /^An-Nawawi’s Forty, no\. \d+ · /);
    const a = SETS.daily.items[1].i;
    dailyDay(2026, 12, 9);
    assert.equal(SETS.daily.items[1].i, a % 42 + 1, 'the next hadith the next day');
  }
  const { readFileSync } = await import('node:fs');
  fillSets(JSON.parse(readFileSync(new URL('../hisn-text.json', import.meta.url), 'utf8')).chapters);
  const bare = (s) => s.replace(/[ً-ٰٟۖ-ۭـؐ-ؚ]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
  const KEY = {
    '15.3': 'رب هذه الدعوة', '15.4': 'بين الاذان والاقامة', '25.0': 'انت السلام', '25.3': 'والحمد لله، والله اكبر',
    '27.3': 'اللهم بك اصبحنا', '27.11': 'لا يضر مع اسمه', '27.16': 'سبحان الله وبحمده', '27.18': 'وحده لا شريك له', '27.22': 'بكلمات الله التامات',
    '27.9': 'العفو والعافية', '28.6': 'باسمك اللهم اموت', '28.1': 'الحي القيوم', '28.7': 'والله اكبر', '23.0': 'صل علي محمد', '23.1': 'صل علي محمد',
    '24.2': 'ظلمت نفسي', '117.0': 'اتنا في الدنيا حسنة', '34.1': 'الهم والحزن', '130.2': 'كلمتان خفيفتان',
    '68.0': 'ذهب الظما', '68.1': 'برحمتك التي وسعت', '73.0': 'افطر عندكم الصائمون',
  };
  for (const [k, s] of Object.entries(SETS)) for (const it of s.items) {
    if (typeof it.ch !== 'number') continue; // the Ramadan texts are not from Hisn al-Muslim (checked below)
    const key = KEY[`${it.ch}.${it.i}`];
    assert.ok(key, `adhkar ${k}: Hisn ${it.ch}.${it.i} has a key phrase in this check`);
    assert.ok(bare(it.ar).includes(bare(key)) && it.en && it.src.startsWith(`Hisn al-Muslim, ch. ${it.ch}`), `adhkar ${k}: Hisn ${it.ch}.${it.i} is still the expected dua`);
  }
}
// Hisn al-Muslim text: fields are matched by meaning, text is copied untouched, http audio links become https
{
  const raw = { ID: 1, ARABIC_TEXT: ' \u0627\u0644\u062d\u0645\u062f ', LANGUAGE_ARABIC_TRANSLATED_TEXT: 'Alhamdu', TRANSLATED_TEXT: 'Praise be.', REPEAT: '3', AUDIO: 'http://www.hisnmuslim.com/audio/ar/1.mp3' };
  assert.deepEqual(normalizeItem(raw), { ar: '\u0627\u0644\u062d\u0645\u062f', tr: 'Alhamdu', en: 'Praise be.', n: 3, audio: 'https://www.hisnmuslim.com/audio/ar/1.mp3' });
  assert.deepEqual(normalizeItem({ ARABIC_TEXT: 'a', TRANSLATED_TEXT: 'b' }), { ar: 'a', tr: '', en: 'b' }, 'no repeat or audio is fine');
  assert.equal(normalizeChapter({ 'Any chapter title': [raw, { ID: 2 }] }).length, 1, 'empty entries are dropped, the key is ignored');
  const ch = (n) => ({ items: Array.from({ length: n }, () => ({ ar: 'x', tr: '', en: 'y' })) });
  assert.throws(() => check({ 1: ch(3) }), /does not look as expected/, 'a bad download is refused');
  assert.equal(check({ 1: ch(3), 2: ch(2) }, { chapters: 2, duas: 5 }).duas, 5);
  const now = { 1: ch(3) }, was = { 1: ch(9), 2: ch(2), 3: ch(4) };
  keepSkipped(now, was, ['2']);
  assert.deepEqual(Object.keys(now), ['1', '2'], 'a chapter that failed to download keeps its last good copy');
  assert.equal(now[1].items.length, 3, 'a chapter that downloaded is the new one');
}
// A raw line break inside a text value (as in one of their chapter files) is read, and kept as a line break
{
  const bad = '{"What to say when\nyou feel frightened": [{"ARABIC_TEXT": "a\nb\tc", "TRANSLATED_TEXT": "say \\"hi\\"\r\nthere", "REPEAT": 1}]}';
  assert.throws(() => JSON.parse(bad), 'strict JSON refuses it');
  const item = normalizeChapter(parseLoose(bad))[0];
  assert.deepEqual([item.ar, item.en], ['a\nb\tc', 'say "hi"\nthere']);
  assert.deepEqual(parseLoose('\uFEFF{"a": [1, 2]}'), { a: [1, 2] }, 'valid JSON and a leading byte order mark are unchanged');
  assert.throws(() => parseLoose('{"a": [1, }'), 'real breakage still fails');
}
// Other slips in their JSON: a backslash that escapes nothing, a trailing comma. Real escapes and text stay as they are.
{
  assert.deepEqual(parseLoose('{"a": ["it\\\'s", "x\\\\ny", "q\\"z\\u0041"],}'), { a: ["it's", 'x\\ny', 'q"zA'] });
  assert.equal(repairJson('{"k": "a, ]"}'), '{"k": "a, ]"}', 'a comma inside a string is left alone');
  assert.throws(() => parseLoose('{"a": "' + 'x'.repeat(200) + '", "b": tru}'), /tru.*\(strict: /, 'the error shows the broken part and the strict error');
}
// A chapter whose title lost its closing quote (chapter 126) is read from the list inside it
{
  const broken = '{\r\n\t"What to say when you feel frightened:\r\n\t[\r\n\t\t{\r\n\t\t\t"ID": 245,\r\n\t\t\t"ARABIC_TEXT": "a",\r\n\t\t\t"TRANSLATED_TEXT": "b[1]",\r\n\t\t\t"REPEAT": 3\r\n\t\t}\r\n\t]\r\n}';
  assert.throws(() => parseLoose(broken), 'the whole file cannot be read');
  const items = normalizeChapter(parseChapterJson(broken));
  assert.deepEqual(items, [{ ar: 'a', tr: '', en: 'b[1]', n: 3 }]);
  assert.throws(() => parseChapterJson('{"no list here": 5'), 'a file with no list still fails');
}
// the weather sky belongs to Classic ('paper') and Rounded only
assert.deepEqual(['paper', 'rounded', 'liquid', 'eink', 'hand', 'contrast'].filter(hasSky), ['paper', 'rounded', 'liquid']);
{ // the Liquid Glass styles must work on the Fire 7 (Chrome 108), which drops a color-mix() background to see-through
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../look.css', import.meta.url), 'utf8');
  assert.ok(!css.slice(css.indexOf('---- Liquid Glass')).includes('color-mix('), 'color-mix() in the Liquid Glass styles');
}
{ // LG TVs up to 2022 (Chrome 87) cannot read a script with a top-level await, and show a blank page
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) assert.ok(!/^(?!\s|\/\/)(?!.*async).*\bawait\b/m.test(readFileSync(new URL(f, dir), 'utf8')), `top-level await in ${f}`);
}
// Rounded on a phone: one row per prayer, the next one marked, and Friday's khutbahs in Dhuhr's row
const { sheetRows } = await import('../clocks.js');
const rowDay = { next: { key: 'asr', kind: 'adhan', at: 900 }, now: 800, rows: [{ key: 'fajr', adhan: 350, iqama: 375 }, { key: 'dhuhr', adhan: 715, iqama: 720, jumuah: [720, 790] }, { key: 'asr', adhan: 900, iqama: 900 }, { key: 'maghrib', adhan: 990, iqama: null }, { key: 'isha', adhan: 1074, iqama: 1200 }] };
const rowsHtml = sheetRows(rowDay);
assert.equal(rowsHtml.match(/<tr/g).length, 6);
assert.match(rowsHtml, /<tr class="is-next"><th scope="row">Asr/);
assert.ok(rowsHtml.includes('12:00 PM</span><br>') && rowsHtml.includes('not set') && rowsHtml.includes('on time') && !rowsHtml.includes('Temp'));
console.log('selfcheck ok');

// Friday: Dhuhr shows as Jumu'ah only when khutbah times are known, and counts down to the first khutbah
{
  const rows = PRAYERS.map((key, i) => ({ key, adhan: 300 + i * 180, iqama: 330 + i * 180 }));
  assert.equal(fridayRows(rows, 'Thu', [720]), rows, 'not on other days');
  assert.equal(fridayRows(rows, 'Fri', []), rows, 'not without khutbah times');
  const f = fridayRows(rows, 'Fri', [790, 720]);
  assert.deepEqual(f[1], { key: 'dhuhr', adhan: 480, iqama: 720, jumuah: [720, 790] });
  assert.deepEqual(nextEvent(f, 300, 600, 400), { key: 'dhuhr', kind: 'iqama', at: 720 }, 'counts down to the first khutbah');
  assert.equal(rows[1].iqama, 510, 'the day rows used for alerts are left alone');
}
// Friday with several khutbahs: the countdown goes from one to the next, until Asr
{
  const week = (...k) => fridayRows([{ key: 'fajr', adhan: 333, iqama: 360 }, { key: 'dhuhr', adhan: 704, iqama: 750 }, { key: 'asr', adhan: 856, iqama: 885 }, { key: 'maghrib', adhan: 1000, iqama: 1000 }, { key: 'isha', adhan: 1075, iqama: 1200 }], 'Fri', k);
  const f2 = week(720, 790);
  assert.deepEqual(nextEvent(f2, 333, 700, 400), { key: 'dhuhr', kind: 'adhan', at: 704 }, 'the adhan first');
  assert.deepEqual(nextEvent(f2, 333, 710, 400), { key: 'dhuhr', kind: 'iqama', at: 720, n: 1, of: 2 }, 'then the first khutbah');
  assert.deepEqual(nextEvent(f2, 333, 725, 400), { key: 'dhuhr', kind: 'iqama', at: 790, n: 2, of: 2 }, 'then the second');
  assert.deepEqual(nextEvent(f2, 333, 800, 400), { key: 'asr', kind: 'adhan', at: 856 }, 'then Asr');
  assert.deepEqual(nextEvent(week(720, 790, 840), 333, 800, 400), { key: 'dhuhr', kind: 'iqama', at: 840, n: 3, of: 3 }, 'any number of khutbahs');
  assert.deepEqual(nextEvent(week(720), 333, 710, 400), { key: 'dhuhr', kind: 'iqama', at: 720 }, 'one khutbah: as before, no numbering');
  assert.deepEqual(nextEvent(week(720, 900), 333, 725, 400), { key: 'asr', kind: 'adhan', at: 856 }, 'a later khutbah at or after Asr is not counted');
  assert.deepEqual(nextEvent(week(900), 333, 710, 400), { key: 'dhuhr', kind: 'iqama', at: 900 }, 'a single khutbah is counted wherever it is, as before');
  // the board says which khutbah, and dims the ones that have passed
  const t2 = (now) => renderTimes({ sec: now * 60, now, rows: f2, sunrise: 400, next: nextEvent(f2, 333, now, 400), tomorrowFajr: f2[0], jumuah: [720, 790], card: null });
  assert.match(t2(725), /khutbah 2 of 2 in/, 'the heading names the khutbah');
  assert.match(t2(725), /sh-past">12:00/, 'the passed khutbah is dimmed');
  assert.doesNotMatch(t2(710), /sh-past/, 'nothing is dimmed before the first');
  assert.doesNotMatch(renderTimes({ sec: 710 * 60, now: 710, rows: week(720), sunrise: 400, next: nextEvent(week(720), 333, 710, 400), tomorrowFajr: f2[0], jumuah: [720], card: null }), /\d of \d/, 'one khutbah: no numbering');
  // Jumu'ah alerts: one before each khutbah, and a message that says which
  const jrows = [{ key: 'jumuah', adhan: 720, iqama: null, n: 1, of: 2 }, { key: 'jumuah', adhan: 790, iqama: null, n: 2, of: 2 }];
  const jcfg = { jumuah: { on: true, before: { type: 'message', min: 15 } } };
  assert.deepEqual(tick(jrows, jcfg, 705), [{ kind: 'before', key: 'jumuah', type: 'message', min: 15, n: 1, of: 2 }]);
  assert.deepEqual(tick(jrows, jcfg, 775), [{ kind: 'before', key: 'jumuah', type: 'message', min: 15, n: 2, of: 2 }]);
  // the khutbah times a visitor types in: valid times only, in order, once each
  assert.deepEqual(cleanKhutbahTimes(['13:10', '12:00', '12:00', 'soon', null, '9:05']), ['09:05', '12:00', '13:10']);
  assert.deepEqual(cleanKhutbahTimes('12:00'), [], 'not a list: nothing');
  assert.equal(cleanKhutbahTimes(['01:00', '02:00', '03:00', '04:00', '05:00', '06:00', '07:00']).length, 6, 'at most six');
}
console.log('friday ok');

// Playlist ids from the device must have the shape addList makes, since they are written into the page
{
  const { cleanStore, addList } = await import('../quran-logic.js');
  const ok = addList([], 'Mine')[0];
  assert.match(ok.id, /^[a-z0-9]{1,24}$/i);
  const kept = cleanStore({ lists: [ok, { id: '"><img src=x onerror=alert(1)>', name: 'Bad', tracks: [] }] }).lists;
  assert.deepEqual(kept.map(l => l.id), [ok.id], 'a playlist id that could break out of an attribute is dropped');
}
console.log('playlist ids ok');

// Random reciters: who can be picked for a surah, favorites first, no reciter twice in a row, a new reciter each loop
{
  const Q = await import('../quran-logic.js');
  const rec = (id, rewaya, list) => ({ id, name: `R${id}`, letter: 'R', moshaf: [{ id: id * 10, name: 'Hafs - Murattal', rewaya_id: rewaya, server: `https://x.mp3quran.net/r${id}/`, surah_list: list }] });
  const cat = Q.buildCatalog({ suwar: [1, 2, 3, 18, 36].map(id => ({ id, name: `S${id}` })) }, { reciters: [
    rec(1, 1, '1,2,3,18'), rec(2, 1, '1,2,3,18'), rec(3, 1, '1,2,3,18'), rec(4, 1, '1,2,3'), rec(5, 1, '1,2,3,36'), rec(6, 2, '1,2,3,36'),
  ] }, { riwayat: [{ id: 1, name: 'Hafs' }, { id: 2, name: 'Warsh' }] });
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const who = (id) => +id.split(':')[0] / 10;
  const many = (opts) => new Set(Array.from({ length: 200 }, () => Q.pickReciter(cat, { rnd, ...opts })?.reciterId));

  assert.deepEqual([...many({ n: 18, riwaya: 1 })].sort(), [1, 2, 3], 'only reciters with the surah in the riwayah');
  assert.deepEqual([...many({ n: 36, riwaya: 2 })], [6]);
  assert.equal(Q.pickReciter(cat, { n: 36, riwaya: 1, favR: [1, 2], rnd }).fellBack, true, 'no favorite has it: anyone, and say so');
  assert.equal(Q.pickReciter(cat, { n: 36, riwaya: 1, favR: [], rnd }).fellBack, false, 'no favorites at all is not a fall-back');
  assert.deepEqual([...many({ n: 1, riwaya: 1, favR: [2, 4, 6] })].sort(), [2, 4], 'favorites first (6 is another riwayah)');
  assert.deepEqual([...many({ n: 1, riwaya: 1, favR: [2, 4], avoid: [2] })], [4], 'avoids the reciter just heard');
  assert.deepEqual([...many({ n: 36, riwaya: 1, avoid: [5] })], [5], 'unless nobody else has the surah');
  assert.deepEqual([...many({ n: 1, riwaya: 1, favR: [2, 4], avoid: [2, 4] })], [4], 'drops the least important avoid first: never twice in a row');
  assert.deepEqual([...many({ n: 1, riwaya: 1, playable: (url) => url.includes('/r3/') })], [3], 'offline: only saved audio');
  assert.equal(Q.pickReciter(cat, { n: 1, riwaya: 1, playable: () => false, rnd }), null, 'nothing can play it');
  assert.equal(Q.pickReciter(cat, { n: 18, riwaya: 2, rnd }), null);
  assert.equal(Q.pickReciter(cat, { n: 18, riwaya: 'all', rnd }) !== null, true, "'all' takes any riwayah");

  const missing = Q.rollLoop(cat, [36, 18, 1], { riwaya: 2, rnd });
  assert.deepEqual([missing.ids.map(id => +id.split(':')[1]), missing.missing], [[36, 1], [18]], 'a surah nobody can play is left out and named');
  assert.deepEqual(Q.rollLoop(cat, [18, 36], { riwaya: 1, favR: [1], rnd }).fellBack, [36]);

  // the acceptance case: 3 surahs, 4 favorites, looped twice, many times over
  for (let k = 0; k < 200; k++) {
    const opts = { riwaya: 1, favR: [1, 2, 3, 4], rnd };
    const a = Q.rollLoop(cat, [1, 2, 3], opts), b = Q.rollLoop(cat, [1, 2, 3], opts, Q.loopMemory(a.ids));
    const played = [...a.ids, ...b.ids].map(who);
    assert.ok(played.every((r, i) => i === 0 || r !== played[i - 1]), 'never the same reciter twice in a row');
    assert.ok([0, 1, 2].every(i => played[i] !== played[i + 3]), 'no surah gets the same reciter on both loops');
    assert.ok(played.every(r => r <= 4), 'all from favorites');
  }
  const one = Q.rollLoop(cat, [36], { riwaya: 1, rnd }, Q.loopMemory(['50:36']));
  assert.deepEqual(one.ids, ['50:36'], 'one eligible reciter: it repeats rather than stopping');

  // Other reciter: a round through the favorites, in A to Z order
  const next = (from, o) => Q.nextReciter(cat, { n: 18, riwaya: 1, from, ...o });
  let at = 1; const round = [1, 2, 3, 4].map(() => (at = next(at, { favR: [3, 1] }).reciterId));
  assert.deepEqual(round, [3, 1, 3, 1], 'cycles the favorites, never a stranger');
  assert.equal(next(2, { favR: [3, 1] }).reciterId, 1, 'from a reciter who is not a favorite: the first favorite');
  assert.equal(next(1, { favR: [3, 1], playable: (u) => !u.includes('/r3/') }).reciterId, 1, 'a favorite that cannot play is skipped (offline)');
  const out = Q.nextReciter(cat, { n: 36, riwaya: 'all', favR: [1, 2], from: 5 });
  assert.deepEqual([out.reciterId, out.fellBack], [6, true], 'no favorite has it: anyone, A to Z, and say so');
  assert.equal(next(1, { favR: [] }).reciterId, 2, 'no favorites at all: everyone in turn');
  assert.equal(Q.nextReciter(cat, { n: 18, riwaya: 2, from: 1 }), null, 'nobody has it');

  // surah playlists: surah numbers and a riwayah, no reciters
  let lists = Q.addSurahList([], ' Juz Amma ', 1, 'pz1');
  assert.deepEqual(lists, [{ id: 'pz1', name: 'Juz Amma', kind: 'surahs', riwaya: 1, surahs: [] }]);
  lists = Q.addToList(Q.addToList(Q.addToList(Q.addToList(lists, 'pz1', 114), 'pz1', 112), 'pz1', 114), 'pz1', 115);
  assert.deepEqual(lists[0].surahs, [114, 112], 'no repeats, nothing past 114');
  assert.deepEqual(Q.addToList(lists, 'pz1', '102:1')[0].surahs, [114, 112], 'a track is not a surah number');
  assert.deepEqual(Q.moveInList(lists, 'pz1', 0, 1)[0].surahs, [112, 114]);
  assert.deepEqual(Q.setListOrder(lists, 'pz1', [112, 114])[0].surahs, [112, 114]);
  assert.deepEqual(Q.removeFromList(lists, 'pz1', 114)[0].surahs, [112]);
  assert.deepEqual(Q.addToList(Q.addList([], 'Old', 'pa1'), 'pa1', 1)[0].tracks, [], 'a reciter playlist still takes tracks only');
  assert.deepEqual(Q.setSurahs(lists, 'pz1', [1, 112, 1, 200])[0].surahs, [1, 112], 'the picker sets the surahs, cleaned');
  assert.deepEqual(Q.setSurahs(Q.addList([], 'Old', 'pa1'), 'pa1', [1])[0], { id: 'pa1', name: 'Old', tracks: [] }, 'not on a reciter playlist');
  assert.equal(Q.setListRiwaya(lists, 'pz1', 2)[0].riwaya, 2);
  assert.equal(Q.setListRiwaya(lists, 'pz1', 'x')[0].riwaya, 1, 'only a riwayah id');
  const st = Q.cleanStore({ lists: [{ id: 'pz1', name: 'J', kind: 'surahs', riwaya: 2, surahs: [1, 1, 0, 'x', 114] }, { id: 'pz2', name: 'K', kind: 'surahs', riwaya: 'bad' }, { id: 'pa1', name: 'Old', tracks: ['102:1'] }],
    last: { id: '10:1', t: 3, queue: ['10:1', '20:2'], random: { surahs: [1, 2, 999], riwaya: 1 } } });
  assert.deepEqual(st.lists, [{ id: 'pz1', name: 'J', kind: 'surahs', riwaya: 2, surahs: [1, 114] }, { id: 'pz2', name: 'K', kind: 'surahs', riwaya: null, surahs: [] }, { id: 'pa1', name: 'Old', tracks: ['102:1'] }]);
  assert.deepEqual(st.last.random, { surahs: [1, 2], riwaya: 1 }, 'random play is kept for after a reload');
  assert.equal(Q.cleanStore({ last: { id: '10:1', random: 'junk' } }).last.random, undefined);
}
console.log('random reciters ok');

// CSP reports: both browser formats are read, other report types are skipped
{
  const { summarize, onRequestPost } = await import('../functions/api/csp-report.js');
  const post = (body) => onRequestPost({ request: new Request('https://x.test/api/csp-report', { method: 'POST', body }) });
  const lines = [], log = console.log; console.log = (...a) => lines.push(a.join(' '));
  const report = { 'csp-report': { 'document-uri': 'https://x/', 'violated-directive': 'script-src' } };
  assert.equal((await post(JSON.stringify(Array.from({ length: 9 }, () => ({ type: 'csp-violation', body: { documentURL: 'https://x/' } }))))).status, 204);
  assert.equal(lines.length, 5, 'at most 5 log lines per report');
  assert.equal((await post(JSON.stringify(report))).status, 204);
  assert.equal((await post('x'.repeat(20000))).status, 413, 'a body over 16 KB is refused while it is read');
  assert.equal((await post('not json')).status, 400);
  console.log = log;
  assert.deepEqual(summarize({ 'csp-report': { 'document-uri': 'https://x/', 'violated-directive': 'script-src', 'blocked-uri': 'inline' } }),
    [{ page: 'https://x/', directive: 'script-src', blocked: 'inline', where: '' }]);
  assert.deepEqual(summarize([{ type: 'deprecation', body: {} }, { type: 'csp-violation', body: { documentURL: 'https://x/iqama/', effectiveDirective: 'media-src', blockedURL: 'https://y/a.mp3', sourceFile: 'https://x/iqama/app.js', lineNumber: 9 } }]),
    [{ page: 'https://x/iqama/', directive: 'media-src', blocked: 'https://y/a.mp3', where: 'https://x/iqama/app.js:9' }]);
  assert.deepEqual(summarize(null), []);
}
console.log('csp reports ok');

// Brightness: bright by day, the chosen night level after Isha (or Maghrib) until sunrise; a hand-picked level lasts until the next switch
{
  const { isNight, dimLevel } = await import('../logic.js');
  const rows = [324, 702, 861, 1002, 1080].map((adhan, i) => ({ key: PRAYERS[i], adhan }));
  assert.deepEqual([300, 500, 1010, 1085].map(m => isNight(m, rows, 402, 'isha')), [true, false, false, true]);
  assert.deepEqual([1010, 1085].map(m => isNight(m, rows, 402, 'maghrib')), [true, true]);
  assert.equal(isNight(1300, rows, 402, 'off'), false);
  const s = { autoDim: 'isha', nightLevel: 3, level: 1 };
  assert.deepEqual([dimLevel(s, false), dimLevel(s, true)], [1, 3], 'By day is the day level, At night the night level');
  assert.equal(dimLevel(s, true, { level: 0, night: true }), 0, 'a level picked at night holds for that night');
  assert.equal(dimLevel(s, false, { level: 0, night: true }), 1, 'and ends at sunrise');
  assert.equal(dimLevel({ ...s, autoDim: 'off' }, true), 1, 'At night: Same as by day');
  assert.equal(dimLevel({ ...s, nightLevel: 4 }, true), 4, 'Black (no light)');
  const { fmtMins } = await import('../logic.js');
  assert.deepEqual([fmtMins(1286), fmtMins(60), fmtMins(59.2), fmtMins(0), fmtMins(3900)], ['22m', '1m', '1m', '0m', '1h 05m'], 'Show seconds off: whole minutes, rounded up');
}
console.log('brightness ok');

// Hijri date (Umm al-Qura) with a day shift, and adhan offsets
{
  const { hijri, cleanTune } = await import('../logic.js');
  assert.equal(hijri(2026, 2, 18), '1 Ramadan 1447');
  assert.equal(hijri(2026, 2, 18, -1), '29 Shaban 1447'); // Shaban 1447 has 29 days in Umm al-Qura
  assert.equal(hijri(2026, 3, 20), '1 Shawwal 1447');
  assert.deepEqual(cleanTune({ fajr: 2, dhuhr: 31, asr: 'x', isha: -3 }), { fajr: 2, dhuhr: 0, asr: 0, maghrib: 0, isha: -3 });
}
console.log('hijri and offsets ok');

// The Hijri day can begin at the Maghrib adhan
{
  const { hijriNow } = await import('../logic.js');
  assert.equal(hijriNow(2026, 2, 17, 0, true, 1000, 1060), '29 Shaban 1447', 'before Maghrib');
  assert.equal(hijriNow(2026, 2, 17, 0, true, 1061, 1060), '1 Ramadan 1447', 'after Maghrib the evening is the next Hijri day');
  assert.equal(hijriNow(2026, 2, 17, 0, false, 1061, 1060), '29 Shaban 1447', 'off: midnight');
}
console.log('hijri at maghrib ok');

// Ramadan line: days until it begins, the day during it, nothing for a browser without the Islamic calendar
{
  const { ramadan, ramadanText } = await import('../logic.js');
  assert.deepEqual(ramadan(2026, 2, 17), { days: 1 }, '29 Shaban 1447: Ramadan begins tomorrow');
  assert.equal(ramadanText(ramadan(2026, 2, 17)), 'Ramadan begins tomorrow');
  assert.deepEqual(ramadan(2026, 2, 18), { day: 1 });
  assert.deepEqual(ramadan(2026, 3, 19), { day: 30 }, 'last day of Ramadan 1447');
  assert.deepEqual(ramadan(2026, 3, 20), { days: 325 }, '1 Shawwal 1447: counting from the day after Eid');
  assert.deepEqual(ramadan(2026, 12, 1), { days: 69 }, 'Ramadan 1448 begins on 8 Feb 2027');
  assert.deepEqual(ramadan(2026, 2, 17, 1), { day: 1 }, 'a day later for local sighting');
  assert.equal(ramadanText({ days: 69 }), 'Ramadan in 69 days');
  assert.equal(ramadanText({ day: 12 }), 'Ramadan, day 12');
  assert.equal(ramadanText(null), '');
}
console.log('ramadan countdown ok');

// Eid al-Fitr: 1 Shawwal 1448 is Tue 9 Mar 2027; the Eid salahs count down on Eid morning, numbered when there are several
{
  const { shawwalDay, eidNext, prevEventAt } = await import('../logic.js');
  assert.equal(shawwalDay(2027, 3, 9), 1, 'Eid al-Fitr 1448');
  assert.equal(shawwalDay(2027, 3, 8), 0, '29 Ramadan');
  assert.equal(shawwalDay(2027, 3, 8, 1), 1, 'the day before Eid: tomorrow is Eid');
  assert.equal(shawwalDay(2027, 3, 13), 5);
  const dhuhr = { key: 'dhuhr', kind: 'adhan', at: 729 };
  assert.deepEqual(eidNext(dhuhr, 440, [480, 570]), { key: 'eid', kind: '', at: 480, times: [480, 570], prev: undefined, n: 1, of: 2 });
  assert.equal(eidNext(dhuhr, 500, [480, 570]).n, 2, 'after the first, the second');
  assert.equal(eidNext(dhuhr, 600, [480, 570]), dhuhr, 'after the last Eid salah: Dhuhr');
  assert.equal(eidNext(dhuhr, 440, [480]).of, undefined, 'one Eid salah is not numbered');
  assert.equal(eidNext({ key: 'sunrise', kind: '', at: 400 }, 380, [480]).key, 'sunrise', 'sunrise comes first');
  const rows = [{ key: 'fajr', adhan: 305, iqama: 360 }];
  assert.equal(prevEventAt(rows, eidNext(dhuhr, 440, [480, 570]), 380), 380, 'the first counts from sunrise');
  assert.equal(prevEventAt(rows, eidNext(dhuhr, 500, [480, 570]), 380), 480, 'the second from the first');
  const { EID } = await import('../ramadan-texts.js');
  const { SETS } = await import('../adhkar.js');
  assert.equal(SETS.takbir.items.length, 2);
  assert.ok(EID.ayah.ar.startsWith('وَلِتُكۡمِلُواْ') && EID.ayah.ar.endsWith('تَشۡكُرُونَ'), 'Quran 2:185, its close, from the King Fahd Complex text');
  for (const t of Object.values(EID)) assert.ok(t.en && t.ref, 'every Eid text has its English and source');
}
console.log('eid ok');

// Qibla: direction and distance to the Kaaba, the turn from a compass heading, and the compass point named
{
  const { qibla, turnTo, pointOf } = await import('../logic.js');
  const nj = qibla({ lat: 40.388, lng: -74.548 });
  assert.equal(Math.round(nj.deg), 58, 'Monmouth Junction: 58 degrees');
  assert.ok(Math.abs(nj.km - 10364) < 15, 'about 10,364 km');
  assert.equal(Math.round(qibla({ lat: 51.5074, lng: -0.1278 }).deg), 119, 'London');
  assert.equal(Math.round(qibla({ lat: -33.8688, lng: 151.2093 }).deg), 277, 'Sydney turns left');
  assert.equal(Math.round(qibla({ lat: 24.4672, lng: 39.6111 }).deg), 176, 'Madinah faces south');
  assert.equal(turnTo(58, 20), 38);
  assert.equal(turnTo(58, 100), -42);
  assert.equal(turnTo(10, 350), 20, 'across north');
  assert.equal(turnTo(350, 10), -20);
  assert.equal(pointOf(58), 'northeast');
  assert.equal(pointOf(119), 'southeast');
  assert.equal(pointOf(350), 'north');
}
console.log('qibla ok');

// Ramadan countdown: Suhoor ends at Imsak (or at Fajr), Iftar at the Maghrib adhan, everything else unchanged
{
  const { fastNext, ramadanNext } = await import('../logic.js');
  const t = { suhoor: 318, iftar: 1060, taraweeh: 1220, suhoor2: 317 };
  assert.deepEqual([0, 318, 1060, 1220].map(n => ramadanNext(n, t).key), ['suhoor', 'iftar', 'taraweeh', 'suhoor'], 'card: each phase');
  assert.equal(ramadanNext(1300, t).at, 317 + 1440, 'card: tomorrow’s Suhoor');
  assert.equal(ramadanNext(1100, { ...t, taraweeh: null, suhoor2: null }), null, 'card: Eid eve, nothing left');
  const fajr = { key: 'fajr', kind: 'adhan', at: 341 };
  assert.deepEqual(fastNext(fajr, 300, 10), { key: 'suhoor', kind: '', at: 331, fajr: 341 });
  assert.deepEqual(fastNext(fajr, 335, 10), fajr, 'between Imsak and the Fajr adhan: the fast has begun');
  assert.deepEqual(fastNext(fajr, 300, 0), { ...fajr, suhoor: true }, 'Suhoor ends at Fajr');
  const late = { key: 'fajr', kind: 'adhan', at: 341 + 1440 };
  assert.equal(fastNext(late, 1300, 10).at, 331 + 1440, 'after Isha: tomorrow');
  assert.deepEqual(fastNext({ key: 'maghrib', kind: 'adhan', at: 992 }, 900, 10), { key: 'maghrib', kind: 'adhan', at: 992, iftar: true });
  const asr = { key: 'asr', kind: 'iqama', at: 885 };
  assert.equal(fastNext(asr, 870, 10), asr);
}
console.log('fast countdown ok');

// Ramadan tab: the season, and the nightly reading spread by quarter-hizb, with the masjid's own nights kept
{
  const { ramadanSeason, readingPlan, ayahId, ayahOf, juzOf } = await import('../logic.js');
  assert.deepEqual(ramadanSeason(2027, 1, 24), { days: 15 }, '15 days before: the tab appears');
  assert.equal(ramadanSeason(2027, 1, 23), null, '16 days before: not yet');
  assert.deepEqual(ramadanSeason(2027, 2, 19), { day: 12 });
  assert.deepEqual(ramadanSeason(2027, 3, 9), { after: 1, last: 29 }, 'Eid, after a 29-day Ramadan');
  assert.deepEqual(ramadanSeason(2027, 3, 10), { after: 2, last: 29 });
  assert.equal(ramadanSeason(2027, 3, 11), null);
  assert.equal(ayahId(1, 1), 1); assert.equal(ayahId(2, 1), 8); assert.equal(ayahId(114, 6), 6236);
  assert.deepEqual(ayahOf(8), [2, 1]); assert.deepEqual(ayahOf(6236), [114, 6]); assert.deepEqual(ayahOf(ayahId(17, 98)), [17, 98]);
  assert.equal(juzOf(1), 1); assert.equal(juzOf(ayahId(2, 142)), 2); assert.equal(juzOf(6236), 30);
  for (const finish of [20, 27, 29, 30]) {
    const plan = readingPlan(finish);
    assert.equal(plan.length, finish, `${finish} nights`);
    assert.equal(plan[0].from, 1); assert.equal(plan[finish - 1].to, 6236, 'the whole Quran');
    for (let i = 1; i < finish; i++) assert.equal(plan[i].from, plan[i - 1].to + 1, 'no gaps or overlaps');
    const { QUARTERS } = await import('../quran-data.js'), qs = plan.map(p => QUARTERS.filter(a => a >= p.from && a <= p.to).length);
    assert.ok(Math.max(...qs) - Math.min(...qs) <= 1, `even by quarter-hizb: ${qs.join(' ')}`);
  }
  assert.deepEqual(readingPlan(30)[0], { n: 1, from: 1, to: ayahId(2, 141) }, 'night 1 of 30 is juz 1');
  const own = readingPlan(27, { 3: [readingPlan(27)[2].from, ayahId(4, 23)] });
  assert.equal(own[2].own, true); assert.equal(own[3].from, ayahId(4, 24), 'the night after goes on from it');
  assert.equal(own[26].to, 6236, 'and the rest still finish on night 27');
  assert.equal(readingPlan(27, { 3: [5, 4] })[2].own, undefined, 'a bad range is ignored');
}
console.log('ramadan tab ok');

// A dhikr count belongs to the day from one Fajr to the next
{
  const { countDay } = await import('../logic.js');
  assert.equal(countDay(2026, 11, 26, 600, 324), '2026-11-26', 'after Fajr: today');
  assert.equal(countDay(2026, 11, 27, 120, 325), '2026-11-26', 'after midnight, before Fajr: still the day before');
  assert.equal(countDay(2026, 3, 1, 100, 330), '2026-02-28', 'across a month');
  assert.equal(countDay(2027, 1, 1, 200, 400), '2026-12-31', 'across a year');
  assert.equal(countDay(2026, 11, 26, 324, 324), '2026-11-26', 'at the Fajr adhan the new day starts');
}
console.log('count day ok');
// Adhkar categories: every chapter in exactly one, and no category empty
{
  const seen = HISN_CATS.flatMap(c => c[3]).sort((x, y) => x - y);
  assert.deepEqual(seen, HISN.map(h => h[0]));
  assert.ok(HISN_CATS.every(c => c[3].length > 0 && c[1] && c[2]));
  assert.equal(new Set(HISN_CATS.map(c => c[0])).size, HISN_CATS.length);
  console.log('adhkar categories ok');
}
{ // After the Isha iqama the sheet shows tomorrow; the clock and countdown stay on real time
  const { renderTimes: rt } = await import('../clocks.js');
  const mk = (f) => [['fajr', f, 360], ['dhuhr', 712, 750], ['asr', 871, 885], ['maghrib', 1001, 1001], ['isha', 1085, 1200]].map(([key, adhan, iqama]) => ({ key, adhan, iqama }));
  const todayRows = mk(328), tmrw = mk(329), now = 21 * 60 + 50, next = nextEvent(todayRows, 329, now);
  const base = { sec: now * 60 + 30, left: (1440 + 329 - now) * 60 - 30, now, rows: todayRows, sunrise: 410, next, tomorrowFajr: tmrw[0], card: null };
  const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const late = txt(rt({ ...base, ahead: { rows: tmrw, sunrise: 411 } }));
  assert.match(late, /Tomorrow/, 'corner says Tomorrow');
  assert.match(late, / 5:29 /, 'table has tomorrow’s Fajr');
  assert.doesNotMatch(late, / 5:28 /, 'and not today’s');
  assert.match(late, /9:50/, 'big clock is still now');
  assert.match(late, /7 h 39 m/, 'countdown unchanged');
  assert.match(late, /Adhan 5:29 AM tomorrow/);
  assert.match(late, /Sunrise 6:51 AM/, 'tomorrow’s sunrise');
  assert.match(rt({ ...base, ahead: { rows: tmrw, sunrise: 411 } }), /is-next[^>]*>Fajr/, 'Fajr is the next prayer');
  const early = txt(rt(base));
  assert.doesNotMatch(early, /Tomorrow/, 'without ahead the sheet is today’s');
  // Thursday night: Friday's sheet carries Jumu'ah
  const fri = txt(rt({ ...base, ahead: { rows: fridayRows(tmrw, 'Fri', [720, 790]), sunrise: 411 } }));
  assert.match(fri, /Jumu’ah/);
  console.log('tomorrow sheet ok');
}
{ // A default iqama (the visitor's "minutes after adhan" for prayers with no known time) is labelled default
  const { renderTimes: rt } = await import('../clocks.js');
  const rows = [['fajr', 328, 338], ['dhuhr', 712, 722], ['asr', 871, 881], ['maghrib', 1001, 1011], ['isha', 1085, 1095]].map(([key, adhan, iqama]) => ({ key, adhan, iqama, def: true }));
  const h = rt({ sec: 300 * 60, left: 28 * 60, now: 300, rows, sunrise: 410, next: nextEvent(rows, 329, 300), tomorrowFajr: rows[0], card: null });
  assert.equal((h.match(/sh-def">default/g) || []).length, 5, 'every default iqama in the table is labelled');
  assert.match(h.replace(/<[^>]+>/g, ''), /Iqama 5:38 AM \(default\)/, 'and the line beside the countdown');
  console.log('default iqama ok');
}

// Quran artwork: Arabic surah names, colours that stay readable, and the drawings themselves
{
  const A = await import('../quran-art.js');
  assert.equal(A.SURAH_AR.length, 114, 'an Arabic name for every surah');
  assert.equal(A.SURAH_AR[17], 'الكهف'); assert.equal(A.SURAH_AR[113], 'الناس');
  const lum = (hex) => { const c = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  for (const ink of A.ART_INKS) assert.ok((lum(A.ART_PAPER) + 0.05) / (lum(ink) + 0.05) >= 4.5, `paper reads on ${ink}`);
  assert.equal(A.artColor('Mishary Alafasy'), A.artColor('mishary alafasy'), 'a reciter keeps one colour');
  assert.ok(A.ART_INKS.includes(A.artColor('')) && A.ART_INKS.includes(A.artColor('Maher Al-Muaiqly')));
  assert.equal(new Set(['Mishary Alafasy', 'Abdulbasit Abdulsamad', 'Maher Al Meaqli', 'Saad Al-Ghamdi', 'Yasser Al-Dosari', 'Ahmad Al-Ajmy'].map(A.artColor)).size > 2, true, 'reciters are spread over the colours');
  assert.deepEqual(A.initial('Mishary Alafasy', 'مشاري العفاسي'), { ch: 'م', arabic: true });
  assert.deepEqual(A.initial('Mishary Alafasy', ''), { ch: 'M', arabic: false });
  assert.deepEqual(A.initial('', null), { ch: '#', arabic: false });
  const t = A.tileArt({ reciter: 'A <b> & "c"' });
  assert.ok(!t.includes('<b>') && t.includes('&lt;b&gt; &amp; &quot;c&quot;'), 'names are escaped');
  const s = A.starArt({ n: 18, reciter: 'Mishary Alafasy', title: '18. Al-Kahf' });
  assert.ok(s.startsWith('<svg') && s.endsWith('</svg>') && s.includes('الكهف') && s.includes('>18<') && s.includes('aria-label="18. Al-Kahf, Makki, Mishary Alafasy"'));
  assert.ok(!A.starArt({ n: 0 }).includes('direction="rtl"'), 'no name for a surah that does not exist');
  assert.deepEqual(A.arNames({ reciters: [{ id: '5', name: ' ماهر ' }, { id: 'x', name: 'y' }, { id: 6 }] }), { 5: 'ماهر' });
  assert.deepEqual(A.arNames(null), {});
  assert.equal([...Array(114)].filter((_, k) => !A.isMakki(k + 1)).length, 28, '28 Madani surahs');
  assert.ok(A.isMakki(18) && !A.isMakki(2) && !A.isMakki(110) && A.isMakki(1));
  assert.equal(A.isMakki(2, true), true, "mp3quran's flag wins when it is known");
  assert.ok(s.includes('Makki · مكية') && A.starArt({ n: 2 }).includes('Madani · مدنية'), 'the card says Makki or Madani');
  const cv = A.starArt({ n: 18, reciter: 'Mishary Alafasy', cover: true });
  const lowest = Math.max(...[...cv.matchAll(/<text[^>]* y="([\d.]+)"/g)].map(m => +m[1]));
  assert.ok(lowest <= 108, 'the cover keeps the foot clear for the timeline');
  assert.equal(A.paintingOf(18), 'art/kaaba.webp'); assert.equal(A.paintingOf(2), 'art/nabawi.webp'); assert.equal(A.paintingOf(2, true), 'art/kaaba.webp');
  assert.ok(A.paintedArt({ n: 110 }).includes('art/nabawi.webp') && A.paintedArt({ n: 110 }).includes('مدنية'));
  const fs = await import('node:fs');
  for (const f of ['art/kaaba.webp', 'art/nabawi.webp']) assert.ok(fs.statSync(new URL('../' + f, import.meta.url)).size < 120000, `${f} stays small`);
  console.log('quran art ok');
}

// Addresses: each Settings section has its own, so Back steps through them; the old #alerts still opens Alerts
assert.deepEqual(parseAddress('#settings/display'), { tab: 'settings', sub: 'look' }); // the old address
assert.deepEqual(parseAddress('#settings/ramadan'), { tab: 'settings', sub: 'ramadan' });
// Silence the phone for salah: around each iqama; Jumu'ah from its khutbah; off, a prayer left out, or no iqama: nothing
{
  const s = cleanSilence({ on: true, before: '3', after: 99, prayers: { asr: false } });
  assert.deepEqual([s.mode, s.before, s.after, s.jumuah], ['silent', 3, 60, 45]); // after: at most 60
  const rows = [{ key: 'fajr', iqama: 360 }, { key: 'sunrise', iqama: null }, { key: 'dhuhr', iqama: 780, jumuah: [780, 840] }, { key: 'asr', iqama: 900 }, { key: 'isha', iqama: null }];
  assert.deepEqual(silenceWindows(rows, s), [[357, 420], [777, 825]]);
  assert.deepEqual(silenceWindows(rows, cleanSilence({ on: false })), []);
  assert.deepEqual(cleanSilence(null), cleanSilence({}));
}
assert.deepEqual(parseAddress('#settings'), { tab: 'settings', sub: null });
assert.deepEqual(parseAddress('#settings/nope'), { tab: 'settings', sub: null }, 'an unknown section is ignored');
assert.deepEqual(parseAddress('#alerts'), { tab: 'settings', sub: 'alerts' }, 'the old address');
assert.deepEqual(parseAddress('#month/x'), { tab: 'month', sub: null }, 'only Settings has sections');
assert.deepEqual(parseAddress(''), { tab: '', sub: null });
assert.equal(addressOf('settings', 'iqama'), 'settings/iqama');
assert.equal(addressOf('month', 'iqama'), 'month');

// Typed masjids: all five rules or not kept, unsafe links and odd values dropped (also from a restored backup)
{
  const { cleanMasjids } = await import('../logic.js');
  const five = { fajr: '05:45', dhuhr: '13:30', asr: '15:00', maghrib: '+5', isha: '20:00' };
  const [a, ...rest] = cleanMasjids([{ name: ' Al-Noor ', url: 'javascript:alert(1)', iqama: five, jumuah: ['13:15', 'x'], typed: 'soon' }, { name: 'Partial', iqama: { fajr: '05:45' } }, { name: 'Bad', iqama: { ...five, maghrib: '+500' } }, null]);
  assert.deepEqual(a, { name: 'Al-Noor', url: '', iqama: five, jumuah: ['13:15'], typed: '' });
  assert.equal(rest.length, 0);
}

// The calendar feed: settings from the link are checked, and each prayer runs from its adhan to its iqama as the app says
{
  const { readConfig, calendar, DAYS } = await import('../functions/_lib/ics.js');
  const { dayRows } = await import('../daytimes.js');
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.equal(readConfig('not base64!'), null);
  assert.equal(readConfig(enc({ lat: 99, lng: 0, zone: 'UTC' })), null);
  assert.equal(readConfig(enc({ lat: 40, lng: -74, zone: 'Not/AZone' })), null);
  const c = readConfig(enc({ lat: 40.4, lng: -74.5, zone: 'America/New_York', method: 'Bogus', iq: { asr: '+10', isha: '20:15', fajr: 'x<y' }, jm: ['13:15', '14:15'], rm: true, sk: 10 }));
  assert.equal(c.method, 'ISNA'); assert.deepEqual(c.iqama, { asr: '+10', isha: '20:15' });
  const now = Date.UTC(2026, 11, 10, 15); // Thu 10 Dec 2026, New York
  const ics = calendar(c, null, now);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, DAYS * 5); // no Ramadan in this month: five a day
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'lines folded at 75 bytes');
  const asr = dayRows(c, 2026, 12, 10, null).rows[2];
  const at = (min) => new Date(wallMs(2026, 12, 10, min, 'America/New_York')).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes(`UID:20261210-asr@iqamahub.app`) && unfolded.includes(`DTSTART:${at(asr.adhan)}`) && unfolded.includes(`DTEND:${at(asr.adhan + 10)}`), 'Asr from adhan to iqama');
  assert.ok(unfolded.includes('UID:20261211-dhuhr@iqamahub.app') && unfolded.includes('SUMMARY:Jumu’ah · الجمعة'), 'Friday is Jumu’ah');
  assert.ok(unfolded.includes('Khutbah 1:15 PM\\, 2:15 PM'), 'khutbah times, commas escaped');
  const rmz = calendar(c, null, Date.UTC(2027, 1, 15, 15)); // mid-Ramadan 1448: Suhoor and Iftar
  assert.ok(rmz.includes('Suhoor ends · السحور') && rmz.replace(/\r\n /g, '').includes('SUMMARY:Maghrib and Iftar'), 'Ramadan days');
  // More times: nothing extra until turned on, then each item as its own event, alarms only for alerts and reminders
  const more = calendar(readConfig(enc({ lat: 40.4, lng: -74.5, zone: 'America/New_York', x: { tahajjud: true, midnight: true, ishraq: true, zawal: true, noPrayer: true }, on: ['tahajjud', 'sunrise', 'fastmt', 'fastwhite', 'kahf'] })), null, now).replace(/\r\n /g, '');
  const events = more.split('BEGIN:VEVENT').slice(1), of = (id) => events.filter(e => e.includes(`-x-${id}@`));
  for (const id of ['tahajjud', 'midnight', 'ishraq', 'nop-sunrise', 'nop-zawal', 'nop-sunset', 'sunrise']) assert.equal(of(id).length, DAYS, id);
  for (const id of ['tahajjud', 'sunrise', 'kahf', 'fastmt']) assert.ok(of(id).length && of(id).every(e => e.includes('BEGIN:VALARM')), `${id} rings`);
  for (const id of ['midnight', 'ishraq', 'nop-zawal']) assert.ok(of(id).every(e => !e.includes('BEGIN:VALARM')), `${id} is silent`);
  assert.ok(!ics.includes('-x-'), 'nothing extra when off');
  // far north in midsummer some prayers have no time: the feed leaves those out instead of failing
  const north = calendar(readConfig(enc({ lat: 69.6, lng: 19, zone: 'Europe/Oslo', rm: true, x: { tahajjud: true, midnight: true, ishraq: true, zawal: true, noPrayer: true }, on: ['tahajjud', 'sunrise', 'fastmt', 'fastwhite', 'kahf'] })), null, Date.UTC(2027, 5, 20));
  assert.match(north, /BEGIN:VEVENT/); assert.ok(!north.includes('NaN'));
}

// Each prayer's weather for the timetable: the hour of its adhan, today's hours for today, the next day's for tomorrow
{
  const { rowsWeather } = await import('../logic.js');
  const rows = [{ key: 'fajr', adhan: 349 }, { key: 'asr', adhan: 854 }, { key: 'isha', adhan: 1193 }];
  const day = [{ today: true, min: 300, temp: 29.4, code: 0 }, { today: true, min: 840, temp: 47.6, code: 2 }];
  const w = rowsWeather(rows, day, [], false, 430);
  assert.deepEqual([w.fajr.temp, w.fajr.night, w.asr.temp, w.asr.night, 'isha' in w], [29, true, 48, false, false]);
  const t = rowsWeather(rows, day, [{ today: true, min: 840, temp: 50, code: 2 }, { today: false, min: 300, temp: 20, code: 3 }], true, 430);
  assert.deepEqual(Object.keys(t), ['fajr']); assert.equal(t.fajr.temp, 20);
}

// Hisn al-Muslim text: brackets in the source are cleaned without losing the repeat count
{
  const { tidy } = await import('../logic.js');
  assert.equal(tidy('((سُبْحَانَ اللَّهِ)) (مائة مرَّةٍ).'), 'سُبْحَانَ اللَّهِ (مائة مرَّةٍ).');
  assert.equal(tidy('(In the name of Allah.’(three times))'), 'In the name of Allah.’(three times)');
  assert.equal(tidy('(How perfect Allah is and I praise Him.)(one hundred times)'), 'How perfect Allah is and I praise Him. (one hundred times)');
  console.log('hisn brackets ok');
}

// More times: 22 Dec 2026, Monmouth Junction (Fajr 5:57 next day, sunrise 7:18, noon 11:57, Maghrib 4:36 PM)
{
  const { cleanExtra, extraTimes, EXTRA_DEFAULT, fmt } = await import('../logic.js');
  assert.deepEqual(cleanExtra(undefined), EXTRA_DEFAULT, 'all off by default');
  assert.equal(cleanExtra({ zawalMin: 99 }).zawalMin, 10);
  const day = { sunrise: 438, noon: 717, sunset: 996, maghrib: 996, nextFajr: 357, now: 1060 };
  assert.deepEqual(extraTimes(EXTRA_DEFAULT, day), []);
  const all = cleanExtra({ tahajjud: true, midnight: true, ishraq: true, zawal: true, noPrayer: true });
  const show = (list) => list.map(x => x.times.map(t => t.map(fmt).join('-')).join(' '));
  assert.deepEqual(show(extraTimes(all, day)), ['7:33 AM', '11:17 PM', '1:30 AM', '7:18 AM-7:33 AM 11:47 AM-11:57 AM 4:21 PM-4:36 PM']);
  const early = extraTimes(all, { ...day, nightShift: -1440, now: 100 }); // 1:40 AM: last night's Tahajjud has begun
  assert.deepEqual([early[2].past, early[0].past], [true, false]);
  console.log('more times ok');
}

// More times alerts: Tahajjud at the same minute as the time shown, sunrise, both silent until turned on
{
  const { extraAlertRows, alertMoments, fmt, cleanWake, wakeMinute } = await import('../logic.js');
  assert.deepEqual(cleanWake(undefined), { on: false, min: 60, sound: 'beep', snooze: 5 });
  assert.equal(wakeMinute(996, 357, 60), 297, 'an hour before Fajr');
  assert.equal(wakeMinute(1200, 200, 240), 53, 'a short night: not before the last third');
  const rows = extraAlertRows(996, 357, 438); // Maghrib the evening before, this date's Fajr and sunrise
  assert.equal(fmt(rows[0].adhan), '1:30 AM');
  const on = { on: true, adhan: { on: true, type: 'beep' } };
  assert.deepEqual(alertMoments(rows, { tahajjud: on, sunrise: on }).map(a => [a.key, a.sec, a.type]), [['tahajjud', 90 * 60, 'beep'], ['sunrise', 438 * 60, 'beep']]);
  assert.deepEqual(alertMoments(rows, { tahajjud: { ...on, on: false } }), []);
  console.log('more times alerts ok');
}

// Fasting and Friday reminders: the evening before, never on the days fasting is not allowed or in Ramadan
{
  const { reminderRows, hijriParts } = await import('../logic.js');
  const on = () => true, day = (y, m, d, o = {}) => reminderRows(y, m, d, { fajr: 357, isha: 1100, kahfMin: 30, on, ...o });
  const keys = (r) => r.map(x => x.key);
  const eves = []; // every eve of a year with its Hijri tomorrow
  for (let i = 0; i < 355; i++) { const t = new Date(Date.UTC(2027, 0, 1 + i)), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate(); eves.push({ h: hijriParts(y, m, d, 1), wd: (t.getUTCDay() + 1) % 7, y, m, d, r: day(y, m, d) }); }
  for (const { h: [hd, hm], wd, r } of eves) {
    const banned = hm === 9 || (hm === 10 && hd === 1) || (hm === 12 && hd >= 10 && hd <= 13);
    const want = banned ? null : hd >= 13 && hd <= 15 ? 'fastwhite' : wd === 1 || wd === 4 ? 'fastmt' : null;
    assert.equal(r.find(x => x.key.startsWith('fast'))?.key ?? null, want, `${hd}/${hm}`);
    assert.equal(r.some(x => x.key === 'kahf'), wd === 6);
  }
  const fri = day(2026, 12, 25);
  assert.deepEqual(keys(fri).includes('kahf') && fri[0].adhan, 387);
  assert.equal(day(2026, 12, 23, { on: () => false }).length, 0);
  console.log('reminders ok');
}

// The Android app's player standing in for the Quran tab's <audio> (quran-native.js)
{
  const { nativeAudio } = await import('../quran-native.js');
  const sent = [], events = [];
  let q = { queue: [{ id: '1:1', url: 'u1' }, { id: '1:2', url: 'u2' }], at: 0, pos: 7000, repeat: 'all' };
  const a = nativeAudio({ player: (j) => sent.push(JSON.parse(j)) }, { queue: () => q, follow: (s) => (s.id === '1:2' ? 'u2' : '') });
  for (const e of ['play', 'pause', 'playing', 'ended']) a.addEventListener(e, () => events.push(e));
  const last = () => sent[sent.length - 1];
  a.src = 'u1'; a.play();
  assert.deepEqual([last().cmd, last().at, last().pos, last().repeat, a.paused], ['load', 0, 7000, 2, false]);
  a.report({ state: 'playing', id: '1:2', pos: 0, dur: 1, when: Date.now() });
  assert.equal(a.src, 'u1', 'a late report about another surah is ignored');
  a.report({ state: 'playing', id: '1:1', pos: 7000, dur: 60000, when: Date.now() });
  assert.equal(a.duration, 60);
  a.pause(); assert.equal(last().cmd, 'pause');
  a.play(); assert.equal(last().cmd, 'play', 'paused, then played again: no reload');
  q = { ...q, repeat: 'one' }; a.sync(); assert.deepEqual([last().cmd, last().repeat], ['repeat', 1]);
  a.report({ state: 'playing', id: '1:2', ids: ['1:1', '1:2'], at: 1, pos: 0, dur: 30000, when: Date.now() });
  assert.deepEqual([a.src, a.duration], ['u2', 30], 'the app moved on: the page follows');
  a.report({ state: 'error', id: '1:2' }); q = { ...q, at: 1 }; a.play(); assert.equal(last().cmd, 'load', 'after an error, Play loads afresh');
  a.report({ state: 'ended', id: '1:2' }); assert.deepEqual([a.ended, events.at(-1)], [true, 'ended']);
  a.removeAttribute('src'); assert.equal(last().cmd, 'stop');
  console.log('app player ok');
}

// Downloads in the Android app: the app's files behind the face of quran-offline.js (quran-native.js)
{
  const { nativeOffline } = await import('../quran-native.js');
  let files = { '1:2': { bytes: 50 } };
  const asked = [], removed = [], mem = { 'iqama-quran-saved': JSON.stringify({ u1: { id: '1:1', title: 't', sub: 's', bytes: 9, kind: 'download' }, u3: { id: '1:3', bytes: 9, kind: 'played' } }) };
  const off = nativeOffline({ carList: () => JSON.stringify(files), carDownload: (j) => asked.push(...JSON.parse(j)), carRemove: (j) => removed.push(...JSON.parse(j)) },
    { store: { getItem: (k) => mem[k], setItem: (k, v) => { mem[k] = v; } }, describe: (id) => ({ url: `u${id.split(':')[1]}`, title: id, sub: '' }) });
  assert.deepEqual([asked.map(a => [a.id, a.played]), off.entry('u3')], [[['1:1', false]], null], 'an old download is asked of the app; an old played copy is forgotten');
  assert.deepEqual(Object.keys(off.list()), ['u2'], "the car's own file is listed");
  off.keep('u4', { id: '1:4' }); assert.equal(asked.at(-1).played, true);
  const e = off.hold('u2'); off.refresh(); assert.equal(off.has('u2'), false, 'held: not listed again');
  off.unhold('u2', e); assert.equal(off.has('u2'), true);
  off.remove('u2'); assert.deepEqual(removed, ['1:2']);
  console.log('app downloads ok');
}

// Redrawing keeps the elements on screen (controls.js patch), so nothing blinks each second
{
  const { patch } = await import('../controls.js');
  const el = (nodeName, attrs = {}, kids = []) => {
    const n = { nodeName, nodeType: 1, childNodes: [], attrs: new Map(Object.entries(attrs)),
      get attributes() { return [...this.attrs].map(([name, value]) => ({ name, localName: name, namespaceURI: null, value })); },
      hasAttributeNS(_, k) { return this.attrs.has(k); }, getAttributeNS(_, k) { return this.attrs.get(k) ?? null; },
      setAttributeNS(_, k, v) { this.attrs.set(k, v); }, removeAttributeNS(_, k) { this.attrs.delete(k); },
      append(c) { c.parent?.childNodes.splice(c.parent.childNodes.indexOf(c), 1); c.parent = this; this.childNodes.push(c); },
      replaceWith(c) { this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1, c); c.parent = this.parent; },
      remove() { this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1); } };
    kids.forEach(k => n.append(k)); return n;
  };
  const text = (nodeValue) => ({ nodeName: '#text', nodeType: 3, nodeValue });
  const sec = text(':07'), card = el('P', { class: 'a', hidden: '' }, [sec]), host = el('DIV', {}, [card, el('B')]);
  patch(host, el('DIV', {}, [el('P', { class: 'b' }, [text(':08')])]));
  assert.ok(host.childNodes[0] === card && card.childNodes[0] === sec, 'the same elements stay');
  assert.deepEqual([sec.nodeValue, [...card.attrs], host.childNodes.length], [':08', [['class', 'b']], 1]);
  patch(host, el('DIV', {}, [el('I'), el('B')]));
  assert.deepEqual(host.childNodes.map(n => n.nodeName), ['I', 'B']);
  console.log('steady redraw ok');
}

// ISCJ is off until written permission: the route answers without reading iscj.org, and no copy of its times ships
{
  const real = globalThis.fetch; let asked = 0; globalThis.fetch = async () => { asked++; };
  const r = await iqamaRoute({ request: new Request('https://x.test/api/iqama') });
  globalThis.fetch = real;
  assert.deepEqual([r.status, asked], [410, 0]);
  assert.ok(!(await import('node:fs')).existsSync(new URL('../iqama.json', import.meta.url)));
  console.log('masjid off ok');
}

// Far north (Tromso, June) some times do not occur: they show a dash, and the countdown and alerts pass over them
{
  const c = { lat: 69.65, lng: 18.96, zone: 'Europe/Oslo', method: 'ISNA', asr: 'Standard', tune: {}, iqama: {} };
  const day = dayRows(c, 2026, 6, 21, null);
  assert.equal(fmt(day.rows[3].adhan), '—');
  assert.equal(fmt(day.sunrise), '—');
  assert.ok(!/NaN/.test([day.sunrise, ...day.rows.map(r => r.adhan)].map(fmt).join()));
  const next = nextEvent(day.rows, day.rows[1].adhan, 0, day.sunrise);
  assert.deepEqual([next.key, next.at], ['dhuhr', day.rows[1].adhan]); // Fajr has no time, so Dhuhr is next
  assert.equal(alertMoments(day.rows, { fajr: { on: true, adhan: 'beep' }, dhuhr: { on: true, adhan: 'beep' } }).filter(a => Number.isFinite(a.sec)).length, 1);
  console.log('no time today ok');
}

// every file the offline copy holds must exist, and every script or style in it is watched for updates (CLAUDE.md: a new file goes in SHELL and WATCHED)
{
  const fs = await import('node:fs'), at = (f) => new URL('../' + f, import.meta.url);
  const list = (src, name) => [...new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`).exec(src)[1].split('\n  //')[0].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const shell = list(fs.readFileSync(at('sw.js'), 'utf8'), 'SHELL'), watched = list(fs.readFileSync(at('app.js'), 'utf8'), 'WATCHED');
  const code = shell.filter(f => /\.(js|css)$/.test(f) && !f.startsWith('guide/'));
  assert.deepEqual(shell.filter(f => !/\/$|^(privacy|terms)$|^guide\//.test(f) && !fs.existsSync(at(f))), [], 'a SHELL file is missing');
  assert.deepEqual(code.filter(f => !watched.includes(f)), [], 'a SHELL script or style is not in WATCHED');
  assert.deepEqual(watched.filter(f => !shell.includes(f)), [], 'a WATCHED file is not in SHELL');
  console.log('offline lists ok');
}

// the app finds elements by id, so an id used twice sends text into the wrong one
{
  const html = (await import('node:fs')).readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  console.log('unique ids ok');
}

// own fixed iqama before the adhan is flagged once per prayer; minutes-after and masjid times never are
{
  const { iqamaClash } = await import('../logic.js');
  const row = (key, adhan, iqama, own = true) => ({ key, adhan, iqama, own });
  const days = [{ y: 2027, m: 1, d: 1, rows: [row('fajr', 389, 390), row('dhuhr', 720, 700, false)] }, { y: 2027, m: 1, d: 2, rows: [row('fajr', 391, 390), row('dhuhr', 720, null)] }, { y: 2027, m: 1, d: 3, rows: [row('fajr', 392, 390)] }];
  const c = iqamaClash(days);
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].key, c[0].d, c[0].adhan, c[0].iqama], ['fajr', 2, 391, 390]);
  console.log('iqama clash ok');
}

// an add button without data-k finds no list, and nothing happens when tapped
{
  const src = (await import('node:fs')).readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const buttons = src.match(/<button [^>]*data-add-khutbah[^>]*>/g);
  assert.ok(buttons.length === 2 && buttons.every(b => b.includes(' data-k="')));
  console.log('khutbah add ok');
}
