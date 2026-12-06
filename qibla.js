// Qibla tab: the mihrab ring (approved on the design canvas, December 2026). A green arc runs from north to a small
// mihrab at the Qibla, so the screen shows the turn. On a phone with a compass the ring turns with the phone; when the
// mihrab reaches the top the ring closes in green, as the app's mark does at prayer time. Everything is worked out here, offline.
import { qibla, turnTo, pointOf } from './logic.js';
import { turn } from './motion.js';

const C = 180, R = 150, rad = Math.PI / 180, FACING = 3;
const at = (d, r) => [C + r * Math.sin(d * rad), C - r * Math.cos(d * rad)].map(n => +n.toFixed(2));
const arcTo = (a) => { if (Math.abs(a) < .5) return ''; const [x, y] = at(a, R); return `M${C} ${C - R}A${R} ${R} 0 ${Math.abs(a) > 180 ? 1 : 0} ${a > 0 ? 1 : 0} ${x} ${y}`; };
const FULL = `M${C} ${C - R}A${R} ${R} 0 1 1 ${C - .01} ${C - R}`;
const $ = (id) => document.getElementById(id);

let q = null, heading = null, frame = 0, wasFacing = false, stopLive = null, probe = null;
// A screen with no compass (a wall TV, a tablet on a stand): the way you face when you look at it, set once (degrees, or null)
let face = null, saveFace = () => {};

function paint() {
  frame = 0;
  const hd = heading ?? face, turned = hd != null, live = heading != null;
  const off = turned ? turnTo(q.deg, hd) : q.deg, facing = live && Math.abs(off) <= FACING;
  $('qb-arc').setAttribute('d', facing ? FULL : arcTo(off));
  const [mx, my] = at(off, R + 2);
  $('qb-mihrab').setAttribute('transform', `translate(${mx} ${my}) rotate(${+off.toFixed(1)})`);
  const north = turned ? -hd : 0;
  for (const [id, d] of [['qb-n', 0], ['qb-e', 90], ['qb-s', 180], ['qb-w', 270]]) { const [x, y] = at(d + north, R - 30); $(id).setAttribute('x', x); $(id).setAttribute('y', y); }
  $('qb-big').textContent = `${Math.round(turned && !facing ? Math.abs(off) : q.deg)}°`;
  if (!live) { const o = Math.round(off), d = Math.round(q.deg) % 360; $('qb-how').innerHTML = face == null ? (d === 0 ? 'Face <b>north</b>.' : `Face north, then turn <b>${d <= 180 ? `right ${d}` : `left ${360 - d}`}°</b>.`) : o === 0 ? 'Face this screen: that is the Qibla.' : `Face this screen, then turn <b>${o > 0 ? 'right' : 'left'} ${Math.abs(o)}°</b>.`; }
  $('tab-qibla').classList.toggle('is-live', live);
  $('tab-qibla').classList.toggle('is-facing', facing);
  // the spoken status changes only with the side or facing, so a screen reader is not flooded while the phone turns
  const say = !live ? '' : facing ? 'Facing the Qibla' : `Turn ${off > 0 ? 'right' : 'left'}`;
  if ($('qb-say').textContent !== say) $('qb-say').textContent = say;
  if (facing && !wasFacing) navigator.vibrate?.(30);
  wasFacing = facing;
}

function onHeading(h) {
  heading = (h % 360 + 360) % 360;
  if (!frame) frame = requestAnimationFrame(paint);
}

// Listen for the compass. iPhone gives webkitCompassHeading (magnetic north); Android gives an absolute alpha, counterclockwise.
function listen(cb) {
  const type = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  const on = (e) => {
    let h = e.webkitCompassHeading;
    if (h == null) { if (e.alpha == null || (type === 'deviceorientation' && !e.absolute)) return; h = 360 - e.alpha; }
    cb(h + (screen.orientation?.angle ?? window.orientation ?? 0));
  };
  addEventListener(type, on);
  return () => removeEventListener(type, on);
}

function note(text) { $('qb-note').textContent = text; $('qb-note').hidden = !text; }

async function start() {
  const ask = window.DeviceOrientationEvent?.requestPermission;
  if (typeof ask === 'function') {
    let ok = false;
    try { ok = (await ask.call(DeviceOrientationEvent)) === 'granted'; } catch (e) {}
    if (!ok) return note('Motion and orientation access was not allowed, so the live compass cannot run. The direction above still works.');
  }
  let got = false;
  const off = listen((h) => { got = true; onHeading(h); });
  const wait = setTimeout(() => { if (!got) { stop(); note('This device has no compass the app can read. Use the direction above.'); } }, 3000);
  stopLive = () => { off(); clearTimeout(wait); };
  note('');
  $('qb-live').hidden = true;
  $('qb-stop-row').hidden = false;
  $('qb-stop').hidden = false; turn($('qb-stop').firstElementChild); // Live compass turns into Stop
}

function stop() {
  stopLive?.(); stopLive = null;
  heading = null; wasFacing = false;
  $('qb-stop-row').hidden = true;
  $('qb-stop').hidden = true;
  showButton();
  if (!$('qb-live').hidden) turn($('qb-live').firstElementChild);
  if (q) paint();
}

// The button shows only where a compass can be read: an iPhone (it asks first), or a device that has already sent a reading
function showButton() {
  const iphone = typeof window.DeviceOrientationEvent?.requestPermission === 'function';
  $('qb-live').hidden = !iphone && !probe?.seen;
}

export function showQibla(place, units) {
  q = qibla(place);
  const mi = Math.round(q.km * .621371).toLocaleString('en-US'), km = Math.round(q.km).toLocaleString('en-US');
  const d = Math.round(q.deg) % 360;
  $('qb-from').textContent = `${d}° from true north, towards the ${pointOf(q.deg)}`;
  $('qb-dist').innerHTML = units === 'F' ? `<b>${mi} miles</b> (${km} km)` : `<b>${km} km</b> (${mi} miles)`;
  $('qb-place').textContent = place.name;
  if (!probe && 'DeviceOrientationEvent' in window && !stopLive) { // a quiet look for a compass, without asking anything
    probe = { seen: false };
    probe.off = listen(() => { probe.seen = true; probe.off(); showButton(); });
    setTimeout(() => probe.off(), 2000);
  }
  if (!stopLive) showButton();
  paint();
}

export function hideQibla() { if (stopLive) stop(); }

// The facing set: a list of 8 directions or exact degrees, kept on this device
function showFace() {
  $('qb-face').value = face == null ? '' : String(face);
  if (face != null && face % 45) $('qb-face').selectedIndex = -1; // exact degrees between the 8 directions: no direction picked
  $('qb-face-deg').value = face ?? '';
}
function setFace(v) {
  face = v === '' || v == null || !Number.isFinite(+v) ? null : ((Math.round(+v) % 360) + 360) % 360;
  saveFace(face);
  showFace();
  if (q) paint();
}

export function initQibla({ openLocation, getFace, onFace }) {
  face = getFace(); saveFace = onFace; showFace();
  $('qb-face').addEventListener('change', () => setFace($('qb-face').value));
  $('qb-face-deg').addEventListener('change', () => setFace($('qb-face-deg').value));
  $('qb-live').addEventListener('click', start);
  $('qb-stop').addEventListener('click', stop);
  $('qb-change').addEventListener('click', openLocation);
}
