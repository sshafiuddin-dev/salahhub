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
