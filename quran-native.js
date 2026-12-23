// In the Android app the Quran plays in the app's own player, the one the car uses (CarService), so there is only one.
// This stands in for quran.js's <audio> element: it sends the controls to the app and turns its reports back into audio
// events. The app moves along the queue and gets over dropped connections by itself.
const REPEAT = { off: 0, one: 1, all: 2 };

// queue() is the page's list in play order: { queue: [{id, url, title, sub}], at, pos (ms), repeat: 'off'|'one'|'all' }, or null.
// follow(report) is told of a surah the app went to by itself, or one the car picked; it returns its url, or '' if not known yet.
export function nativeAudio(app, { queue, follow }) {
  const a = new EventTarget();
  let src = '', id = '', loaded = false, fresh = false, sent = '', repeat = -1, rate = 1, pos = 0, at = 0, timer = 0, wait = null;
  const send = (cmd, more) => { try { app.player(JSON.stringify({ cmd, ...more })); } catch (e) {} };
  const fire = (name) => a.dispatchEvent(new Event(name));
  const clock = () => (a.paused || a.readyState < 3 ? pos : pos + (Date.now() - at) / 1000 * rate);
  const setPos = (s) => { pos = s; at = Date.now(); };
  const tick = (on) => { clearInterval(timer); timer = on ? setInterval(() => fire('timeupdate'), 500) : 0; };
  const list = (q) => q.queue.map(t => t.id).join();
  Object.assign(a, { paused: true, ended: false, readyState: 0, duration: NaN, buffered: { length: 0 }, error: null, preload: '', volume: 1 });
  Object.defineProperties(a, {
    src: { get: () => src, set: (v) => { src = v; fresh = true; loaded = false; a.ended = false; a.duration = NaN; setPos(0); } },
    currentTime: {
      get: () => (Number.isFinite(a.duration) ? Math.min(clock(), a.duration) : clock()),
      set: (s) => { setPos(s); if (loaded) send('seek', { pos: Math.round(s * 1000) }); fire('seeked'); },
    },
    playbackRate: { get: () => rate, set: (r) => { setPos(clock()); rate = r; if (loaded) send('rate', { rate: r }); fire('ratechange'); } },
  });
  a.getAttribute = () => src || null;
  a.removeAttribute = () => { if (loaded || id) send('stop'); src = ''; id = ''; loaded = false; a.paused = true; a.readyState = 0; a.duration = NaN; setPos(0); tick(false); };
  a.load = () => {};
  a.play = () => {
    const q = loaded && !fresh && !a.ended ? null : queue();
    if (q) {
      id = q.queue[q.at].id; sent = list(q); repeat = REPEAT[q.repeat];
      wait = { id, until: Date.now() + 5000 }; // reports still on their way about the surah before are not news
      setPos(a.ended ? 0 : q.pos / 1000);
      send('load', { queue: q.queue, at: q.at, pos: Math.round(pos * 1000), rate, repeat });
      fresh = false; loaded = true; a.readyState = 2;
    } else if (loaded) send('play');
    else return Promise.reject(new Error('nothing to play'));
    a.paused = false; a.ended = false; tick(true); fire('play');
    return Promise.resolve();
  };
  a.pause = () => {
    if (a.paused) return;
    setPos(clock()); a.paused = true; tick(false);
    if (loaded) send('pause');
    fire('pause');
  };
  // Shuffle, repeat or the list itself changed on the page: the app's list follows, and what is playing carries on
  a.sync = () => {
    const q = loaded && !fresh && queue();
    if (!q || q.queue[q.at].id !== id) return;
    if (list(q) !== sent) { sent = list(q); send('queue', { queue: q.queue, at: q.at }); }
    if (REPEAT[q.repeat] !== repeat) { repeat = REPEAT[q.repeat]; send('repeat', { repeat }); }
  };
  a.report = (s) => {
    if (!s || typeof s !== 'object') return;
    if (s.state === 'none') { if (loaded && !wait) { loaded = false; a.pause(); } return; }
    if (wait && s.id !== wait.id && Date.now() < wait.until) return;
    wait = null;
    if (s.state === 'error') { loaded = false; a.paused = true; tick(false); fire('pause'); return; } // Play then loads it afresh
    if (s.state === 'ended') { loaded = false; a.paused = true; a.ended = true; tick(false); fire('ended'); return; }
    const moved = s.id !== id || !loaded;
    if (moved) {
      const url = follow(s);
      if (!url) return;
      src = url; id = s.id; fresh = false; loaded = true; rate = s.rate || rate; sent = (s.ids || []).join(); repeat = s.repeat; a.duration = NaN;
    }
    const was = a.paused, had = a.duration;
    a.ended = false;
    a.paused = s.state === 'paused' || s.state === 'error';
    a.readyState = s.state === 'buffering' ? 2 : 4;
    if (s.state === 'playing' || s.state === 'paused') {
      setPos(s.pos / 1000 + (s.state === 'playing' ? Math.max(0, Date.now() - s.when) / 1000 * rate : 0));
      if (s.dur > 0) a.duration = s.dur / 1000;
    }
    tick(!a.paused);
    if (a.duration !== had && Number.isFinite(a.duration)) { fire('loadedmetadata'); fire('durationchange'); }
    if (s.state === 'playing') fire('playing'); else if (a.paused && !was) fire('pause'); else fire('canplay');
    fire('timeupdate');
  };
  return a;
}

// The same for downloads: in the Android app the surahs are the app's own files, shared with the car (CarFiles), with the
// same face as quran-offline.js. The page keeps what each one is; the app says which are there and how far the others are.
// describe(id) gives {url, title, sub} for a file the page does not know (the car's), once the lists have loaded.
export function nativeOffline(app, { store = localStorage, describe }) {
  const KEY = 'iqama-quran-saved';
  let saved = {}, files = {}, timer = 0;
  try { saved = JSON.parse(store.getItem(KEY) || '{}') || {}; } catch (e) {}
  const write = () => { try { store.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };
  const subs = new Set(), held = new Set();
  const emit = (url, id, what) => { for (const fn of subs) try { fn(url, id, what); } catch (e) {} };
  const file = (url) => (saved[url] ? files[saved[url].id] : null);
  const has = (url) => !!file(url)?.bytes;
  const busy = (url) => { const f = file(url); return !!f && !f.bytes; };
  const ask = (url, played) => { const e = saved[url]; try { app.carDownload(JSON.stringify([{ id: e.id, url, title: e.title, sub: e.sub, played }])); } catch (err) {} };
  const forget = (ids) => { ids.forEach(id => delete files[id]); try { app.carRemove(JSON.stringify(ids)); } catch (e) {} };
  // The copy the page kept before the app did goes once the app has its own
  const unCache = (url) => { if (globalThis.caches) caches.open('quran-audio').then(c => c.delete(url)).catch(() => {}); };

  function refresh() {
    const before = files;
    try { files = JSON.parse(app.carList() || '{}') || {}; } catch (e) { return; }
    for (const id of Object.keys(files)) {
      if (held.has(id) || Object.values(saved).some(e => e.id === id)) continue;
      const d = describe(id);
      if (d) saved[d.url] = { id, title: d.title, sub: d.sub, bytes: 0, at: Date.now(), kind: 'played' };
    }
    let going = false;
    for (const [url, e] of Object.entries(saved)) {
      const f = files[e.id];
      if (f?.bytes) { if (!e.app || e.bytes !== f.bytes) { e.app = true; e.bytes = f.bytes; unCache(url); emit(url, e.id, 'state'); } }
      else if (f) { going = true; emit(url, e.id, 'progress'); }
      else if (before[e.id]) { // gone: removed to make room, or the download failed
        const failed = !before[e.id].bytes;
        if (e.kind !== 'download') delete saved[url]; else e.bytes = 0; // one asked for is asked again next time
        emit(url, e.id, failed && e.kind === 'download' ? 'failed' : 'state');
      }
    }
    write();
    clearTimeout(timer); timer = going ? setTimeout(refresh, 1000) : 0;
  }
  function keep(url, meta, kind = 'played') {
    if (!meta) return;
    const e = saved[url] ||= { id: meta.id, title: meta.title || '', sub: meta.sub || '', bytes: 0, at: 0, kind };
    e.at = Date.now();
    if (kind === 'download') e.kind = kind;
    held.delete(e.id);
    ask(url, kind !== 'download');
    refresh();
    emit(url, e.id, 'state');
  }
  function hold(url) { const e = saved[url]; if (!e) return null; delete saved[url]; held.add(e.id); taken.set(url, e.id); write(); emit(url, e.id, 'state'); return e; }
  function unhold(url, e) { if (!e || saved[url]) return; held.delete(e.id); saved[url] = e; write(); emit(url, e.id, 'state'); }
  const taken = new Map(); // url -> id of what hold() took, for drop()
  function drop(url) { const id = taken.get(url); if (!saved[url] && held.delete(id)) forget([id]); }
  function remove(url) { if (hold(url)) drop(url); }
  const list = () => Object.fromEntries(Object.entries(saved).filter(([u]) => has(u)));
  const pending = () => Object.entries(saved).filter(([u, e]) => e.kind === 'download' && busy(u)).map(([url, e]) => ({ url, meta: e }));
  const cancel = (url) => { if (busy(url)) remove(url); };

  // downloads from before the app kept them, or that failed: asked again
  refresh();
  for (const [url, e] of Object.entries(saved)) if (!files[e.id]) { if (e.kind === 'download') ask(url, false); else { unCache(url); delete saved[url]; } }
  refresh();
  globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  return {
    ok: true, has, src: (url) => url, keep, remove, hold, unhold, drop, cancel, pending, list, refresh,
    cancelAll: () => { for (const j of pending()) cancel(j.url); },
    guard: () => {}, space: () => Promise.resolve(null),
    size: (url) => (saved[url]?.bytes ? Promise.resolve(saved[url].bytes)
      : fetch(url, { method: 'HEAD', mode: 'cors', credentials: 'omit' }).then(r => Number(r.headers.get('Content-Length')) || 0).catch(() => 0)),
    state: (url) => (has(url) ? 'kept' : busy(url) ? 'busy' : null),
    progress: (url) => { const f = file(url); return f?.total > 0 ? Math.min(1, f.got / f.total) : 0; },
    entry: (url) => saved[url] || null,
    file: (url) => fetch(url, { mode: 'cors', credentials: 'omit' }), // "Save to phone": the page cannot read the app's files
    on: (fn) => { subs.add(fn); },
  };
}
