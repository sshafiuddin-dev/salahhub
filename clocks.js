// The six clock styles. Each takes the same snapshot of the day and returns its markup; app.js redraws every second.
// d = { sec, now (minutes, fractional), rows: [{ key, adhan, iqama, jumuah? }], sunrise, next: { key, kind, at }, jumuah: [minutes], date }
// A row with jumuah (a list of khutbah minutes) is Friday's Dhuhr, shown as Jumu'ah; its iqama is the first khutbah.
import { NAMES, fmt, fmtSpan, fmtMins, esc, pastKeys, prevEventAt, progressOf } from './logic.js';
import { wxIcon } from './weather.js';

// The bell beside each prayer on the board (Today only): one outline drawing, filled when an alert sounds, struck
// through when off. A tap on it, or on any cell of that prayer's column, opens the prayer's sheet (app.js prayerSheet).
const BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="b-body" d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8.5 2.5 8.5h-17S6 15.5 6 9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/><path class="b-off" d="M3 3l18 18"/></svg>';
const BELL_SAYS = { sound: 'sound', msg: 'message only', off: 'off' };
const bell = (r, bells) => {
  const k = r.jumuah ? 'jumuah' : r.key, s = bells[k] || 'off';
  return `<button class="sh-bell" type="button" data-bell="${k}" data-state="${s}" aria-label="${nameOf(r)} alerts: ${BELL_SAYS[s]}. Open ${nameOf(r)}">${BELL}</button>`;
};

export const CLOCKS = { board: 'Masjid board', dial: '24-hour dial', analog: 'Analog clock face', sun: 'Sun path', timeline: 'Day timeline', bedside: 'Bedside, low glare' };

const hm = (min) => fmt(min).replace(/ [AP]M$/, '');
const ampm = (min) => fmt(min).slice(-2);
const f1 = (n) => n.toFixed(1);
// seconds to the next event: d.left from the page (real time, right across a clock change), else from the wall clock
const leftOf = (d) => d.left ?? d.next.at * 60 - d.sec;
const untilNext = (d) => (d.noSec ? fmtMins(leftOf(d)) : fmtSpan(leftOf(d))); // Show seconds off: whole minutes
const nextAt = (d) => `at ${fmt(d.next.at)}${d.next.at >= 1440 ? ' tomorrow' : ''}`;
const JUM = 'Jumu’ah';
const nameOf = (r) => (r.jumuah ? JUM : NAMES[r.key]);
const khutbahs = (list, f = fmt) => (list.length > 1 ? `${list.slice(0, -1).map(f).join(', ')} and ${f(list[list.length - 1])}` : list.map(f).join('')); // "12:00 PM", "12:00 PM and 1:10 PM", "12:00 PM, 1:10 PM and 2:00 PM"
const jumRow = (d) => d.rows.find(r => r.jumuah);
// "khutbah", or "khutbah 2 of 3" when the day has several and this is one of them (nextEvent gives n and of)
const khutbahWord = (n) => (n.of > 1 ? `khutbah ${n.n} of ${n.of}` : 'khutbah');
const nextName = (d) => {
  const r = d.next.at < 1440 && d.rows.find(x => x.key === d.next.key);
  if (d.next.key === 'suhoor' || d.next.suhoor) return 'Suhoor ends';
  if (d.next.iftar) return 'Iftar, Maghrib adhan';
  return r?.jumuah ? `${JUM} ${d.next.kind === 'iqama' ? khutbahWord(d.next) : d.next.kind}` : `${NAMES[d.next.key]} ${d.next.kind}`.trim();
};
// Ramadan (app.js fastNext): the countdown is to Suhoor ending overnight and to Iftar at the Maghrib adhan
const EID = 'Eid salah', AR_EID = 'صلاة العيد';
const SUHOOR = 'Suhoor ends', AR_SUHOOR = 'السحور', IFTAR = 'Iftar', AR_IFTAR = 'الإفطار';
// the countdown blinks (soft, once a second) in its last 15 minutes
// from 15 minutes out the countdown sits on a highlighter mark; in the last 3 minutes the mark blinks (once a second)
const soon = (d) => (leftOf(d) < 180 ? ' ck-hl ck-blink' : leftOf(d) < 900 ? ' ck-hl' : '');
// the next event as the board shows it: the name in English and Arabic, what is coming (or "Adhan called"), the countdown, adhan and iqama
const head = (d) => `${nextHead(d)}<p class="ck-count${soon(d)}">${units(untilNext(d))}</p>${nextLine(d)}`;
const stack = (cls, d) => `<div class="${cls} ck-head">${head(d)}</div>`;

function dial(d) {
  const C = 180, R = 122;
  const xy = (v, r = R) => { const a = v / 1440 * 2 * Math.PI; return [f1(C - r * Math.sin(a)), f1(C + r * Math.cos(a))]; };
  const at = (v, r) => xy(v, r).join(',');
  const arc = (a, b) => `M${at(a)} A${R} ${R} 0 ${b - a > 720 ? 1 : 0} 1 ${at(b)}`;
  let s = `<circle class="ck-ring" cx="${C}" cy="${C}" r="${R}"/><path class="ck-day" d="${arc(d.sunrise, d.rows[3].adhan)}"/>`;
  for (const r of d.rows) {
    if (r.iqama > r.adhan) s += `<path class="ck-iqama" d="${arc(r.adhan, r.iqama)}"/>`;
    const [tx, ty] = xy(r.adhan, R + 32);
    s += `<path class="ck-tick" d="M${at(r.adhan, R - 11)} L${at(r.adhan, R + 11)}"/><text x="${tx}" y="${ty}">${nameOf(r)}</text>`;
  }
  const [hx, hy] = xy(d.now);
  return `<div class="ck-dial"><svg viewBox="0 0 360 360" aria-hidden="true">${s}<circle class="ck-now" cx="${hx}" cy="${hy}" r="8"/></svg>${stack('ck-center', d)}</div>`;
}

function analog(d) {
  const pos = (deg, r) => { const a = deg * Math.PI / 180; return [f1(180 + r * Math.sin(a)), f1(180 - r * Math.cos(a))]; };
  const pt = (deg, r) => pos(deg, r).join(',');
  let ticks = '';
  for (let i = 0; i < 12; i++) ticks += `M${pt(i * 30, 150)} L${pt(i * 30, i % 3 ? 141 : 132)} `;
  let marks = '';
  for (const r of d.rows) {
    if ((r.adhan - d.now + 1440) % 1440 >= 720) continue; // only the next 12 hours, so morning and evening prayers never share a spot
    const deg = (r.adhan % 720) / 2, [x, y] = pos(deg, 150), [tx, ty] = pos(deg, 116);
    marks += `<circle class="ck-mark" cx="${x}" cy="${y}" r="7"/><text class="ck-strong" x="${tx}" y="${ty}">${nameOf(r)} ${hm(r.adhan)}</text>`;
  }
  const start = (d.now % 720) / 2, sweep = Math.min(359, (d.next.at - d.now) / 2);
  const wedge = `M180 180 L${pt(start, 150)} A150 150 0 ${sweep > 180 ? 1 : 0} 1 ${pt(start + sweep, 150)} Z`;
  const hand = (cls, deg, r) => { const [x, y] = pos(deg, r); return `<line class="${cls}" x1="180" y1="180" x2="${x}" y2="${y}"/>`; };
  const s = d.sec;
  return `<div class="ck-analog"><svg viewBox="0 0 360 360" aria-hidden="true"><circle class="ck-face" cx="180" cy="180" r="158"/><path class="ck-wedge" d="${wedge}"/><path class="ck-ticks" d="${ticks}"/>${marks}`
    + `${hand('ck-h', (s / 3600 % 12) * 30, 82)}${hand('ck-m', (s / 60 % 60) * 6, 120)}${hand('ck-s', (s % 60) * 6, 132)}<circle class="ck-pin" cx="180" cy="180" r="6"/></svg>${stack('ck-below', d)}</div>`;
}

function sun(d) {
  const rise = d.sunrise, set = d.rows[3].adhan, nightLen = 1440 - set + rise;
  const day = (v) => { const t = Math.PI * (1 - (v - rise) / (set - rise)); return [f1(200 + 160 * Math.cos(t)), f1(180 - 140 * Math.sin(t))]; };
  const night = (v) => { const t = Math.PI * (((v - set) % 1440 + 1440) % 1440) / nightLen; return [f1(200 + 160 * Math.cos(t)), f1(180 + 90 * Math.sin(t))]; };
  const [fajr, dhuhr, asr, , isha] = d.rows;
  const dot = ([x, y]) => `<circle class="ck-mark-ink" cx="${x}" cy="${y}" r="5"/>`;
  const label = ([x, y], text, cls, dy) => `<text class="ck-strong ${cls}" x="${x}" y="${f1(+y + dy)}">${text}</text>`;
  const isDay = d.now >= rise && d.now < set, [bx, by] = isDay ? day(d.now) : night(d.now);
  return `<div class="ck-sun"><svg viewBox="0 0 400 300" aria-hidden="true">`
    + `<defs><linearGradient id="ck-skyfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ck-sky-top"/><stop offset="1" class="ck-sky-bottom"/></linearGradient></defs>`
    + `<rect x="0" y="0" width="400" height="180" rx="10" fill="url(#ck-skyfill)"/><rect class="ck-ground" x="0" y="180" width="400" height="120" rx="10"/>`
    + `<path class="ck-arc" d="M40 180 A160 140 0 0 1 360 180"/><path class="ck-arc ck-dash" d="M360 180 A160 90 0 0 1 40 180"/><line class="ck-horizon" x1="0" y1="180" x2="400" y2="180"/>`
    + `<circle class="${isDay ? 'ck-sunball' : 'ck-moon'}" cx="${bx}" cy="${by}" r="13"/>` // drawn first: the prayer names sit on top of it
    + `${dot(day(dhuhr.adhan))}${dot(day(asr.adhan))}${dot(['360', '180'])}${dot(['40', '180'])}${dot(night(isha.adhan))}${dot(night(fajr.adhan))}`
    + `${label(day(dhuhr.adhan), `${nameOf(dhuhr)} ${hm(dhuhr.adhan)}`, '', -14)}${label(day(asr.adhan), `Asr ${hm(asr.adhan)}`, '', -14)}`
    + `<text class="ck-strong ck-end" x="356" y="166">Maghrib ${hm(set)}</text><text class="ck-strong ck-start" x="44" y="166">Sunrise ${hm(rise)}</text>`
    + `${label(night(isha.adhan), `Isha ${hm(isha.adhan)}`, 'ck-end', 24)}${label(night(fajr.adhan), `Fajr ${hm(fajr.adhan)}`, 'ck-start', 24)}`
    + `</svg>${stack('ck-below', d)}</div>`;
}

// Masjid board: the day as one printed sheet. The time beside the countdown, then the timetable (adhan above, iqama below,
// English and Arabic names), then sunrise and Jumu'ah. When d.card holds a dua, the dua takes the timetable's place.
// d.tomorrowFajr (a row) is used after Isha; d.wxNow ({ temp, unit, words, hi, lo, pop }) is the weather now, shown under the clock (d.wxLink makes it a button); d.wxAt the weather at the next prayer;
// d.warn ({ event, until, more, sender }) an official warning, shown as a red-ruled line at the top while one is in force.
export const AR = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
export const AR_JUM = 'الجمعة';
export const AR_RISE = 'الشروق';
const arOf = (d) => { if (d.next.key === 'eid') return AR_EID; const r = d.next.at < 1440 && d.rows.find(x => x.key === d.next.key); return d.next.key === 'suhoor' || d.next.suhoor ? AR_SUHOOR : d.next.iftar ? AR_IFTAR : r?.jumuah ? AR_JUM : d.next.key === 'sunrise' ? AR_RISE : AR[d.next.key]; };
const units = (t) => t.replace(/(\d)([hms])/g, '$1<i>$2</i>');
function nextLine(d) {
  if (d.next.key === 'eid') return `<p class="sh-at">${d.next.times.map(t => (t < d.now ? `<span class="sh-past">${fmt(t)}</span>` : `<b>${fmt(t)}</b>`)).join(' &nbsp;·&nbsp; ')}</p>`;
  if (d.next.key === 'suhoor') return `<p class="sh-at">Imsak <b>${fmt(d.next.at % 1440)}</b>${d.next.at >= 1440 ? ' tomorrow' : ''} &nbsp;·&nbsp; Fajr adhan <b>${fmt(d.next.fajr % 1440)}</b></p>`;
  const row = d.next.at >= 1440 ? d.tomorrowFajr : d.rows.find(r => r.key === d.next.key);
  if (!row) return `<p class="sh-at">${nextAt(d)}</p>`; // sunrise
  const low = '<span class="nb">' + (row.jumuah ? (d.next.of > 1 && !d.isAhead ? `${khutbahWord(d.next).replace(/^k/, 'K')} <b>${fmt(d.next.at)}</b>` : `Khutbah <b>${khutbahs(row.jumuah)}</b>`) : `Iqama <b>${row.iqama == null ? 'not set' : row.iqama === row.adhan ? 'on time' : fmt(row.iqama)}</b>${row.def ? ' (default)' : ''}`) + '</span>'; // a span that never breaks inside: on a narrow phone the line wraps between Adhan and Iqama, not inside one
  const when = d.next.at >= 1440 || d.isAhead ? ' tomorrow' : ''; // after Isha this is tomorrow's Fajr
  return `<p class="sh-at"><span class="nb">Adhan <b>${fmt(row.adhan)}</b>${when}</span> &nbsp;·&nbsp; ${low}</p>`;
}
// "At Dhuhr: 45°, rain likely (80%)", from d.wxAt = { name, temp, words, pop }
const wxAt = (w) => (w ? `<p class="sh-wxat">At ${w.name}: <b>${Math.round(w.temp)}°${w.words ? `, ${esc(w.words)}` : ''}</b>${w.pop != null ? ` (${Math.round(w.pop)}%)` : ''}</p>` : '');
const iqCell = (d, r, f = hm) => (r.jumuah ? r.jumuah.map(t => (!d.isAhead && t <= d.now ? `<span class="sh-past">${f(t)}</span>` : f(t))).join('<br>') : r.iqama == null ? '<em>not set</em>' : r.iqama === r.adhan && !r.def ? '<em>on time</em>' : r.def ? `${f(r.iqama)}<small class="sh-def">default</small>` : f(r.iqama));
// Rounded on a phone (d.list): the day as one row per prayer, always on Home. Temperature and bell columns as the sheet has them
export function sheetRows(d) {
  const past = pastKeys(d.next, d.isAhead), temps = d.wxRows && d.rows.some(r => d.wxRows[r.key]);
  const rows = d.rows.map(r => {
    const cls = [r.key === d.next.key && d.next.at < 1440 ? 'is-next' : '', past.has(r.key) ? 'is-past' : ''].filter(Boolean).join(' ');
    const w = temps && d.wxRows[r.key];
    return `<tr${cls ? ` class="${cls}"` : ''}${d.bells ? ` data-pr="${r.jumuah ? 'jumuah' : r.key}"` : ''}><th scope="row">${nameOf(r)}<span lang="ar">${r.jumuah ? AR_JUM : AR[r.key]}</span></th>`
      + `<td>${fmt(r.adhan)}</td><td>${iqCell(d, r, fmt)}</td>${temps ? `<td class="sh-t">${w ? `${w.temp}°<span class="sh-vh"> ${esc(w.label)}</span>` : ''}</td>` : ''}${d.bells ? `<td>${bell(r, d.bells)}</td>` : ''}</tr>`;
  }).join('');
  return `<table class="sh-rows"><thead><tr><th scope="col">${d.isAhead ? '<span class="sh-tmrw">Tomorrow</span>' : 'Prayer'}</th><th scope="col">Adhan</th><th scope="col">${jumRow(d) ? 'Iqama, khutbah' : 'Iqama'}</th>`
    + `${temps ? '<th scope="col">Temp</th>' : ''}${d.bells ? '<th scope="col"><span class="sh-vh">Alerts</span></th>' : ''}</tr></thead><tbody>${rows}</tbody></table>`;
}
function sheetTable(d) {
  const nx = (r) => r.key === d.next.key && d.next.at < 1440;
  // the next prayer's column is marked on every cell (nx-col: the solid bar); the times already gone by are faded (is-past)
  const past = pastKeys(d.next, d.isAhead);
  const cls = (r, own) => { const c = [own, nx(r) ? 'nx-col' : '', past.has(r.key) ? 'is-past' : ''].filter(Boolean).join(' '); return `${c ? ` class="${c}"` : ''}${d.bells ? ` data-pr="${r.jumuah ? 'jumuah' : r.key}"` : ''}`; }; // data-pr: a tap opens that prayer's sheet (Today only)
  const th = d.rows.map(r => `<th scope="col"${cls(r, nx(r) ? 'is-next' : '')}>${nameOf(r)}${d.bells ? bell(r, d.bells) : ''}<span class="sh-ar" lang="ar">${r.jumuah ? AR_JUM : AR[r.key]}</span></th>`).join('');
  const calledNow = d.next.kind === 'iqama' && d.next.at < 1440; // the adhan time has passed: the Iqama cell carries the mark
  const adhan = d.rows.map(r => `<td${cls(r, nx(r) ? (calledNow ? 'is-passed' : 'is-next') : '')}>${hm(r.adhan)}</td>`).join('');
  const iqama = d.rows.map(r => {
    return `<td${cls(r, nx(r) ? 'is-next' : '')}>${iqCell(d, r)}</td>`;
  }).join('');
  const low = jumRow(d) ? 'Iqama, khutbah' : 'Iqama';
  const corner = d.isAhead ? '<span class="sh-tmrw">Tomorrow</span>' : '<span class="sh-vh">Prayer</span>';
  // the weather at each adhan (d.wxRows, app.js), on screens big enough for the table
  const wx = d.wxRows && d.rows.some(r => d.wxRows[r.key]) ? `<tr class="sh-wxrow"><th scope="row">Weather</th>${d.rows.map(r => { const w = d.wxRows[r.key];
    return `<td${cls(r, '')}>${w ? `<span class="sh-wx1">${wxIcon(w.kind, w.night)}${w.temp}°<span class="sh-vh"> ${esc(w.label)}</span></span>` : ''}</td>`; }).join('')}</tr>` : '';
  return `<table class="sh-tt"><thead><tr><th scope="col">${corner}</th>${th}</tr></thead>`
    + `<tbody><tr><th scope="row">Adhan</th>${adhan}</tr><tr class="sh-iq"><th scope="row">${low}</th>${iqama}</tr>${wx}</tbody></table>`;
}
// After the Isha iqama the sheet shows tomorrow: d.ahead = { rows, sunrise } is tomorrow's day. The big clock and the
// countdown stay on real time; the table, top line and foot read as the early hours before tomorrow's Fajr.
// A swipe on Today's table shows tomorrow's for a while (app.js peek): d.peek = { rows } is tomorrow's day. Only the table
// changes, with "Tomorrow" in its corner; nothing on it is the next prayer or gone by yet
const peekView = (d) => ({ ...d, isAhead: true, rows: d.peek.rows, next: { key: null, kind: 'adhan', at: 9999 } });
const aheadView = (d) => ({ ...d, isAhead: true, rows: d.ahead.rows, sunrise: d.ahead.sunrise, now: d.now - 1440, next: { ...d.next, at: d.next.at - 1440 } });
// The next event as a headline: "Asr · العصر" with what is coming ("adhan in") beside it, readable from across a room.
function nextHead(d) {
  const r = d.next.at < 1440 && d.rows.find(x => x.key === d.next.key);
  const fast = d.next.key === 'suhoor' || d.next.suhoor ? SUHOOR : d.next.iftar ? IFTAR : '';
  if (d.next.key === 'eid') return `<p class="sh-l"><span class="sh-nm">${EID}</span><span class="sh-nar" lang="ar">${AR_EID}</span><span class="sh-kind">${d.next.of > 1 ? `${d.next.n} of ${d.next.of} in` : 'in'}</span></p>`;
  const name = fast || (r?.jumuah ? JUM : NAMES[d.next.key]);
  const ar = arOf(d);
  const called = d.next.kind === 'iqama' && d.next.at < 1440; // the adhan has been called: the wait is for the iqama
  // Jumu'ah waits for the khutbah, not an iqama; the second and later khutbahs say which they are
  const wait = r?.jumuah && called ? khutbahWord(d.next) : 'iqama', first = !(d.next.n > 1);
  const kind = r?.jumuah ? (called ? wait : d.next.kind) : d.next.kind;
  const text = d.next.key === 'suhoor' ? 'Imsak in' : fast ? `${NAMES[d.next.key]} adhan in` : called ? (first ? `Adhan called · ${wait} in` : `${wait} in`) : kind ? `${kind} in` : 'in';
  return `<p class="sh-l${called ? ' is-called' : ''}"><span class="sh-nm">${name}</span><span class="sh-nar" lang="ar">${ar}</span><span class="sh-kind">${text}</span></p>`;
}
// Ramadan: Suhoor ends | Iftar, two printed boxes; under the clock on wide screens, under the countdown on phones (styles.css .sh-fast)
const fastBand = (f) => (f ? `<div class="sh-fast">`
  + `<p><span class="sh-fk">${SUHOOR}<span lang="ar" dir="rtl">${AR_SUHOOR}</span></span><span class="sh-fv">${fmt(f.suhoor)}</span><span class="sh-fn">${f.imsak ? `Imsak, ${f.imsak} min before Fajr` : 'at the Fajr adhan'}</span></p>`
  + `<p><span class="sh-fk">${IFTAR}<span lang="ar" dir="rtl">${AR_IFTAR}</span></span><span class="sh-fv">${fmt(f.iftar)}</span><span class="sh-fn">at the Maghrib adhan</span></p></div>` : '');
// Eid al-Fitr: the next two Eid salahs in the same band, the evening before and on Eid morning (d.eid = { times, day })
const eidBand = (e) => `<div class="sh-fast${e.times.length === 1 ? ' sh-one' : ''}">` + e.times.slice(0, 2).map((t, i) => `<p><span class="sh-fk">${EID}<span lang="ar" dir="rtl">${AR_EID}</span></span><span class="sh-fv">${fmt(t)}</span>`
  + `<span class="sh-fn">${i ? (e.times.length > 2 ? `${e.day}, and ${e.times.slice(2).map(fmt).join(', ')}` : e.day) : `${e.day} · Zakāt al-Fiṭr before it`}</span></p>`).join('') + '</div>';
// The weather now, under the clock: "54°F fog · H 61° L 49° · Rain 34%". On Today a tap opens the Weather tab (data-go; app.js).
function wxNow(d) {
  const w = d.wxNow;
  if (!w) return '';
  const hl = w.hi != null && w.lo != null ? `H ${w.hi}° L ${w.lo}°` : '';
  const sub = [hl, w.pop != null ? `Rain ${w.pop}%` : ''].filter(Boolean).join(' &nbsp;·&nbsp; ');
  return `<p class="sh-wxnow"${d.wxLink ? ' data-go="weather"' : ''}>`
    + `<span class="sh-wxt">${w.temp}°${w.unit}</span>${w.words ? `<span class="sh-wxc">${esc(w.words)}</span>` : ''}${sub ? `<span class="sh-wxr">${sub}</span>` : ''}</p>`;
}
// The wait as a thin printed rule filling from left to right, on every screen. No knob, so it never looks like a slider; the countdown and the line under it carry the meaning.
function progress(real) {
  const f = progressOf(real.now, prevEventAt(real.rows, real.next, real.sunrise), real.next.at);
  return `<div class="sh-prog" aria-hidden="true"><span style="transform:scaleX(${f.toFixed(4)})"></span></div>`;
}
// The board's larger number swaps between the clock and the countdown (app.js keeps the choice; d.big is the one shown)
// Under the timetable, the swap and the month are tiles like the screen's other buttons: an icon over its words
const IC_CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2"/></svg>';
const IC_COUNT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3v2a5 5 0 0 0 10 0V3M7 21v-2a5 5 0 0 1 10 0v2"/></svg>';
const IC_MONTH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"/></svg>';
// Read the next prayer aloud (app.js sayNext); the block around it is a tap target for pointers, the times line is its button
const SAY = '<button class="d-btn d-btn-outline sh-say" type="button" data-say><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg><span>Read aloud</span></button>';
const swapBtn = (big) => `<button class="sh-swap act-tile" type="button" data-swap>${big === 'count' ? IC_CLOCK : IC_COUNT}<span>${big === 'count' ? 'Bigger clock' : 'Bigger countdown'}</span></button>`;
function board(real) {
  const d = real.ahead && real.next.at >= 1440 ? aheadView(real) : real;
  const m = Math.floor(real.now), k = d.card;
  const jum = d.jumuah?.length && !jumRow(d) ? ` &nbsp;·&nbsp; ${JUM} ${khutbahs(d.jumuah)}` : '';
  const shown = d.peek && !d.isAhead ? peekView(d) : d;
  const body = d.list ? sheetRows(shown) : k?.kind === 'dua'
    ? `<div class="sh-dua" data-dua><p class="sh-dua-h"><span>${k.title}</span><span>${k.pos} · tap for the next</span></p>`
      + `<p class="sh-dua-ar" lang="ar" dir="rtl">${esc(k.item.ar)}</p><p class="sh-dua-en">${esc(k.item.en)}</p></div>`
    : sheetTable(shown);
  const w = d.warn;
  const warn = w ? `<p class="sh-warn"${d.wxLink ? ' data-go="weather"' : ''}><b>${esc(w.event)}</b><span>${esc(w.until)}${w.more ? ` · ${w.more} more` : ''}</span>${d.wxLink ? '<em class="sh-warn-go">Details ›</em>' : ''}<small>${esc(w.sender)}</small></p>` : '';
  return `<div class="sh${k?.kind === 'dua' && !d.list ? ' sh-has-dua' : ''}${w ? ' sh-w' : ''}${d.list ? ' sh-list' : d.showTimes ? ' sh-show' : ''}">${warn}<div class="sh-mid${d.fast || d.eid ? ' has-fast' : ''}">`
    + `<div class="sh-clk"><p class="sh-time"><span class="sh-hm">${hm(m)}</span><span class="sh-side">${!d.noSec ? `<span>:${String(Math.floor(d.sec % 60)).padStart(2, '0')}</span>` : ''}<span>${ampm(m)}</span></span></p>${wxNow(d)}</div>`
    + `<div class="sh-next"${d.list ? '' : ' data-times'}>${d.say ? SAY : ''}${nextHead(d)}<p class="sh-n${soon(d)}">${units(untilNext(d))}</p>${progress(real)}${nextLine(d)}${wxAt(d.wxAt)}`
    + (d.rm ? `<p class="sh-rm"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 15.4A7 7 0 0 1 15.5 3.5z"/></svg>${esc(d.rm)} <span lang="ar">رمضان</span></p>` : '')
    + (d.list ? '' : `<button class="d-btn d-btn-outline sh-tap" type="button" data-times aria-expanded="${d.showTimes ? 'true' : 'false'}">${d.showTimes ? 'Hide today’s times' : 'Today’s prayer times'}</button>`)
    + `</div>${d.eid ? eidBand(d.eid) : fastBand(d.fast)}</div>`
    + body
    + moreTimes(shown.peek || (d.peek && !d.isAhead) ? null : d.extra)
    + `<p class="sh-foot"><span>Sunrise ${fmt(d.sunrise)}${jum}</span>${d.fresh ? `<${d.freshLink ? 'button type="button" data-masjids' : 'span'} class="sh-fresh${d.fresh.late ? ' late' : ''}">${esc(d.fresh.text)}</${d.freshLink ? 'button' : 'span'}>` : ''}${d.big || d.month ? `<span class="sh-acts">${d.big ? swapBtn(d.big) : ''}${d.month ?`<a class="sh-month act-tile" href="#month" data-go="month" aria-label="${esc(d.month)} timetable">${IC_MONTH}<span>${esc(d.month)}</span></a>` : ''}</span>` : ''}</p></div>`;
}

// Times chosen in Settings, More times
const moreTimes = (list) => (list?.length ? `<div class="sh-more" role="group" aria-label="More times"><p class="sh-more-h">More times</p>`
  + list.map(x => `<p class="sh-more-i${x.past ? ' past' : ''}"><span>${x.label}${x.note ? `<small>${x.note}</small>` : ''}</span><b>${x.button ? `<button class="d-btn d-btn-outline d-btn-sm" type="button" ${x.attr}>${x.button}</button>` : x.times.map(t => `<span>${t.map(fmt).join(' – ')}</span>`).join('')}</b></p>`).join('')
  + '</div>' : '');

function timeline(d) {
  const E = [{ key: 'fajr', at: d.rows[0].adhan, iq: d.rows[0].iqama, def: d.rows[0].def }, { key: 'sunrise', at: d.sunrise }, ...d.rows.slice(1).map(r => ({ key: r.key, at: r.adhan, iq: r.iqama, def: r.def, jumuah: r.jumuah }))];
  // rows are evenly spaced; the marker moves between row centres in proportion to the time between them
  const H = 56, c = (i) => i * H + H / 2, m = d.now;
  let y;
  if (m < E[0].at) y = c(0) * m / E[0].at;
  else if (m >= E[5].at) y = c(5) + (m - E[5].at) / (1440 - E[5].at) * (H / 2);
  else { const i = E.findIndex((e, k) => m >= e.at && m < E[k + 1].at); y = c(i) + (m - E[i].at) / (E[i + 1].at - E[i].at) * H; }
  const rows = E.map(e => {
    const iq = e.jumuah ? `Khutbah ${khutbahs(e.jumuah)}` : !('iq' in e) ? '' : e.iq == null ? 'Iqama not set' : e.iq === e.at && !e.def ? 'Iqama on time' : `Iqama ${fmt(e.iq)}${e.def ? ' (default)' : ''}`;
    const cls = [m >= (e.iq ?? e.at) ? 'is-done' : '', m >= e.at ? 'is-reached' : ''].filter(Boolean).join(' ');
    return `<li${cls ? ` class="${cls}"` : ''}${e.jumuah ? ' data-jumuah' : ''}><span class="ck-node"></span><strong>${e.jumuah ? JUM : NAMES[e.key]}</strong><span class="ck-tl-times"><b>${fmt(e.at)}</b><span>${iq}</span></span></li>`;
  }).join('');
  const jum = d.jumuah?.length && !jumRow(d) ? `<p class="ck-tl-foot">${JUM} khutbah ${khutbahs(d.jumuah)}</p>` : '';
  return `<div class="ck-timeline"><div class="ck-tl-head ck-head">${head(d)}</div>`
    + `<div class="ck-rail"><span class="ck-rail-fill" style="height:${f1(y)}px"></span><span class="ck-rail-dot" style="top:${f1(y - 9)}px"></span><ol>${rows}</ol></div>${jum}</div>`;
}

function bedside(d) {
  const m = Math.floor(d.now), left = Math.max(0, Math.ceil(leftOf(d) / 60 - 1e-6)), h = Math.floor(left / 60);
  const dots = d.rows.map(r => {
    const cls = r.key === d.next.key ? 'is-next' : d.now >= r.adhan && d.next.at < 1440 ? 'is-done' : '';
    return `<li${cls ? ` class="${cls}"` : ''}><span></span>${nameOf(r)}</li>`;
  }).join('');
  return `<div class="ck-bedside"><p class="ck-bed-time"><span>${hm(m)}</span><small>${ampm(m)}</small></p><p class="ck-bed-date">${d.date}</p>`
    + `<div><p class="ck-bed-ar" lang="ar">${arOf(d)}</p><p class="ck-bed-next">${nextName(d)} ${fmt(d.next.at)}</p><p class="ck-bed-in${soon(d)}">in ${h ? `${h} hr ` : ''}${left % 60} min</p></div><ol class="ck-bed-dots">${dots}</ol></div>`;
}

const STYLES = { board, dial, analog, sun, timeline, bedside };
export const renderClock = (style, d) => (STYLES[style] || board)(d);

// Full screen on small screens: the same sheet as the masjid board, whichever clock style is chosen, with the weather line.
export const renderTimes = (d) => board(d);
