// Ramadan tab (app.js shows it from 15 Shaʿbān to the day after Eid): tonight's Taraweeh and Quran reading, today's Suhoor
// and Iftar, the last ten nights, and the month's timetable. Built from the approved mockup, December 2026.
// Night n is the evening before the nth fast; its Taraweeh is that evening's Isha iqama plus the minutes set in Settings.
import { fmt, fmtSpan, fmtMins, ramadanNext, esc, readingPlan, ayahOf, ayahId, juzOf } from './logic.js';
import { SURAH_EN, AYAHS } from './quran-data.js';
import { SURAH_AR } from './quran-art.js';
import { HADITH, QADR, THIRDS } from './ramadan-texts.js';
import { sheet } from './controls.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const STAR = '<svg class="rt-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.6 4.7L20 6.3l-2.4 4.7L20 15.7l-5.4-.4L12 20l-2.6-4.7-5.4.4 2.4-4.7L4 6.3l5.4.4z"/></svg>';
const ap = fmt, hm = (m) => fmt(m).replace(/\s?[AP]M$/, ''), mer = (m) => fmt(m).slice(-2); // fmt gives "8:20 PM"
const sa = (id) => ayahOf(id).join(':');
const name = (id) => SURAH_EN[ayahOf(id)[0] - 1];
// "An-Naḥl 16:30 – Al-Isrāʾ 17:98", the surah named once when the reading stays in one
const span = (r) => `${name(r.from)} ${sa(r.from)} – ${ayahOf(r.to)[0] === ayahOf(r.from)[0] ? '' : `${name(r.to)} `}${sa(r.to)}`;
const juz = (r) => { const a = juzOf(r.from), b = juzOf(r.to); return a === b ? `Juz ${a}` : `Juz ${a}–${b}`; };

let c = null, plan = [], editSheet = null, editing = 0, times = null; // times: the countdown card's, null when it is off

const NEXT = { suhoor: 'Suhoor ends in', iftar: 'Iftar in', taraweeh: 'Taraweeh in' };
const col = (label, id, m) => `<p><span class="rt-l">${label}</span><span class="rt-cv" id="rt-${id}">${fmt(m)}</span></p>`;
// Each tick: what the card counts down to, and Suhoor's column turns to tomorrow's once that is the one counted
export function tickRamadan(now, secondsTo, wholeMins) {
  const box = times && $('rt').querySelector('.rt-card');
  if (!box) return;
  const next = ramadanNext(now, times);
  box.querySelector('.rt-count').hidden = !next;
  if (!next) return;
  $('rt-cl').textContent = NEXT[next.key];
  $('rt-cd').textContent = (wholeMins ? fmtMins : fmtSpan)(secondsTo(next.at));
  $('rt-suhoor').textContent = fmt(next.tomorrow ? times.suhoor2 : times.suhoor);
}

export function showRamadan(ctx) {
  c = ctx;
  plan = readingPlan(c.finish, c.edits);
  $('rt').innerHTML = tonightHtml() + tableHtml();
  const box = $('rt').querySelector('.rt-scroll'), row = box.querySelector('.is-today');
  if (row) box.scrollTop = row.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3; // today in view, the page left where it is
}

function tonightHtml() {
  const n = c.tonight, night = n && c.nights[n - 1], r = n && plan[n - 1];
  const head = !n ? (c.season.after ? `Ramadan ${c.year} has ended. Eid Mubarak.` : '')
    : `Tonight · night ${n} of Ramadan`;
  let tar = '', read = '';
  if (night) {
    tar = `<div class="rt-tar"><span class="rt-l">Taraweeh</span><span class="rt-v">${hm(night.taraweeh)}<small>${mer(night.taraweeh)}</small></span>`
      + `<span class="rt-n">${night.label}, Isha iqama ${ap(night.isha)} + ${c.taraweeh} min</span></div>`;
    const s = r && ayahOf(r.from)[0], e = r && ayahOf(r.to)[0];
    read = r ? `<div class="rt-read"><span class="rt-l">Tonight’s reading <span class="rt-juz">${juz(r)}</span>${r.own ? ' <span class="rt-own">your masjid’s</span>' : ''}</span>`
      + `<p class="rt-span">${span(r)}</p><p class="rt-ar" lang="ar" dir="rtl">${SURAH_AR[s - 1]}${e !== s ? ` – ${SURAH_AR[e - 1]}` : ''}</p>`
      + `<div class="rt-btns"><button class="act-tile" type="button" data-play="${s}" aria-label="Listen to tonight’s reading">${icon('play')}<span>Listen</span></button><button class="act-tile" type="button" data-edit="${n}" aria-label="Edit tonight’s reading">${icon('pencil')}<span>Edit</span></button></div>`
      + `<div class="rt-prog" role="img" aria-label="Night ${n} of ${c.finish}"><i style="width:${Math.round(n / c.finish * 100)}%"></i></div>`
      + `<p class="rt-n">Night ${n} of ${c.finish} · the Quran is finished on night ${c.finish}, ${c.nights[c.finish - 1]?.label || ''}</p></div>`
      : `<div class="rt-read"><span class="rt-l">Tonight’s reading</span><p class="rt-n">The Quran was finished on night ${c.finish}. Change the finishing night in Settings, Ramadan.</p></div>`;
  } else if (c.season.days) {
    tar = `<div class="rt-tar"><span class="rt-l">Ramadan ${c.year}</span><span class="rt-v">${c.season.days === 1 ? 'Tomorrow' : `In ${c.season.days} days`}</span>`
      + `<span class="rt-n">The first Taraweeh is ${c.nights[0].label}, at ${ap(c.nights[0].taraweeh)}.</span></div>`;
  }
  // the dua for these days (a third of the month), or the Laylat al-Qadr dua in the last ten nights after Isha; and the day's hadith
  const d = c.qadrNow ? { ...QADR, head: 'Laylat al-Qadr' } : c.season.day ? { ...THIRDS[Math.min(2, Math.floor((c.season.day - 1) / 10))], head: 'A dua for these days' } : null;
  const dua = d ? `<div class="rt-text"><span class="rt-l">${d.head}</span><p class="rt-tar-ar" lang="ar" dir="rtl">${d.ar}</p><p class="rt-tr">${d.tr}</p><p class="rt-en">${d.en}</p><p class="rt-src">${d.ref}</p></div>` : '';
  const h = c.hday && HADITH[c.hday - 1];
  const hadith = h ? `<div class="rt-text"><span class="rt-l">Hadith of the day · day ${c.hday}</span><p class="rt-tar-ar" lang="ar" dir="rtl">${h.ar}</p><p class="rt-en">${h.en}</p><p class="rt-src">${h.ref}</p></div>` : '';
  times = c.card && c.fast ? { suhoor: c.fast.suhoor, iftar: c.fast.iftar, taraweeh: night ? night.taraweeh : null, suhoor2: c.suhoor2 } : null;
  if (times) tar = `<div class="rt-card"><div class="rt-count" hidden><span class="rt-l" id="rt-cl"></span><span class="rt-v" id="rt-cd"></span></div><div class="rt-cols">`
    + col('Suhoor ends', 'suhoor', times.suhoor) + col('Iftar', 'iftar', times.iftar) + (night ? col('Taraweeh', 'tar', night.taraweeh) : '') + '</div></div>';
  const band = c.fast && !times ? `<div class="sh-fast"><p><span class="sh-fk">Suhoor ends<span lang="ar" dir="rtl">السحور</span></span><span class="sh-fv">${ap(c.fast.suhoor)}</span><span class="sh-fn">today, ${c.imsak ? 'Imsak' : 'at the Fajr adhan'}</span></p>`
    + `<p><span class="sh-fk">Iftar<span lang="ar" dir="rtl">الإفطار</span></span><span class="sh-fv">${ap(c.fast.iftar)}</span><span class="sh-fn">today, at the Maghrib adhan</span></p></div>` : '';
  const last = c.nights.length;
  const ten = c.nights.slice(20).map((x, i) => { const k = 21 + i; return `<li class="${k % 2 ? 'odd' : ''}${k === n ? ' is-now' : ''}"><span>${k}</span>${k % 2 ? STAR : ''}<small>${x.label.replace(', ', '<br>')}</small></li>`; }).join('');
  const tenNote = !n || n < 21 ? `They begin on the night of ${c.nights[20]?.label}${n ? `, in ${21 - n} night${21 - n === 1 ? '' : 's'}` : ''}. Seek Laylat al-Qadr in the odd nights.`
    : `Tonight is night ${n} of ${last}. Seek Laylat al-Qadr in the odd nights.`;
  return `<div class="rt-tonight">${head ? `<p class="rt-k">${head}</p>` : ''}${tar}${read}${dua}${hadith}${band}`
    + (c.nights.length > 20 && !c.season.after ? `<div class="rt-ten"><span class="rt-l">The last ten nights</span><ol>${ten}</ol><p class="rt-n">${tenNote} Each date is the evening that night begins.</p></div>` : '')
    + '</div>';
}

function tableHtml() {
  const cell = (k) => { const r = plan[k - 1]; return r ? `<button class="rt-rd" type="button" data-edit="${k}" aria-label="Night ${k} reading, ${span(r)}. Edit">Night ${k} · ${sa(r.from)}–${sa(r.to)}${r.own ? ' ✎' : ''}</button>` : ''; };
  const rows = [`<tr class="rt-eve"><th scope="row">–</th><td>${c.nights[0].label}<span class="rt-sm">${cell(1)}</span></td><td></td><td></td><td class="rt-wide">${cell(1)}</td></tr>`]
    .concat(c.days.map((d, i) => `<tr${i === c.today ? ' class="is-today" aria-current="date"' : ''}><th scope="row">${i + 1}${(i + 2) % 2 && i >= 19 && i + 2 <= c.nights.length ? STAR : ''}</th>`
      + `<td>${d.label}<span class="rt-sm">${cell(i + 2)}</span></td><td>${hm(d.suhoor)}</td><td>${hm(d.iftar)}</td><td class="rt-wide">${cell(i + 2)}</td></tr>`));
  return `<div class="rt-table"><div class="rt-th"><h2>Ramadan ${c.year} timetable</h2><span class="rt-acts"><button class="qp-ic" type="button" data-share-ramadan aria-label="Share the Ramadan timetable" title="Share">${icon('share')}</button><button class="qp-ic" type="button" data-print aria-label="Print the Ramadan timetable" title="Print">${icon('print')}</button></span></div>`
    + `<div class="rt-scroll"><table class="rt-tt"><thead><tr><th scope="col">Day</th><th scope="col">Date</th><th scope="col">Suhoor <small>AM</small></th><th scope="col">Iftar <small>PM</small></th><th scope="col" class="rt-wide">Taraweeh that night</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    + `<p class="rt-n">Suhoor ${c.imsak ? `ends at Imsak, ${c.imsak} min before Fajr` : 'ends at the Fajr adhan'}. Taraweeh at Isha iqama + ${c.taraweeh} min. Tap a night’s reading to match your masjid; the finishing night and the times are in <a href="#settings/location">Settings, Location</a>.</p></div>`;
}

// The month as text, for the share sheet (or the clipboard)
function shareText() {
  const lines = c.days.map((d, i) => { const r = plan[i + 1]; return `${i + 1}. ${d.label}: Suhoor ${ap(d.suhoor)}, Iftar ${ap(d.iftar)}${c.nights[i + 1] ? `, Taraweeh ${ap(c.nights[i + 1].taraweeh)}` : ''}${r ? ` (${sa(r.from)}–${sa(r.to)})` : ''}`; });
  return `Ramadan ${c.year} · ${c.place}\n${plan[0] ? `Night 1, ${c.nights[0].label}: Taraweeh ${ap(c.nights[0].taraweeh)} (${sa(plan[0].from)}–${sa(plan[0].to)})\n` : ''}${lines.join('\n')}`;
}

// Editing one night's reading: from and to, as surah and ayah, in a sheet
const options = (sel) => SURAH_EN.map((s, i) => `<option value="${i + 1}"${i + 1 === sel ? ' selected' : ''}>${i + 1} · ${esc(s)}</option>`).join('');
function openEdit(n) {
  editing = n;
  const r = plan[n - 1], prev = plan[n - 2], [fs, fa] = ayahOf(r.from), [ts, ta] = ayahOf(r.to);
  $('rte-in').innerHTML = `<h2 id="rte-title">Night ${n} reading</h2>`
    + `<p class="rt-n">Match your masjid’s schedule. ${prev ? `Night ${n - 1} ends at ${sa(prev.to)}. ` : ''}Each night after this one goes on from where it ends.</p>`
    + `<div class="rt-ed"><label for="rte-fs">From</label><select class="d-select d-select-sm" id="rte-fs">${options(fs)}</select><input class="d-input d-input-sm" type="number" id="rte-fa" min="1" inputmode="numeric" value="${fa}" aria-label="From ayah"></div>`
    + `<div class="rt-ed"><label for="rte-ts">To</label><select class="d-select d-select-sm" id="rte-ts">${options(ts)}</select><input class="d-input d-input-sm" type="number" id="rte-ta" min="1" inputmode="numeric" value="${ta}" aria-label="To ayah"></div>`
    + '<p class="rt-err" id="rte-err" role="alert"></p>'
    + `<div class="rt-btns"><button class="act-tile act-main" type="button" data-save>${icon('check')}<span>Save</span></button>${r.own ? `<button class="act-tile" type="button" data-unset aria-label="Use the even spread for this night">${icon('restart')}<span>Even spread</span></button>` : ''}`
    + `${Object.keys(c.edits).length ? `<button class="act-tile act-danger" type="button" data-reset aria-label="Reset all nights to the even spread">${icon('restart')}<span>Reset all</span></button>` : ''}<button class="act-tile" type="button" data-close>${icon('close')}<span>Close</span></button></div>`;
  editSheet.open();
}
function saveEdit() {
  const v = (id) => Math.round(+$(id).value), fs = v('rte-fs'), ts = v('rte-ts'), fa = v('rte-fa'), ta = v('rte-ta');
  const bad = (s, a) => !(a >= 1 && a <= AYAHS[s - 1]);
  const err = (t) => { $('rte-err').textContent = t; };
  if (bad(fs, fa)) return err(`${SURAH_EN[fs - 1]} has ${AYAHS[fs - 1]} ayahs.`);
  if (bad(ts, ta)) return err(`${SURAH_EN[ts - 1]} has ${AYAHS[ts - 1]} ayahs.`);
  const from = ayahId(fs, fa), to = ayahId(ts, ta), prev = plan[editing - 2];
  if (to < from) return err('The reading must end after it starts.');
  if (prev && from <= prev.to) return err(`Night ${editing - 1} reads to ${sa(prev.to)}, so start after that.`);
  c.onEdit(editing, [from, to]);
  editSheet.close();
}

export function initRamadan() {
  editSheet = sheet($('rte'));
  $('rt').addEventListener('click', (e) => {
    const t = e.target.closest('[data-play], [data-edit], [data-share-ramadan], [data-print]');
    if (!t || !c) return;
    if (t.dataset.play) c.play(+t.dataset.play);
    else if (t.dataset.edit) openEdit(+t.dataset.edit);
    else if (t.hasAttribute('data-share-ramadan')) c.share(`Ramadan ${c.year}`, shareText());
    else window.print(); // styles.css prints the timetable alone
  });
  $('rte').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return editSheet.close();
    if (e.target.closest('[data-save]')) return saveEdit();
    if (e.target.closest('[data-unset]')) { c.onEdit(editing, null); return editSheet.close(); }
    if (e.target.closest('[data-reset]')) { c.onReset(); return editSheet.close(); }
  });
}
