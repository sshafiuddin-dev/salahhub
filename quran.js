// Quran tab and player. Reciters, surahs and riwayat come from mp3quran.net when they are first needed; the audio streams
// from the reciter's server. Favorites, playlists and the place you stopped stay on this device (localStorage 'iqama-quran').
// The recitation has its own audio element, so an adhan or alert can pause it and hand it back afterwards.
import {
  trackId, trackInfo, buildCatalog, moshafOf, recitersFor, search, fmtTime, makeQueue, current, reshuffle, stepPos, afterEnd, rollLoop, loopMemory, pickReciter,
  cleanStore, hafsId, legacyTrack, retryWait, shouldRetry, nextRepeat, nextRate, toggle, cleanName, addList, addSurahList, setSurahs, setListRiwaya, renameList, removeList, addToList, removeFromList, moveInList, setListOrder, fileSafe, crc32, zipBlob,
} from './quran-logic.js';
import * as mo from './motion.js';
import { bubble, searchBox, crumbs, sheet as makeSheet, onSwipe, slideIn } from './controls.js';
import { initOffline } from './quran-offline.js';
import { nativeAudio, nativeOffline } from './quran-native.js';
import { tileArt, starArt, paintedArt, paintingOf, arNames, isMakki, SURAH_AR } from './quran-art.js';
import { esc } from './logic.js';
import { icon } from './icons.js';

const API = 'https://mp3quran.net/api/v3';
const $ = (id) => document.getElementById(id);
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/>${extra}</svg>`;
const num = (n) => `<text x="12" y="15.2" text-anchor="middle">${n}</text>`;
const IC = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" class="qp-solid"><path d="M7.5 4.5v15l12-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true" class="qp-solid"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  prev: svg('M6 5v14M19 5.5v13L9 12z'), next: svg('M18 5v14M5 5.5v13L15 12z'),
  back: svg('M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 4v4h4', num(10)), fwd: svg('M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 4v4h-4', num(10)),
  repeat: svg('M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3'),
  repeat1: svg('M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3', '<text x="12" y="14.6" text-anchor="middle">1</text>'),
  shuffle: svg('M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5'),
  heart: svg('M12 20.5S4 15.5 4 9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5c0 6-8 11-8 11z'),
  add: svg('M4 6h11M4 11h11M4 16h7M18 13v7M14.5 16.5h7'),
  up: svg('M6 15l6-6 6 6'), down: svg('M6 9l6 6 6-6'), left: svg('M15 5l-7 7 7 7'), close: svg('M6 6l12 12M18 6L6 18'),
  grip: '<svg viewBox="0 0 24 24" aria-hidden="true" class="qp-dots"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>',
  vol: svg('M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7'),
  more: '<svg viewBox="0 0 24 24" aria-hidden="true" class="qp-dots"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>',
  dl: svg('M12 4v11M7 10.5l5 5 5-5M5 19.5h14'), done: svg('M5 12.5l4.5 4.5L19 7.5'), stop: svg('M9 9h6v6H9z'),
};
const MB = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(.1, b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`);
const REPEAT_TEXT = { off: 'Repeat is off', all: 'Repeating the whole list', one: 'Repeating this surah' };
const btn = (q, ic, label, cls = '', word = '') => `<button class="qp-ic ${cls}" type="button" data-q="${q}" aria-label="${label}" title="${label}"${word ? ` data-short="${word}"` : ''}>${IC[ic]}</button>`;
// An action button (DESIGN.md, Buttons): an icon and a short word in the standard pill; the full name is for screen readers
const tile = (attrs, ic, word, label, cls = '') => `<button class="act-tile${cls}" type="button" ${attrs} aria-label="${esc(label)}">${ic}<span>${esc(word)}</span></button>`;
// What is playing: a ring that fills as the surah plays (the current surah only), red while it plays and grey when paused.
// pathLength 100, so the dash offset is 100 minus the percentage played. The timeline carries the same news for screen readers.
const eq = '<span class="qp-eq" aria-hidden="true"><svg viewBox="0 0 22 22"><circle class="qp-ring-bg" cx="11" cy="11" r="9"/>'
  + '<circle class="qp-ring" cx="11" cy="11" r="9" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg></span>';
// The same ring, larger, round Now playing's play button: it fills as the surah plays (paint() moves every .qp-ring)
const PRING = '<svg class="qp-pring-svg" viewBox="0 0 44 44" aria-hidden="true"><circle class="qp-ring-bg" cx="22" cy="22" r="20.5"/>'
  + '<circle class="qp-ring" cx="22" cy="22" r="20.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>';
const timeline = () => `<div class="qp-time"><span class="qp-cur">0:00</span><div class="qp-track"><div class="qp-buf"></div><div class="qp-fill"></div>`
  + `<input class="qp-seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the surah" disabled></div><span class="qp-dur">0:00</span></div>`;
const transport = () => `${btn('shuffle', 'shuffle', 'Shuffle', 'qp-extra')}${btn('prev', 'prev', 'Previous surah')}${btn('back', 'back', 'Back 10 seconds', 'qp-extra')}`
  + `${btn('toggle', 'play', 'Play', 'qp-play')}${btn('fwd', 'fwd', 'Forward 10 seconds', 'qp-extra')}${btn('next', 'next', 'Next surah')}${btn('repeat', 'repeat', 'Repeat', 'qp-extra')}`;

export function initQuran({ say, stopOthers }) {
  let store = cleanStore(null);
  try { store = cleanStore(JSON.parse(localStorage.getItem('iqama-quran') || '{}')); } catch (e) {}
  // The Android app plays the Quran in the car itself: it gets the favourites, playlists and riwayah whenever they change
  const toApp = () => {
    const app = window.IqamaApp;
    if (!app || typeof app.quranStore !== 'function') return; // a browser, or an app from before this
    try { app.quranStore(JSON.stringify({ favR: store.favR, favT: store.favT, lists: store.lists, riwaya: store.riwaya, last: store.last, shuffle: store.shuffle, rate: store.rate })); } catch (e) {} // last: the car carries on from it when it is newer (CarQuran.newerLast)
  };
  // Hearts tapped in the car (Android Auto) since the page last looked: [[track id or "r:<reciter>", on], ...], taken in before the app gets the store back
  const takeCar = () => {
    let ops = [];
    try { ops = JSON.parse(window.IqamaApp?.carFavs?.() || '[]'); } catch (e) {}
    if (!Array.isArray(ops)) ops = [];
    for (const [id, on] of ops) {
      if (typeof id !== 'string' || !/^(\d+|r):\d+$/.test(id)) continue;
      const [key, item] = id[0] === 'r' ? ['favR', +id.slice(2)] : ['favT', id];
      store[key] = on ? [...new Set([...store[key], item])] : store[key].filter(x => x !== item);
    }
    return ops.length;
  };
  const save = () => { takeCar(); try { localStorage.setItem('iqama-quran', JSON.stringify(store)); } catch (e) {} toApp(); };
  if (takeCar()) save(); else toApp();
  // The same later, with the hearts on screen repainted: back to the app after a drive, or the app saying a heart was tapped
  const carSync = () => { if (!takeCar()) return toApp(); save(); paint(); tabEl.querySelectorAll('[data-act="fav-r"]').forEach(b => b.setAttribute('aria-pressed', String(store.favR.includes(+b.dataset.id)))); if (view === 'favorites' && !query) renderList(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) carSync(); });
  // Reciters' names in Arabic, for the letter on their tile: { at, names: { id: name } }, refreshed once a week
  let ar = { at: 0, names: {} };
  try { const a = JSON.parse(localStorage.getItem('iqama-quran-ar') || '{}'); if (a && typeof a.names === 'object') ar = { at: +a.at || 0, names: a.names }; } catch (e) {}

  let cat = null, catP = null, failed = false;
  const dlAllOn = new Set(); // recitations whose Download all is under way
  let carGone = false; // the car's surahs, removed but still undoable
  let view = store.favR.length || store.favT.length ? 'favorites' : 'reciters', query = '', detail = null; // start on Favorites once there are any // detail: { type: 'reciter', id, m } | { type: 'surah', n } | { type: 'list', id }
  let q = null, cur = store.last ? { id: store.last.id, label: store.last.title, sub: store.last.sub, url: store.last.url } : null;
  let startAt = 0, scrubbing = false, interrupted = false, lastSaved = 0, wasPlaying = false;
  // wanted: the listener means it to be playing (not paused by them, by an adhan, or finished).
  // rec: set while getting over a dropped connection: { t: where to pick up, attempt, timer }.
  let wanted = false, rec = null, stallTimer = 0;
  // An app new enough keeps them itself, the same files the car plays
  const appFiles = (() => { try { return typeof window.IqamaApp?.carList === 'function' && JSON.parse(window.IqamaApp.appInfo()).files === true; } catch (e) { return false; } })();
  const off = appFiles ? nativeOffline(window.IqamaApp, { describe: (id) => { const i = cat && trackInfo(cat, id); return i && { url: i.url, title: label(i), sub: sub(i) }; } })
    : initOffline(); // recitations kept on this device
  // In the Android app a download asked for here is kept for the car too (it cannot read this page's files): CarFiles
  const keepDl = (url, e) => { off.keep(url, e, 'download'); if (!appFiles) try { window.IqamaApp?.carDownload?.(JSON.stringify([{ id: e.id, url, title: e.title, sub: e.sub }])); } catch (err) {} };
  const carFiles = () => { if (appFiles) return null; try { return JSON.parse(window.IqamaApp?.carFiles?.() || 'null'); } catch (e) { return null; } };
  // The Android app (new enough to say so) plays through its own player, the car's too; a browser and older apps here
  const native = (() => { try { return typeof window.IqamaApp?.player === 'function' && JSON.parse(window.IqamaApp.appInfo()).player === true; } catch (e) { return false; } })();
  const srcOf = (url) => (native ? url : off.src(url)); // the app has its own copies (CarFiles)
  const audio = native ? nativeAudio(window.IqamaApp, { queue: nativeQueue, follow }) : new Audio();
  audio.preload = 'metadata';
  audio.volume = store.vol;
  const isPlaying = () => !!audio.src && !audio.paused && !audio.ended;
  const active = () => isPlaying() || !!rec;

  // ---- Markup that lives outside the tab: the docked player, the now-playing screen and one dialog ----
  const tabEl = $('tab-quran'), listEl = $('qp-list'), detailEl = $('qp-detail');
  document.querySelector('.view').insertAdjacentHTML('beforeend',
    `<section class="qp-player" id="qp-player" aria-label="Quran player" hidden>${timeline()}<div class="qp-ctl">`
    + `<button class="qp-meta" type="button" data-q="open" aria-label="Open now playing"><span class="qp-thumb"><span class="qp-art" aria-hidden="true"></span>${eq}</span><span class="qp-txt"><b class="qp-label"></b><small class="qp-sub"></small></span></button>`
    + `<div class="qp-btns">${transport()}</div>`
    + `<div class="qp-side">${btn('fav', 'heart', 'Add this surah to favorites', 'qp-extra qp-heart')}${btn('add', 'add', 'Add this surah to a playlist', 'qp-extra')}${btn('open', 'up', 'Open now playing and the queue')}${btn('dismiss', 'close', 'Stop and close the player')}</div>`
    + '</div></section>');
  document.body.insertAdjacentHTML('beforeend',
    `<div class="qp-now" id="qp-now" role="dialog" aria-modal="true" aria-label="Now playing" hidden><div class="qp-now-in">`
    // Now playing is a card: the surah's picture with the timeline over its foot, then the surah, the three round
    // buttons, a row of quieter ones, and the rest (10 seconds back and on, speed, volume) behind ⋯
    + `<div class="qp-card"><div class="qp-cover"><div class="qp-art qp-art-lg" aria-hidden="true"></div>`
    + `<div class="qp-cover-top">${btn('close', 'down', 'Close now playing', 'qp-on-art')}${btn('dismiss', 'close', 'Stop and close the player', 'qp-on-art')}</div>${timeline()}</div>`
    + `<div class="qp-info"><p class="qp-style"></p><p class="qp-ar" lang="ar" dir="rtl"></p><h2 class="qp-label"></h2><p class="qp-by"><span class="qp-reciter"></span>${btn('fav-reciter', 'heart', 'Add this reciter to favorites', 'qp-heart')}</p><p class="qp-next"></p><button class="act-tile qp-reroll" type="button" data-q="reroll" hidden aria-label="Play this surah by a different reciter">${icon('swapReciter')}<span>Other reciter</span></button></div>`
    + `<div class="qp-btns qp-round">${btn('prev', 'prev', 'Previous surah')}<span class="qp-pring">${btn('toggle', 'play', 'Play', 'qp-play')}${PRING}</span>${btn('next', 'next', 'Next surah')}</div>`
    + `<div class="qp-more">${btn('fav', 'heart', 'Add this surah to favorites', 'qp-heart', 'Surah')}${btn('shuffle', 'shuffle', 'Shuffle', '', 'Shuffle')}${btn('repeat', 'repeat', 'Repeat', '', 'Repeat')}`
    + `${btn('add', 'add', 'Add this surah to a playlist', '', 'Add')}<button class="qp-ic" type="button" data-q="extras" aria-expanded="false" aria-controls="qp-extras" aria-label="More controls" title="More controls" data-short="More">${IC.more}</button></div>`
    + `<div class="qp-extras" id="qp-extras" hidden>${btn('back', 'back', 'Back 10 seconds', '', 'Back')}${btn('fwd', 'fwd', 'Forward 10 seconds', '', 'Forward')}`
    + `<button class="qp-ic qp-rate" type="button" data-q="rate" aria-label="Playback speed" title="Playback speed" data-short="Speed"><b class="qp-rate-v">1×</b></button>`
    + `<label class="qp-vol">${IC.vol}<input type="range" min="0" max="100" step="1" id="qp-vol" aria-label="Volume"></label></div></div>`
    + `<h3 class="qp-h">Up next</h3><ol class="qp-rows qp-queue" id="qp-queue"></ol></div></div>`
    + '<dialog class="qp-dlg" id="qp-dlg" aria-labelledby="qp-dlg-h"><div class="qp-dlg-in" id="qp-dlg-in"></div></dialog>');
  const player = $('qp-player'), now = $('qp-now'), dlg = $('qp-dlg'), dlgIn = $('qp-dlg-in'), app = document.querySelector('.app');
  $('qp-vol').value = Math.round(store.vol * 100);
  if (native) now.querySelector('.qp-vol').style.display = 'none'; // the device's volume buttons set it
  bubble($('qp-vol'), 'rng-vol', (v) => `${v}%`); // the fill and a percent label above the thumb while it moves

  // ---- Catalogue ----
  // The lists are kept too (in the 'quran-audio' cache, beside the recitations), so the tab and the queue work offline
  const get = (path) => fetch(`${API}/${path}`).then(r => {
    if (!r.ok) throw new Error(`mp3quran answered ${r.status}`);
    if ('caches' in window) { const copy = r.clone(); caches.open('quran-audio').then(c => c.put(`${API}/${path}`, copy)).catch(() => {}); }
    return r.json();
  }).catch(async (e) => {
    const hit = 'caches' in window && await caches.match(`${API}/${path}`).catch(() => null);
    if (hit) return hit.json();
    throw e;
  });
  function ensureCat() {
    if (cat) return Promise.resolve(cat);
    return catP ||= Promise.all([get('suwar?language=eng'), get('reciters?language=eng'), get('riwayat?language=eng')]).then(([s, r, w]) => {
      const c = buildCatalog(s, r, w);
      if (!c.reciters.length) throw new Error('no reciters');
      cat = c; failed = false;
      if (store.riwaya === 'hafs') { store.riwaya = hafsId(cat); save(); }
      if (store.riwaya !== 'all' && !cat.riwayat.some(x => x.id === store.riwaya)) store.riwaya = 'all';
      $('qp-riwaya').innerHTML = `<option value="all">All riwayat (${cat.moshaf.size} recitations)</option>` + cat.riwayat.map(x => `<option value="${x.id}">${esc(x.name)} (${x.count})</option>`).join('');
      $('qp-riwaya').value = store.riwaya;
      $('qp-riwaya').disabled = false;
      // the old player remembered a reciter and a surah: carry them over once, as the place to start from
      const old = legacyTrack(cat, store.legacy);
      delete store.legacy;
      if (old && !cur) setCurrent(trackInfo(cat, old), 0);
      restoreQueue();
      if (appFiles) off.refresh(); // the car's own files can be named now
      save();
      loadArabic();
      paint(); // Now playing's reciter heart needs the list
      return cat;
    }).catch((e) => { catP = null; failed = true; console.warn('IqamaHub: Quran list failed', e); throw e; });
  }
  function loadArabic() {
    if (Date.now() - ar.at < 7 * 864e5 && Object.keys(ar.names).length) return;
    get('reciters?language=ar').then((j) => {
      const names = arNames(j);
      if (!Object.keys(names).length) return;
      ar = { at: Date.now(), names };
      try { localStorage.setItem('iqama-quran-ar', JSON.stringify(ar)); } catch (e) {}
      artKey = ''; paintArt();
      if (!tabEl.hidden) renderList();
    }).catch(() => {});
  }
  // The pictures for a track: the reciter's tile and the surah's card
  const reciterOf = (id) => cat?.moshaf.get(+String(id).split(':')[0])?.reciterId;
  const tileFor = (name, rid) => tileArt({ reciter: name, reciterAr: ar.names[rid] });
  let artKey = '';
  function paintArt() {
    const i = cur && info(cur.id), key = i ? `${cur.id}|${ar.names[reciterOf(cur.id)] || ''}` : '';
    if (key === artKey) return;
    artKey = key;
    player.querySelector('.qp-art').innerHTML = i ? tileFor(i.reciter, reciterOf(cur.id)) : '';
    const mk = i && cat?.surahs.get(i.n)?.makki;
    now.querySelector('.qp-art').innerHTML = i ? paintedArt({ n: i.n, makki: mk }) + starArt({ n: i.n, reciter: i.reciter, title: label(i), makki: mk, cover: true }) : '';
    now.querySelector('.qp-ar').textContent = i ? SURAH_AR[i.n - 1] || '' : '';
  }
  // What a track is: from mp3quran's lists, or, with none (offline), from what was kept with the recitation
  function savedInfo(id) {
    const hit = Object.entries(off.list()).find(([, e]) => e.id === id);
    if (!hit) return null;
    const [url, e] = hit, cut = e.sub.indexOf(' · ');
    return { id, n: +id.split(':')[1], title: e.title.replace(/^\d+\.\s*/, ''), reciter: cut < 0 ? e.sub : e.sub.slice(0, cut), style: cut < 0 ? '' : e.sub.slice(cut + 3), url };
  }
  const info = (id) => (cat && trackInfo(cat, id)) || savedInfo(id);
  const label = (i) => `${i.n}. ${i.title}`, sub = (i) => [i.reciter, i.style.replace(/^Hafs A.n Assem(?: · )?/, '')].filter(Boolean).join(' · '); // Hafs is most recitations, so a row names only the others
  function setCurrent(i, at) {
    cur = { id: i.id, label: label(i), sub: sub(i), url: i.url };
    store.last = { id: i.id, t: at, title: cur.label, sub: cur.sub, url: i.url, queue: (q ? q.ids : [i.id]).slice(0, 400) };
    if (q?.random) store.last.random = q.random;
  }
  // After a reload only the saved track ids are known; this rebuilds the queue once the catalogue is in
  function restoreQueue() {
    if (q || !cur || !cat) return;
    let ids = (store.last?.queue || []).filter(id => info(id));
    // random reciters: keep the queue as it was, even one surah long, and carry on picking
    if (store.last?.random && ids.includes(cur.id)) { q = makeQueue(ids, ids.indexOf(cur.id)); q.random = store.last.random; return; }
    if (ids.length < 2 || !ids.includes(cur.id)) { const m = cat.moshaf.get(+cur.id.split(':')[0]); ids = m ? m.surahs.map(s => trackId(m.id, s)) : [cur.id]; }
    if (!ids.includes(cur.id)) ids = [cur.id];
    q = makeQueue(ids, ids.indexOf(cur.id), store.shuffle);
  }

  // ---- The app's player (quran-native.js) ----
  function nativeQueue() {
    if (!cur) return null;
    const ids = q ? q.order.map(i => q.ids[i]) : [cur.id];
    const items = ids.map((id) => { const i = info(id); return id === cur.id ? { id, url: cur.url, title: cur.label, sub: cur.sub } : i && { id, url: i.url, title: label(i), sub: sub(i) }; });
    const here = q && ids[q.pos] === cur.id ? q.pos : ids.indexOf(cur.id);
    const queue = items.filter(t => t && t.url), at = queue.indexOf(items.slice(here).find(t => t && t.id === cur.id));
    return at < 0 ? null : { queue, at, pos: (startAt || store.last?.t || 0) * 1000, repeat: store.repeat };
  }
  // The app went on to another surah, or the car picked one: the page follows
  function follow(s) {
    const i = info(s.id);
    if (!i) { ensureCat().then(() => { if (info(s.id)) audio.report(s); }).catch(() => {}); return ''; }
    const ids = (s.ids || []).filter(id => /^\d+:\d{1,3}$/.test(id)), here = ids[s.at] === s.id ? s.at : ids.indexOf(s.id);
    const mine = q ? q.order.map(n => q.ids[n]) : [];
    if (here >= 0 && mine.join() === ids.join()) q.pos = here;
    else {
      const random = q?.random;
      q = makeQueue(here < 0 ? [s.id] : ids, Math.max(0, here));
      if (random && random.surahs.includes(i.n)) q.random = random;
    }
    startAt = 0;
    setCurrent(i, (s.pos || 0) / 1000);
    nextLoop(); // random reciters: the next loop is picked at the last surah
    save(); showPlayer(); mediaMeta();
    if (!now.hidden) renderQueue();
    return i.url;
  }

  // ---- Playback ----
  function start() {
    stopOthers();
    interrupted = false;
    wanted = true;
    audio.preload = 'auto'; // once playing, let the browser read well ahead, so a short drop is not heard at all
    // the last try failed (or the connection went while it was paused): load it again from the same place
    if (audio.error && cur && cur.url) { rec ||= { t: audio.currentTime || store.last?.t || 0, attempt: 0, timer: 0 }; return retry(); }
    audio.play().catch((err) => {
      if (err && err.name === 'AbortError') return;
      if (rec || audio.error) return paint(); // the 'error' event has it: either a retry is planned, or it already said why not
      say(err && err.name === 'NotAllowedError' ? 'Tap play to start the recitation.' : 'This recitation could not play. Check the connection.');
      paint();
    });
  }
  // ---- Getting over a dropped connection: keep the place, try again with longer and longer waits, and at once
  // when the device says it is back online; then carry on from the same second ----
  function stopRecover() {
    clearTimeout(stallTimer); stallTimer = 0;
    if (rec) { clearTimeout(rec.timer); rec = null; }
  }
  function retry() {
    if (!rec || !cur || !cur.url) return;
    clearTimeout(rec.timer); rec.timer = 0;
    if (navigator.onLine !== false) rec.attempt++; // tries made while offline do not count against the limit
    startAt = rec.t;
    audio.src = srcOf(cur.url); // kept on the device by now? then it carries on with no connection at all
    audio.playbackRate = store.rate;
    audio.play().catch(() => {}); // a failure comes back as an 'error' event, which plans the next try
    paint();
  }
  // Returns false when it is not worth trying again (then the caller says so)
  function lost(code) {
    if (!wanted || !cur || !cur.url) return false;
    const online = navigator.onLine !== false;
    if (!shouldRetry(code, rec ? rec.attempt : 0, online)) { stopRecover(); wanted = false; return false; }
    if (!rec) {
      rec = { t: audio.currentTime || startAt || 0, attempt: 0, timer: 0 };
      say('The connection dropped. The recitation will carry on from here when it is back.');
    } else if (audio.currentTime > 0) rec.t = audio.currentTime;
    clearTimeout(rec.timer);
    // offline the 'online' event usually comes first; the slow timer is there for devices that never send it
    rec.timer = setTimeout(retry, (online ? retryWait(rec.attempt) : 30) * 1000);
    paint(); paintTime();
    return true;
  }
  // The user (or an adhan) paused: nothing to get back to
  function pause() { wanted = false; stopRecover(); audio.pause(); paint(); }
  addEventListener('online', () => { if (rec) retry(); });

  function load(id, at, autoplay) {
    const i = info(id);
    if (!i) return say('That recitation is no longer on mp3quran.net.');
    nextLoop();
    stopRecover();
    setCurrent(i, at);
    save();
    startAt = at;
    audio.src = srcOf(i.url);
    audio.playbackRate = store.rate;
    showPlayer();
    paint(); paintTime(); mediaMeta();
    if (!now.hidden) renderQueue();
    if (autoplay) start();
  }
  function playQueue(ids, index) {
    q = makeQueue(ids, index, store.shuffle);
    load(current(q), 0, true);
  }
  // ---- Random reciters: the surahs are fixed; a reciter is picked for each, and picked again on every loop ----
  const surahNames = (ns) => ns.map(n => cat.surahs.get(n)?.name || `Surah ${n}`).join(', ');
  function roll(surahs, riwaya, memory, tell) {
    // with shuffle on, each loop plays the surahs in a new order; the queue itself is never reshuffled, so no reciter plays twice in a row
    const order = store.shuffle ? makeQueue(surahs, Math.floor(Math.random() * surahs.length), true).order.map(i => surahs[i]) : surahs;
    const r = rollLoop(cat, order, { riwaya, favR: store.favR, playable: (url) => !offline() || off.has(url) }, memory);
    if (r.missing.length && (tell || !r.ids.length)) say(offline() ? `Not saved on this device, so skipped: ${surahNames(r.missing)}.` : `No reciter has ${surahNames(r.missing)} in this riwayah, so it is skipped.`);
    else if (r.fellBack.length && tell) say(`None of your favorite reciters has ${surahNames(r.fellBack)} in this riwayah, so another reciter recites it.`);
    return r.ids;
  }
  function playRandom(surahs, riwaya, from) { // from: the surah to start at (the rest of the loop follows)
    const go = () => {
      const ids = roll(surahs, riwaya, undefined, true);
      if (!ids.length) return;
      q = makeQueue(ids, Math.max(0, ids.findIndex(id => +id.split(':')[1] === from)));
      q.random = { surahs, riwaya };
      load(current(q), 0, true);
    };
    if (cat) return go();
    ensureCat().then(go).catch(() => say('Could not load the reciters. Check the connection.'));
  }
  // At the last surah of a loop, with the list repeating: pick the next loop now, so Up next shows it and it is fetched ahead
  function nextLoop() {
    if (!q?.random || !cat || store.repeat !== 'all' || q.pos !== q.order.length - 1) return;
    const ids = roll(q.random.surahs, q.random.riwaya, loopMemory(q.ids), false);
    if (!ids.length) return;
    const all = [...q.ids, ...ids], cut = Math.max(0, all.length - 400); // drop the oldest loops, as the saved queue does
    q = { ...q, ids: all.slice(cut), order: all.slice(cut).map((_, k) => k), pos: q.pos - cut };
    if (store.last) store.last.queue = q.ids;
  }
  // "Different reciter": pick again for the surah playing, not the reciter before or after it; favorites first, then anyone
  function reroll() {
    if (!q?.random || !cur || !cat) return;
    const me = reciterOf(cur.id), near = [q.ids[q.order[q.pos - 1]], q.ids[q.order[q.pos + 1]]].filter(Boolean).map(reciterOf);
    const opts = { n: +cur.id.split(':')[1], riwaya: q.random.riwaya, avoid: [me, ...near], playable: (url) => !offline() || off.has(url) };
    const clear = (x) => x && !opts.avoid.includes(x.reciterId);
    let p = pickReciter(cat, { ...opts, favR: store.favR });
    if (!clear(p)) { const any = pickReciter(cat, opts); if (clear(any) || p?.reciterId === me) p = any; } // beyond favorites before a reciter twice in a row
    if (!p || p.reciterId === me) return say(offline() ? 'No other reciter of this surah is saved on this device.' : 'No other reciter has this surah in this riwayah.');
    q = { ...q, ids: q.ids.slice() };
    q.ids[q.order[q.pos]] = p.id;
    load(p.id, 0, true);
  }
  function togglePlay() {
    if (!cur) return;
    if (active()) return pause(); // also stops waiting for a dropped connection
    if (!audio.src) { // first play after a reload: start from the saved place at once, and fetch the lists behind it
      const at = store.last?.t || 0;
      if (!cur.url) return void ensureCat().then(() => { restoreQueue(); load(cur.id, at, true); }).catch(() => say('Could not load the reciters. Check the connection.'));
      startAt = at;
      audio.src = srcOf(cur.url);
      audio.playbackRate = store.rate;
      ensureCat().then(() => { restoreQueue(); if (!now.hidden) renderQueue(); }).catch(() => {});
      mediaMeta();
    }
    start();
  }
  // Offline, only what is kept on this device can play: the queue passes over the rest
  const offline = () => navigator.onLine === false;
  const playable = (id) => { const i = info(id); return !!i && (!offline() || off.has(i.url)); };
  function nextPos(dir) {
    let p = q.pos;
    for (let k = 0; k < q.ids.length; k++) {
      p = stepPos({ ...q, pos: p }, dir, store.repeat);
      if (p < 0 || playable(q.ids[q.order[p]])) return p;
    }
    return -1;
  }
  function step(dir) {
    const go = () => {
      restoreQueue();
      if (!q) return;
      if (dir < 0 && audio.currentTime > 3) { audio.currentTime = 0; return; }
      const p = nextPos(dir);
      if (p < 0) return say(offline() ? 'No other surah in this list is saved on this device.' : dir > 0 ? 'That was the last surah in this list.' : 'This is the first surah in this list.');
      q.pos = p;
      load(current(q), 0, true);
    };
    if (q) return go(); // the queue is already there: no need for the lists (they may not load offline)
    ensureCat().then(go).catch(() => say('Could not load the list. Check the connection.'));
  }
  const seekBy = (s) => { if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(Math.max(0, audio.currentTime + s), audio.duration - .25); };
  // Stop and close: the × on the bar or on the picture in Now playing, or a swipe. The bar leaves (a short fade and drop, or
  // the swipe's own slide), and Undo, for 8 seconds, brings back the same surah, queue and place, paused.
  function dismiss({ swiped = false } = {}) {
    const snap = cur ? { cur: { ...cur }, q: q && JSON.parse(JSON.stringify(q)), last: store.last && { ...store.last }, t: audio.currentTime || store.last?.t || 0 } : null;
    wanted = false; stopRecover();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    cur = null; q = null; store.last = null; interrupted = false;
    save();
    paint();
    const hide = () => { player.hidden = true; player.style.transform = ''; player.style.opacity = ''; player.style.transition = ''; };
    if (swiped) hide();
    else mo.done(mo.animate(player, { opacity: [1, 0], transform: ['none', 'translateY(12px)'] }, { duration: mo.T.dur.fast * .85, ease: 'easeOut' })).then(hide);
    if (snap) say('Player closed.', { label: 'Undo', fn: () => restore(snap) });
  }
  function restore(s) {
    if (cur) return; // something else started in the meantime
    q = s.q; cur = s.cur; store.last = s.last ? { ...s.last, t: s.t } : null;
    save();
    startAt = s.t;
    audio.src = srcOf(cur.url);
    audio.playbackRate = store.rate;
    showPlayer(); paint(); paintTime(); mediaMeta();
  }
  audio.addEventListener('loadedmetadata', () => {
    if (startAt > 0 && startAt < audio.duration - 5) audio.currentTime = startAt;
    startAt = 0;
    paintTime();
  });
  audio.addEventListener('ended', () => {
    const r = q ? (store.repeat === 'one' ? 'again' : nextPos(1)) : -1;
    if (r === 'again') { audio.currentTime = 0; return start(); }
    if (r >= 0) { q.pos = r; return load(current(q), 0, true); }
    wanted = false;
    if (store.last) { store.last.t = 0; save(); }
    paint();
  });
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    if (!lost(audio.error ? audio.error.code : 0)) say('This recitation could not load. Check the connection, or try another reciter.');
    paint();
  });
  // Some browsers never raise an error when the connection goes mid-surah; they just wait. After 20 seconds of
  // waiting (3 when the device already knows it is offline), start again from the same place.
  const watchStall = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => { if (wanted && !audio.paused && audio.readyState < 3) lost(0); }, navigator.onLine === false ? 3000 : 20000);
  };
  audio.addEventListener('waiting', watchStall);
  audio.addEventListener('stalled', () => { if (wanted && !audio.paused && audio.readyState < 3) watchStall(); });
  // Keep what is played, and fetch the next surah in the queue ahead, so the list carries on if the connection goes
  function keepAhead() {
    if (!cur || !cur.url) return;
    const p = q && cat ? afterEnd(q, store.repeat) : -1;
    const next = p === 'again' || p < 0 ? null : info(q.ids[q.order[p]]);
    off.guard([cur.url, next && next.url]);
    off.keep(cur.url, { id: cur.id, title: cur.label, sub: cur.sub });
    if (next) off.keep(next.url, { id: next.id, title: label(next), sub: sub(next) });
  }
  audio.addEventListener('playing', () => {
    keepAhead();
    clearTimeout(stallTimer); stallTimer = 0;
    if (rec) { stopRecover(); say('Back online. Carrying on.'); }
  });
  for (const ev of ['play', 'playing', 'pause', 'waiting', 'canplay']) audio.addEventListener(ev, paint);
  for (const ev of ['timeupdate', 'durationchange', 'progress', 'seeked']) audio.addEventListener(ev, paintTime);
  audio.addEventListener('timeupdate', () => {
    if (rec || startAt) return; // reloading after a drop sends the clock to 0 for a moment: that is not the place to keep
    if (store.last && Math.abs(audio.currentTime - lastSaved) >= 5) { lastSaved = store.last.t = audio.currentTime; keepWhen(); save(); }
  });
  const keepWhen = () => { store.last.w = Date.now(); if (Number.isFinite(audio.duration)) store.last.d = audio.duration; };
  const keepPlace = () => { if (store.last && audio.getAttribute('src') && !audio.ended && audio.currentTime > 0) { store.last.t = audio.currentTime; keepWhen(); save(); } paintCarry(); };
  audio.addEventListener('pause', keepPlace);
  addEventListener('pagehide', keepPlace);

  // Lock screen and headset buttons
  function mediaMeta() {
    if (!('mediaSession' in navigator) || !cur) return;
    const mk = cat?.surahs.get(+String(cur.id).split(':')[1])?.makki;
    const set = (artwork) => { try { navigator.mediaSession.metadata = new MediaMetadata({ title: cur.label, artist: cur.sub, album: `Quran · ${isMakki(+String(cur.id).split(':')[1], mk) ? 'Makki' : 'Madani'}`, artwork }); } catch (e) {} };
    const icon = [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }], i = info(cur.id), id = cur.id;
    set(icon);
    if (!i) return;
    // the surah's painting as the lock-screen picture, the app icon where it cannot be shown
    set([{ src: new URL(paintingOf(i.n, mk), location.href).href, sizes: '720x720', type: 'image/webp' }, ...icon]);
  }
  if ('mediaSession' in navigator) {
    const on = (name, fn) => { try { navigator.mediaSession.setActionHandler(name, fn); } catch (e) {} };
    on('play', togglePlay); on('pause', pause);
    on('previoustrack', () => step(-1)); on('nexttrack', () => step(1));
    on('seekbackward', (d) => seekBy(-(d.seekOffset || 10))); on('seekforward', (d) => seekBy(d.seekOffset || 10));
    on('seekto', (d) => { if (Number.isFinite(d.seekTime)) audio.currentTime = d.seekTime; });
  }
  // In the Android app, WebView does not pass navigator.mediaSession on to the phone: tell the app what is playing, for
  // its notification and lock screen, and take its buttons through window.iqamaMedia (set up at the end).
  function appMedia() {
    const app = window.IqamaApp;
    if (native || !app || typeof app.media !== 'function') return; // a browser, an app from before this, or its own player
    const at = (v) => (Number.isFinite(v) ? v : 0);
    try {
      app.media(JSON.stringify(cur ? { state: active() ? 'playing' : 'paused', title: cur.label, artist: cur.sub,
        position: at(audio.currentTime), duration: at(audio.duration), rate: audio.playbackRate || 1 } : { state: 'none' }));
    } catch (e) {}
  }
  for (const ev of ['seeked', 'durationchange', 'ratechange']) audio.addEventListener(ev, appMedia);

  // ---- Painting the player (the docked bar and the now-playing screen share every control) ----
  const all = (sel) => document.querySelectorAll(`#qp-player ${sel}, #qp-now ${sel}`);
  function showPlayer() {
    if (!player.hidden) return;
    player.hidden = false;
    mo.rise(player, mo.T.dist.lg);
  }
  function paint() {
    const playing = active(), busy = !!rec || (playing && audio.readyState < 3);
    for (const el of [player, now]) el.dataset.state = busy ? 'loading' : playing ? 'playing' : 'paused';
    tabEl.toggleAttribute('data-playing', playing); // styles.css: the Carry on card stands aside while something plays
    all('.qp-label').forEach(el => { el.textContent = cur ? cur.label : ''; });
    all('.qp-sub').forEach(el => { el.textContent = cur ? cur.sub : ''; });
    const cut = cur ? cur.sub.indexOf(' · ') : -1; // "Reciter · Riwayah · Style"
    now.querySelector('.qp-reciter').textContent = cur ? (cut < 0 ? cur.sub : cur.sub.slice(0, cut)) : '';
    now.querySelector('.qp-style').textContent = cur && cut >= 0 ? cur.sub.slice(cut + 3) : '';
    paintArt();
    now.querySelector('.qp-reroll').hidden = !q?.random;
    all('[data-q="toggle"]').forEach(el => {
      if (playing !== wasPlaying || !el.firstElementChild) { el.innerHTML = playing ? IC.pause : IC.play; mo.turn(el.firstElementChild); }
      el.setAttribute('aria-label', playing ? 'Pause' : 'Play'); el.title = playing ? 'Pause' : 'Play';
    });
    wasPlaying = playing;
    all('[data-q="repeat"]').forEach(el => {
      el.innerHTML = store.repeat === 'one' ? IC.repeat1 : IC.repeat;
      el.setAttribute('aria-pressed', String(store.repeat !== 'off')); el.setAttribute('aria-label', `${REPEAT_TEXT[store.repeat]}. Change repeat`); el.title = REPEAT_TEXT[store.repeat];
    });
    all('[data-q="shuffle"]').forEach(el => { el.setAttribute('aria-pressed', String(store.shuffle)); el.title = store.shuffle ? 'Shuffle is on' : 'Shuffle is off'; });
    const fav = !!cur && store.favT.includes(cur.id);
    all('[data-q="fav"]').forEach(el => { el.setAttribute('aria-pressed', String(fav)); el.setAttribute('aria-label', fav ? 'Remove this surah from favorites' : 'Add this surah to favorites'); });
    const rid = cur ? reciterOf(cur.id) : null, favR = store.favR.includes(rid), rb = now.querySelector('[data-q="fav-reciter"]'), who = now.querySelector('.qp-reciter').textContent;
    rb.hidden = rid == null; // known once the reciters' list has loaded
    rb.setAttribute('aria-pressed', String(favR)); rb.setAttribute('aria-label', favR ? `Remove ${who} from favorite reciters` : `Add ${who} to favorite reciters`); rb.title = rb.getAttribute('aria-label');
    all('[data-q="rate"]').forEach(el => { el.firstElementChild.textContent = `${store.rate}×`; el.setAttribute('aria-label', `Playback speed ${store.rate}×`); });
    markRows();
    if (native) audio.sync();
    if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'; } catch (e) {}
    appMedia();
  }
  // The row of whatever is playing shows moving bars in place of its number
  function markRows() {
    const playing = isPlaying();
    document.querySelectorAll('li[data-track]').forEach(li => {
      const on = !!cur && li.dataset.track === cur.id;
      li.classList.toggle('is-cur', on);
      li.classList.toggle('is-playing', on && playing);
    });
  }
  function paintTime() {
    const d = audio.duration, has = Number.isFinite(d) && d > 0;
    const t = rec ? rec.t : audio.getAttribute('src') ? (startAt || audio.currentTime) : (store.last?.t || 0);
    let buf = 0;
    try { for (let i = 0; i < audio.buffered.length; i++) if (audio.buffered.start(i) <= t + 1) buf = Math.max(buf, audio.buffered.end(i)); } catch (e) {}
    all('.qp-fill').forEach(el => { if (!scrubbing) el.style.transform = `scaleX(${has ? Math.min(1, t / d) : 0})`; });
    all('.qp-buf').forEach(el => { el.style.transform = `scaleX(${has ? Math.min(1, buf / d) : 0})`; });
    all('.qp-cur').forEach(el => { if (!scrubbing) el.textContent = fmtTime(t); });
    all('.qp-dur').forEach(el => { el.textContent = has ? fmtTime(d) : '–:––'; });
    const ring = String(100 - (has ? Math.min(1, t / d) : 0) * 100); // the bar, Now playing and the current row in the list
    document.querySelectorAll('.qp-ring').forEach(el => { if (el.getAttribute('stroke-dashoffset') !== ring) el.setAttribute('stroke-dashoffset', ring); });
    all('.qp-seek').forEach(el => {
      el.disabled = !has;
      if (!scrubbing) el.value = has ? Math.round(t / d * 1000) : 0;
      el.setAttribute('aria-valuetext', has ? `${fmtTime(t)} of ${fmtTime(d)}` : 'Not loaded yet');
    });
  }
  // Scrubbing: the fill and the time follow the thumb; the audio jumps when the thumb is let go
  function onScrub(e) {
    if (!e.target.classList.contains('qp-seek') || !Number.isFinite(audio.duration)) return;
    const frac = e.target.value / 1000;
    if (e.type === 'input') {
      scrubbing = true;
      all('.qp-fill').forEach(el => { el.style.transform = `scaleX(${frac})`; });
      all('.qp-cur').forEach(el => { el.textContent = fmtTime(frac * audio.duration); });
    } else {
      scrubbing = false;
      audio.currentTime = frac * audio.duration;
    }
  }
  for (const el of [player, now]) { el.addEventListener('input', onScrub); el.addEventListener('change', onScrub); }
  $('qp-vol').addEventListener('input', (e) => { store.vol = audio.volume = e.target.value / 100; save(); });

  // ---- Now playing, with the queue ----
  function renderQueue() {
    const ol = $('qp-queue');
    // the next surah, under the reciter's name, so it shows without scrolling to the queue
    const nx = q && store.repeat !== 'one' ? nextPos(1) : -1, ni = nx >= 0 && info(q.ids[q.order[nx]]);
    now.querySelector('.qp-next').textContent = ni ? `Up next: ${ni.title} · ${ni.reciter}` : '';
    if (!q) { ol.innerHTML = '<li class="qp-empty">The queue shows here once the lists have loaded.</li>'; return; }
    const upcoming = q.order.slice(q.pos + 1, q.pos + 51).map((ix, k) => ({ id: q.ids[ix], pos: q.pos + 1 + k }));
    ol.innerHTML = upcoming.length ? upcoming.map(({ id, pos }) => {
      const i = info(id);
      return i ? `<li class="qp-row"><button class="qp-main" type="button" data-q="jump" data-pos="${pos}"><span class="qp-no">${i.n}</span><span class="qp-txt"><b>${esc(i.title)}</b><small>${esc(sub(i))}</small></span></button></li>` : '';
    }).join('') : `<li class="qp-empty">${store.repeat === 'all' ? 'The list starts again after this surah.' : 'Nothing after this surah.'}</li>`;
  }
  let nowOpen = false; // set at once on close, while the sheet is still sliding away
  function openNow(fromHistory = false) {
    if (!cur || nowOpen) return;
    nowOpen = true;
    if (!fromHistory) pushStep({ qp: 'now', d: detail });
    renderQueue();
    now.hidden = false;
    app.inert = true;
    now.scrollTop = 0; // open at the top: the picture, the surah and the controls
    mo.sheetIn(now.firstElementChild);
    now.querySelector('.qp-round [data-q="toggle"]').focus({ preventScroll: true }); // Play/Pause, the likeliest next press (a remote's OK); the sheet is still sliding in, so focusing must not scroll it
    ensureCat().then(() => { restoreQueue(); renderQueue(); }).catch(() => {});
  }
  function closeNow(fromHistory = false) {
    if (!nowOpen) return;
    nowOpen = false;
    if (!fromHistory && hState().qp === 'now') history.back(); // its history step goes too
    app.inert = false;
    mo.done(mo.sheetOut(now.firstElementChild)).then(() => { now.hidden = true; now.firstElementChild.style.cssText = ''; });
    player.querySelector('.qp-side [data-q="open"]').focus();
  }
  now.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeNow(); } });

  // ---- TV remote: the player is the last stop after every row of a list, so Back (it arrives as Escape) jumps to it.
  // From anywhere else, with nothing open that Back should close, it goes to Play/Pause; pressed there, it goes back to
  // where it came from. The remote's own media buttons work the player from anywhere.
  let backFrom = null;
  const shownEl = (el) => !!el && el.isConnected && !el.closest('[hidden], [inert]') && el.getClientRects().length > 0;
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || player.hidden || nowOpen) return;
    if (document.querySelector('dialog[open], .more details[open], details.more[open], .tour') || !$('display').hidden) return; // Back closes those first
    const at = document.activeElement;
    if (at && at.matches('input:not([type="range"]), textarea, select')) return; // the search box folds itself away
    e.preventDefault(); e.stopPropagation();
    if (player.contains(at)) { if (shownEl(backFrom)) backFrom.focus(); backFrom = null; return; }
    backFrom = at && at !== document.body ? at : null;
    player.querySelector('.qp-btns [data-q="toggle"]').focus();
    if (!store.knowsBack) { store.knowsBack = true; save(); }
  }, true);
  const MEDIA = { MediaPlayPause: () => togglePlay(), MediaPlay: () => { if (!active()) togglePlay(); }, MediaPause: () => { if (active()) pause(); }, MediaStop: () => { if (active()) pause(); }, MediaTrackNext: () => step(1), MediaTrackPrevious: () => step(-1) };
  addEventListener('keydown', (e) => {
    const fn = MEDIA[e.key];
    if (!fn || !cur) return;
    e.preventDefault();
    fn();
  });
  let hinted = false; // once a visit, until Back has been used
  const hintBack = () => { if (!store.knowsBack && !hinted) { hinted = true; setTimeout(() => say('Press Back on the remote to reach the player.'), 600); } };

  function onPlayerClick(e) {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const a = b.dataset.q;
    if (a === 'toggle') togglePlay();
    else if (a === 'prev') step(-1);
    else if (a === 'next') step(1);
    else if (a === 'reroll') reroll();
    else if (a === 'back') seekBy(-10);
    else if (a === 'fwd') seekBy(10);
    else if (a === 'repeat') { store.repeat = nextRepeat(store.repeat); nextLoop(); save(); paint(); say(`${REPEAT_TEXT[store.repeat]}.`); if (!now.hidden) renderQueue(); }
    else if (a === 'shuffle') { store.shuffle = !store.shuffle; if (q && !q.random) q = reshuffle(q, store.shuffle); save(); paint(); say(store.shuffle ? 'Shuffle is on.' : 'Shuffle is off.'); if (!now.hidden) renderQueue(); }
    else if (a === 'fav') { if (cur) { favTrack(cur.id); love(b); } }
    else if (a === 'fav-reciter') { const rid = cur ? reciterOf(cur.id) : null; if (rid != null) { favReciter(rid); love(b); } }
    else if (a === 'add') { if (cur) openAdd(cur.id, cur.label); }
    else if (a === 'rate') { store.rate = audio.playbackRate = nextRate(store.rate); save(); paint(); mo.rise(b.firstElementChild, mo.T.dist.xs); } // the new value comes up into place
    else if (a === 'extras') { const x = $('qp-extras'), open = x.hidden; x.hidden = !open; b.setAttribute('aria-expanded', String(open)); if (open) mo.fade(x); }
    else if (a === 'open') openNow();
    else if (a === 'close') closeNow();
    else if (a === 'dismiss') {
      const had = player.contains(document.activeElement) || now.contains(document.activeElement);
      if (nowOpen) closeNow();
      dismiss();
      // the player is going: the focus goes back to where Back came from, or the open list, so a remote is not left lost
      if (had) (shownEl(backFrom) ? backFrom : [...document.querySelectorAll(`#tab-${location.hash.slice(1) || 'today'} button, #tab-${location.hash.slice(1) || 'today'} a[href]`)].find(shownEl))?.focus();
      backFrom = null;
    }
    else if (a === 'jump' && q) { q.pos = +b.dataset.pos; load(current(q), 0, true); }
  }
  player.addEventListener('click', onPlayerClick);
  now.addEventListener('click', onPlayerClick);

  // ---- Swipe the bar (touch and pen), from the title or an empty part of it, never the buttons or the timeline:
  // - sideways: it follows the finger and fades; let go past half its width, or flick, and it slides off and closes
  //   (with Undo); let go sooner and it settles back. The × is the same action for mouse, keyboard and remote.
  // - up: it lifts a little with the finger; let go past 40px, or flick up, and Now playing opens (the ⌃ does the same). ----
  const quiet = () => mo.calm() || document.documentElement.dataset.palette === 'eink';
  // A heart that has just been pressed: it pops, and when it turns on, eight sparks fly out of it
  function love(b) {
    mo.pop(b.firstElementChild);
    if (b.getAttribute('aria-pressed') !== 'true' || quiet()) return;
    b.querySelector('.qp-burst')?.remove();
    b.insertAdjacentHTML('beforeend', `<span class="qp-burst" aria-hidden="true">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<i style="--a:${a}deg"></i>`).join('')}</span>`);
    const burst = b.lastElementChild;
    setTimeout(() => burst.remove(), 700);
  }
  let drag = null, dragged = false;
  player.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !cur || e.target.closest('.qp-btns, .qp-side, .qp-time, input')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: '', v: 0, lx: e.clientX, ly: e.clientY, lt: e.timeStamp };
  });
  player.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      const up = dy < -10 && -dy > Math.abs(dx);
      if (!up && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // a pull down: not ours
      if (!up && Math.abs(dx) < 10) return;
      drag.on = up ? 'up' : 'side'; try { player.setPointerCapture(e.pointerId); } catch (err) {} player.style.transition = 'none';
    }
    const dt = Math.max(1, e.timeStamp - drag.lt);
    drag.v = (drag.on === 'up' ? e.clientY - drag.ly : e.clientX - drag.lx) / dt;
    drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = e.timeStamp; drag.dx = dx; drag.dy = dy;
    if (quiet()) return;
    if (drag.on === 'up') player.style.transform = `translateY(${Math.max(-48, Math.min(0, dy)) / 2}px)`;
    else {
      player.style.transform = `translateX(${dx}px)`;
      player.style.opacity = String(1 - Math.min(1, Math.abs(dx) / player.offsetWidth) * .6);
    }
  });
  const settle = () => {
    player.style.transition = quiet() ? 'none' : 'transform .3s cubic-bezier(.2, 0, 0, 1), opacity .3s cubic-bezier(.2, 0, 0, 1)'; // settles back, no bounce
    player.style.transform = ''; player.style.opacity = '';
    setTimeout(() => { player.style.transition = ''; }, 300);
  };
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on) return;
    dragged = true; setTimeout(() => { dragged = false; }, 0); // the click that ends a drag opens nothing
    const kept = e.type !== 'pointercancel';
    if (d.on === 'up') { settle(); if (kept && (d.dy < -40 || d.v < -.4)) openNow(); return; }
    const w = player.offsetWidth, out = kept && (Math.abs(d.dx) > w / 2 || (Math.abs(d.v) > .5 && Math.sign(d.v) === Math.sign(d.dx)));
    if (out) {
      if (quiet()) return dismiss({ swiped: true });
      player.style.transition = 'transform .2s ease-out, opacity .2s ease-out';
      player.style.transform = `translateX(${Math.sign(d.dx || 1) * w}px)`; player.style.opacity = '0';
      setTimeout(() => dismiss({ swiped: true }), 200);
    } else settle();
  }
  player.addEventListener('pointerup', endDrag);
  player.addEventListener('pointercancel', endDrag);
  player.addEventListener('click', (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ---- Pull Now playing down to dock it (touch): a downward drag that starts on the card, away from its controls, while the
  // screen is scrolled to the top. The sheet follows the finger; let go past a quarter of the screen, or flick down, and it
  // closes into the bar (the music carries on); let go sooner and it settles back. Touch events, not pointer events, so the
  // drag can be told apart from scrolling and the page still scrolls up as usual. ----
  let pull = null;
  const sheet = () => now.firstElementChild;
  now.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    pull = e.touches.length === 1 && now.scrollTop <= 0 && e.target.closest('.qp-card') && !e.target.closest('button, input, label, .qp-time')
      ? { x: t.clientX, y: t.clientY, dy: 0, v: 0, ly: t.clientY, lt: e.timeStamp, on: false } : null;
  }, { passive: true });
  now.addEventListener('touchmove', (e) => {
    if (!pull) return;
    const t = e.touches[0], dy = t.clientY - pull.y, dx = t.clientX - pull.x;
    if (!pull.on) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { pull = null; return; } // sideways: not ours
      if (dy < -6) { pull = null; return; } // up: a scroll
      if (dy < 10) return;
      pull.on = true; sheet().style.transition = 'none';
    }
    e.preventDefault(); // the drag, not a scroll or the browser's pull-to-refresh
    const dt = Math.max(1, e.timeStamp - pull.lt);
    pull.v = (t.clientY - pull.ly) / dt; pull.ly = t.clientY; pull.lt = e.timeStamp; pull.dy = Math.max(0, dy);
    if (!quiet()) sheet().style.transform = `translateY(${pull.dy}px)`;
  }, { passive: false });
  function endPull(e) {
    const p = pull; pull = null;
    if (!p || !p.on) return;
    if (e.type !== 'touchcancel' && (p.dy > innerHeight / 4 || p.v > .5)) return closeNow(); // slides on down from where it is
    const el = sheet();
    el.style.transition = quiet() ? 'none' : 'transform .3s cubic-bezier(.2, 0, 0, 1)';
    el.style.transform = '';
    setTimeout(() => { el.style.transition = ''; }, 300);
  }
  now.addEventListener('touchend', endPull);
  now.addEventListener('touchcancel', endPull);

  // ---- Back, on every screen size: opening a reciter, a surah or a playlist, Now playing, and the Quran dialogs each add
  // one history step (the address stays #quran), so the phone's back gesture, the browser's Back and the ← in the page
  // all step back through them: back to the list, or to the reciter you came from. ----
  function hState() { return history.state || {}; }
  function pushStep(st) { history.pushState(st, ''); }
  addEventListener('popstate', (e) => {
    const st = e.state || {};
    if (st.qp !== 'dlg' && dlg.open) { dlgPopping = true; dlg.close(); dlgPopping = false; }
    if (st.qp !== 'now' && nowOpen) closeNow(true);
    if (location.hash !== '#quran') return;
    const d = st.d || null;
    if (JSON.stringify(d) === JSON.stringify(detail)) { setPane(d ? 'detail' : 'list'); return; }
    if (d) openDetail(d, true);
    else {
      detail = null; setPane('list'); renderList(); renderDetail();
      (listEl.querySelector('.is-open .qp-main') || listEl.querySelector('.qp-main'))?.focus({ preventScroll: true });
    }
  });

  // ---- Favorites and playlists ----
  function favTrack(id) {
    store.favT = toggle(store.favT, id); save();
    say(store.favT.includes(id) ? 'Added to your favorite surahs.' : 'Removed from your favorite surahs.', null, store.favT.includes(id));
    paint();
    document.querySelectorAll(`li[data-track="${id}"] [data-act="fav-t"]`).forEach(b => b.setAttribute('aria-pressed', String(store.favT.includes(id))));
    if (view === 'favorites' && !query) renderList();
  }
  function favReciter(id) {
    store.favR = toggle(store.favR, id); save(); paint();
    say(store.favR.includes(id) ? 'Added to your favorite reciters.' : 'Removed from your favorite reciters.', null, store.favR.includes(id));
    tabEl.querySelectorAll(`[data-act="fav-r"][data-id="${id}"]`).forEach(b => b.setAttribute('aria-pressed', String(store.favR.includes(id))));
    if (view === 'favorites' && !query) renderList();
  }
  const listById = (id) => store.lists.find(l => l.id === id);
  // Surah playlists hold surah numbers and a riwayah; reciters are picked as they play
  const isSurahList = (l) => l?.kind === 'surahs';
  const entries = (l) => (isSurahList(l) ? l.surahs : l.tracks);
  const itemFor = (l, track) => (isSurahList(l) ? +String(track).split(':').pop() : track); // a track, or its surah number
  const listRiwaya = (l) => (Number.isInteger(l.riwaya) ? l.riwaya : hafsId(cat));
  const listSmall = (l) => `${count(entries(l).length, 'surah')}${isSurahList(l) ? ' · random reciters' : ''}`;
  const riwayaSelect = (val, attrs) => `<select class="d-select" ${attrs} aria-label="Riwayah">${(cat?.riwayat || []).map(x => `<option value="${x.id}"${x.id === val ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  const dlgSheet = makeSheet(dlg, { history: false, panel: dlgIn }); // a sheet on a phone; the steps back are kept below (pushStep)
  function showDlg(html, focusSel) {
    dlgIn.innerHTML = html;
    dlgIn.prepend(dlgSheet.grab);
    if (!dlg.open) { dlgSheet.open(); pushStep({ qp: 'dlg', d: detail }); }
    (focusSel && dlgIn.querySelector(focusSel) || dlgIn.querySelector('button')).focus();
  }
  const cancelTile = () => tile('data-d="cancel"', icon('close'), 'Cancel', 'Cancel');
  const closeDlg = () => dlgSheet.close(); // slides down on a phone; a tap on the dimmed page, Escape and a pull down close it too (controls.js sheet)
  let dlgPopping = false;
  dlg.addEventListener('close', () => { if (!dlgPopping && hState().qp === 'dlg') history.back(); }); // closed by a button or Escape: its history step goes too
  function openAdd(track, name) {
    const rowsHtml = store.lists.map(l => {
      const has = entries(l).includes(itemFor(l, track));
      return `<li><button class="qp-pick" type="button" data-d="pick" data-id="${esc(l.id)}"${has ? ' disabled' : ''}><b>${esc(l.name)}</b><small>${has ? 'Already in this playlist' : listSmall(l)}</small></button></li>`;
    }).join('');
    showDlg(`<h3 id="qp-dlg-h">Add to a playlist</h3><p class="qp-dlg-sub">${esc(name)}</p>`
      + (rowsHtml ? `<ul class="qp-picks">${rowsHtml}</ul>` : '<p class="iq-note">You have no playlists yet. Name one below.</p>')
      + `<form class="qp-form" data-d="create-add"><input class="d-input" name="name" maxlength="40" placeholder="New playlist name" aria-label="New playlist name" autocomplete="off"><button class="act-tile act-main" type="submit" aria-label="Create the playlist and add this surah">${icon('plus')}<span>Create and add</span></button></form>`
      + `<div class="qp-dlg-foot">${cancelTile()}</div>`, store.lists.some(l => !entries(l).includes(itemFor(l, track))) ? '.qp-pick:not([disabled])' : 'input');
    dlg.dataset.track = track;
  }
  function openName(id) {
    const l = id && listById(id);
    showDlg(`<h3 id="qp-dlg-h">${l ? 'Rename playlist' : 'New playlist'}</h3>`
      + (l || !cat ? '' : '<div class="choices" role="radiogroup" aria-label="Kind of playlist"><label class="choice"><input class="rad" type="radio" name="kind" value="tracks" checked> Reciters you choose</label>'
        + '<label class="choice"><input class="rad" type="radio" name="kind" value="surahs"> Surahs, random reciters</label></div>'
        + `<label class="qp-kind-riwaya" hidden><span>Riwayah</span>${riwayaSelect(store.riwaya === 'all' ? hafsId(cat) : store.riwaya, 'name="riwaya"')}</label>`)
      + `<form class="qp-form" data-d="${l ? 'rename' : 'create'}" data-id="${l ? esc(l.id) : ''}"><input class="d-input" name="name" maxlength="40" value="${l ? esc(l.name) : ''}" placeholder="Playlist name" aria-label="Playlist name" autocomplete="off"><button class="act-tile act-main" type="submit" aria-label="Save the playlist name">${icon('check')}<span>Save</span></button></form>`
      + `<div class="qp-dlg-foot">${cancelTile()}</div>`, 'input');
  }
  // Delete a playlist at once; Undo puts it back where it was (DESIGN.md, Buttons)
  function deleteList(id) {
    const at = store.lists.findIndex(l => l.id === id), gone = store.lists[at];
    if (!gone) return;
    store.lists = removeList(store.lists, id); save();
    if (detail?.type === 'list' && detail.id === id) { detail = null; setPane('list'); }
    refreshLists(); renderDetail();
    say(`Playlist “${gone.name}” deleted.`, { label: 'Undo', fn: () => {
      if (listById(id)) return;
      store.lists = [...store.lists.slice(0, at), gone, ...store.lists.slice(at)]; save();
      refreshLists(); renderDetail();
    } });
  }
  // A surah playlist's surahs: tick boxes for all 114, with a box to find one by name or number
  function openPicker(id) {
    const l = listById(id);
    if (!isSurahList(l) || !cat) return;
    const rows = [...cat.surahs.values()].map(x => `<li data-n="${x.n}" data-key="${esc(x.key)}"><label class="choice"><input class="tick" type="checkbox" value="${x.n}"${l.surahs.includes(x.n) ? ' checked' : ''}><span class="qp-no">${x.n}</span>${esc(x.name)}${arName(x.n)}</label></li>`).join('');
    showDlg(`<h3 id="qp-dlg-h">Surahs in “${esc(l.name)}”</h3><input class="d-input" type="search" data-filter placeholder="Find a surah by name or number" aria-label="Find a surah" autocomplete="off">`
      + `<ul class="qp-ticks">${rows}</ul>`
      + `<div class="qp-dlg-foot">${cancelTile()}${tile(`data-d="set-surahs" data-id="${esc(l.id)}"`, icon('check'), 'Done', 'Done: keep these surahs', ' act-main')}</div>`, '.qp-ticks .tick');
  }
  dlg.addEventListener('input', (e) => {
    if (!e.target.matches('[data-filter]')) return;
    const v = e.target.value.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    dlgIn.querySelectorAll('.qp-ticks li').forEach(li => { li.hidden = !!v && (/^\d+$/.test(v) ? li.dataset.n !== v : !li.dataset.key.includes(v)); });
  });
  dlg.addEventListener('change', (e) => { if (e.target.name === 'kind') dlgIn.querySelector('.qp-kind-riwaya').hidden = e.target.value !== 'surahs'; });
  // "Save to phone": the recitation as an ordinary file in the phone's Downloads folder, to play in any music app. It is a plain
  // download, apart from the copy the app keeps for itself (the arrow beside it); a web page cannot choose another folder.
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
  }
  async function saveToPhone(i) {
    if (!i) return;
    if (offline() && (appFiles || !off.has(i.url))) return say('Connect to the internet to save this surah.');
    say(`Saving ${i.title} to Downloads…`);
    try {
      const r = await off.file(i.url);
      if (!r.ok) throw new Error(`answered ${r.status}`);
      saveBlob(await r.blob(), `${fileSafe(i.reciter)} - ${fileSafe(i.style)} - ${String(i.n).padStart(3, '0')} ${fileSafe(i.title)}.mp3`); // a lone file cannot sit in a folder: the names sort together
      say(`${i.title} is saved as a file. Look in your Downloads.`);
    } catch (e) { say('Could not save it. Check the connection and try again.'); }
  }
  // "Save all to phone": one recitation as ZIPs that unpack into Reciter/Riwayah/001 Name.mp3 (a web page cannot make folders
  // any other way). Each ZIP stops at about 300 MB, so a phone never holds a whole recitation in memory; when there is more than
  // one they are numbered (part 1, part 2 …). Tapping the button again while it works cancels.
  const zipJobs = new Map(); // recitation id -> { stop, done } while its ZIP is being made
  const ZIP_PART = 300e6;
  // A ring round a stop square while something runs (p is 0 to 1), as on a surah's download button
  const ringIc = (p) => `<span class="qp-dl" data-state="busy" style="--p:${p}">${IC.stop}</span>`;
  const zipBtn = (m) => {
    const j = zipJobs.get(m.id);
    return j ? tile(`data-act="zip-stop" data-m="${m.id}" data-zip="${m.id}"`, ringIc(j.done / m.surahs.length), `${j.done} of ${m.surahs.length}`, 'Stop making the ZIP')
      : tile(`data-act="zip-all" data-m="${m.id}" data-zip="${m.id}"`, icon('file'), 'Save files', 'Save all as files (ZIP)');
  };
  const showZip = (m) => { const b = detailEl.querySelector(`[data-zip="${m.id}"]`); if (b) { b.outerHTML = zipBtn(m); mo.turn(detailEl.querySelector(`[data-zip="${m.id}"]`)?.firstElementChild); } };
  async function readFile(i) { // the bytes of one surah and their CRC-32, read in chunks
    const r = await off.file(i.url);
    if (!r.ok) throw new Error(`answered ${r.status}`);
    const chunks = [], rd = r.body && r.body.getReader();
    let crc = 0, size = 0;
    if (rd) for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); crc = crc32(crc, value); size += value.length; }
    else { const u = new Uint8Array(await r.arrayBuffer()); chunks.push(u); crc = crc32(0, u); size = u.length; }
    return { blob: new Blob(chunks, { type: 'audio/mpeg' }), crc, size };
  }
  async function zipAll(m) {
    if (zipJobs.has(m.id)) return;
    const infos = m.surahs.map(s => info(trackId(m.id, s))).filter(Boolean);
    if (!infos.length) return;
    if (offline() && (appFiles || !infos.every(i => off.has(i.url)))) return say('Connect to the internet to save these surahs.');
    const job = { stop: false, done: 0 }, base = `${fileSafe(m.reciter)} - ${fileSafe(m.style)}`, folder = `${fileSafe(m.reciter)}/${fileSafe(m.style)}`;
    zipJobs.set(m.id, job); showZip(m);
    say(`Preparing ${count(infos.length, 'surah')} as a ZIP. Keep this page open.`);
    const finished = []; // ZIP parts, each as a Blob
    let part = [], bytes = 0;
    try {
      for (const i of infos) {
        if (job.stop) break;
        part.push({ name: `${folder}/${String(i.n).padStart(3, '0')} ${fileSafe(i.title)}.mp3`, ...(await readFile(i)) });
        bytes += part[part.length - 1].size; job.done++;
        const b = detailEl.querySelector(`[data-zip="${m.id}"]`); if (b) { b.lastElementChild.textContent = `${job.done} of ${infos.length}`; b.firstElementChild.style.setProperty('--p', job.done / infos.length); }
        if (bytes >= ZIP_PART) { finished.push(zipBlob(part)); part = []; bytes = 0; }
      }
      if (part.length && !job.stop) finished.push(zipBlob(part));
      if (job.stop) say('ZIP cancelled.');
      else {
        for (const [k, blob] of finished.entries()) { saveBlob(blob, finished.length > 1 ? `${base} (part ${k + 1} of ${finished.length}).zip` : `${base}.zip`); await new Promise(r => setTimeout(r, 600)); }
        say(finished.length > 1 ? `${count(finished.length, 'ZIP')} saved. Look in your Downloads and unzip each one.` : 'The ZIP is saved. Look in your Downloads and unzip it to get the folders.');
      }
    } catch (e) { say('Could not make the ZIP. Check the connection and try again.'); }
    zipJobs.delete(m.id); showZip(m);
  }
  // A saved surah: what it is, and the way to remove it
  function openSaved(i) {
    const e = off.entry(i.url);
    if (!e) return;
    showDlg(`<h3 id="qp-dlg-h">Saved on this device</h3><p class="qp-dlg-sub">${esc(label(i))} · ${esc(i.reciter)} · ${MB(e.bytes)}</p>`
      + `<p class="iq-note">${e.kind === 'download' ? 'You downloaded it, so it stays until you remove it.' : 'Saved when it was played. If the device runs short of space, the surahs played longest ago are removed first.'}</p>`
      + `<div class="qp-dlg-foot">${tile('data-d="cancel"', icon('close'), 'Close', 'Close')}`
      + (e.kind === 'download' ? '' : tile(`data-d="pin" data-u="${esc(i.url)}"`, IC.dl, 'Keep for good', 'Keep it on this device for good'))
      + `${tile(`data-d="unsave" data-u="${esc(i.url)}"`, icon('bin'), 'Remove', 'Remove from this device', ' act-danger')}</div>`, '[data-d="cancel"]');
  }
  // Download a whole recitation: say how much it is first
  function openDlAll(m) {
    if (!m) return;
    if (offline()) return say('Connect to the internet to download.');
    const todo = m.surahs.map(s => info(trackId(m.id, s))).filter(i => i && !off.has(i.url));
    showDlg(`<h3 id="qp-dlg-h">Keep ${count(todo.length, 'surah')} offline?</h3><p class="qp-dlg-sub">${esc(m.reciter)} · ${esc(m.style)}</p>`
      + '<p class="iq-note" id="qp-dl-size">Checking the size…</p>'
      + `<div class="qp-dlg-foot">${cancelTile()}${tile(`data-d="dl-go" data-m="${m.id}"`, IC.dl, 'Keep offline', 'Keep them offline', ' act-main')}</div>`, '[data-d="dl-go"]');
    const sizes = new Array(todo.length).fill(0);
    let next = 0;
    const worker = async () => { while (next < todo.length) { const k = next++; sizes[k] = await off.size(todo[k].url); } };
    Promise.all([Promise.all(Array.from({ length: 6 }, worker)), off.space()]).then(([, sp]) => {
      const el = $('qp-dl-size');
      if (!el || !dlg.open) return;
      const total = sizes.reduce((a, b) => a + b, 0), known = sizes.every(Boolean);
      el.textContent = (total ? `About ${MB(total)}${known ? '' : ' or more'}.` : 'The size is not known.')
        + (sp && sp.quota ? ` This device has ${MB(sp.free)} free.` : '')
        + (sp && sp.quota && total > sp.free - 300e6 ? ' That is not enough room for all of it.' : ' They download one at a time; you can keep using the app.');
    });
  }
  // Remove recitations at once with Undo: off the list now, their files deleted only once the 8-second Undo has gone
  // (should the page close before that, the leftover files are cleared the next time it opens: quran-offline.js)
  function removeSaved(urls, text) {
    const held = urls.map(u => [u, off.hold(u)]).filter(([, e]) => e);
    if (!held.length) return;
    const t = setTimeout(() => held.forEach(([u]) => off.drop(u)), 8500);
    say(text, { label: 'Undo', fn: () => { clearTimeout(t); held.forEach(([u, e]) => off.unhold(u, e)); } });
  }
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    const d = b.dataset.d;
    if (d === 'unsave') { closeDlg(); removeSaved([b.dataset.u], 'Removed from this device.'); }
    else if (d === 'row-dl') { const i = info(dlg.dataset.track); closeDlg(); dlTap(i, (x) => removeSaved([x.url], `${x.title} removed from this device.`)); }
    else if (d === 'row-save') { const i = info(dlg.dataset.track); closeDlg(); saveToPhone(i); }
    else if (d === 'pin') { const en = off.entry(b.dataset.u); if (en) keepDl(b.dataset.u, en); say('It stays on this device until you remove it.'); closeDlg(); }
    else if (d === 'dl-go') {
      const m = cat.moshaf.get(+b.dataset.m);
      dlAllOn.add(m.id);
      for (const s of m.surahs) { const i = info(trackId(m.id, s)); if (i) keepDl(i.url, { id: i.id, title: label(i), sub: sub(i) }); }
      say('Downloading. You can keep using the app.');
      closeDlg();
      renderDetail();
    }
  });
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]');
    if (!b) return;
    const a = b.dataset.d;
    if (a === 'cancel') closeDlg();
    else if (a === 'set-surahs') {
      const l = listById(b.dataset.id), ticked = [...dlgIn.querySelectorAll('.qp-ticks input:checked')].map(x => +x.value);
      if (!l) return closeDlg();
      const kept = l.surahs.filter(n => ticked.includes(n)); // the order already set stays; new surahs go at the end
      store.lists = setSurahs(store.lists, l.id, [...kept, ...ticked.filter(n => !kept.includes(n))]); save();
      say(`${count(ticked.length, 'surah')} in ${l.name}.`, null, true);
      closeDlg(); refreshLists(); if (detail?.type === 'list') renderDetail();
    } else if (a === 'pick') {
      store.lists = addToList(store.lists, b.dataset.id, itemFor(listById(b.dataset.id), dlg.dataset.track)); save();
      say(`Added to ${listById(b.dataset.id).name}.`, null, true);
      closeDlg(); refreshLists(); if (detail?.type === 'list') renderDetail();
    }
  });
  dlg.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target, name = cleanName(f.elements.name.value), a = f.dataset.d;
    if (!name) { say('Give the playlist a name first.'); return f.elements.name.focus(); }
    closeDlg();
    if (a === 'rename') { store.lists = renameList(store.lists, f.dataset.id, name); say('Playlist renamed.', null, true); }
    else {
      const kind = a === 'create' && dlgIn.querySelector('[name="kind"]:checked')?.value;
      store.lists = kind === 'surahs' ? addSurahList(store.lists, name, +dlgIn.querySelector('[name="riwaya"]').value) : addList(store.lists, name);
      const made = store.lists[store.lists.length - 1];
      if (a === 'create-add') { store.lists = addToList(store.lists, made.id, dlg.dataset.track); say(`Added to ${name}.`, null, true); }
      else { say(`Playlist “${name}” created.`, null, true); save(); view = 'playlists'; return openDetail({ type: 'list', id: made.id }); }
    }
    save();
    refreshLists(); if (detail?.type === 'list') renderDetail();
  });
  const refreshLists = () => { if (view === 'playlists' && !query) renderList(); };

  // ---- The tab: a list on the left (reciters, surahs, favorites, playlists or search results) and a detail on the right ----
  const heart = (act, on, text, attrs = '') => `<button class="qp-ic qp-heart" type="button" data-act="${act}" ${attrs} aria-pressed="${on}" aria-label="${esc(text)}" title="Favorite">${IC.heart}</button>`;
  const arName = (n) => (SURAH_AR[n - 1] ? ` <span class="qp-ar-sm" lang="ar" dir="rtl">${SURAH_AR[n - 1]}</span>` : '');
  const main = (act, attrs, no, title, small, lead = '', ar = '') => `<button class="qp-main" type="button" data-act="${act}" ${attrs}>${lead}${no == null ? '' : `<span class="qp-no">${no}</span>`}${eq}<span class="qp-txt"><b>${esc(title)}${ar}</b>${small ? `<small>${esc(small)}</small>` : ''}</span></button>`;
  const recRow = (r) => {
    const ms = moshafOf(cat, r, store.riwaya), open = detail?.type === 'reciter' && detail.id === r.id;
    return `<li class="qp-row${open ? ' is-open' : ''}">${main('open-reciter', `data-id="${r.id}"`, null, r.name, ms.length === 1 ? ms[0].style : count(ms.length, 'recitation'), `<span class="qp-art qp-art-sm" aria-hidden="true">${tileFor(r.name, r.id)}</span>`)}${heart('fav-r', store.favR.includes(r.id), `Favorite reciter: ${r.name}`, `data-id="${r.id}"`)}</li>`;
  };
  const surahRow = (s) => `<li class="qp-row${detail?.type === 'surah' && detail.n === s.n ? ' is-open' : ''}">${main('open-surah', `data-n="${s.n}"`, s.n, s.name, s.makki ? 'Makki' : 'Madani')}</li>`;
  // The download button: an arrow (not on this device), a ring filling up (downloading) or a tick (saved here)
  const DL_TEXT = { none: 'Keep offline in this app', busy: 'Keeping offline. Tap to cancel', kept: 'Kept offline in this app' };
  function dlBtn(i, title) {
    const st = (i && off.state(i.url)) || 'none';
    return `<button class="qp-ic qp-dl" type="button" data-act="dl" data-state="${st}" style="--p:${i ? off.progress(i.url) : 0}" aria-label="${esc(`${DL_TEXT[st]}: ${title}`)}" title="${DL_TEXT[st]}"${i && off.ok ? '' : ' disabled'}>${st === 'kept' ? IC.done : st === 'busy' ? IC.stop : IC.dl}</button>`;
  }
  const savedAttr = (id) => { const i = info(id); return i && off.has(i.url) ? ' data-saved' : ''; };
  const trackRow = (id, no, title, small) => `<li class="qp-row" data-track="${id}"${savedAttr(id)}>${main('play', '', no, title, small, `<span class="qp-go" aria-hidden="true">${IC.play}</span>`)}`
    + `${heart('fav-t', store.favT.includes(id), `Favorite: ${title}`)}<button class="qp-ic" type="button" data-act="add" aria-label="Add ${esc(title)} to a playlist" title="Add to a playlist">${IC.add}</button>${dlBtn(info(id), title)}<button class="qp-ic qp-save" type="button" data-act="save" aria-label="Save ${esc(title)} as a file" title="Save as a file (MP3)">${icon('file')}</button>`
    + `<button class="qp-ic qp-rowmore" type="button" data-act="row-more" aria-label="${esc(`More for ${title}: keep offline, save as a file`)}" title="More">${IC.more}</button></li>`;
  const empty = (text) => `<p class="qp-empty">${text}</p>`;

  // ---- Carry on: where you stopped, here or in the car (the app's carLast), whichever was later ----
  function carryPlace() {
    let car = null;
    try { const l = JSON.parse(window.IqamaApp?.carLast?.() || 'null'), ids = l?.ids?.filter(id => /^\d+:\d{1,3}$/.test(id)) || [];
      if (ids[l.at]) car = { car: true, id: ids[l.at], ids, t: (l.pos || 0) / 1000, d: (l.dur || 0) / 1000, title: l.title, sub: l.sub, w: l.when || 0 }; } catch (e) {}
    const web = store.last?.id && { id: store.last.id, t: store.last.t || 0, d: store.last.d || 0, title: store.last.title, sub: store.last.sub, w: store.last.w || 0 };
    const p = car && (!web || car.w > web.w) ? car : web;
    return p && p.t >= 5 && !(p.d && p.d - p.t < 5) ? p : null; // not a surah barely started or already finished
  }
  function carryHtml() {
    const p = carryPlace();
    if (!p) return '';
    const cut = (p.sub || '').indexOf(' · '), who = cut < 0 ? p.sub || '' : p.sub.slice(0, cut);
    const left = p.d ? `${Math.max(1, Math.round((p.d - p.t) / 60))} min left` : `From ${fmtTime(p.t)}`;
    return `<div class="qp-carry"><span class="qp-art qp-art-sm" aria-hidden="true">${tileFor(who, reciterOf(p.id))}</span>`
      + `<div class="qp-carry-tx"><small>${p.car && !native ? 'Carry on from the car' : 'Carry on'} · ${left}</small><b>${esc(p.title || '')}</b><span>${esc(p.sub || '')}</span>`
      + (p.d ? `<i class="qp-carry-bar" aria-hidden="true"><i style="width:${Math.round(100 * p.t / p.d)}%"></i></i>` : '') + `</div>`
      + `<button class="d-btn d-btn-outline qp-carry-go" type="button" data-act="carry" aria-label="Play: ${esc(p.title || '')}, ${left}">${icon('play')}<span>Play</span></button></div>`;
  }
  function paintCarry() { const el = listEl.querySelector('.qp-carry'); if (el) el.outerHTML = carryHtml() || '<span hidden></span>'; }
  function carryOn() {
    const p = carryPlace();
    if (!p) return;
    if (!p.car) { if (cur?.id === p.id) return togglePlay(); return ensureCat().then(() => { restoreQueue(); load(p.id, p.t, true); }).catch(() => say('Could not load the reciters. Check the connection.')); }
    ensureCat().then(() => {
      let ids = p.ids.filter(id => info(id));
      if (!ids.includes(p.id)) ids = [p.id];
      q = makeQueue(ids, ids.indexOf(p.id));
      load(p.id, p.t, true);
    }).catch(() => say('Could not load the reciters. Check the connection.'));
  }
  function renderList(animateIn) {
    tabEl.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-selected', String(!query && b.dataset.view === view)));
    tabEl.dataset.lib = view; // styles.css: the riwayah picker shows on Reciters and Surahs only (not data-view: taps look for that, line ~1200)
    { const row = tabEl.querySelector('.qp-tabs'), on = row?.querySelector('[aria-selected="true"]'); if (row && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; } // keep the open tab in view on a phone
    tabEl.toggleAttribute('data-offline', offline());
    const note = offline() ? `<p class="qp-offline">You are offline. Surahs saved on this device still play; the others are greyed out.</p>` : '';
    if (view === 'downloads' && !query) { listEl.innerHTML = note + downloadsHtml(); markRows(); fillSpace(); if (animateIn) { listEl.scrollTop = 0; mo.rows(listEl.querySelectorAll('.qp-row')); } return; }
    if (!cat) {
      listEl.innerHTML = failed ? `${empty('Could not load the reciters. Check the connection.')}${tile('data-act="retry"', icon('restart'), 'Try again', 'Try loading the reciters again')}` : empty('Loading reciters and surahs…');
      return;
    }
    let html = query ? '' : carryHtml();
    if (query) {
      const r = search(cat, query, store.riwaya);
      html = ((r.reciters.length ? `<h3 class="qp-h">Reciters (${r.reciters.length})</h3><ul class="qp-rows">${r.reciters.map(recRow).join('')}</ul>` : '')
        + (r.surahs.length ? `<h3 class="qp-h">Surahs (${r.surahs.length})</h3><ul class="qp-rows">${r.surahs.map(surahRow).join('')}</ul>` : ''))
        || empty(`Nothing matches “${esc(query)}”${store.riwaya === 'all' ? '' : ' in this riwayah'}. Try part of a reciter’s name, a surah name or a surah number.`);
    } else if (view === 'reciters') {
      const groups = new Map();
      for (const r of recitersFor(cat, store.riwaya)) { if (!groups.has(r.letter)) groups.set(r.letter, []); groups.get(r.letter).push(r); }
      html += [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([letter, rs]) => `<h3 class="qp-h qp-letter">${esc(letter)}</h3><ul class="qp-rows">${rs.map(recRow).join('')}</ul>`).join('');
    } else if (view === 'surahs') {
      html += `<ul class="qp-rows">${[...cat.surahs.values()].map(surahRow).join('')}</ul>`;
    } else if (view === 'favorites') {
      const rs = cat.reciters.filter(r => store.favR.includes(r.id)), ts = store.favT.map(info).filter(Boolean);
      html += `<h3 class="qp-h">Reciters</h3>${rs.length ? `<ul class="qp-rows">${rs.map(recRow).join('')}</ul>` : empty('Tap the heart beside a reciter to keep them here.')}`
        + `<h3 class="qp-h">Surahs</h3>${ts.length ? `<ul class="qp-rows">${ts.map(i => trackRow(i.id, i.n, i.title, sub(i))).join('')}</ul>` : empty('Tap the heart beside a surah, or in the player, to keep it here.')}`;
    } else {
      html += `<div class="qp-chips">${tile('data-act="new-list"', icon('plus'), 'New playlist', 'New playlist')}</div>`
        + (store.lists.length ? `<ul class="qp-rows">${store.lists.map(l => `<li class="qp-row${detail?.type === 'list' && detail.id === l.id ? ' is-open' : ''}">${main('open-list', `data-id="${esc(l.id)}"`, null, l.name, listSmall(l))}</li>`).join('')}</ul>`
          : empty('A playlist is your own list of surahs, from any reciters, in the order you choose.'));
    }
    listEl.innerHTML = note + html;
    markRows();
    if (animateIn) { listEl.scrollTop = 0; mo.rows(listEl.querySelectorAll('.qp-row')); }
  }

  // ---- Downloads: everything saved on this device, by recitation ----
  function downloadsHtml() {
    const entries = Object.entries(off.list());
    const waiting = off.pending().length;
    const total = entries.reduce((n, [, e]) => n + e.bytes, 0);
    let html = `<p class="qp-count" id="qp-space">${count(entries.length, 'surah')} saved · ${MB(total)}</p>`;
    if (waiting) html += `<div class="qp-chips"><span class="qp-busy">Downloading ${count(waiting, 'surah')}…</span>${tile('data-act="dl-stop"', icon('stop'), 'Stop', 'Stop the downloads')}</div>`;
    const car = carFiles(); // the Android app: what is kept separately for Android Auto
    if (car && car.count && !carGone) html += `<div class="qp-chips"><span class="qp-count">For the car: ${count(car.count, 'surah')} · ${MB(car.bytes)}</span>${tile('data-act="car-clear"', icon('bin'), 'Remove all', 'Remove the surahs kept for the car')}</div>`;
    if (!entries.length) return html + empty('Surahs you play are saved here on their own, so they play again with no connection. To keep more offline, tap “Keep offline” on a reciter, or the arrow beside a surah (on a phone, under ⋯).');
    const groups = new Map();
    for (const [url, e] of entries.sort((a, b) => a[1].sub.localeCompare(b[1].sub) || +a[1].id.split(':')[1] - +b[1].id.split(':')[1])) {
      if (!groups.has(e.sub)) groups.set(e.sub, []);
      groups.get(e.sub).push([url, e]);
    }
    html += [...groups].map(([sub2, rows]) => `<h3 class="qp-h">${esc(sub2 || 'Recitation')}</h3><ul class="qp-rows">${rows.map(([, e]) => {
      const t = e.title.replace(/^\d+\.\s*/, '');
      return `<li class="qp-row" data-track="${e.id}" data-saved>${main('play', '', e.id.split(':')[1], t, `${MB(e.bytes)} · ${e.kind === 'download' ? 'Downloaded' : 'Saved when played'}`)}`
        + `<button class="qp-ic" type="button" data-act="unsave" aria-label="${esc(`Remove ${t} from this device`)}" title="Remove from this device">${icon('bin')}</button></li>`;
    }).join('')}</ul>`).join('');
    return html + `<div class="qp-chips">${tile('data-act="clear-saved"', icon('bin'), 'Remove all', 'Remove all surahs from this device', ' act-danger')}</div>`;
  }
  function fillSpace() {
    off.space().then(sp => {
      const el = $('qp-space');
      if (el && sp && sp.quota) el.textContent += ` · ${MB(sp.free)} free for more`;
    });
  }

  function renderDetail(animateIn) {
    // Back and the way here (one pane at a time; side by side the list is in view): the list tab you came from / this page
    const VIEW_NAMES = { reciters: 'Reciters', surahs: 'Surahs', favorites: 'Favorites', playlists: 'Playlists', downloads: 'Downloads' };
    const way = (here) => `<nav class="crumbs qp-crumbs" aria-label="Breadcrumb">${crumbs([{ label: 'Quran', act: 'back' }, { label: query ? 'Search' : VIEW_NAMES[view] || 'Quran', act: 'back' }], here)}</nav>`;
    let html = '';
    if (!cat || !detail) html = cat ? empty('Choose a reciter, a surah or a playlist to see what you can play.') : '';
    else if (detail.type === 'reciter') {
      const r = cat.reciters.find(x => x.id === detail.id), ms = r ? moshafOf(cat, r, store.riwaya) : [];
      if (!ms.length) html = `${way(r ? r.name : 'Reciter')}<div class="qp-head"><h3>${r ? esc(r.name) : 'Reciter'}</h3></div>${empty('This reciter has no recitation in the chosen riwayah. Choose “All riwayat” above to see the others.')}`;
      else {
        const m = ms.find(x => x.id === detail.m) || ms[0];
        detail.m = m.id;
        html = `${way(r.name)}<div class="qp-head"><h3>${esc(r.name)}</h3></div>`
          + (ms.length > 1 ? `<div class="qp-chips" role="group" aria-label="Recitation">${ms.map(x => `<button class="d-btn d-btn-sm${x.id === m.id ? ' d-btn-primary' : ' d-btn-outline'}" type="button" data-act="moshaf" data-m="${x.id}" aria-pressed="${x.id === m.id}">${esc(x.style)}</button>`).join('')}</div>` : `<p class="qp-dlg-sub">${esc(m.style)}</p>`)
          + `<p class="qp-count">${count(m.surahs.length, 'surah')}</p>${dlAllBtn(m, r)}<ul class="qp-rows">${m.surahs.map(s => { const su = cat.surahs.get(s); return trackRow(trackId(m.id, s), s, su ? su.name : `Surah ${s}`, su ? (su.makki ? 'Makki' : 'Madani') : ''); }).join('')}</ul>`;
      }
    } else if (detail.type === 'surah') {
      const s = cat.surahs.get(detail.n);
      const ms = [...cat.moshaf.values()].filter(m => m.surahs.includes(detail.n) && (store.riwaya === 'all' || m.rewaya === store.riwaya)).sort((a, b) => a.reciter.localeCompare(b.reciter));
      html = `${way(`${detail.n}. ${s ? s.name : 'Surah'}`)}<div class="qp-head"><h3>${detail.n}. ${esc(s ? s.name : 'Surah')}</h3></div><p class="qp-count">${count(ms.length, 'recitation')}</p>`
        + (ms.length ? `<div class="qp-chips">${tile('data-act="play-random"', IC.shuffle, 'Random reciters', 'Play this surah with random reciters')}</div>` : '')
        + (ms.length ? `<ul class="qp-rows">${ms.map(m => trackRow(trackId(m.id, detail.n), null, m.reciter, m.style)).join('')}</ul>` : empty('No recitation of this surah in the chosen riwayah.'));
    } else {
      const l = listById(detail.id);
      if (!l) { detail = null; return renderDetail(); }
      const grip = (title) => `<button class="qp-ic qp-grip" type="button" aria-label="Move ${esc(title)}: drag, or press the up and down arrow keys" title="Drag to reorder">${IC.grip}</button>`;
      const edits = tile('data-act="rename"', icon('pencil'), 'Rename', 'Rename this playlist') + tile('data-act="delete"', icon('bin'), 'Delete', 'Delete this playlist', ' act-danger');
      if (isSurahList(l)) {
        html = `${way(l.name)}<div class="qp-head"><h3>${esc(l.name)}</h3></div><p class="qp-count">${count(l.surahs.length, 'surah')} · a reciter is picked for each as it plays, from your favorites first</p>`
          + `<label class="qp-kind-riwaya"><span>Riwayah</span>${riwayaSelect(listRiwaya(l), 'data-list-riwaya')}</label>`
          + `<div class="qp-chips">${tile(`data-act="play-all"${l.surahs.length ? '' : ' disabled'}`, icon('play'), 'Play all', 'Play this playlist')}${tile('data-act="pick-surahs"', icon('listEdit'), 'Edit surahs', 'Add or remove surahs')}${edits}</div>`
          + (l.surahs.length ? `<ul class="qp-rows qp-sortable">${l.surahs.map((n, k) => {
            const x = cat.surahs.get(n), t = x ? x.name : `Surah ${n}`;
            return `<li class="qp-row" data-track="${n}">${grip(t)}${main('play-surah', '', k + 1, `${n}. ${t}`, x ? (x.makki ? 'Makki' : 'Madani') : '', '', arName(n))}<button class="qp-ic" type="button" data-act="remove" aria-label="Remove ${esc(t)} from this playlist" title="Remove">${IC.close}</button></li>`;
          }).join('')}</ul>` : empty('No surahs yet. Tap “Edit surahs” to choose them.'));
        detailEl.innerHTML = html;
        if (animateIn) { detailEl.scrollTop = 0; mo.fade(detailEl.querySelector('.qp-crumbs')); mo.fade(detailEl.querySelector('.qp-head')); mo.rows(detailEl.querySelectorAll('.qp-row')); }
        return;
      }
      html = `${way(l.name)}<div class="qp-head"><h3>${esc(l.name)}</h3></div><p class="qp-count">${count(l.tracks.length, 'surah')}</p>`
        + `<div class="qp-chips">${tile(`data-act="play-all"${l.tracks.some(id => info(id)) ? '' : ' disabled'}`, icon('play'), 'Play all', 'Play this playlist')}${edits}</div>`
        + (l.tracks.length ? `<ul class="qp-rows qp-sortable">${l.tracks.map((id, k) => {
          const i = info(id);
          return i ? `<li class="qp-row" data-track="${id}">${grip(i.title)}${main('play', '', k + 1, `${i.n}. ${i.title}`, sub(i))}<button class="qp-ic" type="button" data-act="remove" aria-label="Remove ${esc(i.title)} from this playlist" title="Remove">${IC.close}</button></li>`
            : `<li class="qp-row" data-track="${id}"><span class="qp-main"><span class="qp-txt"><b>No longer on mp3quran.net</b></span></span><button class="qp-ic" type="button" data-act="remove" aria-label="Remove from this playlist">${IC.close}</button></li>`;
        }).join('')}</ul>` : empty('Empty so far. Use the add button beside any surah, or in the player, to put it here.'));
    }
    detailEl.innerHTML = html;
    markRows();
    if (animateIn) { detailEl.scrollTop = 0; mo.fade(detailEl.querySelector('.qp-crumbs')); mo.fade(detailEl.querySelector('.qp-head')); mo.rows(detailEl.querySelectorAll('.qp-row')); }
  }
  // The reciter's action row: Favorite, Keep offline (a ring and "12 of 114" while it downloads, Stop to end it) and Save files.
  // The progress shows only after Keep offline was asked for (dlAllOn): a surah saved because it was played is not a download of all
  function dlAllBtn(m, r) {
    // the ZIP button is always there: it does not need the offline copy. The line under them says what each is for.
    const fav = store.favR.includes(r.id);
    const wrap = (inner, mode) => `<div class="qp-chips qp-acts" data-dlall="${m.id}" data-mode="${mode}">`
      + `<button class="act-tile qp-heart" type="button" data-act="fav-r" data-id="${r.id}" aria-pressed="${fav}" aria-label="${esc(`Favorite reciter: ${r.name}`)}">${IC.heart}<span>Favorite</span></button>`
      + `${inner}${zipBtn(m)}<small class="qp-chips-note"><b>Keep offline</b> plays inside this app with no connection. <b>Save files</b> gives you MP3s, in folders, for any player.</small></div>`;
    if (!off.ok) return wrap('', 'none');
    const urls = m.surahs.map(s => info(trackId(m.id, s))).filter(Boolean).map(i => i.url);
    const kept = urls.filter(off.has).length, coming = urls.filter(u => off.state(u) === 'busy').length;
    if (!coming) dlAllOn.delete(m.id);
    if (coming && dlAllOn.has(m.id)) return wrap(tile('data-act="dl-stop"', ringIc(kept / urls.length), `${kept} of ${urls.length}`, `Stop keeping offline: ${kept} of ${urls.length} saved`), 'busy');
    if (kept === urls.length) return wrap(`<span class="act-tile qp-allkept" role="img" aria-label="All ${urls.length} surahs are saved on this device">${IC.done}<span>All saved</span></span>`, 'kept');
    return wrap(tile(`data-act="dl-all" data-m="${m.id}"`, IC.dl, 'Keep offline', `Keep all offline${kept ? ` (${kept} of ${urls.length} saved)` : ''}`), 'none');
  }
  // Redraw the action row; when Keep offline changes state its icon turns into place
  function showDlAll() {
    const box = detailEl.querySelector('[data-dlall]'), m = box && cat && cat.moshaf.get(+box.dataset.dlall), r = m && cat.reciters.find(x => x.id === m.reciterId);
    if (!r) return;
    const was = box.dataset.mode;
    box.outerHTML = dlAllBtn(m, r);
    const now2 = detailEl.querySelector('[data-dlall]');
    if (now2.dataset.mode !== was) mo.turn(now2.children[1]?.firstElementChild);
  }
  // Phones: a surah row's ⋯ opens a sheet with what does not fit on the row (keep offline, or remove the kept copy, and save as a file)
  function openRowMore(id) {
    const i = info(id);
    if (!i) return;
    const st = off.ok ? off.state(i.url) || 'none' : null;
    const keepTile = st === 'kept' ? tile('data-d="row-dl"', icon('bin'), 'Remove', 'Remove the offline copy from this device', ' act-danger')
      : st === 'busy' ? tile('data-d="row-dl"', icon('stop'), 'Stop', 'Stop downloading')
      : st ? tile('data-d="row-dl"', IC.dl, 'Keep offline', 'Keep offline in this app') : '';
    showDlg(`<h3 id="qp-dlg-h">${esc(label(i))}</h3><p class="qp-dlg-sub">${esc(i.reciter)} · ${esc(i.style)}</p>`
      + `<div class="qp-dlg-foot qp-dlg-acts">${keepTile}${tile('data-d="row-save"', icon('file'), 'Save file', 'Save as a file (MP3)')}${tile('data-d="cancel"', icon('close'), 'Close', 'Close')}</div>`, '[data-d="row-dl"], [data-d="row-save"]');
    dlg.dataset.track = id;
  }
  // On a narrow screen only one of the two panes shows at a time
  const setPane = (p) => { tabEl.dataset.pane = p; };
  // Phones: a sideways swipe on the library moves to the next or previous tab (Reciters, Surahs, Favorites, Playlists, Downloads)
  onSwipe(listEl, (dir) => {
    const tabs = [...tabEl.querySelectorAll('.qp-tabs [data-view]')], i = tabs.findIndex(b => b.getAttribute('aria-selected') === 'true');
    if (i < 0) return; // searching (no tab is on)
    tabs[(i + dir + tabs.length) % tabs.length].click(); // wraps round at both ends
    slideIn(listEl, dir);
  }, () => matchMedia('(max-width: 48rem)').matches && tabEl.dataset.pane === 'list');
  function openDetail(d, fromHistory = false) {
    if (!fromHistory) pushStep({ qp: 'detail', d });
    detail = d;
    setPane('detail');
    renderList();
    renderDetail(true);
    if (getComputedStyle(listEl).display === 'none') detailEl.querySelector('.crumb-back')?.focus();
    // side by side, the list is drawn again and the pressed row with it: the focus goes on to the first surah, not lost
    else if (!fromHistory && (document.activeElement === document.body || !document.activeElement)) detailEl.querySelector('li[data-track] .qp-main, li .qp-main')?.focus({ preventScroll: true });
  }
  const queueFrom = (li) => { const ids = [...li.parentElement.querySelectorAll(':scope > li[data-track]')].map(x => x.dataset.track).filter(playable); return [ids, ids.indexOf(li.dataset.track)]; };

  // A surah's download button: start, cancel, or (kept) what to do with the copy
  function dlTap(i, whenKept) {
    if (!i) return;
    const st = off.state(i.url);
    if (st === 'busy') { off.cancel(i.url); say('Download cancelled.'); }
    else if (st === 'kept') whenKept(i);
    else if (offline()) say('Connect to the internet to download this surah.');
    else { keepDl(i.url, { id: i.id, title: label(i), sub: sub(i) }); say(`Downloading ${i.title}.`); }
  }
  tabEl.addEventListener('click', (e) => {
    const v = e.target.closest('[data-view]');
    if (v) { view = v.dataset.view; query = $('qp-search').value = ''; qsearch.fold(false); setPane('list'); return renderList(true); }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, li = b.closest('li[data-track]');
    if (a === 'retry') { failed = false; open(); }
    else if (a === 'carry') carryOn();
    else if (li && a === 'dl') dlTap(info(li.dataset.track), openSaved);
    else if (li && a === 'save') saveToPhone(info(li.dataset.track));
    else if (a === 'zip-all') zipAll(cat.moshaf.get(+b.dataset.m));
    else if (a === 'zip-stop') { const j = zipJobs.get(+b.dataset.m); if (j) j.stop = true; }
    else if (a === 'dl-all') openDlAll(cat.moshaf.get(+b.dataset.m));
    else if (a === 'dl-stop') { off.cancelAll(); say('Downloads cancelled. What came in is kept.'); }
    else if (a === 'car-clear') { // gone at once, with Undo; deleted once the Undo has passed
      carGone = true; renderList();
      const t = setTimeout(() => { try { window.IqamaApp?.carClear?.(); } catch (err) {} carGone = false; }, 8500);
      say('The surahs kept for the car were removed.', { label: 'Undo', fn: () => { clearTimeout(t); carGone = false; renderList(); } });
    }
    else if (li && a === 'unsave') { const i = info(li.dataset.track); if (i) removeSaved([i.url], `${i.title} removed from this device.`); }
    else if (a === 'clear-saved') { const urls = Object.keys(off.list()); removeSaved(urls, `${count(urls.length, 'surah')} removed from this device.`); }
    else if (li && a === 'row-more') openRowMore(li.dataset.track);
    else if (a === 'open-reciter') openDetail({ type: 'reciter', id: +b.dataset.id });
    else if (a === 'open-surah') openDetail({ type: 'surah', n: +b.dataset.n });
    else if (a === 'open-list') openDetail({ type: 'list', id: b.dataset.id });
    else if (a === 'back') { // the same as the phone's back gesture, when the reciter added a step; else straight to the list
      if (hState().qp === 'detail') history.back();
      else { setPane('list'); (listEl.querySelector('.is-open .qp-main') || (qsearch.box.classList.contains('open') ? $('qp-search') : qsearch.button)).focus(); }
    }
    else if (a === 'moshaf') { detail.m = +b.dataset.m; renderDetail(true); }
    else if (a === 'fav-r') { favReciter(+b.dataset.id); love(b); }
    else if (a === 'new-list') openName(null);
    else if (a === 'rename') openName(detail.id);
    else if (a === 'delete') deleteList(detail.id);
    else if (a === 'play-random') playRandom([detail.n], store.riwaya === 'all' ? hafsId(cat) : store.riwaya); // one riwayah, never a mix
    else if (a === 'play-all' && isSurahList(listById(detail.id))) { const l = listById(detail.id); playRandom(l.surahs, listRiwaya(l)); }
    else if (li && a === 'play-surah') { const l = listById(detail.id); playRandom(l.surahs, listRiwaya(l), +li.dataset.track); if (e.detail === 0) hintBack(); }
    else if (a === 'pick-surahs') openPicker(detail.id);
    else if (a === 'play-all') { const ids = listById(detail.id).tracks.filter(id => info(id)); if (ids.length) playQueue(ids, 0); }
    else if (li && a === 'play') {
      if (cur && cur.id === li.dataset.track && audio.getAttribute('src')) return togglePlay();
      if (!playable(li.dataset.track)) return say('This surah is not saved on this device. Connect to the internet to play it.');
      const [ids, i] = queueFrom(li);
      if (i >= 0) { playQueue(ids, i); if (e.detail === 0) hintBack(); } // OK on a remote or Enter: point to Back
    } else if (li && a === 'fav-t') { favTrack(li.dataset.track); love(b); }
    else if (li && a === 'add') { const i = info(li.dataset.track); if (i) openAdd(i.id, `${label(i)} · ${i.reciter}`); }
    else if (li && a === 'remove') {
      const glide = mo.flip(li.parentElement.children), before = listById(detail.id);
      store.lists = removeFromList(store.lists, detail.id, itemFor(before, li.dataset.track)); save();
      say(`Removed from ${before.name}.`, { label: 'Undo', fn: () => { // the playlist as it was, if it is still there
        if (!listById(before.id)) return;
        store.lists = store.lists.map(x => (x.id === before.id ? before : x)); save(); refreshLists(); if (detail?.type === 'list') renderDetail();
      } });
      li.remove(); glide();
      refreshLists();
      setTimeout(() => { if (detail?.type === 'list') renderDetail(); }, mo.T.spring.snappy.duration * 1000);
    }
  });

  detailEl.addEventListener('change', (e) => {
    if (!e.target.matches('[data-list-riwaya]') || detail?.type !== 'list') return;
    store.lists = setListRiwaya(store.lists, detail.id, +e.target.value); save();
    say('Riwayah changed. It is used the next time this playlist plays.', null, true);
  });
  // Reordering a playlist: drag the handle, or focus it and press the arrow keys
  detailEl.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.qp-grip');
    if (!h || detail?.type !== 'list') return;
    const li = h.closest('li'), ul = li.parentElement, listId = detail.id;
    let lastSwap = 0;
    e.preventDefault();
    h.focus();
    li.classList.add('is-drag');
    // The row being dragged stays where it is in the DOM and its neighbours hop over it, so the browser never loses track of the pointer
    const move = (ev) => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('li[data-track]');
      if (!over || over === li || over.parentElement !== ul || ev.timeStamp - lastSwap < 140) return; // the pause lets the rows finish gliding
      lastSwap = ev.timeStamp;
      const glide = mo.flip(ul.children);
      ul.insertBefore(over, li.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING ? li : li.nextSibling);
      glide();
    };
    const drop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      li.classList.remove('is-drag');
      store.lists = setListOrder(store.lists, listId, [...ul.children].map(x => itemFor(listById(listId), x.dataset.track))); save();
      if (detail?.type === 'list' && detail.id === listId) { renderDetail(); detailEl.querySelector(`li[data-track="${li.dataset.track}"] .qp-grip`)?.focus(); }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  });
  detailEl.addEventListener('keydown', (e) => {
    const h = e.target.closest('.qp-grip');
    if (!h || detail?.type !== 'list' || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const li = h.closest('li'), from = [...li.parentElement.children].indexOf(li), to = from + (e.key === 'ArrowUp' ? -1 : 1), id = li.dataset.track;
    if (to < 0 || to >= li.parentElement.children.length) return;
    const tops = new Map([...li.parentElement.children].map(x => [x.dataset.track, x.getBoundingClientRect().top]));
    store.lists = moveInList(store.lists, detail.id, from, to); save();
    renderDetail();
    for (const x of detailEl.querySelectorAll('li[data-track]')) {
      const dy = tops.get(x.dataset.track) - x.getBoundingClientRect().top;
      if (dy) mo.animate(x, { translate: [`0 ${dy}px`, '0 0'] }, mo.spring('snappy'));
    }
    detailEl.querySelector(`li[data-track="${id}"] .qp-grip`)?.focus();
    say(`Moved to place ${to + 1}.`);
  });

  // Downloads report back: update the buttons in place; redraw lists only when something starts, ends or goes
  let redraw = 0;
  off.on((url, id, what) => {
    if (what === 'full') return say('This device is out of room. Remove some saved surahs to download more.');
    if (what === 'failed') say('A download did not finish. Check the connection and try again.');
    if (id) {
      const i = info(id), st = (i && off.state(i.url)) || 'none';
      document.querySelectorAll(`li[data-track="${id}"]`).forEach(li => {
        li.toggleAttribute('data-saved', st === 'kept');
        const btn = li.querySelector('[data-act="dl"]');
        if (!btn) return;
        btn.style.setProperty('--p', i ? off.progress(i.url) : 0);
        if (btn.dataset.state !== st) {
          btn.dataset.state = st;
          btn.innerHTML = st === 'kept' ? IC.done : st === 'busy' ? IC.stop : IC.dl;
          btn.title = DL_TEXT[st];
          btn.setAttribute('aria-label', `${DL_TEXT[st]}: ${i ? i.title : ''}`);
          if (st === 'kept') { btn.classList.add('qp-justkept'); setTimeout(() => btn.classList.remove('qp-justkept'), 700); } else mo.swap(btn.firstElementChild);
        }
      });
    }
    if (what === 'progress') return;
    clearTimeout(redraw);
    redraw = setTimeout(() => {
      if (view === 'downloads' && !query) renderList();
      if (detail?.type === 'reciter') showDlAll();
    }, 300);
  });
  for (const ev of ['online', 'offline']) addEventListener(ev, () => { if (!tabEl.hidden) { renderList(); renderDetail(); } });

  $('qp-search').addEventListener('input', (e) => { query = e.target.value.trim(); setPane('list'); renderList(); });
  const qsearch = searchBox($('qp-search')); // controls.js: behind a round magnifier, × or Escape clears and folds it
  $('qp-riwaya').addEventListener('change', (e) => {
    store.riwaya = e.target.value === 'all' ? 'all' : +e.target.value; save();
    renderList(true); renderDetail();
  });

  // Opening the tab loads the lists the first time
  function open() {
    renderList();
    if (cat) return;
    ensureCat().then(() => {
      if (!detail && cur) { const m = cat.moshaf.get(+cur.id.split(':')[0]); if (m) detail = { type: 'reciter', id: m.reciterId, m: m.id }; }
      if (cur) showPlayer();
      paint(); paintTime();
      renderList(true); renderDetail(true);
    }).catch(() => { if (offline() && Object.keys(off.list()).length) view = 'downloads'; renderList(); }); // offline with no lists: show what is saved
  }
  addEventListener('hashchange', () => { if (location.hash === '#quran') open(); });
  if (location.hash === '#quran') open();
  if (cur) player.hidden = false;
  paint(); paintTime();

  const api = {
    isPlaying: active, // waiting for a dropped connection counts, so the app does not reload itself in the middle

    // Another sound (an adhan, an alert, an adhkar recording) is about to play: step aside, and remember to come back
    // (a recitation waiting for a dropped connection counts as playing: it steps aside too, and comes back from its place)
    interrupt() {
      if (!active()) return;
      interrupted = true;
      if (rec) { const t = rec.t; stopRecover(); startAt = t; }
      wanted = false;
      audio.pause();
    },
    resume() { if (interrupted) { interrupted = false; if (audio.getAttribute('src')) start(); } },
    // A modal dialog would sit on top of the alert's Stop button, so it closes when an alert starts
    closeDialogs: closeDlg,
    // Ramadan tab: tonight's surah with the reciter played last, or, with none yet, the surah's list of reciters
    playSurah(n) {
      const m = (cur || store.last)?.id?.split(':')[0];
      ensureCat().then(() => {
        if (m && info(`${m}:${n}`)) load(`${m}:${n}`, 0, true);
        else { detail = { type: 'surah', n }; location.hash = '#quran'; }
      }).catch(() => say('The Quran list could not load. Check the connection.'));
    },
  };
  // The Android app's buttons (notification, lock screen, headset) and its alerts: the same handlers as the browser's
  const appCmd = { play: () => { if (!active()) togglePlay(); }, pause, next: () => step(1), prev: () => step(-1),
    seek: (t) => { if (Number.isFinite(t)) audio.currentTime = t; }, interrupt: api.interrupt, resume: api.resume, favs: carSync };
  window.iqamaMedia = (name, arg) => { if (Object.hasOwn(appCmd, name)) appCmd[name](arg); };
  if (native) {
    window.iqamaPlayer = (s) => { if (s?.state === 'error') say('This recitation could not load. Check the connection, or try another reciter.'); audio.report(s); };
    try { audio.report(JSON.parse(window.IqamaApp.playerState() || 'null')); } catch (e) {} // already playing when the page opened
  }
  return api;
}
