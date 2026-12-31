import { dayRows } from './daytimes.js';
import { CalculationMethods } from './lib/CalculationMethods.js';
import { tidy, rowsWeather, parseAddress, addressOf, SETTINGS_SUBS, MASJIDS, NEAR_MILES, nearestMasjid, bellState, pastKeys, cleanKhutbahTimes, cleanMasjids, khutbahsBefore, wallMs, safeToReload, cleanSilence, silenceWindows, PRAYERS, NAMES, DIM_NAMES, isNight, dimLevel, hijri, hijriNow, hijriParts, ramadan, ramadanSeason, ramadanText, fastNext, shawwalDay, eidNext, cleanTune, parseHM, iqamaAt, fmt, nextEvent, fridayRows, km, alertsBetween, alertMoments, cleanStep, cardWindow, clock, burnShift, prayerWeather, shareDayText, untilText, skyParams, esc, beepWav, alertLogText, WEATHER_WORDS, progressOf, prevEventAt, countDay, hasSky, cleanExtra, extraTimes, extraAlertRows, reminderRows, EXTRA_ALERTS, cleanWake, wakeMinute, iqamaClash } from './logic.js';
import { skyTop, updateSky, mountSky, redrawSky, skyWhy } from './sky.js';
import { CLOCKS, renderClock, renderTimes, AR, AR_JUM, AR_RISE } from './clocks.js';
import { animate, swap, fade, rows, lift, turn, rise, glide, T as MT } from './motion.js';
import { bubble, stepper, searchBox, crumbs, sheet, onSwipe, slideIn, patch } from './controls.js';
import { startTour, tourOpen } from './tour.js';
import { initRemote } from './remote.js';
import { initCounter, counterHtml, setGroup, isDone as isDoneKey, paint as paintCount, countsNow, mergeCounts } from './counter.js';
import { fetchWeather, fetchAlerts, weatherHtml } from './weather.js';
import { showQibla, hideQibla, initQibla } from './qibla.js';
import { showRamadan, tickRamadan, initRamadan } from './ramadan.js';
import { SETS, AUDIO, pickSet, fillSets, hadithDay, dailyDay } from './adhkar.js';
import { EID, HADITH } from './ramadan-texts.js';
import { nawawiOfDay, NAWAWI } from './nawawi.js';
import { HISN, HISN_CATS, hisnUrl } from './hisn.js';
import { initFeedback } from './feedback.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const validZone = (z) => { if (typeof z !== 'string') return false; try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return true; } catch (e) { return false; } };
const DEVICE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
// Where devices set up before the app asked for a location have always been (they keep it); a brand-new device starts
// at its approximate location instead (approxPlace, below) and only uses this to compute while it has none
const START = { lat: MASJIDS[0].lat, lng: MASJIDS[0].lng, zone: MASJIDS[0].zone, name: MASJIDS[0].town };
const ADHANS = { makkah: 'Makkah (3:44)', egypt: 'Egyptian style (3:25)', aqsa: 'Masjid Al-Aqsa (4:07)', ottoman: 'Ottoman style, Shaykh Nazim (2:38)', afasy: 'Mishary Al-Afasy (4:17)' };
const FAJR_ADHANS = { 'fajr-zahrani': 'Mansoor Az-Zahrani (3:26)', 'fajr-afasy': 'Mishary Al-Afasy (3:24)' };
// What an alert can do: show a message only, play a short sound, or play an adhan recording (the default one from the pickers above, or a named one)
const SOUNDS = { message: 'Message only', beep: 'Soft beep', bismillah: 'Bismillah, spoken', adhan: 'Adhan, your default recording' };
const RECORDINGS = { ...ADHANS, ...FAJR_ADHANS };
// The beep is made in the page. audio/bismillah.mp3 is hisnmuslim.com's recording of Hisn al-Muslim ch. 8 (before wudu), kept here so it plays offline;
// the recording says more, so only 5.5 to 6.6 s plays, where "Bismillah" is said on its own (the browser stops at the end of the range)
const SOUND_SRC = { beep: URL.createObjectURL(new Blob([beepWav()], { type: 'audio/wav' })), bismillah: 'audio/bismillah.mp3#t=5.5,6.6' };
const SOUND_KEYS = [...Object.keys(SOUNDS), ...Object.keys(RECORDINGS)];
const soundName = (t) => t === 'adhan' ? 'Adhan recording' : SOUNDS[t] ? SOUNDS[t].split(',')[0] : `${RECORDINGS[t].replace(/ \(.*/, '')} adhan`;
const ALERT_KEYS = [...PRAYERS, 'jumuah', 'suhoor', 'eid'];
const LOOKS = { paper: 'Classic', eink: 'E-ink', hand: 'Handwritten', rounded: 'Rounded', liquid: 'Liquid Glass', contrast: 'High contrast' };
const AUTO_DIM = ['isha', 'maghrib', 'off'];
const DEFAULTS = {
  method: 'ISNA', asr: 'Standard', place: null, asked: false, iqama: {}, adhan: 'makkah', fajrAdhan: 'fajr-zahrani', carRide: true, carAdhan: 'full', countdown: true, wall: null, muted: false, alerts: null,
  tune: {}, hijriShift: 0, hijriMaghrib: false, ramadan: true, ramadanCard: true, shawwal: true, suhoor: 'imsak', imsak: 10, taraweeh: 20, khatm: 27, readEdits: null, clock: 'board', look: 'paper', autoDim: 'isha', nightStart: 'isha', nightLevel: 3, level: 0, seconds: true, wxSky: 'real', wxMove: true, units: /-US$/i.test(navigator.language || '') ? 'F' : 'C',
  defIqama: null, big: 'auto', adhkar: true, adhkarCat: 'all', translit: true, arSize: 'm', awake: false, dxLayout: 'auto', dxCard: 'rest', wxSound: false, wxVol: .5, wxPause: false, iqamaNote: null,
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Settings stay on this device; anything malformed falls back to the defaults
let settings = { ...DEFAULTS };
let firstRun = false; // nothing saved yet: a brand-new device
try { firstRun = localStorage.getItem('iqama-settings') === null; } catch (e) {}
try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('iqama-settings') || '{}') }; } catch (e) {}
if (!CalculationMethods[settings.method]) settings.method = DEFAULTS.method;
if (!settings.iqama || typeof settings.iqama !== 'object') settings.iqama = {};
// a restored backup is untrusted: keep only a "+minutes" or clock-time rule for a real prayer, since these go into the prayer sheet's markup
settings.iqama = Object.fromEntries(Object.entries(settings.iqama).filter(([k, v]) => PRAYERS.includes(k) && typeof v === 'string' && (/^\+\d{1,3}$/.test(v) || parseHM(v) != null)));
settings.masjids = cleanMasjids(settings.masjids);
const p = settings.place;
settings.place = p && typeof p === 'object' && Number.isFinite(p.lat) && Number.isFinite(p.lng)
  ? { lat: p.lat, lng: p.lng, zone: validZone(p.zone) ? p.zone : DEVICE_ZONE, name: typeof p.name === 'string' && p.name ? p.name.slice(0, 80) : 'Your location', ...(p.approx === true ? { approx: true } : {}) }
  : null;
if (settings.place && !settings.place.approx) settings.asked = true; // an approximate place still waits to be confirmed
if (!settings.place && !firstRun) settings.place = { ...START }; // existing devices keep the place they have always shown
// Once, on a device that was getting a masjid's times that are now switched off (MASJIDS, off): ask for its own
if (settings.iqamaNote === null) settings.iqamaNote = !firstRun && !!settings.place && Object.keys(settings.iqama).length < PRAYERS.length && !!nearestMasjid(settings.place, MASJIDS.map(m => ({ ...m, off: false }))) && !nearestMasjid(settings.place);
// A brand-new device starts where its internet connection roughly is: this site's own server reads Cloudflare's guess
// of the city and passes it on, keeping nothing. Shown as approximate until confirmed; null when it cannot be told.
async function approxPlace(ms = 4000) {
  try {
    const r = await fetch('/api/where', { cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined });
    if (!r.ok) return null;
    const j = await r.json();
    if (!Number.isFinite(j.lat) || !Number.isFinite(j.lng)) return null;
    return { lat: +j.lat.toFixed(3), lng: +j.lng.toFixed(3), zone: validZone(j.zone) ? j.zone : DEVICE_ZONE, name: (typeof j.name === 'string' && j.name ? j.name : 'Your area').slice(0, 80), approx: true };
  } catch (e) { return null; }
}
if (!ADHANS[settings.adhan]) settings.adhan = DEFAULTS.adhan;
if (!FAJR_ADHANS[settings.fajrAdhan]) settings.fajrAdhan = DEFAULTS.fajrAdhan;
if (!CLOCKS[settings.clock]) settings.clock = DEFAULTS.clock;
// Saves from before the timetable look: High contrast stays, the always-dark Night theme or a fixed dark mode become a fixed dim level
if (settings.palette !== undefined && settings.look === DEFAULTS.look) {
  if (settings.palette === 'contrast') settings.look = 'contrast';
  if (settings.palette === 'night') Object.assign(settings, { autoDim: 'off', level: 3 });
  else if (settings.mode === 'dark') Object.assign(settings, { autoDim: 'off', level: 2 });
}
for (const k of ['palette', 'mode', 'dxNight', 'dxAuto']) delete settings[k];
if (!LOOKS[settings.look]) settings.look = DEFAULTS.look;
settings.tune = cleanTune(settings.tune);
if (![-2, -1, 0, 1, 2].includes(settings.hijriShift)) settings.hijriShift = 0;
// Default iqama for a prayer with no time from the masjid or the visitor: off (null), or minutes after adhan, shown labelled "default"
if (!(Number.isInteger(settings.defIqama) && settings.defIqama >= 0 && settings.defIqama <= 60)) settings.defIqama = null;
settings.hijriMaghrib = settings.hijriMaghrib === true;
settings.ramadan = settings.ramadan !== false;
settings.ramadanCard = settings.ramadanCard !== false;
if (!(Number.isInteger(settings.qiblaFace) && settings.qiblaFace >= 0 && settings.qiblaFace < 360)) settings.qiblaFace = null; // Qibla tab: the way this screen faces
settings.shawwal = settings.shawwal !== false;
// Full screen locked for a wall or masjid (settings.wall): on, the name at the top (empty: the masjid's when its times are used) and an optional 4-8 digit PIN to leave
settings.wall = { on: settings.wall?.on === true, name: typeof settings.wall?.name === 'string' ? settings.wall.name.slice(0, 40) : '', pin: /^\d{4,8}$/.test(settings.wall?.pin || '') ? settings.wall.pin : '' };
if (!['imsak', 'fajr'].includes(settings.suhoor)) settings.suhoor = 'imsak';
if (!(Number.isInteger(settings.imsak) && settings.imsak >= 1 && settings.imsak <= 30)) settings.imsak = 10;
if (!(Number.isInteger(settings.taraweeh) && settings.taraweeh >= 0 && settings.taraweeh <= 120)) settings.taraweeh = 20;
if (![20, 21, 23, 25, 27, 29, 30].includes(settings.khatm)) settings.khatm = 27;
{ // the masjid's own nightly readings, for one Ramadan (its Hijri year): { year, nights: { [night]: [from, to] } }
  const e = settings.readEdits, ok = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isInteger);
  settings.readEdits = e && Number.isInteger(e.year) && e.nights && typeof e.nights === 'object'
    ? { year: e.year, nights: Object.fromEntries(Object.entries(e.nights).filter(([n, v]) => +n >= 1 && +n <= 30 && ok(v))) } : null;
}
if (!AUTO_DIM.includes(settings.autoDim)) settings.autoDim = DEFAULTS.autoDim;
if (![1, 2, 3, 4].includes(settings.nightLevel)) settings.nightLevel = DEFAULTS.nightLevel; // 4: Black (no light)
if (![0, 1, 2, 3].includes(settings.level)) settings.level = DEFAULTS.level;
if (settings.units !== 'F' && settings.units !== 'C') settings.units = DEFAULTS.units;
settings.muted = settings.muted === true;
settings.adhkar = settings.adhkar !== false;
// Display settings, second version: the five-way weather background becomes a picture choice and a Movement switch; the By day level
// counts by day; and night brightness comes only from At night (the realistic sky no longer forces Darkest after Maghrib).
// Converted once, so each screen keeps showing what it showed: nights that the sky made Darkest stay Darkest.
if (settings.dispV !== 2 && settings.dispV !== 3) {
  const wx = settings.wxBack === false ? 'off' : settings.wxBack ?? 'auto';
  settings.wxSky = wx === 'off' ? 'off' : wx === 'print' || wx === 'still' ? 'print' : 'real';
  settings.wxMove = wx !== 'still';
  if (settings.autoDim !== 'off') {
    settings.nightStart = settings.autoDim;
    if ((wx === 'auto' || wx === 'real') && hasSky(settings.look)) settings.nightLevel = 3;
    settings.level = 0; // with Auto on, days were always Bright
  }
  settings.dispV = 3;
}
// Third version: the realistic sky (the sun on its path by day, the moon at the Hijri date's phase at night) is the default
// picture again, by day too. Screens on the second version had a plain on/off switch: on becomes the realistic sky.
if (settings.dispV === 2) { settings.wxSky = settings.wxPic === false ? 'off' : 'real'; settings.dispV = 3; }
for (const k of ['wxBack', 'wxBackV', 'wxPic']) delete settings[k];
if (!['real', 'print', 'off'].includes(settings.wxSky)) settings.wxSky = DEFAULTS.wxSky;
settings.wxMove = settings.wxMove !== false;
settings.wxGlass = settings.wxGlass === true; // Through a window (was Rain on glass): off (open sky) unless chosen
const WX_AMOUNTS = [.4, .7, 1, 1.5, 2.2], WX_AMOUNT_NAMES = ['Less', 'Some', 'As it is', 'More', 'Lots']; // Settings › Display › Amount
settings.wxAmount = [0, 1, 2, 3, 4].includes(settings.wxAmount) ? settings.wxAmount : 2; // Amount of rain, snow and hail: As it is
settings.wxSound = settings.wxSound === true; // weather sound: off unless chosen
settings.wxPause = settings.wxPause === true;
settings.wxVol = Number.isFinite(+settings.wxVol) ? Math.max(0, Math.min(1, +settings.wxVol)) : DEFAULTS.wxVol;
settings.seconds = settings.seconds !== false;
if (!['isha', 'maghrib'].includes(settings.nightStart)) settings.nightStart = settings.autoDim === 'maghrib' ? 'maghrib' : 'isha';
settings.translit = settings.translit !== false;
if (!['s', 'm', 'l'].includes(settings.arSize)) settings.arSize = DEFAULTS.arSize;
settings.awake = settings.awake === true;
if (!['rest', 'duas'].includes(settings.dxCard)) settings.dxCard = DEFAULTS.dxCard;
if (!['auto', 'times', 'full'].includes(settings.dxLayout)) settings.dxLayout = DEFAULTS.dxLayout;
settings.silence = cleanSilence(settings.silence); // Silence the phone for salah: off unless chosen

settings.extra = cleanExtra(settings.extra);
settings.wake = cleanWake(settings.wake);

// Alerts for each prayer and for Jumu'ah
const blankAlert = (key) => EXTRA_ALERTS.includes(key) ? { on: false, adhan: { on: true, type: 'beep' } }
  : key === 'suhoor' ? { on: false, before: { on: true, type: 'beep', min: 15 } }
  : key === 'jumuah' || key === 'eid'
  ? { on: false, before: { on: true, type: 'message', min: key === 'eid' ? 30 : 15 }, times: [] }
  : { on: true, adhan: { on: true, type: 'message' }, before: { on: false, type: 'beep', min: 10 }, iqama: { on: false, type: 'beep', min: 5 } };
function cleanAlert(key, a) {
  const d = blankAlert(key);
  if (!a || typeof a !== 'object') return d;
  const step = (part, withMin = true) => cleanStep(a[part], d[part], SOUND_KEYS, withMin);
  if (EXTRA_ALERTS.includes(key)) return { on: a.on === true, adhan: step('adhan', false) };
  if (key === 'suhoor') return { on: a.on === true, before: step('before') };
  if (key === 'jumuah' || key === 'eid') return { on: a.on === true, before: step('before'), times: cleanKhutbahTimes(Array.isArray(a.times) ? a.times : [a.time]) }; // a.time: the single time saved before there could be several
  return { on: a.on !== false, adhan: step('adhan', false), before: step('before'), iqama: step('iqama') };
}
const savedAlerts = settings.alerts && typeof settings.alerts === 'object' ? settings.alerts : {};
settings.alerts = Object.fromEntries([...ALERT_KEYS, ...EXTRA_ALERTS].map(k => [k, cleanAlert(k, savedAlerts[k])]));
let appPush = 0, appTook = false; // the hand-over to the Android app, after the settings stop changing; appTook: it has worked
const queueAlarms = () => { clearTimeout(appPush); appPush = setTimeout(pushAlarms, 500); };
const save = () => { try { localStorage.setItem('iqama-settings', JSON.stringify(settings)); } catch (e) {} queueAlarms(); };
// The first-run tour (tour.js): flagged on a brand-new visitor's first load, shown once they have answered "where are you?"
// and are on Today; existing devices never get it by surprise. "Take the tour again" (About, the guide's #tour link) runs it any time.
const TOUR_KEY = 'iqama-tour';
let tourPending = false;
try { if (!settings.asked && !localStorage.getItem(TOUR_KEY)) localStorage.setItem(TOUR_KEY, 'pending'); tourPending = localStorage.getItem(TOUR_KEY) === 'pending'; } catch (e) {}
function runTour() {
  if (tourOpen()) return;
  tourPending = false;
  wake();
  startTour({ onEnd: () => { try { localStorage.setItem(TOUR_KEY, 'done'); } catch (e) {} setTimeout(askPerms, 400); } });
}

// Look, brightness and clock style. Brightness follows the prayer times once they are known; until then, the last level shown.
// A level picked by hand (the brightness button or slider) holds until day turns to night or back, then Auto takes over again.
let dimOverride = null, shownDim = null, timesKnown = false;
try { const d = +localStorage.getItem('iqama-dim'); if ([0, 1, 2, 3, 4].includes(d)) shownDim = d; } catch (e) {}
const nightNow = () => timesKnown && isNight(nowMinute, day.rows, day.sunrise, settings.autoDim);
// With the realistic sky, nights (Maghrib to sunrise) use the dark look, since the sky is dark then; a level picked by hand
// still holds, and the sky then switches to its printed form. Auto off keeps the level the person set.
const night = () => timesKnown && (nowMinute >= day.rows[3].adhan || nowMinute < day.sunrise);
// Weather background: the realistic sky (the default: the sun on its real path by day, stars and the moon at the Hijri
// date's phase at night), the printed sky, or off; each moving or still. sky.js draws the realistic sky only where the page
// matches it (light by day, Darkest at night) and the printed one otherwise. dim is the level on show (Black shows as Darkest).
// The Weather tab always shows the weather it describes: its picture follows the setting, and is the realistic sky even when
// the setting is Off (Off is about Today). Only the Classic and Rounded themes have a sky, on every screen.
const onWeather = () => root.dataset.tab === 'weather'; // the tab on show (set by route; safe before the tabs are set up)
const skyStyle = () => (onWeather() && settings.wxSky === 'off' ? 'real' : settings.wxSky);
const skyBack = (dim = Number(root.dataset.dim) || 0) => (skyStyle() === 'off' ? 'off'
  : skyStyle() === 'real' ? (settings.wxMove ? 'real' : 'real-still') : settings.wxMove ? 'print' : 'still');
// The level asked for: 0 Bright to 3 Darkest, or 4 Black (no light)
const currentDim = () => (timesKnown || settings.autoDim === 'off' ? dimLevel(settings, nightNow(), dimOverride) : shownDim ?? 0);
// Black (no light): the page is covered in black after 30 s with no touch or key press, and drawn at Darkest underneath.
// A tap or key on the cover brings the times back for 30 s (that tap does nothing else); so do an alert and its sound.
const WAKE_MS = 30e3;
let wakeUntil = Date.now() + WAKE_MS; // the times show for 30 s when the app opens
const soundNow = () => { try { return playing(); } catch (e) { return false; } }; // playing() is set up further down; nothing plays before then
const blackNow = () => currentDim() === 4 && Date.now() >= wakeUntil && !soundNow();
function wake() { wakeUntil = Date.now() + WAKE_MS; if (root.dataset.black === '1') applyLook(); }
function setDim(level) {
  if (settings.autoDim === 'off') { settings.level = level; save(); dimOverride = null; }
  else dimOverride = { level, night: nightNow() };
  applyLook();
}
function applyLook() {
  const lvl = currentDim(), dim = Math.min(lvl, 3);
  // Liquid Glass is Rounded's layout with its own colours and glass on top (data-liquid, look.css)
  root.dataset.palette = settings.look === 'liquid' ? 'rounded' : settings.look;
  root.dataset.liquid = settings.look === 'liquid' ? 'on' : 'off';
  root.dataset.dim = String(dim);
  root.dataset.black = blackNow() ? '1' : '0';
  root.dataset.nightsky = skyStyle() === 'real' && (dim === 2 || dim === 3 && night()) ? '1' : '0'; // the realistic sky is on show: at Dim, and the night sky at Darkest
  root.dataset.theme = dim === 3 || (dim === 2 && ['contrast', 'liquid'].includes(settings.look)) ? 'dark' : 'light'; // Dim is a warm light page, except in High contrast and Liquid Glass
  root.dataset.clock = settings.clock;
  if (lvl !== shownDim) { shownDim = lvl; try { localStorage.setItem('iqama-dim', String(lvl)); } catch (e) {} }
  syncDim();
  redrawSky();
  syncThemeColor();
}
// The browser's top bar takes the page's colour: the paper, except on Today while the live sky shows, where the sky runs up under
// the status bar and the bar should be the sky's colour too, not a pale strip above it.
function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  // any CSS colour as a plain #rrggbb, which every browser and the Android app take (computed values can be color(srgb …))
  const hex = (css) => {
    try {
      const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
      g.fillStyle = '#010203'; g.fillStyle = css; // a colour the canvas refuses leaves the marker colour in place
      if (g.fillStyle === '#010203') return '';
      g.fillRect(0, 0, 1, 1);
      const [r, gr, b, al] = g.getImageData(0, 0, 1, 1).data;
      return al === 255 ? `#${[r, gr, b].map(v => v.toString(16).padStart(2, '0')).join('')}` : '';
    } catch (e) { return ''; }
  };
  const cs = getComputedStyle(root);
  const paper = cs.getPropertyValue('--paper').trim() || '#0B2A33';
  let color = paper;
  if (root.dataset.tab === 'today' && root.dataset.skymode === 'real') {
    // the live sky's own top pixel (sky.js), else its base colour: --sky can be a colour-mix(), so let the browser resolve it
    const probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;background:var(--sky)';
    document.body.append(probe);
    color = skyTop() || hex(getComputedStyle(probe).backgroundColor) || paper;
    probe.remove();
  }
  if (meta.content !== color) meta.content = color;
}
// the sky mode and the tab change on their own (sky.js, the address): keep the bar in step
new MutationObserver(syncThemeColor).observe(root, { attributes: true, attributeFilter: ['data-skymode', 'data-tab', 'data-night', 'data-sky', 'data-theme'] });
let nowMinute = 0;
applyLook();

let masjid = { id: '', iqama: {}, sunday: {}, jumuah: [], updated: '', checked: 0, stale: false, failed: false };
const placeKnown = () => !!settings.place;
const place = () => settings.place || START;
// The masjid whose iqama times apply here: the nearest on the list within NEAR_MILES, else none (the visitor sets their own)
const nearMasjid = () => (placeKnown() ? nearestMasjid(place()) : null);
const near = () => !!nearMasjid();
// the loaded timetable belongs to the masjid that applies here (it may be another one's after a move)
const masjidTimes = () => near() && masjid.id === nearMasjid().id;
const masjidName = () => nearMasjid()?.name || 'the masjid';
// Messages show as a toast above the tab bar and fade after a few seconds, or at once when tapped (or on Back / Escape)
let toastTimer = 0;
// Motion leaves its last frame on the element as inline styles (opacity: 1, scale: 1), which would beat the stylesheet
// and keep a hidden toast on screen. So any running settle is stopped and those styles are cleared whenever it hides.
const clearToastMotion = (el) => {
  el.getAnimations?.().forEach(a => a.cancel());
  el.style.removeProperty('opacity'); el.style.removeProperty('scale');
};
const hideToast = () => {
  const el = $('status');
  clearTimeout(toastTimer);
  clearToastMotion(el);
  el.classList.remove('show');
};
$('status').addEventListener('click', (e) => { if (!e.target.closest('.toast-act')) hideToast(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('status').classList.contains('show')) hideToast(); });
// A short message at the bottom. action = { label, fn } adds one button to it (as Undo after closing the Quran player),
// and keeps the message up for 8 seconds instead of 5. ok = true starts it with a tick, for a message that confirms something worked.
// keep = true leaves it up until tapped (an update notice, which must not slip away unseen).
// A new message that replaces one still showing gives a quick settle, so it reads as new.
const say = (text, action, ok = false, keep = false) => {
  const el = $('status'), showing = el.classList.contains('show');
  if (!text) return hideToast();
  clearToastMotion(el);
  el.textContent = text;
  if (text && ok) el.insertAdjacentHTML('afterbegin', '<svg class="toast-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>');
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
    if (action.icon || action.label === 'Undo') b.insertAdjacentHTML('afterbegin', action.icon || icon('undo'));
    b.addEventListener('click', () => { hideToast(); action.fn(); });
    el.append(' ', b);
  }
  el.classList.add('show');
  el.classList.toggle('has-act', !!action);
  if (showing) { const a = swap(el); if (a?.finished) Promise.resolve(a.finished).then(() => clearToastMotion(el), () => {}); }
  clearTimeout(toastTimer);
  if (!keep) toastTimer = setTimeout(hideToast, action ? 8000 : 5000);
};

// A short record under Settings, Adhan and alerts, so a missed alert can be explained: the last alert and what became of its message and sound,
// the times this page's clock stopped (a sleeping or frozen tab skips alerts), and when the page started. Kept on this device.
let alertLog = { last: null, gaps: [] }, tickedAt = 0;
try { const j = JSON.parse(localStorage.getItem('iqama-alertlog') || '{}'); if (j && typeof j === 'object') alertLog = { last: j.last || null, gaps: Array.isArray(j.gaps) ? j.gaps : [] }; } catch (e) {}
const stamp = (ms = Date.now()) => { const c = clock(new Date(ms), place().zone); return `${MONTHS[c.m - 1]} ${c.d}, ${fmt(c.sec / 60)}`; };
const startedAt = stamp();
const showAlertLog = () => { $('alert-log').textContent = alertLogText(alertLog, startedAt); };
function logAlert(patch) {
  alertLog = { ...alertLog, ...patch };
  try { localStorage.setItem('iqama-alertlog', JSON.stringify(alertLog)); } catch (e) {}
  showAlertLog();
}

// Back link only for visitors who came from the portfolio, never in the installed app
try {
  const ref = new URL(document.referrer);
  $('back').hidden = !(ref.origin === 'https://sshafiuddin.pages.dev' && !matchMedia('(display-mode: standalone)').matches);
} catch (e) {}

function dayTimes(y, m, d) {
  const { lat, lng, zone } = place();
  return dayRows({ lat, lng, zone, method: settings.method, asr: settings.asr, tune: settings.tune, iqama: settings.iqama, defIqama: settings.defIqama, useMasjid: masjidTimes() }, y, m, d, masjid);
}

// Hijri date for the top bar, the clock and full screen; with the Maghrib setting on it turns over at the Maghrib adhan.
// The Ramadan line under it is worked out only when that date or the setting changes (setHijri runs on every tick).
function setHijri(nowMin) {
  const shift = settings.hijriShift + (settings.hijriMaghrib && nowMin >= day.rows[3].adhan ? 1 : 0);
  const eve = nowMin >= day.rows[3].adhan; // the evening before Eid begins at the Maghrib adhan
  const key = `${today.y}-${today.m}-${today.d}/${shift}/${settings.ramadan}/${settings.shawwal}/${eve}`;
  if (key === today.hijriKey) return false;
  today.hijriKey = key;
  const h = hijri(today.y, today.m, today.d, shift);
  today.hijri = h;
  today.ramadan = settings.ramadan ? ramadan(today.y, today.m, today.d, shift) : null;
  // fasting today and tomorrow, by the date (the fast is a day of the week, not from Maghrib), for Suhoor, Iftar and the duas
  const r0 = settings.ramadan ? ramadan(today.y, today.m, today.d, settings.hijriShift) : null;
  today.fast = !!r0?.day;
  today.fast2 = settings.ramadan && !!(r0?.days === 1 || (r0?.day && hijriParts(today.y, today.m, today.d, settings.hijriShift + 1)?.[1] === 9));
  today.season = settings.ramadan ? ramadanSeason(today.y, today.m, today.d, settings.hijriShift) : null; // the Ramadan tab
  // the Ramadan day by the date, and the month's length, for the hadith of the day and the Laylat al-Qadr dua
  today.rday = r0?.day || 0;
  today.rlen = today.rday && hijriParts(today.y, today.m, today.d, settings.hijriShift + 30 - today.rday)?.[1] === 9 ? 30 : 29;
  if (today.rday) hadithDay(today.rday);
  dailyDay(today.y, today.m, today.d); // Home's daily card: the dua for today and the hadith of the day
  // Eid al-Fitr: the day of Shawwal by the date, and whether tomorrow is Eid (the last day of Ramadan)
  today.shawwal = settings.ramadan ? shawwalDay(today.y, today.m, today.d, settings.hijriShift) : 0;
  today.eidEve = today.fast && shawwalDay(today.y, today.m, today.d, settings.hijriShift + 1) === 1;
  today.eve = eve;
  today.full = h ? `${today.long} · ${h}` : today.long;
  return true;
}
const REACH = { ar: 'اللَّهُمَّ بَلِّغْنَا رَمَضَانَ', tr: 'Allāhumma ballighnā Ramaḍān', en: 'O Allah, let us reach Ramadan', ref: 'A dua to make, no collection cited' };
// Eid salah times (Settings, Adhan and alerts, Eid salah), in minutes; the Eid card shows from the last ten days of Ramadan to Eid
const eidTimes = () => settings.alerts.eid.times.map(parseHM).filter(v => v != null);
const eidSeason = () => today.rday >= 20 || today.shawwal === 1;
// The takbir runs from Maghrib on the last day of Ramadan until the last Eid salah, or the Dhuhr adhan when no time is set
const takbirUntil = () => { const t = eidTimes(); return t.length ? t[t.length - 1] : day.rows[1].adhan; };
const takbirNow = (nowMin) => (today.eidEve && nowMin >= day.rows[3].adhan) || (today.shawwal === 1 && nowMin < takbirUntil());
// The Ramadan lines for a date (eve: from Maghrib), for the header and the Android app's Ramadan widget alike.
// The big line: Ramadan's countdown or day, then "Eid al-Fitr tomorrow" from Maghrib on the last day, then "Eid Mubarak".
// The line under it: the dua to reach Ramadan, Zakat al-Fitr in the last five days, the Eid greeting, the six days of Shawwal.
function ramadanLines(y, m, d, eve) {
  const sh = settings.hijriShift, r = settings.ramadan ? ramadan(y, m, d, sh) : null, sd = settings.ramadan ? shawwalDay(y, m, d, sh) : 0;
  const rlen = r?.day && hijriParts(y, m, d, sh + 30 - r.day)?.[1] === 9 ? 30 : 29;
  const eveNow = eve && !!r?.day && shawwalDay(y, m, d, sh + 1) === 1; // the last day of Ramadan, from Maghrib
  const [text, ar] = sd === 1 ? ['Eid Mubarak', 'عيد مبارك'] : eveNow ? ['Eid al-Fitr tomorrow', 'عيد الفطر'] : [ramadanText(r), 'رمضان'];
  const line = sd === 1 ? EID.greet : sd > 1 && settings.shawwal ? { ...EID.shawwal, ref: `${EID.shawwal.ref} · Shawwāl ends in ${30 - sd} day${30 - sd === 1 ? '' : 's'}` } : (r?.day && r.day > rlen - 5) || eveNow ? EID.zakat : r?.days ? REACH : null;
  // before Sha'ban (Hijri month 8) the countdown is one line under the clock, not the top band with its dua
  const quiet = line === REACH && (hijriParts(y, m, d, sh)?.[1] ?? 8) < 8;
  return { text, ar, line, quiet };
}
function showHijri() {
  $('dx-date').textContent = today.full;
  $('hijri').textContent = today.hijri;
  $('hijri').hidden = !today.hijri;
  const { text, ar, line, quiet } = ramadanLines(today.y, today.m, today.d, today.eve);
  const top = placeKnown() && !quiet; // a new phone sets its place first; before Sha'ban the countdown goes under the clock
  rmLine = placeKnown() && quiet ? text : '';
  $('ramadan-text').textContent = text;
  $('ramadan').querySelector('.rm-ar').textContent = ar;
  $('ramadan').hidden = !text || !top;
  const dua = $('ramadan-dua');
  dua.hidden = !line || !top;
  if (line) {
    const set = (c, v) => { const el = dua.querySelector(c); el.textContent = v; el.hidden = !v; };
    set('.rm-dua-ar', line.ar); set('.rm-dua-tr', line.tr); set('.rm-dua-en', line.en); set('.rm-dua-src', line.ref);
    dua.querySelector('.rm-dua-sep').hidden = !line.tr;
  }
  $('ramadan').parentElement.classList.toggle('has-rm', top && (!!text || !!line));
  $('dx-rm').textContent = text; $('dx-rm').hidden = !text;
  $('dx-rm').classList.toggle('is-quiet', !!rmLine); // already under the countdown (styles.css hides it there)
  if ($('al-eid-card')) $('al-eid-card').hidden = !eidSeason();
  // the Ramadan tab, in season only: 15 days before to the day after Eid
  document.querySelectorAll('[data-slot="ramadan"]').forEach(el => el.toggleAttribute('data-off', !today.season));
  fitBars();
  if (tab === 'ramadan') { if (today.season) showRamadan(ramadanCtx()); else go('today'); }
}

let today = null, day = null, tomorrow = null, yesterday = null, dayAfter = null, lastSec = null, weather = null;
let sayLeft = 0; // seconds to the next event, for sayNext
// Read aloud: the app's own voice (IqamaApp.speak; Android's WebView has none), else the browser's
const canSay = () => typeof window.IqamaApp?.speak === 'function' || 'speechSynthesis' in window;
function sayNext() {
  const q = (s) => $('clock').querySelector(s)?.textContent.trim() || '';
  const m = Math.max(1, Math.round(sayLeft / 60)), h = Math.floor(m / 60), mm = m % 60;
  const span = [h && `${h} hour${h > 1 ? 's' : ''}`, mm && `${mm} minute${mm > 1 ? 's' : ''}`].filter(Boolean).join(' ');
  const text = `${q('.sh-nm')} ${q('.sh-kind').replace(/ in$/, '').replace(' · ', ', ')} in ${span}. ${q('.sh-at').replace(/\s*·\s*/g, ', ')}`.replace(/\s+/g, ' ').trim();
  try {
    if (typeof window.IqamaApp?.speak === 'function') return window.IqamaApp.speak(text);
    speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch (e) {}
}
let rmLine = ''; // "Ramadan in 60 days" under the clock, before Sha'ban (showHijri)
// Phones and 7-inch tablets show no timetable (styles.css, the same query); a tap on the countdown shows today's times for 30 seconds
const SMALL = matchMedia('(max-width: 48rem), (orientation: landscape) and (max-height: 42rem)');
let timesUntil = 0, timesTimer = 0;
function showTimes(on) {
  clearTimeout(timesTimer);
  timesUntil = on ? Date.now() + 30e3 : 0;
  if (on) timesTimer = setTimeout(() => showTimes(false), 30e3);
  tick();
  if (on) requestAnimationFrame(fitTimes);
}
// A phone or 7-inch screen with today's times open: if the table is wider than the screen (large system text, a narrow phone),
// it is zoomed down to fit (styles.css --tt-fit) rather than cut off. Measured when it opens and on a resize, not every second.
function fitTimes() {
  for (const id of ['clock', 'dx-clock']) {
    const host = $(id), t = host.querySelector('.sh-show .sh-tt');
    host.style.removeProperty('--tt-fit');
    if (!t) continue;
    t.style.cssText = 'width: max-content; table-layout: auto'; // its natural width, every column at its own size
    const room = t.parentElement.clientWidth, need = t.getBoundingClientRect().width;
    t.style.cssText = '';
    if (need > room + 1) host.style.setProperty('--tt-fit', (room / need).toFixed(3));
  }
}
addEventListener('resize', () => { if (timesUntil) requestAnimationFrame(fitTimes); });
const timesTap = (e) => { const c = e.target.closest('a, button, [data-go]'); if (SMALL.matches && e.target.closest('[data-times]') && (!c || c.matches('button[data-times]'))) showTimes(!timesUntil); }; // the times line is the button; the block around it is a bigger target
let peekUntil = 0, peekTimer = 0; // Today's table showing tomorrow, until this time (a swipe, see peek)
let wxLoading = true; // the first weather has not come in yet: the Weather tab shows grey placeholders, not "not available"
// After the Isha iqama (or an hour after the Isha adhan when no iqama is set) the timetables show tomorrow's day
let ahead = false;
const isAhead = (nowMin) => nowMin >= (day.rows[4].iqama ?? day.rows[4].adhan + 60);
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
let alerts = []; // National Weather Service warnings in force here: [{ event, severity, until, sender }]

function loadDay(c) {
  today = c;
  day = dayTimes(c.y, c.m, c.d);
  timesKnown = true;
  const n = new Date(Date.UTC(c.y, c.m - 1, c.d + 1));
  tomorrow = dayTimes(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate());
  Object.assign(tomorrow, { y: n.getUTCFullYear(), m: n.getUTCMonth() + 1, d: n.getUTCDate(), weekday: WEEKDAYS[n.getUTCDay()] });
  const around = (i) => { const t = new Date(Date.UTC(c.y, c.m - 1, c.d + i)); return dayTimes(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
  yesterday = around(-1); dayAfter = around(2); // the nights on either side, for More times
  ahead = isAhead(c.sec / 60);
  today.long = new Intl.DateTimeFormat('en-US', { timeZone: place().zone, weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  setHijri(c.sec / 60);
  renderDay();
  renderWeather();
  checkClash();
  queueAlarms();
}

// A fixed iqama of yours that is (or in the next week will be) before its adhan, because the adhan moves a minute or so each day.
// One notice for each prayer and rule: at 9 AM (or in a minute, if that has passed; not late at night), then the line on Home stays
// until you change the iqama. A phone notification goes through the Android app's alarms (pushAlarms); a browser shows its own.
const CLASH_KEY = 'iqama-iqclash';
let clashes = [], clashSeen = {};
try { const j = JSON.parse(localStorage.getItem(CLASH_KEY) || '{}'); if (j && typeof j === 'object') clashSeen = j; } catch (e) {}
const clashText = (c) => `${NAMES[c.key]} iqama ${fmt(c.iqama)} is before the adhan ${fmt(c.adhan)}${c.y === today.y && c.m === today.m && c.d === today.d ? '' : ` from ${new Date(Date.UTC(c.y, c.m - 1, c.d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}`}. Change the iqama in Settings.`;
function checkClash() {
  const days = [];
  for (let i = 0; i < 7; i++) {
    const t = new Date(Date.UTC(today.y, today.m - 1, today.d + i)), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    days.push({ y, m, d, rows: i === 0 ? day.rows : i === 1 ? tomorrow.rows : dayTimes(y, m, d).rows });
  }
  clashes = iqamaClash(days).map(c => ({ ...c, id: `${c.key}|${settings.iqama[c.key]}` }));
  const zone = place().zone, nine = wallMs(today.y, today.m, today.d, 540, zone), now = Date.now();
  let changed = false;
  for (const id of Object.keys(clashSeen)) if (!clashes.some(c => c.id === id)) { delete clashSeen[id]; changed = true; }
  for (const c of clashes) {
    if (clashSeen[c.id]) continue;
    clashSeen[c.id] = { at: nine > now ? nine : today.sec / 60 < 1260 ? now + 60e3 : wallMs(tomorrow.y, tomorrow.m, tomorrow.d, 540, zone), text: clashText(c), done: false };
    changed = true;
  }
  if (changed) try { localStorage.setItem(CLASH_KEY, JSON.stringify(clashSeen)); } catch (e) {}
  const el = $('iq-clash');
  el.hidden = !clashes.length;
  if (clashes.length) $('iq-clash-t').textContent = clashText(clashes[0]) + (clashes.length > 1 ? ` And ${clashes.length - 1} more.` : '');
}
function clashDue() {
  const now = Date.now();
  let changed = false;
  for (const e of Object.values(clashSeen)) if (!e.done && now >= e.at) { e.done = true; changed = true; if (!settings.muted) notify(e.text); }
  if (changed) try { localStorage.setItem(CLASH_KEY, JSON.stringify(clashSeen)); } catch (e) {}
}
$('iq-clash-go').addEventListener('click', () => go('settings', 'iqama'));

const jumuahMins = () => (masjidTimes() ? [...new Set(masjid.jumuah.map(parseHM).filter(v => v != null))].sort((a, b) => a - b) : []);
// Khutbah times to show: the visitor's own khutbah times (set under Jumu'ah alerts), else the nearby masjid's, else none
const ownKhutbahs = () => settings.alerts.jumuah.times.map(parseHM).filter(v => v != null);
const shownJumuah = () => { const own = ownKhutbahs(); return own.length ? own : jumuahMins(); };
const jumuah = () => shownJumuah().map(fmt).join(', ');
// Rows the clocks show: on a Friday with khutbah times, Dhuhr is shown as Jumu'ah
const shownRows = () => fridayRows(day.rows, today.weekday, shownJumuah());

// The More times band for the day the sheet shows. Before Fajr the night shown is the one now running (last night's Maghrib).
function extraFor(nowMin) {
  const v = ahead ? tomorrow : day, early = !ahead && nowMin < day.rows[0].adhan;
  const [from, to] = ahead ? [tomorrow, dayAfter] : early ? [yesterday, day] : [day, tomorrow];
  const kahf = !ahead && today.weekday === 'Fri' && settings.alerts.kahf.on ? [{ label: 'Friday', button: 'Play Surah al-Kahf', attr: 'data-kahf', times: [] }] : [];
  return [...kahf, ...extraTimes(settings.extra, { sunrise: v.sunrise, noon: v.noon, sunset: v.rows[3].adhan, maghrib: from.rows[3].adhan, nextFajr: to.rows[0].adhan, nightShift: early ? -1440 : 0, now: ahead ? nowMin - 1440 : nowMin })];
}

function renderDay() {
  const sheet = ahead ? tomorrow : today, v = ahead ? tomorrow : day;
  // the header date always turns at midnight (the Hijri date beside it follows its own setting); only the table moves on after Isha
  $('date').textContent = `${today.weekday}, ${MONTHS[today.m - 1]} ${today.d}`;
  $('today').tHead.rows[0].cells[0].textContent = ahead ? 'Tomorrow' : 'Prayer';
  $('place').textContent = placeKnown() ? place().name : 'Location not set';
  $('place-name').textContent = placeKnown() ? place().name : 'Location not set';

  let body = '';
  for (const r of v.rows) {
    body += `<tr data-k="${r.key}"><th scope="row">${NAMES[r.key]}</th><td>${fmt(r.adhan)}</td><td>${r.iqama == null ? 'Not set' : `${fmt(r.iqama)}${r.def ? ' <small class="iq-def">default</small>' : ''}`}</td></tr>`;
    if (r.key === 'fajr') body += `<tr class="minor" data-k="sunrise"><th scope="row">Sunrise</th><td>${fmt(v.sunrise)}</td><td></td></tr>`;
    if (r.key === 'fajr' && (ahead ? today.eidEve : today.shawwal === 1) && eidTimes().length) body += `<tr class="minor"><th scope="row">Eid salah</th><td colspan="2">${eidTimes().map(fmt).join(', ')}</td></tr>`;
  }
  if (jumuah()) body += `<tr class="minor${sheet.weekday === 'Fri' ? ' friday' : ''}"><th scope="row">Jumu&rsquo;ah khutbah</th><td colspan="2">${jumuah()}</td></tr>`;
  $('today').tBodies[0].innerHTML = body;

  const own = day.rows.filter(r => r.own).map(r => NAMES[r.key]), mine = own.length ? ` ${own.join(', ')} set by you.` : '';
  $('source').textContent =
    own.length === 5 ? 'All iqama times set by you.'
      : !near() ? (own.length ? `${mine.trim()} Set the rest under Set your own iqama times.` : `No masjid timetable within ${NEAR_MILES} miles of here. Set your masjid’s times under Set your own iqama times.`)
      : masjid.failed ? `Could not load ${masjidName()} iqama times. Set your own below.${mine}`
      : mine.trim(); // where the iqama times come from and when they were checked is the line under the times on the clock (freshNote)
  $('source').hidden = !$('source').textContent;
  showIqamaNote();

  jumuahNote();
  showHijri();
  $('dx-place').textContent = placeKnown() ? [settings.wall.on && wallName(), place().name].filter(Boolean).join(' · ') : 'Location not set';
  if (tab === 'month') { renderMonth(); $('tab-title').textContent = monthTitle(); }
  tick();
}

// Fridays: one row per khutbah for the Jumu'ah alert (the visitor's own times, else the nearby masjid's), numbered when there are several
// Tahajjud only rings while its time is turned on in More times
const extraRows = (y, m, d, before, v) => [...extraAlertRows(before.rows[3].adhan, v.rows[0].adhan, v.sunrise).filter(r => r.key !== 'tahajjud' || settings.extra.tahajjud),
  ...reminderRows(y, m, d, { fajr: v.rows[0].adhan, isha: v.rows[4].adhan, kahfMin: settings.extra.kahfMin, shift: settings.hijriShift, on: (k) => settings.alerts[k].on })];
const alertRows = () => {
  const list = today.weekday === 'Fri' ? khutbahsBefore([...shownJumuah()].sort((a, b) => a - b), day.rows.find(r => r.key === 'asr')?.adhan) : [];
  const suhoor = today.fast ? [{ key: 'suhoor', adhan: day.rows[0].adhan - imsakMin(), iqama: null }] : []; // Ramadan: the alert before Suhoor ends
  const eid = today.shawwal === 1 ? eidTimes() : []; // Eid morning: the alert before each Eid salah
  return [...suhoor, ...extraRows(today.y, today.m, today.d, yesterday, day), ...day.rows, ...list.map((m, i) => ({ key: 'jumuah', adhan: m, iqama: null, ...(list.length > 1 ? { n: i + 1, of: list.length } : {}) })),
    ...eid.map((m, i) => ({ key: 'eid', adhan: m, iqama: null, ...(eid.length > 1 ? { n: i + 1, of: eid.length } : {}) }))];
};

// The added masjid whose times are on the screen now: all five own rules match what was typed for it
const usedMasjid = () => settings.masjids.find(m => PRAYERS.every(k => settings.iqama[k] === m.iqama[k]));
const typedOn = (m) => (m.typed ? `${MONTHS[+m.typed.slice(5, 7) - 1]} ${+m.typed.slice(8)}` : 'an unknown date');
const typedOld = (m) => !m.typed || Date.now() - new Date(`${m.typed}T12:00`) > 30 * 864e5; // typed times do not follow the seasons

// One line for the wall display: where iqama comes from and how fresh it is. Turns "late" after a day without a check.
const freshNote = () => {
  const mine = usedMasjid();
  if (mine) return { text: typedOld(mine) ? `${mine.name} times typed ${typedOn(mine)}: still right?` : `Iqama from ${mine.name}, typed by you`, late: typedOld(mine) };
  if (!near() || masjid.failed) return null;
  if (!masjid.checked) return { text: `Iqama from ${masjidName()}`, late: false };
  const t = new Date(masjid.checked).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const old = Date.now() - masjid.checked > 24 * 3600e3;
  return { text: old ? `Iqama not checked since ${t}, ${new Date(masjid.checked).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : `Iqama from ${masjidName()}, checked ${t}`, late: old || masjid.stale };
};

// Ramadan: minutes before the Fajr adhan that Suhoor ends (0: at the adhan), and the day's Suhoor and Iftar for the sheet
const imsakMin = () => (settings.suhoor === 'fajr' ? 0 : settings.imsak);
function fastTimes(rows, isAheadNow) {
  if (!(isAheadNow ? today.fast2 : today.fast)) return null;
  const fajr = rows.find(r => r.key === 'fajr'), maghrib = rows.find(r => r.key === 'maghrib');
  return fajr && maghrib ? { suhoor: fajr.adhan - imsakMin(), iftar: maghrib.adhan, imsak: imsakMin() } : null;
}
// The Ramadan tab's month: its days (Suhoor, Iftar) and nights (the evening before each fast: Taraweeh after the Isha iqama)
function ramadanCtx() {
  const s = today.season, sh = settings.hijriShift, base = Date.UTC(today.y, today.m - 1, today.d);
  const ymd = (i) => { const t = new Date(base + i * 864e5); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCDay()]; };
  const label = ([, m, d, w]) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][w]}, ${MONTHS[m - 1]} ${d}`;
  const start = s.day ? 1 - s.day : s.days || -(s.after + s.last - 1); // days from today to the first fast
  const len = hijriParts(...ymd(start + 29), sh)?.[1] === 9 ? 30 : 29, year = hijriParts(...ymd(start), sh)?.[2];
  const days = [], nights = [];
  for (let i = 0; i < len; i++) {
    const t = dayTimes(...ymd(start + i)), e = dayTimes(...ymd(start + i - 1)), isha = e.rows[4].iqama ?? e.rows[4].adhan;
    days.push({ label: label(ymd(start + i)), suhoor: t.rows[0].adhan - imsakMin(), iftar: t.rows[3].adhan });
    nights.push({ label: label(ymd(start + i - 1)), isha, taraweeh: isha + settings.taraweeh });
  }
  const edits = settings.readEdits?.year === year ? settings.readEdits.nights : {};
  return {
    season: s, year, days, nights, today: -start >= 0 && -start < len ? -start : -1,
    tonight: s.day ? (s.day < len ? s.day + 1 : null) : s.days === 1 ? 1 : null,
    hday: s.day || (s.after === 1 && s.last === 29 ? 30 : 0), // a 29-day month shows day 30's hadith on Eid
    qadrNow: (() => { const now = clock(new Date(), place().zone).sec / 60, i = day.rows[4]; return (s.day + 1 >= 21 && s.day < len && now >= (i.iqama ?? i.adhan) + 20) || (s.day >= 21 && now < day.rows[0].adhan); })(),
    fast: today.fast ? fastTimes(day.rows, false) : null, card: settings.ramadanCard, suhoor2: today.fast2 ? tomorrow.rows[0].adhan - imsakMin() : null, imsak: imsakMin(), taraweeh: settings.taraweeh, finish: Math.min(settings.khatm, len),
    edits, place: place().name,
    onEdit: (n, range) => { const nights = { ...edits }; if (range) nights[n] = range; else delete nights[n]; settings.readEdits = { year, nights }; save(); showRamadan(ramadanCtx()); },
    onReset: () => { const before = settings.readEdits; settings.readEdits = null; save(); showRamadan(ramadanCtx()); say('Every night is back to the even spread.', { label: 'Undo', fn: () => { settings.readEdits = before; save(); showRamadan(ramadanCtx()); } }); },
    play: (n) => quran.playSurah(n), share,
  };
}
// Phones: the top and bottom bars float over the page. Their heights pad the page (look.css, --bar-t and --bar-b) and --fa, 0 to 1 as the
// page scrolls, fades the top bar's glass in, so the sky reaches the top of the screen at rest.
function edgeFade() {
  const t = document.querySelector('.tab:not([hidden])'), f = t ? Math.min(t.scrollTop / 48, 1).toFixed(2) : '0';
  if (f !== edgeFade.f) { edgeFade.f = f; document.documentElement.style.setProperty('--fa', f); }
  centreTitle();
  const compact = f === '1.00' && matchMedia(PHONE_Q).matches; // scrolled: the title is centred and the top bar's buttons keep only their icons
  if (compact !== (root.dataset.bar === 'compact')) {
    if (compact) root.style.setProperty('--bar-keep', document.querySelector('.topbar').offsetHeight + 'px'); // the bar keeps its height, so the page does not shift
    root.dataset.bar = compact ? 'compact' : '';
  }
}
// How far the title must move to sit in the middle of the screen once scaled to 78% from its left edge (--tcx): measured with its scale off, again when the words or the width change
function centreTitle() {
  const h = $('tab-title'), acts = document.querySelector('.topbar-actions'), key = `${h.textContent}|${innerWidth}|${acts.offsetWidth}`;
  if (key === centreTitle.key) return;
  centreTitle.key = key;
  const keep = h.style.transform; h.style.transform = 'none';
  const r = document.createRange(); r.selectNodeContents(h);
  const b = r.getBoundingClientRect(), half = b.width * .78 / 2;
  h.style.transform = keep;
  // the middle of the screen, or as near as the icon-only buttons (44px each, .2rem apart, once the bar is compact) leave room
  const n = [...acts.children].filter(e => e.offsetWidth).length, iconsLeft = n ? acts.getBoundingClientRect().right - n * 44 - (n - 1) * 3.2 : innerWidth;
  root.style.setProperty('--tcx', Math.round(Math.min(innerWidth / 2, iconsLeft - 10 - half) - (b.left + half)) + 'px');
}
const barSizes = () => { const s = document.documentElement.style, h = (q) => document.querySelector(q)?.offsetHeight || 0; s.setProperty('--bar-t', h('.topbar') + 'px'); s.setProperty('--bar-b', h('.dockbar') + 'px'); };
document.fonts?.ready.then(() => { centreTitle.key = ''; centreTitle(); }); // the words are wider once the fonts are in
const barWatch = new ResizeObserver(barSizes);
for (const el of document.querySelectorAll('.topbar, .dockbar')) barWatch.observe(el);
let lastTop = 0;
$('dock-mini').addEventListener('click', () => { root.dataset.dock = ''; });
document.addEventListener('scroll', (e) => {
  if (!e.target.classList?.contains('tab')) return;
  edgeFade();
  const y = e.target.scrollTop, d = y - lastTop; // scrolling down shrinks the dock (labels fade); up, or near the top, restores it
  if (Math.abs(d) > 6) { lastTop = y; root.dataset.dock = d > 0 && y > 48 ? 'small' : ''; }
}, { capture: true, passive: true });
function tick() {
  edgeFade();
  const c = clock(new Date(), place().zone), nowMs = Date.now();
  // over 100 s since the last tick (alerts skip anything over 90 s late): the page was asleep, frozen or discarded
  if (tickedAt && nowMs - tickedAt > 100e3) logAlert({ gaps: [{ from: stamp(tickedAt), to: stamp(nowMs) }, ...alertLog.gaps].slice(0, 3) });
  tickedAt = nowMs;
  clashDue();
  if (!today || c.d !== today.d) { const later = !!today; loadDay(c); if (later) sync(false, true); return; }
  const nowMin = c.sec / 60, rows = shownRows(), ev0 = nextEvent(rows, tomorrow.rows[0].adhan, nowMin, day.sunrise);
  let ev = (ev0.at >= 1440 ? today.fast2 : today.fast) ? fastNext(ev0, nowMin, imsakMin()) : ev0; // Ramadan: Suhoor ends, Iftar
  const et = today.shawwal === 1 || today.eidEve ? eidTimes() : [];
  if (today.shawwal === 1) ev = eidNext(ev, nowMin, et); // Eid morning: the Eid salahs, then the day's prayers
  const eid = !et.length ? null : today.eidEve && nowMin >= day.rows[3].adhan ? { times: et, day: 'Tomorrow' } : today.shawwal === 1 && nowMin < et[et.length - 1] ? { times: et.filter(t => t > nowMin), day: 'Today' } : null;
  if (isAhead(nowMin) !== ahead) { ahead = !ahead; renderDay(); return; } // renderDay ticks again with the new sheet
  const aheadDay = ahead ? { rows: fridayRows(tomorrow.rows, tomorrow.weekday, shownJumuah()), sunrise: tomorrow.sunrise } : null;
  const left = (wallMs(today.y, today.m, today.d, ev.at, place().zone) - nowMs) / 1e3; // real seconds to it, the same clock as the time shown
  sayLeft = left;
  $('now').textContent = fmt(Math.floor(nowMin));
  const at = wxAt(ev0, rows);
  const big = bigNow();
  for (const id of BIG_HOSTS) $(id).dataset.big = big;
  const peekDay = !ahead && peekUntil > Date.now() ? { rows: fridayRows(tomorrow.rows, tomorrow.weekday, shownJumuah()) } : null;
  const fast = eid ? null : fastTimes(ahead ? aheadDay.rows : rows, ahead), shown = timesUntil > Date.now();
  const tmrw = !!(ahead || peekDay), wxRows = weather ? rowsWeather(tmrw ? tomorrow.rows : rows, weather.dayHours, weather.hours, tmrw, tmrw ? tomorrow.sunrise : day.sunrise) : null;
  const html = renderClock(settings.clock, { list: root.dataset.palette === 'rounded' && matchMedia(PHONE_Q).matches, wxRows, showTimes: shown, peek: peekDay, noSec: !settings.seconds, bells: bellsNow(), big, sec: c.sec, left, ahead: aheadDay, month: monthName(), now: nowMin, rows, sunrise: day.sunrise, next: ev, jumuah: shownJumuah(), date: today.full, tomorrowFajr: tomorrow.rows[0], wxAt: at, wxNow: wxNow(), wxLink: true, warn: warnLine(), fresh: freshNote(), rm: rmLine, say: canSay(), freshLink: true, fast, eid, extra: extraFor(nowMin) }); // after Isha the sheet shows tomorrow, and so does the band
  redraw($('clock'), html);
  paintMark(progressOf(nowMin, prevEventAt(rows, ev, day.sunrise), ev.at), ev, left, rows);
  if (Math.floor(nowMin) !== Math.floor(nowMinute)) syncThemeColor(); // the sky's colour moves through the day
  nowMinute = nowMin;
  if (setHijri(nowMin)) showHijri();
  if (tab === 'ramadan') tickRamadan(nowMin, (at) => (wallMs(today.y, today.m, today.d, at, place().zone) - nowMs) / 1e3, !settings.seconds);
  if (currentDim() !== shownDim || (root.dataset.black === '1') !== blackNow()) applyLook();
  if (displayOpen) {
    if (timesLayout()) redraw($('dx-small'), renderTimes({ noSec: !settings.seconds, big, sec: c.sec, left, ahead: aheadDay, month: monthName(), now: nowMin, rows, sunrise: day.sunrise, next: ev, jumuah: shownJumuah(), date: today.full, tomorrowFajr: tomorrow.rows[0], wxNow: wxNow(), wxAt: at, warn: warnLine(), fresh: freshNote(), card: dxCardFor(nowMin), fast, eid, showTimes: shown && !$('display').hasAttribute('data-plain'), extra: extraFor(nowMin) }));
    else {
      redraw($('dx-clock'), html.replace('data-masjids', 'disabled data-masjids'));
      if (c.sec % 10 === 0) fitDisplay(); // re-fit after late font loads or a change in what the clock shows
    }
  }
  renderAdhkar(nowMin);
  if (tourPending && settings.asked && tab === 'today' && !displayOpen && !document.querySelector('dialog[open]')) { tourPending = false; setTimeout(runTour, 800); }
  const past = pastKeys(ev0, ahead);
  for (const tr of $('today').tBodies[0].rows) {
    const next = tr.dataset.k === ev0.key, was = tr.classList.contains('next');
    tr.classList.toggle('next', next); tr.classList.toggle('past', past.has(tr.dataset.k));
    if (next && !was && lastNext && lastNext !== ev0.key) swap(tr); // the highlight moves on by itself at a prayer: the one allowed exception (DESIGN.md, Motion)
  }
  lastNext = ev0.key;
  const sky = skyParams(weather, { now: nowMin, sunrise: day.sunrise, maghrib: day.rows[3].adhan }, parseInt(today.hijri, 10) || 15);
  const dim = Math.min(currentDim(), 3);
  // no sky in the Handwritten and High contrast looks, nor at Dim; at Darkest only the realistic night sky
  // the Weather tab: by day at Bright, Soft and Dim; at night at Soft and Dim (the printed sky) and at Darkest (the moon and stars)
  wxBand();
  const skyOk = hasSky(settings.look) && (onWeather() ? dim < 3 || (skyStyle() === 'real' && sky.night)
    : dim < 2 || skyStyle() === 'real');
  const tried = wxTry && previewing() ? skyParams({ kind: wxTry }, { now: nowMin, sunrise: day.sunrise, maghrib: day.rows[3].adhan }, parseInt(today.hijri, 10) || 15) : sky;
  if (previewing()) $('wx-preview-say').textContent = settings.wxSky === 'off' ? 'Off' : wxTry ? `Preview: ${wxTry}` : 'Today';
  updateSky({ ...tried, glass: settings.wxGlass, amount: WX_AMOUNTS[settings.wxAmount] }, skyBack(dim), skyOk && root.dataset.black !== '1', root.dataset.theme === 'dark'); // nothing is drawn under the black cover
  { const why = skyWhy(), n = $('wxback-note'); if (n.dataset.why !== why) { n.dataset.why = why; n.textContent = 'Today’s real weather, behind the Home screen.' + (why ? ' ' + why : ''); } } // so a missing sky says why
  wxScene = { ...sky, glass: settings.wxGlass }; wxFeed(); // the weather sound follows the same weather, whatever is drawn

  // Alerts: only for moments crossed while the page is open
  if (placeKnown() && lastSec != null && c.sec > lastSec) for (const a of alertsBetween(alertRows(), settings.alerts, lastSec, c.sec)) fire(a);
  lastSec = c.sec;
}

// Month table: adhan times only
function monthRows() {
  const n = new Date(Date.UTC(today.y, today.m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => {
    const t = dayTimes(today.y, today.m, i + 1);
    return { d: i + 1, hijri: hijriNow(today.y, today.m, i + 1, settings.hijriShift, false, 0, 0), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(today.y, today.m - 1, i + 1)).getUTCDay()], times: [t.rows[0].adhan, t.sunrise, ...t.rows.slice(1).map(r => r.adhan)] };
  });
}
function renderMonth() {
  // Hijri column: the day number, with the month's name on the first row and wherever a new Hijri month begins
  $('month').tBodies[0].innerHTML = monthRows().map((r, i) => {
    const [hd, ...rest] = r.hijri.split(' '), hm = rest.slice(0, -1).join(' ');
    const h = !r.hijri ? '' : i === 0 || hd === '1' ? `${hd} <span class="mo-hm">${hm}</span>` : hd;
    const cls = [r.d === today.d ? 'today' : '', r.weekday === 'Fri' ? 'friday' : ''].filter(Boolean).join(' ');
    return `<tr${cls ? ` class="${cls}"` : ''}><th scope="row">${r.weekday} ${r.d}</th><td class="mo-hijri">${h}</td>${r.times.map(t => `<td>${fmt(t).replace(/ ([AP]M)$/, '<span class="mo-ap"> $1</span>')}</td>`).join('')}</tr>`;
  }).join('');
}
const monthName = () => (today ? new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(Date.UTC(today.y, today.m - 1, 15))) : '');
const monthTitle = () => (today ? new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(Date.UTC(today.y, today.m - 1, 15))) : 'This month');

// Tabs: one screen each, chosen by the address (#weather), so the back button moves between them
const TAB_IDS = ['today', 'ramadan', 'weather', 'qibla', 'adhkar', 'quran', 'month', 'settings'];
const TITLES = { today: 'Home', weather: 'Weather', qibla: 'Qibla', ramadan: 'Ramadan', adhkar: 'Adhkar', quran: 'Quran', settings: 'Settings' };
let lastNext = ''; // the prayer the highlight was last on, so only a change animates
let sideStep = false;
let tab = 'today', sub = 'location', shownSub = sub, shownHub = false, lastAddr = '', cameFrom = ''; // cameFrom: the screen before this one (its address)
let feedback = null; // the feedback form, once set up
function go(t, s) {
  if (s) sub = s;
  const to = addressOf(t, t === 'settings' ? sub : null);
  if (location.hash.slice(1) === to) route(); else location.hash = to;
}
// The Help button opens the guide's chapter for the screen in view (guide/, built by scripts/guide/build.mjs)
const HELP_TAB = { today: 'today', ramadan: 'ramadan', weather: 'weather', qibla: 'qibla', adhkar: 'adhkar', quran: 'quran', month: 'adhkar' };
const PHONE_Q = '(max-width: 48rem)';
const SUB_NAMES = { location: 'Location', iqama: 'Iqama times', alerts: 'Adhan and alerts', times: 'More times', ramadan: 'Ramadan', look: 'Theme and clock', night: 'Brightness and night', weather: 'Weather background', screen: 'Full screen', backup: 'Back up and restore', about: 'About', ready: 'App permissions', silence: 'Silence for salah', countdown: 'Status bar countdown', car: 'Android Auto' };
// The sections only the Android app has, and whether this one has them
const hasAlarms = () => typeof window.IqamaApp?.setAlarms === 'function';
const APP_SUBS = { ready: () => typeof window.IqamaApp?.ready === 'function', silence: () => typeof window.IqamaApp?.silenceAccess === 'function', countdown: hasAlarms, car: hasAlarms };
const subOk = (k) => !APP_SUBS[k] || APP_SUBS[k]();
// Settings › Weather background shows the sky in a small window, of today's weather or one picked to try
let wxTry = '';
const previewing = () => document.documentElement.dataset.tab === 'settings' && document.documentElement.dataset.sethub !== 'on' && !$('sub-weather').hidden;
// Every prayer that alerts only shows a message: nothing is heard on this device
const quiet = () => { const on = PRAYERS.map(k => settings.alerts[k]).filter(a => a.on); return on.length > 0 && on.every(a => ['adhan', 'before', 'iqama'].every(p => !a[p].on || a[p].type === 'message')); };
// Settings › More times: a switch for each, and its minutes where it has them
const EXTRAS = ['tahajjud', 'midnight', 'ishraq', 'zawal', 'noPrayer'];
for (const el of document.querySelectorAll('[data-extra]')) {
  const k = el.dataset.extra;
  if (el.type === 'checkbox') el.checked = settings.extra[k]; else el.value = settings.extra[k];
  el.addEventListener('change', () => {
    settings.extra = cleanExtra({ ...settings.extra, [k]: el.type === 'checkbox' ? el.checked : Number(el.value) });
    if (el.type !== 'checkbox') el.value = settings.extra[k];
    save(); paintExtraAlerts(); tick();
  });
}
// The list of sections (phones): each row with what is set there now
function fillHub() {
  const on = PRAYERS.filter(k => settings.alerts[k].on).length;
  const vals = {
    location: (placeKnown() ? `${place().name} · ${settings.method} · ${settings.asr} Asr` : 'Not set yet') + (settings.hijriShift ? ` · Hijri ${settings.hijriShift > 0 ? '+' : '−'}${Math.abs(settings.hijriShift)} day` : ''),
    iqama: usedMasjid()?.name || (masjidTimes() && !masjid.failed ? 'From your masjid' : 'Your own times'),
    alerts: settings.muted ? 'Off' : quiet() ? 'On · message only, no sound' : on === PRAYERS.length ? 'On for all five prayers' : on ? `On for ${on} of 5 prayers` : 'Off for every prayer',
    times: (n => n ? `${n} on Home` : 'Off')(EXTRAS.filter(k => settings.extra[k]).length),
    ramadan: settings.ramadan ? 'On Home' : 'Off',
    look: `${LOOKS[settings.look] || ''} · ${CLOCKS[settings.clock] || ''}`,
    night: `${DIM_NAMES[settings.level]} · ${settings.autoDim === 'off' ? 'same at night' : `${DIM_NAMES[settings.nightLevel]} after ${settings.nightStart === 'maghrib' ? 'Maghrib' : 'Isha'}`}`,
    weather: `${{ real: 'Realistic sky', print: 'Printed', off: 'Off' }[settings.wxSky] || 'Realistic sky'}${settings.wxSound ? ' · Sound on' : ''}`,
    screen: settings.wall.on ? 'Locked for a wall or masjid' : { auto: 'Times only on phones and tablets', times: 'Times only', full: 'Clock, prayers and dua' }[settings.dxLayout] || '',
    backup: 'Settings, favorites, playlists',
    about: 'Guide, feedback, privacy',
    silence: settings.silence.on ? 'On' : 'Off',
    countdown: settings.countdown !== false ? 'On' : 'Off',
    car: `Adhan in the car: ${{ say: 'time only', off: 'nothing' }[settings.carAdhan] || 'full'}`,
    ready: readyApp() ? (n => n ? `${n} to fix` : 'All set')(readyRows().filter(r => !r.ok && r.count).length) : '',
  };
  for (const [k, v] of Object.entries(vals)) $(`hub-${k}`).textContent = v;
}
const HELP_SUB = { location: 'location', iqama: 'iqama', alerts: 'alerts', times: 'today', ramadan: 'ramadan', look: 'display', night: 'display', weather: 'display', screen: 'display', backup: '', about: '', ready: 'alerts', silence: 'alerts', countdown: 'alerts', car: 'alerts' };
// The tab bars (the bottom bar on phones, the bottom line on tablets and TVs) hold Home, Adhkar, Quran, Weather, Qibla (Qibla, Weather on a phone), Settings,
// Month, Feedback and Help in that order: as many as fit, and the rest under More, which only shows when something is in it.
// Measured, so it follows the screen, a turn, the font and the width of the buttons beside the line (tablets and TVs)
function fitBar(nav) {
  if (!nav.offsetParent) return; // the bar not in use at this size
  const items = [...nav.querySelectorAll('[data-slot]')].filter(el => !el.closest('.more-menu') && !el.hasAttribute('data-off'));
  nav.querySelectorAll('[data-off]').forEach(el => { el.hidden = true; }); // a seasonal tab out of season
  const more = nav.querySelector('.more');
  const room = () => {
    if (nav.classList.contains('dockbar')) return nav.clientWidth - nav.scrollWidth; // each tab keeps its minimum width
    const row = nav.querySelector('.d-menu').getBoundingClientRect(), acts = document.querySelector('.topbar-actions')?.getBoundingClientRect();
    return (acts && acts.width ? acts.left - 16 : nav.getBoundingClientRect().right) - row.right;
  };
  items.forEach(el => { el.hidden = false; });
  more.hidden = true;
  if (room() < 0) {
    more.hidden = false;
    for (let n = items.length - 1; n > 0 && room() < 0; n--) items[n].hidden = true;
  }
  const out = new Set(items.filter(el => el.hidden).map(el => el.dataset.slot));
  nav.querySelectorAll('.more-menu [data-slot]').forEach(a => { a.hidden = !out.has(a.dataset.slot) || a.hasAttribute('data-off'); });
  markMore();
}
// More lights up while the screen in view is one it holds
function markMore() {
  document.querySelectorAll('.tabbar, .dockbar').forEach(nav => {
    const m = nav.querySelector('.more'), inside = !!nav.querySelector(`.more-menu [data-slot="${tab}"]:not([hidden])`);
    m.classList.toggle('is-on', inside);
    m.querySelector('summary').classList.toggle(nav.classList.contains('tabbar') ? 'd-menu-active' : 'd-dock-active', inside);
  });
}
const fitBars = () => document.querySelectorAll('.tabbar, .dockbar').forEach(fitBar);
{
  let queued = 0;
  const later = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(fitBars); };
  const watch = new ResizeObserver(later);
  document.querySelectorAll('.tabbar, .dockbar, .topbar-actions').forEach(el => watch.observe(el));
  document.fonts?.ready.then(later);
  later();
}
// A row of pills wider than the screen fades at its end while more of it is hidden (styles.css)
const pillFade = (row) => row.toggleAttribute('data-more', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('qp-tabs')) pillFade(e.target); }, true);
addEventListener('resize', () => document.querySelectorAll('.qp-tabs').forEach(pillFade));
function route() {
  const a = parseAddress(location.hash);
  if (a.sub && !subOk(a.sub)) { history.replaceState(null, '', '#settings'); a.sub = null; } // a browser has nothing to get ready
  let h = a.tab;
  if (a.sub) sub = a.sub;
  if (h === 'tour') { history.replaceState(null, '', '#today'); h = 'today'; setTimeout(runTour, 400); } // the guide links here
  if (h === 'feedback') { history.replaceState(null, '', `#${tab}`); h = tab; setTimeout(() => feedback?.open(), 0); } // the guide links here
  tab = TAB_IDS.includes(h) ? h : 'today';
  // Phones: plain #settings (the tab bar's link) is a list of the sections. Wider screens keep the row of section tabs,
  // and plain #settings records which section shows, so Back returns to it
  const hub = tab === 'settings' && !a.sub && matchMedia(PHONE_Q).matches;
  if (tab === 'settings' && !a.sub && !hub) history.replaceState(history.state, '', `#settings/${sub}`);
  if (!placeKnown() && (tab === 'month' || tab === 'weather' || tab === 'qibla' || tab === 'ramadan')) tab = 'today'; // these need a place: Today asks for one
  if (tab === 'ramadan' && today && !today.season) tab = 'today'; // out of season the tab is not there
  const moved = root.dataset.tab !== tab || (tab === 'settings' && (sub !== shownSub || hub !== shownHub));
  if (root.dataset.tab !== tab) setTimeout(() => { applyLook(); tick(); }, 0); // the Weather tab has its own sky rules
  root.dataset.tab = tab; // the stylesheet lays out Today as one sheet
  for (const id of TAB_IDS) $(`tab-${id}`).hidden = id !== tab;
  if (tab === 'qibla') showQibla(place(), settings.units); else hideQibla(); // the live compass stops when the tab is left
  if (tab === 'ramadan' && today?.season) { showRamadan(ramadanCtx()); if (moved) { const r = [...$('rt').querySelectorAll('.rt-scroll tbody tr')]; rows(r.slice(Math.max(0, r.findIndex(x => x.classList.contains('is-today')) - 3))); } }
  // a tab (or a Settings section) always opens at its top, not where it was last left; Month then moves to today below
  if (moved) { $(`tab-${tab}`).scrollTop = 0; scrollTo(0, 0); }
  if (moved && tab === 'today') rows($('today').tBodies[0].rows);
  shownSub = sub; shownHub = hub;
  const dockWas = document.querySelector('.dockbar > a.d-dock-active')?.getBoundingClientRect().left;
  document.querySelectorAll('.tabbar a:not(.brand-link), .dockbar a').forEach(a => { // the mark links to Today too, but is not a tab
    const on = a.getAttribute('href') === `#${tab}`;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    const bar = on && !a.closest('.more-menu'); // the copies inside More are marked by More itself
    a.classList.toggle('d-menu-active', bar && !!a.closest('.tabbar'));
    a.classList.toggle('d-dock-active', bar && !!a.closest('.dockbar'));
  });
  const dockNow = document.querySelector('.dockbar > a.d-dock-active');
  if (dockNow && dockWas != null && matchMedia(PHONE_Q).matches) { // the open tab changed: its pill glides in and its icon rises into place
    const dx = dockWas - dockNow.getBoundingClientRect().left;
    if (dx) { glide(dockNow, dx); rise(dockNow.querySelector('svg'), MT.dist.xs); }
  }
  markMore();
  if (moved) { root.dataset.dock = ''; lastTop = 0; } // a new screen opens at its top, with the whole bar
  $('dock-mini').innerHTML = document.querySelector('.dockbar a[aria-current="page"] svg')?.outerHTML || ''; // the small pill shows the open tab's icon
  document.querySelectorAll('.more').forEach(m => { const d = m.matches('details') ? m : m.querySelector('details'); if (d) d.open = false; }); // a choice was made
  // a section of Settings on a phone sits under the list of sections: its own title, with Back and the way here
  const inSub = tab === 'settings' && !hub && matchMedia(PHONE_Q).matches;
  $('tab-title').textContent = tab === 'month' ? monthTitle() : inSub ? SUB_NAMES[sub] : TITLES[tab];
  $('tab-title').classList.toggle('is-long', $('tab-title').textContent.length > 12); // a phone sets a long title smaller, beside the buttons
  // Back and the way here, above the title, on a screen that sits under another one: Month under Today, a section under Settings
  const way = $('crumbs'), up = tab === 'month' ? [{ label: 'Home', href: '#today' }] : inSub ? [{ label: 'Settings', href: '#settings' }] : null;
  way.hidden = !up;
  root.dataset.way = up ? 'on' : 'off'; // a phone gives the way here a row of its own, above the title
  root.dataset.setsub = inSub ? 'on' : 'off'; // a phone's Settings section: a short header, Back and its name
  root.dataset.short = !['today', 'month'].includes(tab) && !(tab === 'settings' && hub) && !inSub ? 'on' : 'off'; // a phone's other tabs: the title alone, the content starts higher
  way.innerHTML = up ? crumbs(up, tab === 'month' ? monthName() : SUB_NAMES[sub]) : '';
  const was = lastAddr, addr = hub ? 'settings' : addressOf(tab, tab === 'settings' ? sub : null);
  if (addr !== lastAddr) { if (!sideStep) cameFrom = lastAddr; lastAddr = addr; } // route() also runs to redraw the same screen
  sideStep = false; // a swipe to the next section keeps where Back goes
  const helpAt = `guide/${tab === 'settings' ? (hub ? '' : HELP_SUB[sub]) : HELP_TAB[tab]}`;
  for (const a of [$('help'), ...document.querySelectorAll('[data-help]')]) a.href = helpAt; // the top Help button, and Help in the phone's More menu
  document.querySelectorAll('[data-sub]').forEach(b => b.setAttribute('aria-selected', b.dataset.sub === sub));
  { const seg = document.querySelector('.seg'), on = seg?.querySelector('[aria-selected="true"]'); if (seg && on) seg.scrollLeft = on.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2; } // a phone's tab row scrolls: keep the open section in view
  document.querySelectorAll('.sub-pane').forEach(p => { p.hidden = hub || p.id !== `sub-${sub}`; });
  $('set-hub').hidden = !hub;
  skyHome();
  if (moved && tab === 'settings' && sub === 'weather') setTimeout(tick, 0);
  root.dataset.sethub = hub ? 'on' : 'off'; // the list of sections needs no date, place and weather above it
  if (tab === 'settings' && sub === 'location') paintTune();
  if (tab === 'settings' && sub === 'alerts') paintQuiet();
  if (hub && was !== 'settings') {
    fillHub();
    rows($('set-hub').querySelectorAll('.hub-tile'));
    $('set-hub').querySelector(`[href="#${was}"]`)?.focus({ preventScroll: true }); // back from a section: on its row again
  }
  if (tab === 'month' && today) { renderMonth(); requestAnimationFrame(() => { document.querySelector('#month tr.today')?.scrollIntoView({ block: 'center' }); if (moved) rows([...$('month').tBodies[0].rows].slice(Math.max(0, today.d - 7))); }); } // open at today, not the 1st; the rows from there on come in
  requestAnimationFrame(() => document.querySelectorAll('.qp-tabs').forEach(pillFade));
}
addEventListener('hashchange', route);
matchMedia(PHONE_Q).addEventListener('change', route); // turning a tablet or resizing a window across the phone width
// Back, or a screen in the way here: when that is the screen just before this one, step back in the history (as the
// phone's back gesture would), so Back and the gesture never pile up steps; otherwise go to it.
$('crumbs').addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  const to = a.getAttribute('href').slice(1);
  if (to === cameFrom) history.back(); else location.hash = to;
  if (e.detail === 0) setTimeout(() => document.querySelector(`.tabbar a[href="#${to}"], .dockbar a[href="#${to}"]`)?.focus({ preventScroll: true }), 0); // OK on a remote: the focus lands on the screen's own tab
});
// A TV remote's Back (Escape) on a screen with a Back button, when nothing is open on top of it, presses that Back button.
// Read before anything else hears the key (capture), so a menu or window that Escape closes first is still seen as open.
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || tourOpen()) return;
  if (document.querySelector('dialog[open], #qp-now:not([hidden]), details[open]')) return;
  if (e.target.closest?.('input, textarea, select, .sx')) return; // Escape there clears the field
  const back = [...document.querySelectorAll('.crumb-back')].find(b => b.offsetParent !== null && !b.closest('[hidden]'));
  if (back) { e.preventDefault(); back.click(); }
}, true);
initRemote({ busy: tourOpen }); // TV remote: the arrows move between controls (remote.js); the tour keeps them while it is open
// Dhikr counts belong to the day from one Fajr adhan to the next (counter.js); none until today's times are worked out
initCounter({ dayKey: () => (today && day ? countDay(today.y, today.m, today.d, clock(new Date(), place().zone).sec / 60, day.rows[0].adhan) : ''),
  onChange: (key) => { pushCounts(); if (key) chapterDone(key.split(':')[0]); else HISN.forEach(([id]) => chapterDone(id)); } });
// a tap anywhere else, a choice in it, or Escape closes the More menu. Outside taps are read on pointerdown: the clock is
// drawn again every second and can swallow the click that would otherwise close it.
const moreMenus = () => document.querySelectorAll('.more details, details.more, details.share');
// Opening it: its entries rise in one after another, Quran (next to More) first (CSS, mm-rise: started in JS after the toggle they showed once, then flashed)
// the click comes before the menu opens: number the visible entries then, so the CSS stagger is right from the first frame
moreMenus().forEach(d => d.querySelector('summary')?.addEventListener('click', () => { let i = 0; for (const el of d.querySelectorAll('.more-menu a')) if (!el.hidden) el.style.setProperty('--i', i++); }));
document.addEventListener('pointerdown', (e) => moreMenus().forEach(d => { if (!d.contains(e.target) || e.target === d) d.open = false; })); // e.target === d: the dimmed page behind it
document.addEventListener('click', (e) => moreMenus().forEach(d => {
  if (!d.contains(e.target) || e.target === d || e.target.closest('.more-menu a, .share-pills button')) d.open = false;
  if (e.detail === 0 && d.contains(e.target) && e.target.closest('.more-menu a, .share-pills button')) d.querySelector('summary').focus(); // OK on a remote: the focus goes back to More, not lost
}));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') moreMenus().forEach(d => { if (d.open) { d.open = false; d.querySelector('summary').focus(); } }); });
document.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => go('settings', b.dataset.sub))); // each section has its own address
// Phones: a sideways swipe in a Settings section opens the next or previous one, in place (Back still goes to the list)
// Phones: a sideways swipe on Today, Qibla or Weather moves to the next or previous of the three, in the dock's order (no wrap).
// Today's board and dua card keep their own swipes (the filter below); the edges are left to the system's back gesture (onSwipe).
const SWIPE_TABS = ['today', 'qibla', 'weather'];
for (const id of SWIPE_TABS) onSwipe($(`tab-${id}`), (dir) => { const to = SWIPE_TABS[SWIPE_TABS.indexOf(tab) + dir]; if (to) go(to); },
  (t) => matchMedia(PHONE_Q).matches && !t.closest('.dk, .sh-tt, .sh-rows, [data-dua]'));
onSwipe($('tab-settings'), (dir) => {
  const subs = SETTINGS_SUBS.filter(subOk), n = subs.length, next = subs[(subs.indexOf(sub) + dir + n) % n]; // wraps round at both ends
  sideStep = true;
  location.replace(`#settings/${next}`);
  requestAnimationFrame(() => slideIn($(`sub-${next}`), dir));
}, () => matchMedia(PHONE_Q).matches && parseAddress(location.hash).sub != null);

// Sharing: the system share sheet where there is one, otherwise the clipboard
const appUrl = location.href.split(/[?#]/)[0];
async function share(title, text) {
  try {
    if (navigator.share) return await navigator.share({ title, text, url: appUrl });
    await navigator.clipboard.writeText(`${text}\n${appUrl}`);
    say('Copied. Paste it into a message to share.', null, true);
  } catch (e) {
    if (e.name !== 'AbortError') say('Sharing is blocked in this browser. Copy the page address instead.');
  }
}
// The weather for a prayer's time, for the shared message (none when it has not loaded)
const wxFor = (m) => (weather?.hours?.length ? prayerWeather([...(weather.dayHours || []), ...weather.hours], m) : null);
$('share-day').addEventListener('click', () => share('IqamaHub', shareDayText({
  date: `${today.weekday}, ${MONTHS[today.m - 1]} ${today.d}`, place: place().name,
  iqamaFrom: masjidTimes() && !masjid.failed && day.rows.some(r => r.iqama != null && !r.own) ? masjidName() : '',
  rows: day.rows.map(r => ({ name: NAMES[r.key], adhan: r.adhan, iqama: r.iqama })), khutbah: jumuah(), units: settings.units, wx: wxFor,
})));
$('share-month').addEventListener('click', () => share('IqamaHub', [
  `Prayer times for ${MONTHS[today.m - 1]} ${today.y} (${place().name})`,
  'Day: Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha',
  ...monthRows().map(r => `${r.weekday} ${r.d}: ${r.times.map(fmt).join(', ')}`),
].join('\n')));
$('share-app').addEventListener('click', () => share('IqamaHub', 'Your salah companion: adhan and iqama times on any screen.'));
$('share-dua').addEventListener('click', () => shareDua());
// Opening the share menu: the dua pill only when a dua is showing, the pills rise in, and the arrow lifts out of its tray and back
$('share-menu').addEventListener('toggle', () => {
  const menu = $('share-menu');
  if (!menu.open) return;
  $('share-dua').hidden = $('adhkar').hidden;
  rows(menu.querySelectorAll('.share-pills button:not([hidden])'));
  lift(menu.querySelector('.sh-arrow'));
});
// On phones the Share button opens a sheet with the same four choices as rows; wider screens keep the pills
const shsSheet = sheet($('shs'));
$('shs').querySelector('.prs-in').prepend(shsSheet.grab);
$('share-menu').querySelector('summary').addEventListener('click', (e) => {
  if (!matchMedia('(max-width: 48rem)').matches) return;
  e.preventDefault();
  $('shs').querySelector('[data-share="share-dua"]').hidden = $('adhkar').hidden;
  shsSheet.open();
  lift(e.currentTarget.querySelector('.sh-arrow'));
  $('shs').querySelector('[data-share]').focus({ preventScroll: true });
});
$('shs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-share]');
  if (b) $(b.dataset.share).click(); // first, while the tap still counts as one: the system share sheet needs it
  if (b || e.target.closest('[data-close]')) shsSheet.close();
});

// Sound: one shared player for the adhan, alert sounds and previews.
// Browsers only allow sound after the page has been touched in this visit. The first touch unlocks it; until then an
// alert that could not sound shows a "Tap to enable sound" button on the display, and plays when it is tapped.
const audio = new Audio();
audio.preload = 'auto';
let soundLocked = false, pending = null, alertNow = null; // alertNow names the alert that is sounding, for the Stop button
const playing = () => !!audio.src && !audio.paused && !audio.ended;
function syncSound() {
  $('alerts-label').textContent = `Alerts: ${settings.muted ? 'off' : 'on'}`; // only ever on/off; a playing sound has its own Stop button
  $('alerts-toggle').checked = !settings.muted;
  $('dx-sound').hidden = !soundLocked;
  $('sound-lock').hidden = !soundLocked;
  if (!playing() && !pending) alertNow = null;
  const stop = !!alertNow && playing();
  for (const id of ['alert-stop', 'dx-stop']) { $(id).hidden = !stop; if (stop) $(id).querySelector('span').textContent = `Stop ${alertNow}`; }
  document.querySelectorAll('.au-play').forEach(b => { // Listen turns into Stop while its recording plays, and back
    const on = playing() && audio.src === b.dataset.src;
    if (b.classList.contains('is-on') === on) return;
    b.classList.toggle('is-on', on);
    b.firstElementChild.outerHTML = icon(on ? 'stop' : 'listen'); turn(b.firstElementChild);
    if (b.lastElementChild.tagName === 'SPAN') b.lastElementChild.textContent = on ? 'Stop' : 'Listen';
    b.setAttribute('aria-label', `${on ? 'Stop' : 'Listen to'} ${b.dataset.name}`);
  });
}
// The Quran player has its own audio element. It steps aside for any sound played here and comes back when that sound is over.
// The Quran player (quran.js) is the largest file after this one and Home does not use it, so it loads as soon as Home is drawn (the end of this file,
// or at once when the Quran tab is asked for). Until then `quran` answers "nothing is playing", and a call that matters waits for it.
let quranReal = null, quranLoading = null;
const quranWhen = [], quranStub = (f) => (...a) => (quranReal ? f(quranReal, ...a) : void quranWhen.push(() => f(quranReal, ...a)));
const quran = {
  isPlaying: () => !!quranReal?.isPlaying(), interrupt: () => quranReal?.interrupt(), resume: () => quranReal?.resume(), closeDialogs: () => quranReal?.closeDialogs(),
  playSurah: quranStub((q, n) => q.playSurah(n)),
};
const loadQuran = () => (quranLoading ||= import('./quran.js').then(m => {
  quranReal = m.initQuran({ say, stopOthers: () => { pending = null; if (playing() && !audio.muted) audio.pause(); } }); // a muted sound is the silent unlock, which must finish
  for (const f of quranWhen.splice(0)) f();
}).catch(() => { quranLoading = null; setTimeout(loadQuran, 15000); })); // offline with no saved copy: try again later
// The Android app's buttons and car screen call this before the Quran has loaded: they wait, and quran.js takes the same name over
window.iqamaMedia = (name, arg) => { if (!quranReal) quranWhen.push(() => window.iqamaMedia(name, arg)); };
if (location.hash === '#quran') loadQuran();
addEventListener('hashchange', () => { if (location.hash === '#quran') loadQuran(); });
requestAnimationFrame(() => setTimeout(loadQuran)); // runs once this file has finished, so Home is on screen first
const soundOver = () => { syncSound(); if (!playing()) quran.resume(); if (typeof wxFeed === 'function') wxFeed(); };
audio.addEventListener('ended', soundOver);
audio.addEventListener('pause', soundOver);
// shortcut: on touch screens only the end of a tap counts as a user gesture (pointerdown does not), so listen for all of these
const GESTURES = ['pointerup', 'touchend', 'mousedown', 'keydown'];
function markUnlocked() {
  soundLocked = false;
  GESTURES.forEach(g => removeEventListener(g, unlockSound, true));
  syncSound();
}
function unlockSound(e) {
  const late = pending && Date.now() - pending.at < 120000 ? pending : null; // a stale alert is not played late
  const file = late && late.file;
  pending = null;
  const tapped = (sel) => !!(e && e.target.closest && e.target.closest(sel));
  // a tap on a button that starts its own sound unlocks through that sound, so a missed alert does not replay over it
  if (tapped('#dk-listen, .au-play, [data-try]')) return;
  // a Quran button plays on the Quran's own element: the missed alert is dropped, but this element still needs the silent unlock
  if (file && !tapped('[data-q="toggle"], [data-q="prev"], [data-q="next"], [data-q="jump"], [data-act="play"], [data-act="play-all"]')) return play(file, late.label);
  if (playing()) return;
  audio.muted = true; // a silent start that lets later alerts play on their own
  audio.src = SOUND_SRC.beep;
  audio.play().then(() => { if (audio.muted) { audio.pause(); audio.muted = false; } markUnlocked(); }, () => {});
}
GESTURES.forEach(g => addEventListener(g, unlockSound, true));
// Weather sound (wxsound.js, loaded only once it is turned on): the sound of today's weather, made on this device.
// It keeps quiet while paused and while the adhan, an alert or the Quran plays, and comes back after.
// Browsers hold sound back until the page is tapped: then "Tap to allow weather sound" asks for that tap.
let wx = null, wxLoad = null, wxScene = null;
const loadWx = () => (wxLoad ||= import('./wxsound.js').then(m => (wx = m)).catch(() => null));
function wxFeed() {
  if (wx && wxScene) wx.wxUpdate(wxScene, settings.wxPause || playing() || quran.isPlaying() || !!pending);
  $('wx-allow').hidden = !(wx && settings.wxSound && !settings.wxPause && !soundLocked && wx.wxBlocked());
}
function syncWx() {
  $('wx-snd').hidden = !settings.wxSound;
  $('wx-snd').dataset.on = settings.wxPause ? '0' : '1';
  $('wx-snd-label').textContent = settings.wxPause ? 'Play weather sound' : 'Pause weather sound';
  $('set-wxsound').checked = settings.wxSound;
  $('set-wxvol').disabled = !settings.wxSound;
  if (settings.wxSound && !wx) loadWx().then(m => { if (m) syncWx(); });
  if (wx) wx.wxSet(settings.wxSound, settings.wxVol);
  wxFeed();
}
GESTURES.forEach(g => addEventListener(g, () => { if (wx && settings.wxSound && wx.wxBlocked()) wx.wxResume().then(wxFeed); }, true));
addEventListener('wxsound:state', wxFeed);
audio.addEventListener('play', wxFeed); // step aside at once for the adhan or an alert
function play(file, label) {
  audio.pause();
  quran.interrupt();
  if (label) quran.closeDialogs();
  alertNow = label || null;
  audio.muted = false;
  audio.src = SOUND_SRC[file] || (/^https:/.test(file) ? file : `audio/${file}.mp3`);
  audio.addEventListener('playing', syncSound, { once: true });
  const outcome = (r) => { if (label) logAlert({ last: { ...alertLog.last, result: `message shown, ${r}` } }); };
  audio.play().then(() => { markUnlocked(); outcome('sound played'); }, (err) => {
    if (err && err.name === 'AbortError') return; // another sound took over
    if (err && err.name === 'NotAllowedError') {
      soundLocked = true;
      pending = { file, label, at: Date.now() };
      say('Sound is blocked until you tap the page. Tap anywhere to turn it on.');
      outcome('sound blocked until the page is tapped');
      soundOver();
    } else {
      console.warn('IqamaHub: the sound could not play', err);
      say('The sound could not play.');
      outcome('sound could not play');
      soundOver();
    }
  });
}
// Adhkar audio: Hisn al-Muslim records one chapter per set, so this plays the whole chapter, not just the line shown
$('dk-listen').addEventListener('click', () => {
  if (playing()) return audio.pause();
  if (AUDIO[dk.key]) play(AUDIO[dk.key]);
});

// Adhkar tab: Morning and Evening open their set in the full view, with its counter (counter.js)
for (const b of document.querySelectorAll('[data-ak]')) b.addEventListener('click', () => {
  const set = SETS[b.dataset.ak];
  if (!set.items[0].ar) return say('The adhkar are still loading. Try again in a moment.');
  setGroup(b.dataset.ak, set.title, set.items.map(x => ({ key: `${x.ch}:${x.i}`, n: x.n, ar: x.ar, tr: x.tr, en: x.en })));
  b.dataset.ctOpen = `${set.items[0].ch}:${set.items[0].i}`; Object.assign(b.dataset, { group: b.dataset.ak, index: '0' }); // counter.js opens it on this same click
});
// Adhkar tab: every Hisn al-Muslim chapter with its recording, under its category (HISN_CATS, hisn.js). A pill shows
// one category; what is typed in the search box looks through every one. The words count duas, not the book's chapters.
let hisnText = null; // the Hisn al-Muslim text, once loadHisnText has read it
const HISN_BY = new Map(HISN.map(h => [h[0], h]));
if (!['all', ...HISN_CATS.map(c => c[0])].includes(settings.adhkarCat)) settings.adhkarCat = 'all';
$('adhkar-audio').innerHTML = HISN_CATS.map(([key, , heading, chs]) => `<li class="au-cat" data-cat="${key}"><h3>${esc(heading)}<span class="au-cat-n" data-cat-n="${key}"></span></h3></li>`
  + chs.map(id => { const [, title, num] = HISN_BY.get(id); return `<li data-id="${id}" data-cat="${key}" data-t="${title.toLowerCase()} ${id}"><div class="au-row"><button class="au-toggle" type="button" aria-expanded="false" aria-controls="au-body-${id}"><span class="au-no">${id}</span><span class="au-title">${title}<span class="au-done" data-done-for="${id}" hidden></span></span></button><button class="qp-ic au-play" type="button" data-src="${hisnUrl(num)}" data-name="all the duas: ${title}" aria-label="Listen to all the duas: ${title}" title="Listen">${icon('listen')}</button></div><div class="au-body" id="au-body-${id}" hidden></div></li>`; }).join('')).join('');
$('au-cats').innerHTML = [['all', 'All'], ...HISN_CATS.map(c => [c[0], c[1]])].map(([k, label]) => `<button class="d-btn d-btn-sm" type="button" role="tab" data-cat="${k}" aria-controls="adhkar-audio">${esc(label)}</button>`).join('');
const duaCount = (id) => hisnText?.[id]?.items?.length || 0; // known once the text has loaded
const duas = (n) => `${n} ${n === 1 ? 'dua' : 'duas'}`;
function filterAdhkar() {
  const q = $('au-search').value.trim().toLowerCase(), cat = settings.adhkarCat;
  for (const b of $('au-cats').children) b.setAttribute('aria-selected', String(b.dataset.cat === cat));
  let n = 0, rows = 0;
  const shownIn = new Set();
  for (const li of $('adhkar-audio').children) {
    if (li.classList.contains('au-cat')) continue;
    const on = q ? li.dataset.t.includes(q) : cat === 'all' || li.dataset.cat === cat;
    li.hidden = !on;
    if (on) { rows++; n += duaCount(li.dataset.id); shownIn.add(li.dataset.cat); }
  }
  for (const h of $('adhkar-audio').querySelectorAll('.au-cat')) h.hidden = !shownIn.has(h.dataset.cat);
  for (const c of HISN_CATS) { const el = $('adhkar-audio').querySelector(`[data-cat-n="${c[0]}"]`); el.textContent = hisnText ? duas(c[3].reduce((t, id) => t + duaCount(id), 0)) : ''; }
  const c = HISN_CATS.find(x => x[0] === cat);
  $('au-count').textContent = !rows ? 'No duas match.' : !hisnText ? '' : q ? `${duas(n)} match`
    : c ? `${c[2]} · ${duas(n)}` : `All ${duas(n)}, in ${HISN_CATS.length} categories`;
}
// How many of a chapter's duas are done today, beside its title once any are
function chapterDone(id) {
  const el = $('adhkar-audio').querySelector(`[data-done-for="${id}"]`), items = hisnText?.[id]?.items;
  if (!el || !items?.length) return;
  const d = items.filter((it, i) => isDoneKey(`${id}:${i}`, it.n)).length;
  el.hidden = !d;
  el.textContent = d ? `${d} of ${duas(items.length)} done` : '';
}
$('au-cats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  settings.adhkarCat = b.dataset.cat; save();
  if ($('au-search').value) { $('au-search').value = ''; $('au-search').dispatchEvent(new Event('input')); }
  filterAdhkar();
  b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
$('au-search').addEventListener('input', filterAdhkar);
// Phones: a sideways swipe on the list moves to the next or previous category
onSwipe($('tab-adhkar'), (dir) => {
  const cats = [...$('au-cats').children], n = cats.length, i = cats.findIndex(b => b.getAttribute('aria-selected') === 'true');
  cats[(i + dir + n) % n].click(); // wraps round at both ends
  slideIn($('adhkar-audio'), dir);
}, () => matchMedia(PHONE_Q).matches);
searchBox($('au-search')); // controls.js: behind a round magnifier, like the Quran tab's
filterAdhkar();
// The text is copied from hisnmuslim.com into hisn-text.json by scripts/fetch-hisn.mjs, so it loads from this site
// Light editorial pass on the copied text: no ((double brackets)) around the Arabic, "PBUH" spelled out
async function loadHisnText() {
  if (hisnText) return hisnText;
  const r = await fetch('hisn-text.json');
  if (!r.ok) throw new Error(`hisn-text.json answered ${r.status}`);
  hisnText = (await r.json()).chapters || {};
  for (const c of Object.values(hisnText)) for (const it of c.items || []) for (const k of ['ar', 'en', 'tr']) if (typeof it[k] === 'string') it[k] = tidy(it[k]);
  // the source writes the letter ʿayn as "AA" in its transliteration ("AAafwa"); show the proper mark ("ʿafwa")
  for (const c of Object.values(hisnText)) for (const it of c.items || []) if (typeof it.tr === 'string') it.tr = it.tr.replace(/AA/g, 'ʿ');
  filterAdhkar(); // the counts are in duas, known now
  HISN.forEach(([id]) => chapterDone(id));
  return hisnText;
}
// Every dua gets Full view (counter.js); one that repeats also gets the ring beside its Play button. The chapter is
// the full view's group, for Previous dua and Next dua.
const hisnItems = (items, ch, title) => {
  setGroup(`ch${ch}`, title, items.map((it, i) => ({ key: `${ch}:${i}`, n: it.n || 0, ar: it.ar, tr: it.tr, en: it.en })));
  return items.map((it, i) => `<article class="au-dua"><div class="au-meta"><span>Dua ${i + 1} of ${items.length}</span>${it.n ? `<span>Read ${it.n} ${it.n === 1 ? 'time' : 'times'}</span>` : ''}</div>`
  + `${it.ar ? `<p class="au-ar" lang="ar" dir="rtl">${esc(it.ar)}</p>` : ''}${it.tr ? `<p class="au-tr">${esc(it.tr)}</p>` : ''}${it.en ? `<p class="au-en">${esc(it.en)}</p>` : ''}`
  + `<p class="au-src">Hisn al-Muslim, ch. ${ch}</p>` // every entry is copied from that chapter of hisnmuslim.com
  + `<div class="au-acts">${it.audio ? `<button class="act-tile au-play" type="button" data-src="${esc(it.audio)}" data-name="dua ${i + 1}" aria-label="Listen to dua ${i + 1}">${icon('listen')}<span>Listen</span></button>` : ''}`
  + `${counterHtml(`${ch}:${i}`, it.n || 0, `ch${ch}`, i)}</div></article>`).join('');
};
function openChapter(li, btn) {
  const body = li.querySelector('.au-body'), open = btn.getAttribute('aria-expanded') !== 'true';
  btn.setAttribute('aria-expanded', String(open));
  body.hidden = !open;
  if (!open || body.dataset.done) return;
  body.innerHTML = '<p class="iq-note">Loading…</p>';
  loadHisnText().then(all => {
    const items = all[li.dataset.id]?.items || [];
    body.innerHTML = items.length ? hisnItems(items, li.dataset.id, HISN_BY.get(Number(li.dataset.id))?.[1] || '') : '<p class="iq-note">There are no duas here yet.</p>';
    body.dataset.done = '1';
    items.forEach((it, i) => paintCount(`${li.dataset.id}:${i}`));
    chapterDone(li.dataset.id);
  }).catch((e) => {
    console.warn('IqamaHub: adhkar text failed', e);
    body.innerHTML = '<p class="iq-note">The text is not available yet. The recording still plays.</p>';
  });
}
$('adhkar-audio').addEventListener('click', (e) => {
  const t = e.target.closest('.au-toggle');
  if (t) return openChapter(t.closest('li'), t);
  const b = e.target.closest('.au-play');
  if (!b) return;
  if (playing() && audio.src === b.dataset.src) return audio.pause();
  play(b.dataset.src);
});

for (const id of ['alert-stop', 'dx-stop']) $(id).addEventListener('click', () => { const sample = / sample$/.test(alertNow || ''); audio.pause(); say(sample ? 'Sample stopped.' : 'Alert stopped. Your alert settings are unchanged.'); });
$('alerts-toggle').addEventListener('click', () => {
  settings.muted = !settings.muted;
  save();
  syncSound();
  paintQuiet();
  say(settings.muted ? 'All alerts are off. Your settings for each prayer are kept.' : 'Alerts are on. Set them for each prayer under Settings, Adhan and alerts.');
});

const fillSelect = (id, map, value) => { $(id).innerHTML = Object.entries(map).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''); $(id).value = value; };
fillSelect('adhan', ADHANS, settings.adhan);
fillSelect('fajr-adhan', FAJR_ADHANS, settings.fajrAdhan);
$('adhan').addEventListener('change', () => { settings.adhan = $('adhan').value; save(); });
$('fajr-adhan').addEventListener('change', () => { settings.fajrAdhan = $('fajr-adhan').value; save(); });
// iPhone calendar: the settings ride in the link (no account, nothing stored); the feed works the same days out as dayTimes
function calLink() {
  $('cal-group').hidden = !placeKnown() || typeof window.IqamaApp?.setAlarms === 'function'; // the Android app has its own alerts
  if (!placeKnown()) return;
  const { lat, lng, zone } = place(), r3 = (v) => Math.round(v * 1e3) / 1e3; // about 100 m: enough for the times to the minute
  const c = { lat: r3(lat), lng: r3(lng), zone, method: settings.method, asr: settings.asr, tune: settings.tune, iq: settings.iqama, def: settings.defIqama,
    mq: masjidTimes(), jm: settings.alerts.jumuah.times, rm: settings.ramadan, hs: settings.hijriShift, sk: imsakMin(),
    x: settings.extra, on: EXTRA_ALERTS.filter(k => settings.alerts[k].on && (k !== 'tahajjud' || settings.extra.tahajjud)) };
  const b64 = btoa(JSON.stringify(c)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  $('cal-sub').href = `webcal://${location.host}/api/calendar?c=${b64}`;
}
// In the car (the Android app): the dua for riding on connecting, on unless turned off
for (const k of Object.keys(APP_SUBS)) if (k !== 'ready') $(`st-${k}`).hidden = !APP_SUBS[k]();
$('hub-app-group').hidden = !hasAlarms();
document.querySelector('.hub-tile[href="#settings/silence"]').hidden = !APP_SUBS.silence(); // an older app cannot silence the phone
// "Nothing in the car" needs an app that says it can (an older one would play the adhan anyway)
{ let info = null; try { info = JSON.parse(window.IqamaApp?.appInfo?.() || 'null'); } catch (e) {} if (!info?.carOff) $('car-adhan').querySelector('[value="off"]').remove(); }
$('car-ride').checked = settings.carRide !== false;
$('set-countdown').checked = settings.countdown !== false;
$('set-countdown').addEventListener('change', () => { settings.countdown = $('set-countdown').checked; save(); });
$('car-adhan').value = ['say', 'off'].includes(settings.carAdhan) ? settings.carAdhan : 'full';
if (!$('car-adhan').value) $('car-adhan').value = 'full';
$('car-adhan').addEventListener('change', () => { settings.carAdhan = $('car-adhan').value; save(); });
$('car-ride').addEventListener('change', () => { settings.carRide = $('car-ride').checked; save(); }); // save() hands the alerts over again, car settings with them
document.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => {
  if (playing()) return audio.pause();
  const t = b.dataset.try;
  play(t === 'adhan' ? settings.adhan : t === 'fajr-adhan' ? settings.fajrAdhan : t);
  alertNow = `${b.getAttribute('aria-label').replace('Hear a sample: ', '')} sample`; // shows the same Stop button an alert gets (not passed to play(), which would log it as an alert)
}));

// Alert cards, one per prayer plus Jumu'ah
const soundOptions = (sel) => {
  const opts = (map) => Object.keys(map).map(t => `<option value="${t}"${t === sel ? ' selected' : ''}>${map === SOUNDS ? SOUNDS[t] : RECORDINGS[t]}</option>`).join('');
  return `${opts(SOUNDS)}<optgroup label="A named adhan recording">${opts(RECORDINGS)}</optgroup>`;
};
// Khutbah times typed in under Jumu'ah alerts, and Eid salah times under Eid salah: one time input each (a blank one when none is set yet)
const TIME_WORD = { jumuah: 'khutbah', eid: 'Eid salah' };
const khutbahRows = (times, k = 'jumuah') => (times.length ? times : ['']).map((t, i) => `<span class="al-time"><input class="d-input d-input-sm" type="time" id="al-${k}-time-${i}" data-k="${k}" data-jt aria-label="${TIME_WORD[k].replace(/^k/, 'K')} ${i + 1} time" value="${t ? t.padStart(5, '0') : ''}">`
  + `<button class="qp-ic" type="button" data-rm-khutbah data-k="${k}" aria-label="Remove ${TIME_WORD[k]} ${i + 1}" title="Remove">${icon('bin')}</button></span>`).join('');
function alertCard(k) {
  const a = settings.alerts[k], id = (part) => `al-${k}-${part}`, name = alertName(k);
  // each step has its own switch and its own sound; the two "before" steps also have minutes
  const step = (part, label) => `<div class="al-row" data-part="${part}"><input class="tick" type="checkbox" id="${id(`${part}-on`)}" data-k="${k}" aria-label="${name}, ${label.toLowerCase()} alert"${a[part].on ? ' checked' : ''}>`
    + `<label for="${id(`${part}-type`)}">${label}</label><select class="d-select d-select-sm" id="${id(`${part}-type`)}" data-k="${k}" aria-label="${name}, ${label.toLowerCase()}, sound">${soundOptions(a[part].type)}</select>`
    + (part === 'adhan' ? '' : `<span class="al-min"><input class="d-input d-input-sm" type="number" id="${id(`${part}-min`)}" data-k="${k}" min="1" max="60" step="1" inputmode="numeric" value="${a[part].min}" aria-label="${name}, ${label.toLowerCase()}, minutes"><span>min</span></span>`)
    + '</div>';
  const body = k === 'suhoor'
    ? `${step('before', 'Before Suhoor ends')}<p class="al-note">Ramadan only. Suhoor ends at Imsak or the Fajr adhan, as set in Settings, Ramadan.</p>`
    : k === 'jumuah'
    ? `${step('before', 'Before khutbah')}<div class="al-row al-times"><label for="al-jumuah-time-0">Khutbah times</label><span class="al-time-list" id="al-jumuah-times">${khutbahRows(a.times)}</span></div>`
      + `<div class="al-row"><button class="act-tile" type="button" data-add-khutbah data-k="jumuah" aria-label="Add another khutbah">${icon('plus')}<span>Add khutbah</span></button></div><p class="al-note" id="al-jumuah-note"></p>`
    : k === 'eid'
    ? `${step('before', 'Before Eid salah')}<div class="al-row al-times"><label for="al-eid-time-0">Eid salah times</label><span class="al-time-list" id="al-eid-times">${khutbahRows(a.times, 'eid')}</span></div>`
      + `<div class="al-row"><button class="act-tile" type="button" data-add-khutbah data-k="eid" aria-label="Add another Eid salah">${icon('plus')}<span>Add Eid salah</span></button></div>`
      + '<p class="al-note">Shown from the last ten days of Ramadan to Eid. On Eid morning Home counts down to each Eid salah, and the takbīr runs until the last one. Your masjid announces these times; set them each year.</p>'
    : `${step('adhan', 'At adhan')}${step('before', 'Before adhan')}${step('iqama', 'Before iqama')}<button class="act-tile al-copy" type="button" data-copy="${k}" aria-label="Use these alerts for all prayers">${icon('copy')}<span>Use for all</span></button>`;
  return `<div class="al-card d-collapse d-collapse-arrow" id="${id('card')}"${k === 'eid' && !(today && eidSeason()) ? ' hidden' : ''}><input type="checkbox" class="al-open" aria-label="Show ${name} settings">`
    + `<div class="d-collapse-title al-title"><input class="d-toggle d-toggle-success d-toggle-sm" type="checkbox" role="switch" id="${id('on')}" data-k="${k}" aria-label="${name} alerts"${a.on ? ' checked' : ''}><span class="al-name">${name}</span><span class="al-sum" id="${id('sum')}">${alertSummary(k, a)}</span></div>`
    + `<div class="d-collapse-content al-body">${body}</div></div>`;
}
// A short line that sums up a card, so it is readable while folded
function alertSummary(k, a) {
  if (!a.on) return 'Off';
  const prayer = !['jumuah', 'suhoor', 'eid'].includes(k);
  const parts = prayer && a.adhan.on ? [soundName(a.adhan.type)] : [];
  if (a.before.on) parts.push(`${a.before.min} min before ${TIME_WORD[k] || (k === 'suhoor' ? 'Suhoor ends' : 'adhan')}`);
  if (prayer && a.iqama.on) parts.push(`${a.iqama.min} min before iqama`);
  return parts.join(', ') || 'No alerts';
}
function syncCard(k) {
  const a = settings.alerts[k], card = $(`al-${k}-card`);
  card.classList.toggle('is-off', !a.on);
  card.querySelectorAll('.al-body select, .al-body input, .al-body button').forEach(el => {
    const part = el.closest('[data-part]')?.dataset.part; // a step that is switched off keeps its switch live and greys the rest of its row
    el.disabled = k === 'eid' && el.closest('.al-times, [data-add-khutbah]') ? false : !a.on || (!!part && !a[part].on && el.type !== 'checkbox'); // Eid times also set what Home shows, alert or not
  });
  $(`al-${k}-sum`).textContent = alertSummary(k, a);
  paintQuiet();
}
function paintQuiet() {
  $('alerts-quiet').hidden = settings.muted || !quiet();
  $('alerts-quiet').textContent = `Message only: no sound on this device.${hasAlarms() ? ' The car is set separately, under Android Auto.' : ''}`;
}
// Silence the phone for salah (Settings, Adhan and alerts): the Android app quiets the phone (Silence.kt) at the times
// pushAlarms() hands over. Only an app new enough to do it shows the controls.
const silApp = () => typeof window.IqamaApp?.silenceAccess === 'function';
function syncSilence() {
  if (!silApp()) return;
  const s = settings.silence;
  $('sil-on').checked = s.on;
  $('sil-more').hidden = !s.on;
  $('sil-mode').value = s.mode;
  for (const k of ['before', 'after', 'jumuah']) $(`sil-${k}`).value = s[k];
  document.querySelectorAll('[data-sil]').forEach(i => { i.checked = s.prayers[i.dataset.sil]; });
  let ok = true;
  try { ok = s.mode === 'vibrate' || window.IqamaApp.silenceAccess(); } catch (e) {}
  $('sil-access').hidden = !s.on || ok; // Silent and Do Not Disturb need Android's Do Not Disturb access
}
$('sil-group').addEventListener('change', (e) => {
  const s = { ...settings.silence, prayers: { ...settings.silence.prayers } }, t = e.target;
  if (t.id === 'sil-on') s.on = t.checked;
  else if (t.id === 'sil-mode') s.mode = t.value;
  else if (t.dataset.sil) s.prayers[t.dataset.sil] = t.checked;
  else if (t.id?.startsWith('sil-')) s[t.id.slice(4)] = t.value;
  settings.silence = cleanSilence(s); // out-of-range minutes come back to the nearest allowed
  save(); syncSilence();
});
// Android app only: the shared look of the widgets that have no setup screen (the Razr's outer screen lists only those)
$('widget-look').hidden = typeof window.IqamaApp?.openWidgetLook !== 'function';
$('widget-look-btn').addEventListener('click', () => { try { window.IqamaApp.openWidgetLook(); } catch (e) {} });
$('sil-ask').addEventListener('click', () => { try { window.IqamaApp.askSilenceAccess(); } catch (e) {} });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncSilence(); renderReady(); } }); // back from Android's access screen

// Settings › App permissions (the Android app): what each is for, Allow or Manage (the Android screen that turns it off),
// and on first run the missing ones asked one at a time. The page's route and ids keep the earlier name, "ready".
function readyApp() { return typeof window.IqamaApp?.ready === 'function'; }
function readyState() { try { return JSON.parse(window.IqamaApp.ready()); } catch (e) { return {}; } }
function readyRows(r = readyState()) {
  const modern = r.location !== undefined; // an earlier app reports no location and its Fix can't open a Manage screen
  const silence = settings.silence.on && settings.silence.mode !== 'vibrate'; // only Silent and Do Not Disturb need it
  const rows = [
    { k: 'location', name: 'Location', ok: modern ? r.location : placeKnown(), use: 'Prayer times and qibla where you are.', off: placeKnown() ? `Using ${place().name}.` : '', count: !placeKnown() },
    { k: 'notify', name: 'Notifications', ok: r.notify, use: 'Adhan and iqama alerts, and the “Carry on?” question.', count: true },
    { k: 'exact', name: 'Alarms on time', ok: r.exact, use: 'Alerts at the exact minute.', count: true, fixed: r.sdk >= 33 }, // Android 13+ grants it for good
    { k: 'silence', name: 'Do Not Disturb access', ok: r.silence, use: 'Silences the phone for salah. Optional.', count: silence },
    // the Carry on popup's two; an app from before them sends neither
    ...(r.nearby === undefined ? [] : [
      { k: 'nearby', name: 'Nearby devices', ok: r.nearby, use: 'Notices a speaker or car stereo connecting, to ask “Carry on?”.', count: true },
      { k: 'popup', name: 'Popup over other apps', ok: r.popup, use: 'Shows “Carry on?” as a popup. Without it, it’s a notification.', off: r.sdk >= 35 ? 'If Android refuses: App info, ⋮, Allow restricted settings, then try again.' : '', count: true }]),
    ...(r.fullscreen === undefined || !settings.wake.on ? [] : [{ k: 'fullscreen', name: 'Full-screen alarm', ok: r.fullscreen, use: 'Shows the wake-up alarm over the lock screen.', count: true }]),
    { k: 'battery', name: 'Battery', ok: r.battery, use: 'Keeps alarms running with the app closed.', count: true },
  ];
  return rows.map(x => ({ ...x, button: !x.ok ? (modern ? 'Allow' : 'Fix') : modern && !x.fixed ? 'Manage' : '' }));
}
const rdRow = (name, text, k, button, tick) => `<li class="rd-row"><div class="rd-tx"><b>${name}</b><span>${esc(text)}</span></div>`
  + (button ? `<button class="d-btn d-btn-outline" type="button" data-fix="${k}" aria-label="${button}: ${name}">${button}</button>` : tick ? '<svg class="rd-ok" viewBox="0 0 24 24" role="img" aria-label="Allowed"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '') + '</li>';
function renderReady() {
  const on = readyApp();
  $('hub-ready-group').hidden = !on; $('st-ready').hidden = !on;
  if (!on) return;
  fillHub();
  const r = readyState();
  $('rd-list').innerHTML = readyRows(r).map(x => rdRow(x.name, `${x.use} ${x.ok ? 'Allowed.' : `Off. ${x.off || ''}`}`.trim(), x.k, x.button, x.ok)).join('');
  $('rd-auto').hidden = !r.auto; // not a permission, so its own line under the list
  $('rd-auto').innerHTML = rdRow('Android Auto', 'To see IqamaHub in the car, turn on Unknown sources once in Android Auto’s developer settings.', 'auto', 'Open');
}
const fixReady = (k) => { try { window.IqamaApp.fixReady(k); } catch (e) {} };
for (const id of ['rd-list', 'rd-auto']) $(id).addEventListener('click', (e) => {
  const b = e.target.closest('[data-fix]');
  if (!b) return;
  if (b.dataset.fix === 'location' && readyState().location === undefined) return go('settings', 'location');
  if (b.dataset.fix === 'location') wantPlace = !placeKnown() || !!place().approx;
  fixReady(b.dataset.fix);
});

// The popup: one missing permission per step, then where to find the skipped ones. Shown once (PERMS_KEY).
const PERMS_KEY = 'iqama-perms';
let asking = null; // { steps, at, skipped }
function askPerms() {
  if (!readyApp() || readyState().location === undefined || tourOpen() || document.querySelector('dialog[open]')) return;
  try { if (localStorage.getItem(PERMS_KEY)) return; } catch (e) { return; }
  const steps = readyRows().filter(x => !x.ok);
  if (!steps.length) return;
  asking = { steps, at: 0, skipped: [] };
  showPerm();
  $('perms').showModal();
}
function showPerm() {
  const { steps, at, skipped } = asking, x = steps[at];
  if (!x && !skipped.length) return $('perms').close();
  $('perms-in').innerHTML = x
    ? `<p class="fb-lead">Step ${at + 1} of ${steps.length}</p><h2 id="perms-h">${x.name}</h2><p>${esc(x.use)}${x.off && x.k === 'popup' ? ` ${esc(x.off)}` : ''}</p>`
      + '<button class="d-btn d-btn-primary" type="button" data-perm="allow">Allow</button><button class="d-btn d-btn-outline" type="button" data-perm="skip">Skip</button>'
    : `<h2 id="perms-h">${skipped.length} skipped</h2><p>${skipped.join('<br>')}</p><p>You can allow them any time under <b>Settings › App permissions</b>.</p>`
      + '<button class="d-btn d-btn-primary" type="button" data-perm="done">Done</button>';
}
// back from Android's dialog or screen: an allowed step moves on, and an allowed location is used
function permsBack() {
  const rows = readyApp() ? readyRows() : [];
  if (rows.find(x => x.k === 'location')?.ok && readyState().location && wantPlace) { wantPlace = false; locateMe(); }
  if (asking && rows.find(x => x.k === asking.steps[asking.at]?.k)?.ok) { asking.at++; showPerm(); }
}
let wantPlace = false; // Allow was tapped for location
document.addEventListener('visibilitychange', () => { if (!document.hidden) permsBack(); });
$('perms').addEventListener('click', (e) => {
  const act = e.target.closest('[data-perm]')?.dataset.perm;
  if (!act) return;
  const x = asking.steps[asking.at];
  if (act === 'done') return $('perms').close();
  if (act === 'skip') { asking.skipped.push(x.name); asking.at++; return showPerm(); }
  if (x.k === 'location') wantPlace = !placeKnown() || !!place().approx;
  fixReady(x.k);
});
$('perms').addEventListener('close', () => { asking = null; try { localStorage.setItem(PERMS_KEY, 'done'); } catch (e) {} });
renderReady();
if (!tourPending) askPerms(); // an existing install; a new one is asked after the tour
['sil-before', 'sil-after', 'sil-jumuah'].forEach(id => stepper($(id)));
syncSilence();
// The Tahajjud wake-up alarm: only an Android app that says it can ring one shows the controls
const canWake = (() => { try { return JSON.parse(window.IqamaApp?.appInfo?.() || 'null')?.wake === true; } catch (e) { return false; } })();
// The alarm for the night that ends at that date's Fajr, with what its screen says; null where there is no Fajr
function wakeEvent(t) {
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate(), p = new Date(t - 864e5);
  const fajr = dayTimes(y, m, d).rows[0].adhan, maghrib = dayTimes(p.getUTCFullYear(), p.getUTCMonth() + 1, p.getUTCDate()).rows[3].adhan;
  if (!Number.isFinite(fajr) || !Number.isFinite(maghrib)) return null;
  const min = wakeMinute(maghrib, fajr, settings.wake.min), { zone } = place(), h = hijri(y, m, d, settings.hijriShift);
  const date = t.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return { at: wallMs(y, m, d, min, zone), kind: 'wake', key: 'tahajjud', text: 'Time for Tahajjud.', title: 'Tahajjud', sound: settings.wake.sound,
    date: h ? `${date} · ${h}` : date, sub: `Fajr at ${fmt(fajr)}`, fajr: wallMs(y, m, d, fajr, zone), snooze: settings.wake.snooze, ring: fmt(min) };
}
const dayFrom = (i) => new Date(Date.UTC(today.y, today.m - 1, today.d + i));
// The current theme's colours as #AARRGGBB, at the brightness it will have at night: the app draws the alarm screen with them
function wakeLook() {
  const dim = Math.min(settings.autoDim === 'off' ? settings.level : settings.nightLevel, 3), was = { dim: root.dataset.dim, theme: root.dataset.theme };
  root.dataset.dim = String(dim);
  root.dataset.theme = dim === 3 || (dim === 2 && ['contrast', 'liquid'].includes(settings.look)) ? 'dark' : 'light';
  const probe = root.appendChild(document.createElement('i')), pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const hex = (value) => {
    probe.style.color = 'transparent';
    probe.style.color = value;
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = getComputedStyle(probe).color;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return `#${[a, r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')}`;
  };
  const v = (name) => hex(`var(${name})`), round = ['rounded', 'liquid'].includes(settings.look), glass = settings.look === 'liquid' && dim < 3, none = '#00000000';
  const card = [v(glass ? '--lg-card' : '--surface'), v(glass ? '--lg-cardrim' : '--line'), v('--ink')];
  const look = round
    ? { bg: [v(dim < 3 ? '--sky-base' : '--paper'), glass ? hex(css('--lg-bg').split(',').pop()) : v('--paper')], card, hero: [v('--hero'), v('--hero'), v('--hero-ink')], snooze: card, button: card, radius: 24 }
    : { bg: [v('--paper'), v('--paper')], card: [none, none, v('--ink')], hero: [none, none, v('--ink')], snooze: [v('--ink'), v('--ink'), v('--paper')], button: [none, v('--line'), v('--ink')], radius: 48 };
  probe.remove();
  root.dataset.dim = was.dim; root.dataset.theme = was.theme;
  return { font: settings.look === 'hand' ? 'hand' : 'serif', ...look };
}
function paintWake() {
  $('xa-wake').hidden = !canWake;
  if (!canWake) return;
  const w = settings.wake, usable = settings.extra.tahajjud, live = usable && w.on;
  $('wk-on').checked = w.on; $('wk-on').disabled = !usable;
  $('wk-min').value = w.min; $('wk-sound').value = w.sound; $('wk-snooze').value = w.snooze;
  for (const id of ['wk-min', 'wk-sound', 'wk-snooze', 'wk-try']) $(id).disabled = !live;
  let next = null;
  for (let i = 0; live && today && placeKnown() && i < 3 && !(next?.at > Date.now()); i++) next = wakeEvent(dayFrom(i));
  $('wk-note').textContent = !live ? 'Rings until you stop or snooze it, even with the app closed.'
    : next ? `${next.date}: rings at ${next.ring} (${next.sub.replace(' at', '')}). Never before the last third begins.` : '';
  $('wk-full').hidden = !(live && readyApp() && readyState().fullscreen === false);
}
$('wk-sound').innerHTML = Object.entries({ beep: SOUNDS.beep, ...RECORDINGS }).map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
for (const [id, k] of [['wk-on', 'on'], ['wk-min', 'min'], ['wk-sound', 'sound'], ['wk-snooze', 'snooze']]) $(id).addEventListener('change', (e) => {
  const el = e.target;
  settings.wake = cleanWake({ ...settings.wake, [k]: el.type === 'checkbox' ? el.checked : k === 'sound' ? el.value : Number(el.value) });
  save(); paintExtraAlerts();
});
$('wk-full').addEventListener('click', () => fixReady('fullscreen'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) paintWake(); });
$('wk-try').addEventListener('click', () => {
  const e = today && placeKnown() && wakeEvent(dayFrom(1));
  if (e) window.IqamaApp.tryWake(JSON.stringify({ ...e, at: Date.now(), sub: 'Test alarm', fajr: 0, look: wakeLook() }));
});
// Settings › More times: the Tahajjud and sunrise alerts, one sound each, once at the start
function paintExtraAlerts() {
  const what = { tahajjud: 'at the start', sunrise: 'at sunrise', fastmt: 'after Isha the evening before', fastwhite: 'after Isha the evening before', kahf: `${settings.extra.kahfMin} min after Fajr` };
  for (const k of EXTRA_ALERTS) {
    const a = settings.alerts[k], usable = k !== 'tahajjud' || settings.extra.tahajjud;
    if (k === 'tahajjud') $(`xa-${k}-on`).disabled = !usable;
    $(`xa-${k}-type`).disabled = !usable || !a.on;
    $(`xa-${k}-sum`).textContent = k === 'tahajjud' ? `Last third of the night${usable && a.on ? ` · ${soundName(a.adhan.type)} ${what[k]}` : ''}${usable && canWake && settings.wake.on ? ' · Wake-up alarm' : ''}` : a.on ? `${soundName(a.adhan.type)} ${what[k]}` : 'Off';
  }
  paintWake();
}
for (const k of EXTRA_ALERTS) {
  const on = $(`xa-${k}-on`), type = $(`xa-${k}-type`), a = settings.alerts[k];
  // only Tahajjud offers the adhan recordings: the others are not prayer times
  type.innerHTML = k !== 'tahajjud' ? Object.entries(SOUNDS).filter(([v]) => v !== 'adhan').map(([v, n]) => `<option value="${v}">${n}</option>`).join('') : soundOptions(a.adhan.type);
  on.checked = a.on; type.value = a.adhan.type;
  const change = () => {
    settings.alerts[k] = cleanAlert(k, { on: on.checked, adhan: { on: true, type: type.value } });
    save(); paintExtraAlerts();
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (err) {}
  };
  on.addEventListener('change', change); type.addEventListener('change', change);
}
paintExtraAlerts();
function buildAlerts() { $('alert-cards').innerHTML = ALERT_KEYS.map(alertCard).join(''); $('alert-cards').querySelectorAll('input[type="number"]').forEach(stepper); ALERT_KEYS.forEach(syncCard); jumuahNote(); }
function jumuahNote() {
  const el = $('al-jumuah-note');
  if (!el) return;
  const own = ownKhutbahs(), iscj = jumuahMins(), list = (m) => (m.length > 1 ? `${m.slice(0, -1).map(fmt).join(', ')} and ${fmt(m[m.length - 1])}` : fmt(m[0]));
  el.textContent = own.length > 1 ? `Fridays, before each khutbah: ${list(own)}.`
    : own.length ? `Fridays, before your khutbah time of ${fmt(own[0])}.`
    : iscj.length ? `Uses ${masjidName()}’s khutbahs, ${list(iscj)}, unless you set your own times.` : 'Set your khutbah times to get this alert.';
}
$('alert-cards').addEventListener('change', (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  const v = (part) => $(`al-${k}-${part}`), a = settings.alerts[k];
  const mins = (part, old) => { const n = Math.round(+v(part).value); if (n >= 1 && n <= 60) return n; say('Alert minutes must be between 1 and 60.'); v(part).value = old; return old; };
  a.on = v('on').checked;
  const step = (part) => ({ on: v(`${part}-on`).checked, type: v(`${part}-type`).value, ...(part === 'adhan' ? {} : { min: mins(`${part}-min`, a[part].min) }) });
  a.before = step('before');
  if (k === 'jumuah' || k === 'eid') a.times = [...$(`al-${k}-times`).querySelectorAll('[data-jt]')].map(i => i.value);
  else if (k !== 'suhoor') { a.adhan = step('adhan'); a.iqama = step('iqama'); }
  settings.alerts[k] = cleanAlert(k, a);
  save();
  syncCard(k);
  jumuahNote();
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (err) {}
});
// Adding shows a blank time to fill in (nothing is saved until it has a time); removing saves at once
function showKhutbahRows(times, k = 'jumuah') { $(`al-${k}-times`).innerHTML = khutbahRows(times, k); syncCard(k); }
$('alert-cards').addEventListener('click', (e) => {
  const add = e.target.closest('[data-add-khutbah]'), rm = e.target.closest('[data-rm-khutbah]'), tk = (add || rm)?.dataset.k, list = tk && $(`al-${tk}-times`);
  if (add) {
    const have = [...list.querySelectorAll('[data-jt]')].map(i => i.value);
    if (have.length >= 6) return say(tk === 'eid' ? 'Up to six Eid salahs.' : 'Up to six khutbahs.');
    showKhutbahRows([...have.filter(Boolean), ''], tk);
    list.querySelector('.al-time:last-child input').focus();
    return;
  }
  if (rm) {
    const a = settings.alerts[tk], inputs = [...list.querySelectorAll('[data-jt]')], before = [...a.times];
    rm.closest('.al-time').querySelector('input').value = '';
    a.times = cleanKhutbahTimes(inputs.map(i => i.value));
    save();
    showKhutbahRows(a.times, tk);
    jumuahNote();
    if (before.length !== a.times.length) say(`${TIME_WORD[tk].replace(/^k/, 'K')} time removed.`, { label: 'Undo', fn: () => { a.times = before; save(); showKhutbahRows(a.times, tk); jumuahNote(); } });
    return;
  }
  const k = e.target.dataset.copy;
  if (!k) return;
  for (const other of PRAYERS) if (other !== k) settings.alerts[other] = cleanAlert(other, JSON.parse(JSON.stringify(settings.alerts[k])));
  save();
  buildAlerts();
  say(`All five prayers now use the ${NAMES[k]} alerts.`);
});

const alertName = (k) => (k === 'kahf' ? 'Al-Kahf' : k.startsWith('fast') ? 'Fasting' : k === 'tahajjud' ? 'Tahajjud' : k === 'jumuah' ? 'Jumu’ah' : k === 'suhoor' ? 'Suhoor' : k === 'eid' ? 'Eid salah' : NAMES[k]);
function notify(text) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
  navigator.serviceWorker.ready.then(r => r.showNotification('IqamaHub', { body: text, icon: 'icon-192.png', tag: 'iqama' })).catch(() => {});
}
const MESSAGES = {
  adhan: (n, m, k, o) => k === 'kahf' ? 'It is Friday: time for Surah al-Kahf.' : k.startsWith('fast') ? `Fasting tomorrow: ${o.note}.` : k === 'sunrise' ? 'Sunrise: the time for Fajr has ended.' : `Time for ${n}.`,
  before: (n, m, k, o) => k === 'suhoor' ? `Suhoor ends in ${m} minutes.` : k === 'eid' ? `Eid salah${o?.of > 1 ? ` ${o.n} of ${o.of}` : ''} in ${m} minutes.` : `${n} ${k === 'jumuah' ? `khutbah${o?.of > 1 ? ` ${o.n} of ${o.of}` : ''}` : 'adhan'} in ${m} minutes.`,
  iqama: (n, m) => `${n} iqama in ${m} minutes.`,
};
function fire({ kind, key, type, min, n, of, note: why }) {
  wake(); // Black at night: the alert shows its message for 30 s
  const name = alertName(key), label = kind === 'adhan' && PRAYERS.includes(key) ? `${name} adhan` : `${name} alert`;
  const note = (result) => logAlert({ last: { what: label, when: stamp(), result } });
  if (settings.muted) return note('skipped, alerts are off');
  const text = kind === 'adhan' && key === 'maghrib' && today.fast ? 'Time for Maghrib and Iftar.' : MESSAGES[kind](name, min, key, { n, of, note: why });
  say(text, key === 'kahf' ? { label: 'Play al-Kahf', icon: icon('play'), fn: playKahf } : undefined);
  if (appTook) return note('message shown, the app plays the sound'); // the app rings it, page open or not
  if (document.hidden) notify(text);
  note('message shown'); // play() adds what became of the sound
  // a recording takes over whatever is playing; a short sound waits its turn rather than cut an adhan off
  if (type === 'adhan') play(key === 'fajr' ? settings.fajrAdhan : settings.adhan, label);
  else if (RECORDINGS[type]) play(type, label);
  else if (type === 'beep' || type === 'bismillah') { if (!playing()) play(type, label); else note('message shown, sound skipped because another sound was playing'); }
}

const playKahf = () => quran.playSurah(18);
document.addEventListener('click', (e) => { if (e.target.closest('[data-kahf]')) playKahf(); });

// The Android app rings alerts with the page closed. It gets the next 7 days of alert moments, worked out here so iqama,
// Jumu'ah, Suhoor and Eid follow the same rules as the page, plus what it needs to go on with the adhan and "before adhan"
// alerts by itself after that (carry), should the app stay closed. In a browser there is no window.IqamaApp and nothing happens.
const APP_DAYS = 7;
const CARRY_DAYS = 30; // as AlarmPlan.CARRY_DAYS in the Android app: how far past APP_DAYS it carries the prayers
// The widget's two cards for a date: the dua for today (as the page picks it) and the hadith of the day, Ramadan's for
// that day of Ramadan, else an-Nawawi's in turn. The dua waits for the Hisn al-Muslim text to load (queueAlarms then).
function cardsFor(y, m, d) {
  const duas = SETS.general.items, dua = duas[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % duas.length];
  const rd = settings.ramadan ? ramadan(y, m, d, settings.hijriShift)?.day : 0, h = (rd && HADITH[rd - 1]) || nawawiOfDay(y, m, d);
  return [...(dua?.ar ? [{ kind: 'Dua for today', ar: dua.ar, en: dua.en, src: dua.src }] : []), { kind: 'Hadith of the day', ar: h.ar, en: h.en, src: h.ref }];
}
// The Adhkar widget (Android): which set fits each moment of a date, worked out here with pickSet so the app never ports
// the rule. segs: [from (ms), set key] with Home's own mapping (general -> daily); x: the sets that depend on the date.
// The Eid takbir window is not covered (the widget shows what pickSet says).
const akItem = (x) => ({ k: `${x.ch}:${x.i}`, ar: x.ar, ...(x.tr ? { tr: x.tr } : {}), en: x.en, n: x.n || 0, src: x.src, ...(x.title ? { t: x.title } : {}) });
const akSet = (s) => ({ title: s.title, when: s.when, items: s.items.filter(x => x.ar || x.en).map(akItem) });
function adhkarFor(y, m, d, rows, sunrise, weekday, ms) {
  const sh = settings.hijriShift, r = settings.ramadan ? ramadan(y, m, d, sh) : null, rday = r?.day || 0, fast = !!rday;
  const rlen = rday && hijriParts(y, m, d, sh + 30 - rday)?.[1] === 9 ? 30 : 29;
  const h = rday ? HADITH[rday - 1] : null, duas = SETS.general.items, nw = nawawiOfDay(y, m, d);
  const x = { daily: akSet({ title: 'Dua for today', when: 'A new one each day', items: [duas[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % duas.length],
    { ch: 'nawawi', i: NAWAWI.indexOf(nw) + 1, ar: nw.ar, tr: '', en: nw.en, n: 0, src: nw.ref, title: 'Hadith of the day' }] }),
  ...(h ? { hadith: akSet({ title: 'Hadith of the day', when: `Ramadan, day ${rday}`, items: [{ ch: 'hadith', i: rday, ar: h.ar, tr: '', en: h.en, n: 0, src: h.ref }] }) } : {}) };
  const edges = new Set([0]);
  for (const q of rows) for (const t of [q.adhan, q.iqama, (q.iqama ?? q.adhan) + 20]) if (t != null) edges.add(t);
  for (const t of [sunrise, rows[3].adhan - 60, rows[3].adhan + 15]) if (t != null) edges.add(t);
  const segs = [];
  let last = '';
  for (const t of [...edges].filter(t => t >= 0 && t < 1440).sort((a, b) => a - b)) {
    const k = pickSet(t, rows, sunrise, weekday, fast, rday, rlen).key, key = k === 'general' ? 'daily' : k;
    if (key !== last) { segs.push([ms(t), key]); last = key; }
  }
  return { segs, x, cd: new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) };
}
// The widget's counts follow the Adhkar tab's: sent when they change, and the widget's own taps are taken back first
const pushCounts = () => { try { window.IqamaApp?.setCounts?.(JSON.stringify(countsNow())); } catch (e) {} };
const pullCounts = () => { try { const j = JSON.parse(window.IqamaApp?.takeCounts?.() || 'null'); if (j) mergeCounts(j.day, j.c); } catch (e) {} };
document.addEventListener('visibilitychange', () => { if (!document.hidden && today && day) { pullCounts(); pushCounts(); } });

// The Ramadan widget's lines for a date, as the header shows them; eve: the ones from Maghrib, on the last day of Ramadan
function rmFor(y, m, d) {
  const pack = ({ text, line }) => ({ text, ...(line ? { ar: line.ar, tr: line.tr, en: line.en, src: line.ref } : {}) });
  const day = ramadanLines(y, m, d, false), eve = ramadanLines(y, m, d, true);
  if (!day.text && !day.line) return null;
  return { ...pack(day), ...(eve.text !== day.text ? { eve: pack(eve) } : {}) };
}
// The Ramadan widget: the date Ramadan starts (or started), so it counts by itself, and the dua to reach it
function ramadanFor() {
  const r = today.ramadan;
  if (!r) return null; // Ramadan features off, or no Islamic calendar in this WebView
  const start = new Date(Date.UTC(today.y, today.m - 1, today.d + (r.day ? 1 - r.day : r.days))).toISOString().slice(0, 10);
  return { start, dua: { ar: REACH.ar, tr: REACH.tr, en: REACH.en, src: REACH.ref } };
}
function pushAlarms() {
  calLink(); // the calendar link follows the same settings
  wallApply(); // the masjid name for the locked full screen may have just arrived
  if (!window.IqamaApp || !today) return;
  paintWake(); // tonight's wake time follows the times
  const on = placeKnown() && !settings.muted, { lat, lng, zone } = place(), now = Date.now(), events = [];
  const sound = (a) => a.type === 'adhan' ? (a.key === 'fajr' ? settings.fajrAdhan : settings.adhan) : a.type === 'message' ? null : a.type;
  const text = (a, fast) => a.kind === 'adhan' && a.key === 'maghrib' && fast ? 'Time for Maghrib and Iftar.' : MESSAGES[a.kind](alertName(a.key), a.min, a.key, a);
  const many = (key, mins) => mins.map((at, j) => ({ key, adhan: at, iqama: null, ...(mins.length > 1 ? { n: j + 1, of: mins.length } : {}) }));
  const ring = (y, m, d, rows, fast) => {
    for (const a of alertMoments(rows, settings.alerts)) {
      const at = wallMs(y, m, d, a.sec / 60, zone);
      if (at > now) events.push({ at, text: text(a, fast), sound: sound(a), kind: a.kind, key: a.key }); // kind and key: the car says an adhan aloud
    }
  };
  const days = []; // the home-screen widgets: each day's prayers as the page shows them (Jumu'ah on Fridays), muted or not
  const quiet = []; // when the app quiets the phone for salah, whether alerts are on or not
  for (let i = 0; placeKnown() && i < APP_DAYS; i++) {
    const t = new Date(Date.UTC(today.y, today.m - 1, today.d + i)), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    const v = dayTimes(y, m, d), rows = v.rows; // the same rows as alertRows(), for that date
    const p = new Date(t - 864e5), before = dayTimes(p.getUTCFullYear(), p.getUTCMonth() + 1, p.getUTCDate());
    const ms = (min) => (min == null ? null : wallMs(y, m, d, min, zone));
    days.push({ label: t.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
      rows: fridayRows(rows, t.getUTCDay() === 5 ? 'Fri' : '', shownJumuah()).map(r => ({ name: r.jumuah ? 'Jumu’ah' : NAMES[r.key], ar: r.jumuah ? AR_JUM : r.key === 'sunrise' ? AR_RISE : AR[r.key],
        adhan: ms(r.adhan), iqama: ms(r.iqama), a: fmt(r.adhan), i: r.iqama == null ? '' : fmt(r.iqama) })), cards: cardsFor(y, m, d), rm: rmFor(y, m, d), ak: adhkarFor(y, m, d, rows, v.sunrise, t.getUTCDay() === 5 ? 'Fri' : '', ms) });
    for (const [a, b] of silenceWindows(fridayRows(rows, t.getUTCDay() === 5 ? 'Fri' : '', shownJumuah()), settings.silence)) if (ms(b) > now) quiet.push([ms(a), ms(b)]);
    if (!on) continue;
    const fast = settings.ramadan && !!ramadan(y, m, d, settings.hijriShift)?.day;
    const list = t.getUTCDay() === 5 ? khutbahsBefore([...shownJumuah()].sort((a, b) => a - b), rows.find(r => r.key === 'asr')?.adhan) : [];
    const eid = settings.ramadan && shawwalDay(y, m, d, settings.hijriShift) === 1 ? eidTimes() : [];
    const all = [...(fast ? [{ key: 'suhoor', adhan: rows[0].adhan - imsakMin(), iqama: null }] : []), ...extraRows(y, m, d, before, v), ...rows, ...many('jumuah', list), ...many('eid', eid)];
    ring(y, m, d, all, fast);
  }
  // The app cannot work the More times alerts out itself, so they go as far ahead as it carries the prayers
  for (let i = APP_DAYS; on && i < APP_DAYS + CARRY_DAYS; i++) {
    const t = new Date(Date.UTC(today.y, today.m - 1, today.d + i)), p = new Date(t - 864e5), y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    ring(y, m, d, extraRows(y, m, d, dayTimes(p.getUTCFullYear(), p.getUTCMonth() + 1, p.getUTCDate()), dayTimes(y, m, d)), false);
  }
  if (on) for (const [id, e] of Object.entries(clashSeen)) if (!e.done && e.at > now) events.push({ at: e.at, text: e.text, sound: null, kind: 'iqama-check', key: id.split('|')[0] });
  const wake = on && canWake && settings.wake.on && settings.extra.tahajjud;
  for (let i = 0; wake && i < APP_DAYS + CARRY_DAYS; i++) {
    const e = wakeEvent(dayFrom(i));
    if (e && e.at > now) events.push(e);
  }
  // each prayer's adhan and "before adhan" steps, as minutes from its adhan; iqama needs the masjid's times, so it waits for the page
  const steps = on ? alertMoments(PRAYERS.map(key => ({ key, adhan: 0, iqama: null })), settings.alerts).map(a => ({ key: a.key, kind: a.kind, offset: a.sec / 60, text: text(a, false), sound: sound(a) })) : [];
  pullCounts(); pushCounts();
  const aksets = Object.fromEntries(Object.entries(SETS).filter(([k]) => !['general', 'daily', 'hadith', 'takbir'].includes(k)).map(([k, v]) => [k, akSet(v)]));
  const end = new Date(Date.UTC(today.y, today.m - 1, today.d + APP_DAYS)).toISOString().slice(0, 10);
  try {
    window.IqamaApp.setAlarms(JSON.stringify({ v: 1, countdown: settings.countdown !== false, events, days, adhkar: aksets, ...(wake ? { wake: wakeLook() } : {}), ramadan: ramadanFor(), silence: { mode: settings.silence.mode, windows: quiet }, car: { adhan: settings.adhan, fajr: settings.fajrAdhan, ride: settings.carRide !== false, mode: ['say', 'off'].includes(settings.carAdhan) ? settings.carAdhan : 'full' }, weather: { units: settings.units, words: WEATHER_WORDS, now: wxNow() }, carry: { from: end, method: settings.method, hanafi: settings.asr === 'Hanafi', lat, lng, zone, tune: settings.tune, steps } }));
    appTook = true;
  } catch (e) { appTook = false; } // the app did not take them: the page rings its alerts itself, as in a browser
}

// Your own iqama times; the first choice is the nearby masjid's time, and "Not set" away from every masjid on the list
function buildForm() {
  const nearby = near();
  $('iqama-note').textContent = nearby
    ? 'Follow your masjid, set a fixed time, or minutes after the adhan. Your choices stay on this device.'
    : `No masjid timetable within ${NEAR_MILES} miles of here, so set your masjid’s iqama times: a fixed time or a number of minutes after adhan. Your choices stay on this device.`;
  $('iqama-form').innerHTML = `<button class="d-btn d-btn-outline" type="button" id="iqama-reset">${nearby ? 'Use masjid times for all' : 'Clear all'}</button>` + PRAYERS.map(k => `
    <div class="iq-rule">
      <label for="mode-${k}">${NAMES[k]}</label>
      <select class="d-select d-select-sm" id="mode-${k}" data-k="${k}">
        <option value="masjid">${nearby ? 'Masjid time' : 'Not set'}</option><option value="time">Fixed time</option><option value="offset">Minutes after adhan</option>
      </select>
      <input class="d-input d-input-sm" type="time" id="time-${k}" data-k="${k}" aria-label="${NAMES[k]} iqama time" hidden>
      <input class="d-input d-input-sm" type="number" id="offset-${k}" data-k="${k}" min="0" max="180" step="1" inputmode="numeric" aria-label="${NAMES[k]} iqama, minutes after adhan" hidden>
    </div>`).join('') + `
    <div class="iq-rule iq-rule-def">
      <label for="def-mode">No time known</label>
      <select class="d-select d-select-sm" id="def-mode"><option value="off">Leave as not set</option><option value="on">Minutes after adhan, labelled default</option></select>
      <input class="d-input d-input-sm" type="number" id="def-min" min="0" max="60" step="1" inputmode="numeric" aria-label="Default iqama, minutes after adhan" hidden>
    </div>
    <p class="iq-note">For a prayer with no iqama time above: leave it empty, or show a time a set number of minutes after the adhan, marked “default”.</p>`;
  $('iqama-reset').addEventListener('click', () => { settings.iqama = {}; save(); fillForm(); loadDay(today); });
  $('iqama-form').querySelectorAll('input[type="number"]').forEach(stepper);
  fillForm();
}
function fillForm() {
  $('def-mode').value = settings.defIqama == null ? 'off' : 'on';
  $('def-min').hidden = settings.defIqama == null;
  $('def-min').value = settings.defIqama ?? 10;
  for (const k of PRAYERS) {
    const rule = settings.iqama[k], mode = rule == null ? 'masjid' : rule[0] === '+' ? 'offset' : 'time';
    $(`mode-${k}`).value = mode;
    $(`time-${k}`).hidden = mode !== 'time';
    $(`offset-${k}`).hidden = mode !== 'offset';
    if (mode === 'time') $(`time-${k}`).value = rule.padStart(5, '0');
    if (mode === 'offset') $(`offset-${k}`).value = rule.slice(1);
  }
}
$('iqama-form').addEventListener('submit', (e) => e.preventDefault()); // Enter in a field must not reload the page
$('iqama-form').addEventListener('change', (e) => {
  if (e.target.id === 'def-mode' || e.target.id === 'def-min') {
    const n = Math.round(+$('def-min').value);
    settings.defIqama = $('def-mode').value === 'off' ? null : n >= 0 && n <= 60 ? n : 10;
    save(); fillForm(); loadDay(today);
    return;
  }
  const k = e.target.dataset.k;
  if (!k) return;
  const mode = $(`mode-${k}`).value, row = day.rows.find(r => r.key === k);
  if (mode === 'masjid') delete settings.iqama[k];
  else if (mode === 'time') {
    // start from the time already showing, so switching modes never blanks the row
    const base = row.iqama ?? row.adhan + 15;
    const v = e.target.type === 'time' ? e.target.value : `${String(Math.floor(base / 60) % 24).padStart(2, '0')}:${String(base % 60).padStart(2, '0')}`;
    if (parseHM(v) == null) return;
    settings.iqama[k] = v;
  } else {
    const n = e.target.type === 'number' ? Math.round(+e.target.value) : 15;
    if (!(n >= 0 && n <= 180)) return say('Minutes after adhan must be between 0 and 180.');
    settings.iqama[k] = `+${n}`;
  }
  save();
  fillForm();
  loadDay(today);
});

// Masjids: the ones near here and the ones the person typed in. Opened from the "Iqama from" line and Settings.
const msjSheet = sheet($('msj'));
const msjFocus = () => $('msj-in').querySelector('h2').focus();
const hm12 = (rule) => (rule[0] === '+' ? `+${rule.slice(1)} min` : fmt(parseHM(rule)));
const msjCard = (name, note, times, jumuahList, used, button, extra = '') => `<article class="msj-card"><h3>${esc(name)}</h3><p class="msj-note">${note}</p>`
  + (times ? `<dl class="prs-times">${PRAYERS.map((k, i) => `<div><dt>${NAMES[k]}</dt><dd>${times[i]}</dd></div>`).join('')}</dl>` : '')
  + (jumuahList.length ? `<p class="msj-note">Jumu&rsquo;ah ${jumuahList.join(', ')}</p>` : '')
  + `<p class="msj-acts">${used ? '<strong class="msj-used">In use</strong>' : `<button class="d-btn d-btn-outline" type="button" ${button}>Use these times</button>`}${extra}</p></article>`;
function msjList() {
  const m = nearMasjid(), mine = usedMasjid();
  let html = `<h2 id="msj-title" tabindex="-1">Masjids</h2>`;
  if (m && !masjid.failed) {
    const rows = dayRows({ ...place(), method: settings.method, asr: settings.asr, tune: settings.tune, iqama: {}, useMasjid: true }, today.y, today.m, today.d, masjid).rows;
    html += msjCard(m.name, `Within ${NEAR_MILES} miles · updates itself · IqamaHub is not affiliated with ${esc(m.name)}`, rows.map(r => (r.iqama == null ? '–' : fmt(r.iqama))), jumuahMins().map(fmt),
      !Object.keys(settings.iqama).length, 'data-msj="auto"', `<a class="link-btn" href="${m.site}" target="_blank" rel="noopener noreferrer">Website</a>`);
  } else html += `<p class="msj-note">${m ? `${esc(m.name)}’s times could not be loaded just now.` : `No masjid with automatic times within ${NEAR_MILES} miles of here.`}</p>`;
  html += settings.masjids.map((x, i) => msjCard(x.name, `Typed by you on ${typedOn(x)}${typedOld(x) ? ' · check they are still right' : ''}`,
    PRAYERS.map(k => hm12(x.iqama[k])), x.jumuah.map(t => fmt(parseHM(t))), x === mine, `data-msj="use" data-i="${i}"`,
    `${x.url ? `<a class="link-btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Website</a>` : ''}<button class="d-btn d-btn-outline" type="button" data-msj="edit" data-i="${i}">Edit</button><button class="act-tile act-danger" type="button" data-msj="del" data-i="${i}">Remove</button>`)).join('');
  return html + '<button class="d-btn d-btn-primary" type="button" data-msj="add">Add a masjid</button><button class="d-btn d-btn-outline" type="button" data-msj="close">Close</button>';
}
function msjForm(i) {
  const x = settings.masjids[i];
  const field = (k) => {
    const rule = x?.iqama[k] || '', off = rule[0] === '+';
    return `<div class="iq-rule"><label for="msj-${k}">${NAMES[k]}</label><select class="d-select d-select-sm" data-mode="${k}" aria-label="${NAMES[k]}: how it is set"><option value="time">Fixed time</option><option value="offset"${off ? ' selected' : ''}>Minutes after adhan</option></select>`
      + `<input class="d-input d-input-sm" id="msj-${k}" name="${k}" ${off ? `type="number" min="0" max="180" value="${rule.slice(1)}"` : `type="time" value="${rule && rule.padStart(5, '0')}"`}></div>`;
  };
  return `<h2 id="msj-title" tabindex="-1">${x ? 'Edit masjid' : 'Add a masjid'}</h2>`
    + `<form class="msj-form" id="msj-form" data-i="${x ? i : ''}" novalidate><label class="iq-label" for="msj-name">Name</label><input class="d-input" id="msj-name" maxlength="60" autocomplete="off" value="${esc(x?.name || '')}">`
    + `<label class="iq-label" for="msj-url">Website or iqama page <span class="fb-opt">(optional)</span></label><input class="d-input" id="msj-url" type="url" maxlength="200" placeholder="https://" autocomplete="off" value="${esc(x?.url || '')}">`
    + PRAYERS.map(field).join('')
    + `<div class="iq-rule"><label for="msj-j1">Jumu&rsquo;ah <span class="fb-opt">(optional)</span></label>${[1, 2].map(n => `<input class="d-input d-input-sm" type="time" id="msj-j${n}" name="jumuah" aria-label="Jumu’ah khutbah ${n}" value="${x?.jumuah[n - 1] || ''}">`).join('')}</div>`
    + '<p class="msj-note">Typed times are saved on this device only. They do not change by themselves, so check them when the masjid changes its times.</p>'
    + '<p class="msj-note iq-warn" id="msj-status" role="status"></p><button class="d-btn d-btn-primary" type="submit">Save and use these times</button>'
    + '<button class="d-btn d-btn-outline" type="button" data-msj="ask">Ask for automatic updates</button>'
    + '<p class="msj-note">Asking sends the name and link to IqamaHub. Automatic updates appear only if the site can be read.</p>'
    + '<button class="d-btn d-btn-outline" type="button" data-msj="list">Back</button></form>';
}
function msjShow(html) { $('msj-in').innerHTML = html; msjFocus(); }
function openMasjids() { if (!today) return; msjShow(msjList()); msjSheet.open(); msjFocus(); }
function msjApply(x) { // x: an added masjid, or null for the nearby masjid's own times
  const theirs = settings.alerts.jumuah.times.join();
  if (x?.jumuah.length) settings.alerts.jumuah.times = [...x.jumuah];
  else if (settings.masjids.some(m => m.jumuah.join() === theirs)) settings.alerts.jumuah.times = []; // drop another added masjid's khutbahs
  settings.iqama = x ? { ...x.iqama } : {};
  save(); fillForm(); loadDay(today);
}
$('msj-in').addEventListener('click', (e) => {
  const b = e.target.closest('[data-msj]');
  if (!b) return;
  const i = +b.dataset.i, act = b.dataset.msj;
  if (act === 'close') return msjSheet.close();
  if (act === 'add') return msjShow(msjForm(-1));
  if (act === 'edit') return msjShow(msjForm(i));
  if (act === 'ask') return msjAsk(b);
  if (act === 'auto') msjApply(null);
  if (act === 'use') msjApply(settings.masjids[i]);
  if (act === 'del') {
    const [gone] = settings.masjids.splice(i, 1); // its times stay on the screen until others are chosen
    save(); tick();
    say(`${gone.name} removed.`, { label: 'Undo', fn: () => { settings.masjids.splice(i, 0, gone); save(); tick(); if ($('msj').open) msjShow(msjList()); } });
  }
  msjShow(msjList());
});
$('msj-in').addEventListener('change', (e) => {
  const k = e.target.dataset.mode;
  if (!k) return;
  const inp = $(`msj-${k}`), off = e.target.value === 'offset';
  inp.value = '';
  inp.type = off ? 'number' : 'time';
  if (off) { inp.min = 0; inp.max = 180; inp.value = 10; }
});
$('msj-in').addEventListener('submit', (e) => {
  e.preventDefault();
  const fail = (text, id) => { $('msj-status').textContent = text; $(id).focus(); };
  const iqama = {};
  for (const k of PRAYERS) {
    const inp = $(`msj-${k}`), v = inp.type === 'number' ? (inp.value === '' ? '' : `+${Math.round(+inp.value)}`) : inp.value;
    if (!v) return fail(`Enter the ${NAMES[k]} iqama.`, `msj-${k}`);
    iqama[k] = v;
  }
  if (!$('msj-name').value.trim()) return fail('Enter the masjid’s name.', 'msj-name');
  const url = $('msj-url').value.trim();
  if (url && !/^https?:\/\/\S+$/i.test(url)) return fail('The website must start with https://', 'msj-url');
  const now = new Date(), p2 = (n) => String(n).padStart(2, '0');
  const [x] = cleanMasjids([{ name: $('msj-name').value, url, iqama, jumuah: [$('msj-j1').value, $('msj-j2').value], typed: `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}` }]);
  if (!x) return fail('Minutes after adhan must be between 0 and 180.', 'msj-fajr');
  const at = e.target.dataset.i;
  if (at !== '') settings.masjids[+at] = x;
  else if (settings.masjids.length >= 10) return fail('Ten masjids is the most. Remove one first.', 'msj-name');
  else settings.masjids.push(x);
  msjApply(x);
  msjShow(msjList());
  say(`Iqama times are now from ${x.name}.`, null, true);
});
// Sends the name and link through the feedback form's server, so the owner can see whether that site can be read
async function msjAsk(btn) {
  const name = $('msj-name').value.trim(), url = $('msj-url').value.trim(), status = (t) => { $('msj-status').textContent = t; };
  if (!name || !/^https?:\/\/\S+$/i.test(url)) { status('Enter the masjid’s name and its website first.'); return $(name ? 'msj-url' : 'msj-name').focus(); }
  const fd = new FormData();
  fd.set('kind', 'idea');
  fd.set('message', `Automatic iqama times request\nMasjid: ${name}\nPage: ${url}`);
  btn.disabled = true; status('Sending…');
  try {
    const r = await fetch('/api/feedback', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    status(r.ok ? 'Sent. Type the times too, to use them now.' : j.error || 'It could not be sent. Please try again.');
    if (r.ok) return;
  } catch (e) { status('It could not be sent. Check the internet connection.'); }
  btn.disabled = false;
}
$('clock').addEventListener('click', (e) => { if (e.target.closest('[data-masjids]')) openMasjids(); });
$('msj-open').addEventListener('click', openMasjids);

// Location
function usePlace(pl) {
  settings.place = pl;
  save();
  showAsk();
  $('results').replaceChildren();
  today = null;
  lastSec = null;
  buildForm();
  tick();
  sync(false, true); // the weather here, and the timetable of a masjid that is now near
}
function setPlace(pl) {
  settings.asked = true;
  usePlace(pl);
  const needIqama = !near() && !Object.keys(settings.iqama).length;
  if (needIqama) go('settings', 'iqama');
  say(`Times are now for ${place().name}.${needIqama ? ' Set your masjid’s iqama times here.' : ''}`, null, true);
}
// A GPS fix starts as "Your location"; this site's own server then names the town (it asks OpenStreetMap, nothing is kept).
// If that fails or is slow the name stays as it is. Applied only while the place is still that same fix.
async function nameHere(pl) {
  try {
    const r = await fetch(`/api/place?lat=${pl.lat}&lng=${pl.lng}`, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined });
    if (!r.ok) return;
    const name = (await r.json()).name;
    const cur = settings.place;
    if (typeof name !== 'string' || !name || !cur || cur.lat !== pl.lat || cur.lng !== pl.lng || cur.name !== 'Your location') return;
    settings.place = { ...cur, name: name.slice(0, 80) };
    save();
    showAsk();
    buildForm();
    tick();
  } catch (e) { /* keep "Your location" */ }
}
function locateMe() {
  if (!navigator.geolocation) return say('This browser cannot share a location. Search for your city instead.');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const pl = { lat: +pos.coords.latitude.toFixed(3), lng: +pos.coords.longitude.toFixed(3), zone: DEVICE_ZONE, name: 'Your location' };
      setPlace(pl);
      nameHere(pl);
    },
    () => say('Location was not shared, so nothing changed. Search for your city instead.'));
}
const openLocation = () => { go('settings', 'location'); $('search').focus(); };
$('use-here').addEventListener('click', locateMe);
$('ask-here').addEventListener('click', locateMe);
// Use my approximate location: the same rough guess a new device starts with, taken as chosen
$('use-approx').addEventListener('click', async () => {
  say('Finding your approximate location…');
  const pl = await approxPlace();
  if (!pl) return say('Could not tell where this connection is. Search for your city or use your location instead.');
  delete pl.approx;
  setPlace(pl);
});
$('tour-again').addEventListener('click', () => { go('today'); setTimeout(runTour, 400); });

// Back up and restore (Settings, About): everything set on this device in one file, for another device or after a
// reinstall. Not the downloaded recitations (far too big) nor passing state (dimming, the alert log, cached names).
const BACKUP_KEYS = ['iqama-settings', 'iqama-quran', 'iqama-counts']; // settings; Quran favourites, playlists and place; adhkar counts
$('backup-save').addEventListener('click', () => {
  const data = {};
  for (const k of BACKUP_KEYS) { try { const v = localStorage.getItem(k); if (v != null) data[k] = JSON.parse(v); } catch (e) {} }
  if (data['iqama-settings']?.wall) delete data['iqama-settings'].wall.pin; // the full screen PIN stays on this device
  const date = `${today.y}-${String(today.m).padStart(2, '0')}-${String(today.d).padStart(2, '0')}`; // the day here, as in the file name
  const text = JSON.stringify({ app: 'IqamaHub', v: 1, date, saved: new Date().toISOString(), data }, null, 1);
  const name = `IqamaHub-backup-${date}.json`;
  // the Android app saves it through Android's own Save screen (a WebView cannot download a file the page made)
  if (typeof window.IqamaApp?.saveFile === 'function') { try { window.IqamaApp.saveFile(name, text); return; } catch (e) {} }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  say('Backup saved to your downloads.', null, true);
});
$('backup-load').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = ''; // the same file can be picked again
  if (!file) return;
  let b = null;
  try { b = JSON.parse(await file.text()); } catch (err) {}
  // only our own keys, each a saved object; the app cleans every value again as it loads (settings, Quran store, counts)
  const keys = b?.app === 'IqamaHub' && b.data && typeof b.data === 'object' ? BACKUP_KEYS.filter(k => b.data[k] && typeof b.data[k] === 'object') : [];
  if (!keys.length) return say('That file is not an IqamaHub backup.');
  if (b.v > 1) return say('That backup is from a newer IqamaHub. Update the app, then restore it.');
  say(`Restore the backup from ${typeof b.date === 'string' ? b.date.slice(0, 10) : 'that file'}? It replaces what is set on this device.`, { label: 'Restore', fn: () => {
    try { for (const k of keys) { const v = b.data[k]; if (k === 'iqama-settings') v.wall = { ...v.wall, pin: settings.wall.pin }; /* an older backup's PIN is ignored; this device keeps its own */ localStorage.setItem(k, JSON.stringify(v)); } } catch (err) { return say('The backup could not be restored here.'); }
    location.reload(); // start again with the restored settings (in the Android app, its alerts follow)
  } });
});
$('ask-keep').addEventListener('click', () => { if (settings.place) delete settings.place.approx; settings.asked = true; save(); showAsk(); });
$('ask-search').addEventListener('click', openLocation);
$('change-place').addEventListener('click', openLocation);
initQibla({ openLocation, getFace: () => settings.qiblaFace, onFace: (v) => { settings.qiblaFace = v; save(); } });
initRamadan();
// The banner on Today: confirm an approximate place, offer to change a place nobody has chosen, or ask for one when there is none.
// With no place at all, the times stay hidden (data-noplace) and no alert sounds until one is set.
function showAsk() {
  const pl = settings.place;
  root.toggleAttribute('data-noplace', !pl);
  $('ask').hidden = settings.asked && !!pl;
  $('ask-keep').hidden = !pl;
  $('ask-text').textContent = !pl ? 'Set your location to see the prayer times for where you are.'
    : pl.approx ? `Times for ${pl.name}, from your internet connection. Is that right?`
    : `Times for ${pl.name}. Somewhere else? Set your location for your own adhan times.`;
}
showAsk();
// Not a top-level await: browsers before Chrome 89 (LG TVs up to 2022) cannot read a file that has one, and show a blank page
if (firstRun) approxPlace().then(pl => { if (pl && !settings.place) usePlace(pl); });
// the notice goes once all five are set or it is closed
function showIqamaNote() { $('moved-note').hidden = !settings.iqamaNote || Object.keys(settings.iqama).length >= PRAYERS.length; }
$('moved-set').addEventListener('click', () => go('settings', 'iqama'));
$('moved-ok').addEventListener('click', () => { settings.iqamaNote = false; save(); showIqamaNote(); });

$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('search').value.trim(), list = $('results');
  list.replaceChildren();
  if (q.length < 2) return say('Type at least two letters of a city name.');
  try {
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
    if (!r.ok) throw new Error(r.status);
    const hits = ((await r.json()).results || []).filter(h => Number.isFinite(h.latitude) && Number.isFinite(h.longitude) && typeof h.name === 'string');
    if (!hits.length) return say(`No places found for “${q}”. Try a nearby larger town.`);
    say('');
    for (const h of hits) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'd-btn d-btn-sm';
      b.textContent = [h.name, h.admin1, h.country].filter(v => typeof v === 'string' && v).join(', ');
      b.addEventListener('click', () => setPlace({
        lat: +h.latitude.toFixed(3), lng: +h.longitude.toFixed(3),
        zone: validZone(h.timezone) ? h.timezone : DEVICE_ZONE,
        name: [h.name, typeof h.admin1 === 'string' ? h.admin1 : h.country].filter(Boolean).join(', ').slice(0, 80),
      }));
      const li = document.createElement('li');
      li.append(b);
      list.append(li);
    }
  } catch (err) {
    say('Could not search places. Check your connection and try again.');
  }
});

// Calculation method
fillSelect('method', Object.fromEntries(Object.entries(CalculationMethods).map(([id, m]) => [id, m.name])), settings.method);
$('asr').value = settings.asr === 'Hanafi' ? 'Hanafi' : 'Standard';
const recalc = () => { save(); today = null; tick(); };
$('method').addEventListener('change', () => { settings.method = $('method').value; recalc(); });
$('asr').addEventListener('change', () => { settings.asr = $('asr').value; recalc(); });
// Adhan time offsets and the Hijri day shift
// Each prayer: − and + round its minutes (controls.js stepper; the number can still be typed)
$('tune-form').innerHTML = PRAYERS.map(k => `<div class="tune-row"><span id="tune-${k}">${NAMES[k]}</span>`
  + `<input class="d-input d-input-sm" type="number" inputmode="numeric" min="-30" max="30" step="1" data-k="${k}" value="${settings.tune[k]}" aria-label="${NAMES[k]} adhan, minutes earlier or later">`
  + '<small>min</small></div>').join('');
$('tune-form').querySelectorAll('input').forEach(stepper);
paintTune();
$('tune-form').addEventListener('submit', (e) => e.preventDefault());
$('tune-form').addEventListener('change', (e) => {
  const k = e.target.dataset.k, v = Math.round(+e.target.value);
  if (!k) return;
  settings.tune = cleanTune({ ...settings.tune, [k]: Number.isFinite(v) ? Math.max(-30, Math.min(30, v)) : 0 });
  e.target.value = settings.tune[k];
  paintTune();
  recalc();
});
const showTune = () => { $('tune-form').querySelectorAll('input').forEach(i => { i.value = settings.tune[i.dataset.k] ?? 0; }); paintTune(); };
function paintTune() { const n = PRAYERS.filter(k => settings.tune[k]).length; $('tune-sum').textContent = n ? `${n} changed` : 'No changes'; }
$('tune-reset').addEventListener('click', () => {
  const before = settings.tune;
  settings.tune = cleanTune({}); showTune(); recalc();
  say('Every prayer is back to 0 minutes.', { label: 'Undo', fn: () => { settings.tune = before; showTune(); recalc(); } });
});
$('hijri-shift').value = String(settings.hijriShift);
$('hijri-shift').addEventListener('change', () => { settings.hijriShift = +$('hijri-shift').value; recalc(); });
$('set-hijri-maghrib').checked = settings.hijriMaghrib;
$('set-hijri-maghrib').addEventListener('change', () => { settings.hijriMaghrib = $('set-hijri-maghrib').checked; recalc(); });
$('set-ramadan').checked = settings.ramadan;
$('set-ramadan-card').checked = settings.ramadanCard;
$('set-ramadan-card').addEventListener('change', () => { settings.ramadanCard = $('set-ramadan-card').checked; save(); });
$('set-ramadan').addEventListener('change', () => { settings.ramadan = $('set-ramadan').checked; recalc(); });
$('set-shawwal').checked = settings.shawwal;
$('set-shawwal').addEventListener('change', () => { settings.shawwal = $('set-shawwal').checked; save(); tick(); });
$('set-suhoor').value = settings.suhoor;
$('set-imsak').value = settings.imsak;
const suhoorBox = () => { $('set-imsak-box').hidden = settings.suhoor !== 'imsak'; };
suhoorBox();
$('set-suhoor').addEventListener('change', () => { settings.suhoor = $('set-suhoor').value; suhoorBox(); recalc(); });
$('set-imsak').addEventListener('change', () => {
  const n = Math.round(+$('set-imsak').value);
  if (n >= 1 && n <= 30) settings.imsak = n; else { say('Imsak must be 1 to 30 minutes before Fajr.'); $('set-imsak').value = settings.imsak; }
  recalc();
});
stepper($('set-imsak'));
$('set-taraweeh').value = settings.taraweeh;
$('set-khatm').value = String(settings.khatm);
$('set-taraweeh').addEventListener('change', () => {
  const n = Math.round(+$('set-taraweeh').value);
  if (n >= 0 && n <= 120) settings.taraweeh = n; else { say('Taraweeh must be 0 to 120 minutes after the Isha iqama.'); $('set-taraweeh').value = settings.taraweeh; }
  save(); if (tab === 'ramadan') route();
});
$('set-khatm').addEventListener('change', () => { settings.khatm = +$('set-khatm').value; save(); });
stepper($('set-taraweeh'));

// Clock style and theme
// decorative swatches: the theme's dark paper beside its accent
const SWATCH = { paper: ['#F3EDE1', '#1C1914'], rounded: ['#DDE7EE', '#1C1914'], liquid: ['#D4EEE6', '#0B1418'], eink: ['#F4F2EC', '#3A3A3A'], hand: ['#F6F1E4', '#24345C'], contrast: ['#FFFFFF', '#000000'] }; // each look's paper and ink, for its preview
// small line drawings of the six clock styles for the picker (decorative: the names are the labels)
const T = (body) => `<svg viewBox="0 0 64 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">${body}</svg>`;
const CK_THUMB = {
  board: T('<path d="M4 6h56M4 34h56M4 22h56" stroke-width="1"/><path d="M6 10h20M38 10h16M38 15h10"/><path d="M8 26h8M22 26h8M36 26h8M50 26h8" stroke-width="2.2"/>'),
  dial: T('<circle cx="32" cy="20" r="15"/><path d="M32 5v4M47 20h-4M32 35v-4M17 20h4"/><path d="M32 20l7-5" stroke-width="2"/>'),
  analog: T('<circle cx="32" cy="20" r="15"/><path d="M32 20V10M32 20l8 4" stroke-width="2"/>'),
  sun: T('<path d="M6 32h52"/><path d="M10 32a22 22 0 0 1 44 0"/><circle cx="40" cy="14" r="3" fill="currentColor"/>'),
  timeline: T('<path d="M16 5v30"/><circle cx="16" cy="9" r="2"/><circle cx="16" cy="20" r="2"/><circle cx="16" cy="31" r="2"/><path d="M24 9h24M24 20h18M24 31h22"/>'),
  bedside: T('<path d="M12 12h8M26 12h8M42 12h8" stroke-width="3"/><path d="M12 28h40" stroke-width="1"/>'),
};
function fillPicker(id, map, current, label, onPick) {
  const box = $(id);
  box.innerHTML = Object.entries(map).map(([k, name]) => `<button type="button" role="radio" data-v="${k}" aria-checked="${k === current}" ${label(k, name)}</button>`).join('');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    box.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b));
    onPick(b.dataset.v);
  });
}
fillPicker('clock-style', CLOCKS, settings.clock, (k, name) => `class="ck-opt">${CK_THUMB[k] || ''}<span>${name}</span>`, (v) => { settings.clock = v; save(); applyLook(); tick(); });
fillPicker('palette', LOOKS, settings.look, (k, name) => `class="swatch" style="--a:${SWATCH[k][0]};--b:${SWATCH[k][1]}" aria-label="${name}"><i class="sw-chip" aria-hidden="true">2:10</i><span>${name}</span>`, (v) => { settings.look = v; save(); applyLook(); $('bg-group').hidden = !hasSky(v); $('look-name').textContent = LOOKS[v]; });
$('look-name').textContent = LOOKS[settings.look];
// Brightness: the button in the top bar and in full screen steps through the four levels; Settings has the sliders and Auto
function syncDim() {
  const dim = Number(root.dataset.dim) || 0, name = DIM_NAMES[dim];
  for (const id of ['dim-btn', 'dx-dim']) {
    const b = $(id);
    if (!b) continue;
    b.querySelector('.dim-label').textContent = `Brightness: ${name}`;
    b.dataset.level = String(dim);
    b.setAttribute('aria-label', `Brightness: ${name}. Tap for ${DIM_NAMES[(dim + 1) % 4].toLowerCase()}`);
  }
  if (!$('set-dim')) return;
  const same = settings.autoDim === 'off', start = settings.nightStart === 'maghrib' ? 'Maghrib' : 'Isha';
  $('set-dim').value = String(settings.level); $('set-dim-out').textContent = DIM_NAMES[settings.level]; $('set-dim').setAttribute('aria-valuetext', DIM_NAMES[settings.level]); $('set-dim').dispatchEvent(new Event('change')); // the fill and its label follow
  $('set-night').value = same ? 'same' : String(settings.nightLevel);
  document.querySelectorAll('input[name="nightstart"]').forEach(r => { r.checked = r.value === settings.nightStart; });
  $('night-row').hidden = same;
  const day = DIM_NAMES[settings.level], nightName = DIM_NAMES[settings.nightLevel].toLowerCase();
  $('dim-note').textContent = (same ? `${day} all the time.` : `${day} from sunrise; ${settings.nightLevel === 4 ? 'black, with no light,' : nightName} from ${start} until sunrise.`)
    + (settings.nightLevel === 4 && !same ? ' A tap shows the times for 30 seconds.' : '')
    + (dimOverride ? ' The Brightness button’s change holds until the next switch.' : '');
}
for (const id of ['dim-btn', 'dx-dim']) $(id)?.addEventListener('click', () => setDim(((Number(root.dataset.dim) || 0) + 1) % 4));
// Settings: By day (the day's level), At night (Same as day, Soft, Dim, Darkest or Black) and Night starts (Maghrib or Isha)
$('set-dim').addEventListener('input', () => { settings.level = +$('set-dim').value; save(); if (dimOverride && !dimOverride.night) dimOverride = null; applyLook(); });
$('set-night').addEventListener('change', () => {
  const v = $('set-night').value;
  if (v === 'same') settings.autoDim = 'off';
  else { settings.nightLevel = +v; settings.autoDim = settings.nightStart; }
  dimOverride = null; save(); applyLook();
});
document.querySelectorAll('input[name="nightstart"]').forEach(r => r.addEventListener('change', () => {
  settings.nightStart = r.value;
  if (settings.autoDim !== 'off') settings.autoDim = r.value;
  dimOverride = null; save(); applyLook();
}));
// The black cover: a tap or key on it only wakes the times (the same tap never reaches a button below); any other
// touch or key while the times show keeps them up for another 30 s
// (caught at the window, as full screen draws its own copy of the cover, above everything)
let wakeTap = false;
addEventListener('pointerdown', (e) => { wakeTap = root.dataset.black === '1'; if (wakeTap) { e.preventDefault(); e.stopPropagation(); } else wakeUntil = Date.now() + WAKE_MS; }, true);
addEventListener('pointerup', (e) => { if (wakeTap) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('click', (e) => { if (wakeTap || root.dataset.black === '1') { e.preventDefault(); e.stopPropagation(); wakeTap = false; wake(); } }, true);
addEventListener('keydown', (e) => { if (root.dataset.black === '1') { e.preventDefault(); e.stopPropagation(); wake(); } else wakeUntil = Date.now() + WAKE_MS; }, true);
syncDim();

// The mark follows the countdown to the next prayer, as the bar under it does: the ring in the side bar, the browser tab's
// icon (redrawn as an SVG only when the ring moves a whole percent) and the tab's title ("Isha in 12 min · IqamaHub").
// Browsers that cannot show an SVG icon keep favicon-32.png.
const FAV_LINK = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
// The browser tab's icon counts down to the next adhan or iqama: in the last hour a green ring that empties with the minutes
// left written inside; before that, the hours left as a small number. Redrawn when the minute changes.
let favMins = 0;
const favSvg = (mins) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#F3EDE1"/>'
  + '<circle cx="16" cy="16" r="12" fill="none" stroke="#CFC4AE" stroke-width="3.5"/>'
  + (mins <= 60
    ? `<circle cx="16" cy="16" r="12" fill="none" stroke="#1B6B52" stroke-width="3.5" stroke-linecap="round" pathLength="60" stroke-dasharray="${mins} 60" transform="rotate(-90 16 16)"/>`
      + `<text x="16" y="16" dy=".36em" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="${mins > 9 ? 12 : 14}" fill="#1C1914">${mins}</text>`
    : `<text x="16" y="16" dy=".36em" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="600" font-size="10" fill="#1C1914">${Math.floor(mins / 60)}h</text>`)
  + '</svg>';
// It comes alive only when it matters (styles.css): near (the last 15 minutes before an adhan or iqama, as the countdown's
// highlight), arrived (the event just came: the ring closes and the dot pops for a moment), and a sweep when the screen is
// opened or touched after a quiet minute. Otherwise it only fills.
const MARK = document.querySelector('.brand-link');
let markPct = -1, markTitle = '', markEv = '', markHold = 0, markSwept = 0;
const markTip = (pct) => { const a = pct / 50 * Math.PI; return [16 + 12 * Math.sin(a), 16 - 12 * Math.cos(a)]; };
function markClass(name, ms) { if (!MARK) return; MARK.classList.remove(name); void MARK.offsetWidth; MARK.classList.add(name); setTimeout(() => MARK.classList.remove(name), ms); }
function sweepMark() { if (Date.now() - markSwept < 60e3) return; markSwept = Date.now(); markClass('is-sweep', 1100); }
for (const t of ['pointerdown', 'keydown']) addEventListener(t, sweepMark, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sweepMark(); });
MARK?.addEventListener('click', () => { if (location.hash === '#today') document.querySelector('.view')?.scrollTo({ top: 0, behavior: 'smooth' }); }); // already on Today: back to its top
function paintMark(f, ev, left, rows) {
  const key = `${ev.key}|${ev.kind}|${ev.at}`;
  if (markEv && key !== markEv) { markHold = Date.now() + 2600; markPct = -1; markClass('is-arrived', 2600); } // the last event has just come
  if (!markEv) sweepMark(); // the page has just opened
  markEv = key;
  MARK?.classList.toggle('is-near', left < 900 && ev.key !== 'sunrise' && Date.now() >= markHold);
  const pct = Date.now() < markHold ? 100 : Math.round(f * 100); // held full while the dot pops
  if (pct !== markPct) {
    markPct = pct;
    const [x, y] = markTip(pct);
    document.querySelectorAll('.mk-ring').forEach(el => el.setAttribute('stroke-dashoffset', String(100 - pct)));
    document.querySelectorAll('.mk-tip, .mk-rip').forEach(el => { el.setAttribute('cx', x.toFixed(2)); el.setAttribute('cy', y.toFixed(2)); });
  }
  const mins = Math.max(1, Math.ceil(left / 60)), span = mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
  if (FAV_LINK && mins !== favMins) { favMins = mins; FAV_LINK.href = `data:image/svg+xml,${encodeURIComponent(favSvg(mins))}`; }
  const khutbah = ev.kind === 'iqama' && rows.find(r => r.key === ev.key)?.jumuah?.length;
  const name = ev.key === 'sunrise' ? 'Sunrise' : khutbah ? 'Khutbah' : `${NAMES[ev.key]}${ev.kind === 'iqama' ? ' iqama' : ''}`;
  const title = `${name} in ${span} · IqamaHub`;
  if (title !== markTitle) document.title = markTitle = title;
}

// Weather, for the header, the backdrop and the Weather panel; the page works the same without it
let wxReq = 0;
async function loadWeather() {
  if (!placeKnown()) { if (wxLoading) { wxLoading = false; renderWeather(); } return; }
  const { lat, lng } = place(), n = ++wxReq;
  let w = null;
  const warnReq = fetchAlerts(lat, lng); // official warnings, fetched alongside; [] outside the US or on any failure
  try { w = await fetchWeather(lat, lng, settings.units); } catch (e) {}
  const a = await warnReq;
  if (n !== wxReq) return; // a newer request (new place or units) has started; this answer is stale
  const first = wxLoading && !!w;
  weather = w;
  alerts = a;
  wxLoading = false;
  renderWeather();
  if (first) fade($('wx-body')); // the real weather fades in over where the placeholders were
  tick();
}
function prayerMarks() {
  if (!day) return [];
  const nowMin = clock(new Date(), place().zone).sec / 60;
  return day.rows.map((r, i) => (r.adhan >= nowMin ? { name: NAMES[r.key], min: r.adhan, today: true } : { name: NAMES[r.key], min: tomorrow.rows[i].adhan, today: false }));
}
// Under the time in the times-only full screen: temperature, a line about the next two days, then one row of details.
// One line of weather for the full screen sheet: now, today's high and low, and the chance of rain
// The warning line at the top of the sheet: the most serious warning in force, when it ends, and how many more
function warnLine() {
  const [a, ...more] = alerts;
  if (!a) return null;
  return { event: a.event, until: untilText(a.until, new Date(), place().zone), more: more.length, sender: a.sender };
}
// The weather at the next prayer (or sunrise) for the countdown: { name, temp, words, pop } or null
function wxAt(ev, rows) {
  if (!weather || !weather.hours?.length) return null;
  const w = prayerWeather(weather.hours, ev.at);
  if (!w) return null;
  const row = ev.at >= 1440 ? null : rows.find(r => r.key === ev.key);
  return { ...w, name: ev.key === 'sunrise' ? 'sunrise' : row?.jumuah ? 'Jumu’ah' : NAMES[ev.key] };
}
// The weather right now for the block under the clock: { temp, unit, words, hi, lo, pop } or null
function wxNow() {
  const w = weather;
  if (!w || w.temp == null) return null;
  const r = v => (v == null ? null : Math.round(v)), rain = w.today.pop ?? w.pop;
  return { temp: r(w.temp), unit: settings.units, words: w.label ? w.label.toLowerCase() : '', hi: r(w.today.max), lo: r(w.today.min), pop: r(rain) };
}
// What the card in the times-only full screen shows instead of the current prayer: after sunrise until Dhuhr (rest of today or a morning dua)
// and, with duas chosen, from Maghrib until Isha (an evening dua). null keeps the current prayer.
// shortcut: the dua changes every 3 minutes by itself and by one more on each tap on the card.
let duaTap = 0;
function dxCardFor(nowMin) {
  const w = cardWindow(nowMin, day.rows, day.sunrise);
  if (!w) return null;
  if (settings.dxCard === 'duas' && settings.adhkar && SETS[w].items[0].ar) { // the text has loaded
    const set = SETS[w], n = set.items.length, i = (((Math.floor(nowMin / 3) + duaTap) % n) + n) % n; // duaTap goes negative on a swipe back
    return { kind: 'dua', title: set.title, item: set.items[i], pos: `${i + 1} / ${set.items.length}` };
  }
  return w === 'morning' ? { kind: 'rest' } : null;
}
$('dx-small').addEventListener('click', (e) => { if (e.target.closest('[data-dua]')) { duaTap++; tick(); } });
for (const id of ['clock', 'dx-small', 'dx-clock']) {
  $(id).addEventListener('click', timesTap);
  $(id).addEventListener('click', (e) => { if (e.target.closest('[data-say]')) sayNext(); });
}
// the same card also swipes: left for the next dua, right for the one before (round and round)
onSwipe($('dx-small'), (dir) => { duaTap += dir; tick(); const c = $('dx-small').querySelector('[data-dua]'); if (c) slideIn(c, dir); }, (t) => !!t.closest('[data-dua]'));
// Official warnings at the top of the Weather tab: each one's name and end time, opening to the full NWS text
function warningsHtml() {
  if (!alerts.length) return '';
  const now = new Date(), zone = place().zone;
  return `<div class="wx-warns" role="region" aria-label="Weather warnings">${alerts.map(a => `<details class="wx-warn"><summary><b>${esc(a.event)}</b> <span>${esc(untilText(a.until, now, zone))}</span></summary>`
    + `${a.text ? `<p>${esc(a.text)}</p>` : ''}${a.todo ? `<p><b>What to do:</b> ${esc(a.todo)}</p>` : ''}<small>${esc(a.sender)}</small></details>`).join('')}</div>`;
}
// Grey shapes where the weather will be (icon, temperature, two lines, a row of hours), shown only until the first weather arrives
const WX_WAIT = '<div class="wx-skel" aria-hidden="true"><i class="sk-ic"></i><i class="sk-t"></i><i class="sk-l"></i><i class="sk-l sk-s"></i>'
  + '<div class="sk-row"><i></i><i></i><i></i><i></i><i></i><i></i></div></div><p class="iq-note">Loading the weather…</p>';
function renderWeather() {
  const u = settings.units, w = weather;
  $('weather').hidden = !w;
  $('weather').textContent = w ? `${Math.round(w.temp)}°${u}${w.label ? `, ${w.label.toLowerCase()}` : ''}` : '';
  $('wx-body').innerHTML = warningsHtml() + (w ? weatherHtml(w, u, prayerMarks()) : wxLoading ? WX_WAIT : '<p class="iq-note">Weather is not available right now. The page tries again every 15 minutes.</p>');
  $('wx-updated').textContent = w && w.at != null ? `Updated ${fmt(w.at)} local time. Weather and air quality from Open-Meteo.` : '';
  document.querySelectorAll('[data-unit]').forEach(b => b.setAttribute('aria-pressed', b.dataset.unit === u));
}
$('weather').addEventListener('click', () => go('weather'));
// A tap on the weather under the clock on Today opens the Weather tab. The clock is drawn again every second, which can replace the
// pressed element between finger down and up and so swallow a click: the tap is read from the pointer instead. (Keyboards use the Weather tab.)
let wxArmed = false;
$('clock').addEventListener('pointerdown', (e) => { wxArmed = e.target.closest('[data-go]')?.dataset.go || false; }); // the weather line, warnings and the month link
// The board is redrawn every second; a keyboard user on one of its buttons keeps focus on the new copy
function redraw(el, html) {
  const f = document.activeElement, key = f && el.contains(f) ? ['data-swap', 'data-bell', 'data-times', 'data-say'].find(k => f.hasAttribute(k)) : null;
  const t = document.createElement('template');
  t.innerHTML = html;
  patch(el, t.content);
  fitBoard(el);
  if (key) el.querySelector(key === 'data-bell' ? `[data-bell="${f.dataset.bell}"]` : `button[${key}]`)?.focus({ preventScroll: true });
}
// On a short screen (a phone on its side, a small window, a warning line taking room) the clock and the next prayer can
// be taller than their share of the board and run into the timetable. Then the two scale down together (zoom, as the
// full screen view does), in 5% steps to no less than 60%, and grow back once there is room. --fit lives on the
// container, which outlives the redraws; the steps are read and undone before the frame is painted.
function fitBoard(el) {
  const mid = el.querySelector('.sh-mid');
  if (!mid) return;
  const board = mid.parentElement, over = () => mid.scrollHeight - mid.clientHeight > 1 || board.scrollHeight - board.clientHeight > 1; // Rounded gives the cards their full height, so the board itself overflows instead
  let fit = +el.style.getPropertyValue('--fit') || 1;
  const set = (v) => { fit = Math.round(v * 100) / 100; el.style.setProperty('--fit', fit); };
  el.classList.remove('sh-grow'); // measured at the board's own height first
  if (over()) { while (over() && fit > 0.6) set(fit - 0.05); el.classList.toggle('sh-grow', over()); return; } // still too tall at 60%: Rounded lets the sheet grow and the page scroll, so nothing spills out of it
  while (fit < 1) { set(fit + 0.05); if (over()) { set(fit - 0.05); return; } }
}
// The larger number on the board: Automatic is the countdown on smaller screens (phones, 7-inch tablets: under 1280
// by 720) and the clock on bigger screens. The Bigger clock/countdown button swaps it.
const BIG_HOSTS = ['clock', 'dx-clock', 'dx-small'];
const smallBoard = matchMedia('(max-width: 79.99rem), (max-height: 44.99rem)');
const bigAuto = () => (smallBoard.matches ? 'count' : 'time');
const bigNow = () => (settings.big === 'time' || settings.big === 'count' ? settings.big : bigAuto());
function swapBig() {
  const next = bigNow() === 'count' ? 'time' : 'count';
  settings.big = next === bigAuto() ? 'auto' : next; // swapping back to this screen's usual returns to Automatic
  save(); $('set-big').value = settings.big;
  tick();
  if (displayOpen && !timesLayout()) fitDisplay();
  // a quiet cross-fade with a 4px settle, on the container (it outlives the redraws); under reduce motion, the fade only
  for (const id of BIG_HOSTS) if ($(id).offsetParent) animate($(id), { opacity: [0, 1], transform: ['translateY(4px)', 'none'] }, { duration: 0.3, ease: [0.2, 0, 0, 1] }); // transform, not translate: burn-in care owns translate
}
for (const id of BIG_HOSTS) {
  let armed = false;
  $(id).addEventListener('pointerdown', (e) => { armed = !!e.target.closest('[data-swap]'); });
  $(id).addEventListener('pointerup', (e) => { if (armed && e.target.closest('[data-swap]')) swapBig(); armed = false; });
  $(id).addEventListener('click', (e) => { if (e.detail === 0 && e.target.closest('[data-swap]')) swapBig(); });
}
// The Weather tab's sky is a band behind the current weather that scrolls away with it (styles.css reads --sky-y)
// and ends just below it (--wx-band: where the current weather ends, measured as the weather is drawn)
$('tab-weather').addEventListener('scroll', () => root.style.setProperty('--sky-y', `${$('tab-weather').scrollTop}px`), { passive: true });
function wxBand() {
  const nowEl = onWeather() && $('wx-body').querySelector('.wx-now');
  if (!nowEl) return;
  const end = Math.round(nowEl.getBoundingClientRect().bottom + $('tab-weather').scrollTop + 12);
  if (root.style.getPropertyValue('--wx-band') !== `${end}px`) root.style.setProperty('--wx-band', `${end}px`);
}
// The bell beside each prayer on the board: its alerts at a glance; a tap opens that prayer's card under Adhan and alerts
const bellsNow = () => Object.fromEntries(ALERT_KEYS.map(k => [k, bellState(settings.alerts[k], settings.muted, k === 'jumuah' || k === 'eid')]));
function openAlertCard(k) {
  const card = $(`al-${k}-card`);
  if (card) card.querySelector('.al-open').checked = true;
  // the screen changes with the address (route), so scroll and focus once it is showing
  const show = () => requestAnimationFrame(() => { card?.scrollIntoView({ block: 'start' }); $(`al-${k}-on`)?.focus({ preventScroll: true }); });
  if (location.hash.slice(1) !== 'settings') addEventListener('hashchange', show, { once: true });
  go('settings', 'alerts');
  if (location.hash.slice(1) === 'settings' && !card?.matches(':focus-within')) show();
}

// One prayer's sheet: a tap on its bell or anywhere in its column on Today (OK on the bell with a TV remote).
// Its adhan and iqama times (khutbahs for Jumu'ah), the weather then, its alerts and its adhan offset; the sounds and
// the khutbah times stay under Settings, Adhan and alerts ("More alert settings"). A sheet on phones, a card elsewhere.
const prsSheet = sheet($('prs'));
let prsKey = null, prsAhead = false;
const PRS_PARTS = { adhan: 'At adhan', before: 'Before adhan', iqama: 'Before iqama' };
const wxWords = (w) => (w ? `${Math.round(w.temp)}°${settings.units}${w.words ? `, ${w.words}` : ''}${w.pop != null ? ` (${Math.round(w.pop)}% chance)` : ''}` : '');
function prsTimes(k) {
  const rows = prsAhead ? tomorrow.rows : day.rows, r = rows.find(x => x.key === (k === 'jumuah' ? 'dhuhr' : k));
  if (!r) return '';
  const cell = (label, v) => `<div><dt>${label}</dt><dd>${v}</dd></div>`;
  const iq = r.iqama == null ? 'not set' : r.iqama === r.adhan && !r.def ? 'on time' : `${fmt(r.iqama)}${r.def ? ' (default)' : ''}`;
  const list = k === 'jumuah' ? shownJumuah() : [];
  const times = k === 'jumuah'
    ? cell(list.length > 1 ? 'Khutbahs' : 'Khutbah', list.length ? list.map(fmt).join('<br>') : 'not set')
    : cell('Adhan', fmt(r.adhan)) + cell('Iqama', iq);
  const w = wxFor(r.adhan + (prsAhead ? 1440 : 0));
  const early = k !== 'jumuah' && r.own && r.iqama != null && r.iqama < r.adhan ? '<p class="prs-warn" role="status">This iqama is before the adhan. Check the time below.</p>' : '';
  return `<dl class="prs-times">${times}</dl>${early}${w ? `<p class="prs-wx">Weather at ${k === 'jumuah' ? 'Dhuhr' : 'adhan'}: ${wxWords(w)}</p>` : ''}`;
}
function prsBody(k) {
  const a = settings.alerts[k], name = k === 'jumuah' ? 'Jumu’ah' : NAMES[k];
  const step = (part, label) => `<div class="al-row prs-row" data-part="${part}"><input class="tick" type="checkbox" id="prs-${part}-on" data-f="${part}-on"${a[part].on ? ' checked' : ''}>`
    + `<label for="prs-${part}-on">${label}</label>`
    + (part === 'adhan' ? `<small class="prs-snd">${soundName(a.adhan.type)}</small>` : `<span class="al-min"><input class="d-input d-input-sm" type="number" data-f="${part}-min" min="1" max="60" step="1" inputmode="numeric" value="${a[part].min}" aria-label="${name}, ${label.toLowerCase()}, minutes"><small>min</small></span>`)
    + '</div>';
  const steps = k === 'jumuah' ? step('before', 'Before khutbah') : Object.entries(PRS_PARTS).map(([p, l]) => step(p, l)).join('');
  const tune = k === 'jumuah' ? '' : `<div class="prs-sec" role="group" aria-labelledby="prs-tune-h"><h3 class="iq-label" id="prs-tune-h">Adhan time</h3>`
    + `<div class="al-row prs-row"><label for="prs-tune">Earlier or later</label><input class="d-input d-input-sm" type="number" id="prs-tune" data-f="tune" min="-30" max="30" step="1" inputmode="numeric" value="${settings.tune[k]}" aria-label="${name} adhan, minutes earlier or later"><small>min</small></div>`
    + '<p class="prs-note">Moves this prayer’s adhan on this screen, if your masjid calls it at a different time.</p></div>';
  // an iqama you set yourself (Settings, Iqama) can be changed here; a masjid's time cannot. Same saved rule, so the two never disagree.
  const rule = k === 'jumuah' ? null : settings.iqama[k];
  const iqSec = rule == null ? '' : `<div class="prs-sec" role="group" aria-labelledby="prs-iq-h"><h3 class="iq-label" id="prs-iq-h">Iqama time</h3>`
    + (rule[0] === '+'
      ? `<div class="al-row prs-row"><label for="prs-iq">After adhan</label><input class="d-input d-input-sm" type="number" id="prs-iq" data-f="iq-off" min="0" max="180" step="1" inputmode="numeric" value="${rule.slice(1)}" aria-label="${name} iqama, minutes after adhan"><small>min</small></div>`
      : `<div class="al-row prs-row"><label for="prs-iq">Set to</label><input class="d-input d-input-sm" type="time" id="prs-iq" data-f="iq-time" value="${rule.padStart(5, '0')}" aria-label="${name} iqama time"></div>`)
    + '<p class="prs-note">Used every day. Same as Settings, Iqama.</p></div>';
  return `<header class="prs-head"><h2 id="prs-title">${name} <span class="prs-ar" lang="ar">${k === 'jumuah' ? AR_JUM : AR[k]}</span></h2>${prsAhead ? '<p class="prs-day">Tomorrow</p>' : ''}</header>`
    + `<div id="prs-when">${prsTimes(k)}</div>`
    + `<div class="prs-sec" role="group" aria-labelledby="prs-al-h"><div class="prs-al"><h3 class="iq-label" id="prs-al-h">Alerts</h3><input class="d-toggle d-toggle-success" type="checkbox" role="switch" id="prs-on" data-f="on" aria-label="${name} alerts"${a.on ? ' checked' : ''}></div>${steps}</div>`
    + iqSec
    + tune
    + `<div class="prs-foot"><button class="act-tile" type="button" data-more aria-label="More alert settings">${icon('bell')}<span>More settings</span></button><button class="act-tile act-main" type="button" data-close>${icon('check')}<span>Done</span></button></div>`;
}
function prsSync() {
  const k = prsKey, a = settings.alerts[k], box = $('prs-in');
  box.querySelectorAll('[data-part] input').forEach(el => {
    const part = el.closest('[data-part]').dataset.part;
    el.disabled = !a.on || (el.type !== 'checkbox' && !a[part].on);
  });
  box.querySelectorAll('[data-part] .stp-btn').forEach(b => { b.disabled = b.parentElement.querySelector('input').disabled; });
  box.classList.toggle('is-off', !a.on);
}
function openPrayer(k) {
  if (!ALERT_KEYS.includes(k)) return;
  prsKey = k; prsAhead = ahead || peekUntil > Date.now();
  const box = $('prs-in');
  box.innerHTML = prsBody(k);
  box.prepend(prsSheet.grab);
  box.querySelectorAll('input[type="number"]').forEach(stepper);
  prsSync();
  prsSheet.open();
  $('prs-on').focus({ preventScroll: true });
}
$('prs-in').addEventListener('change', (e) => {
  const f = e.target.dataset.f, k = prsKey;
  if (!f || !k) return;
  if (f === 'tune') {
    const v = Math.round(+e.target.value);
    settings.tune = cleanTune({ ...settings.tune, [k]: Number.isFinite(v) ? Math.max(-30, Math.min(30, v)) : 0 });
    e.target.value = settings.tune[k];
    paintTune();
    const other = $('tune-form').querySelector(`[data-k="${k}"]`);
    if (other) other.value = settings.tune[k];
    recalc();
    $('prs-when').innerHTML = prsTimes(k);
    return;
  }
  if (f === 'iq-time' || f === 'iq-off') {
    const old = settings.iqama[k], n = Math.round(+e.target.value);
    if (f === 'iq-time' ? parseHM(e.target.value) == null : !(e.target.value !== '' && n >= 0 && n <= 180)) {
      if (f === 'iq-off') say('Minutes after adhan must be between 0 and 180.');
      e.target.value = f === 'iq-off' ? old.slice(1) : old.padStart(5, '0');
      return;
    }
    settings.iqama[k] = f === 'iq-time' ? e.target.value : `+${n}`;
    save(); fillForm(); loadDay(today);
    $('prs-when').innerHTML = prsTimes(k);
    return;
  }
  const a = JSON.parse(JSON.stringify(settings.alerts[k])), [part, what] = f.split('-');
  if (f === 'on') a.on = e.target.checked;
  else if (what === 'on') a[part].on = e.target.checked;
  else {
    const n = Math.round(+e.target.value);
    if (n >= 1 && n <= 60) a[part].min = n;
    else { say('Alert minutes must be between 1 and 60.'); e.target.value = a[part].min; }
  }
  settings.alerts[k] = cleanAlert(k, a);
  save();
  buildAlerts(); // Settings, Adhan and alerts shows the same
  prsSync();
  tick(); // the bell on the board
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (err) {}
});
$('prs-in').addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) return prsSheet.close();
  if (!e.target.closest('[data-more]')) return;
  // the sheet's history step goes back first, then Settings opens on top of Today
  const k = prsKey;
  prsNext = () => openAlertCard(k);
  prsSheet.close();
});
// Once the sheet and its history step have gone (popstate, or a moment when there was none): Settings for "More alert
// settings", otherwise back to the bell it came from (the board is redrawn every second, so the old button is gone)
let prsNext = null;
$('prs').addEventListener('close', () => {
  const k = prsKey, next = prsNext;
  prsNext = null;
  let ran = false;
  const run = () => {
    if (ran) return;
    ran = true; removeEventListener('popstate', run);
    requestAnimationFrame(() => (next ? next() : $('clock').querySelector(`[data-bell="${k}"]`)?.focus({ preventScroll: true })));
  };
  addEventListener('popstate', run);
  setTimeout(run, 400);
});
// Read from the pointer (pointerdown and pointerup on the same prayer: the cell is redrawn between them), and from OK or Enter on the bell (detail 0)
let prArmed = null, prAt = [0, 0];
const prOf = (e) => { const el = e.target.closest('[data-bell], [data-pr]'); return el ? el.dataset.bell || el.dataset.pr : null; };
$('clock').addEventListener('pointerdown', (e) => { prArmed = e.button > 0 ? null : prOf(e); prAt = [e.clientX, e.clientY]; });
$('clock').addEventListener('pointerup', (e) => { const k = prOf(e), still = Math.hypot(e.clientX - prAt[0], e.clientY - prAt[1]) < 12; if (k && k === prArmed && still) openPrayer(k); prArmed = null; }); // a finger that moved was a swipe or a scroll
// A swipe to the left on Today's table shows tomorrow's, with "Tomorrow" in its corner; a swipe to the right, or 30 seconds,
// brings today back. Not after Isha, when the table is tomorrow's already
function peek(on) {
  const was = peekUntil !== 0;
  clearTimeout(peekTimer);
  peekUntil = on ? Date.now() + 30e3 : 0;
  if (on) peekTimer = setTimeout(() => peek(false), 30e3);
  if (was === on) return; // another swipe to the left only starts the 30 seconds again
  tick();
  slideIn($('clock').querySelector('.sh-tt, .sh-rows'), on ? 1 : -1);
}
onSwipe($('clock'), (dir) => peek(dir > 0), (t) => !ahead && !!t.closest('.sh-tt, .sh-rows'));
$('clock').addEventListener('pointercancel', () => { prArmed = null; });
$('clock').addEventListener('click', (e) => { const b = e.detail === 0 && e.target.closest('[data-bell]'); if (b) openPrayer(b.dataset.bell); });

$('clock').addEventListener('pointerup', (e) => { const t = e.target.closest('[data-go]')?.dataset.go; if (wxArmed && t === wxArmed) go(t); wxArmed = false; });
$('clock').addEventListener('pointercancel', () => { wxArmed = false; });
document.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => {
  if (settings.units === b.dataset.unit) return;
  settings.units = b.dataset.unit;
  save();
  loadWeather();
}));

// Duas and adhkar: the set follows the time of day; counts reset each day and stay on this device
let dk = { key: null, i: 0, until: null }, dkSig = '';
const dkItem = () => SETS[dk.key].items[dk.i];
function renderAdhkar(nowMin) {
  const picked = takbirNow(nowMin) ? { key: 'takbir', until: today.shawwal === 1 ? takbirUntil() : null } : pickSet(nowMin, day.rows, day.sunrise, today.weekday, today.fast, today.rday, today.rlen);
  const pick = picked.key === 'general' ? { ...picked, key: 'daily' } : picked, set = SETS[pick.key]; // the dua for today, with the hadith beside it
  if (pick.key !== dk.key) dk = { key: pick.key, i: pick.key === 'general' ? Math.floor(Date.UTC(today.y, today.m - 1, today.d) / 864e5) % set.items.length : 0 };
  dk.until = pick.until;
  const it = dkItem(), ctKey = `${it.ch}:${it.i}`;
  const show = settings.adhkar && !!(it.ar || it.en); // hidden until the Hisn al-Muslim text has loaded
  for (const k of ['morning', 'evening']) { const on = pick.key === k; $(`ak-${k}`).classList.toggle('d-btn-primary', on); $(`ak-${k}`).classList.toggle('d-btn-outline', !on); } // the Adhkar tab's button for now, filled
  const sig = [dk.key, dk.i, dk.until, show, settings.translit, settings.arSize].join('|');
  if (sig === dkSig) return;
  dkSig = sig;
  $('adhkar').hidden = !show;
  $('adhkar').dataset.size = settings.arSize;
  $('dk-title').textContent = it.title || set.title; // "Hadith of the day" on the daily card's second item
  $('dk-when').textContent = dk.until != null ? `${set.when}, until ${fmt(dk.until)}` : set.when;
  $('dk-pos').textContent = `${dk.i + 1} of ${set.items.length}`;
  $('dk-ar').textContent = it.ar;
  $('dk-ar').hidden = !it.ar;
  $('dk-tr').textContent = it.tr;
  $('dk-tr').hidden = !settings.translit || !it.tr;
  $('dk-en').textContent = it.en;
  $('dk-src').textContent = it.src;
  // the counter (counter.js), shared with the same dua on the Adhkar screen; Today's set is its group, for Next dua
  setGroup('today', set.title, set.items.map(x => ({ key: `${x.ch}:${x.i}`, n: x.n, ar: x.ar, tr: x.tr, en: x.en })));
  if ($('dk-ct').dataset.key !== `${ctKey}/${it.n}`) { $('dk-ct').innerHTML = counterHtml(ctKey, it.n, 'today', dk.i); $('dk-ct').dataset.key = `${ctKey}/${it.n}`; } // n is known once the text loads
  paintCount(ctKey);
  $('dk-tr-toggle').setAttribute('aria-pressed', String(settings.translit));
  $('dk-tr-toggle').hidden = !it.tr;
  Object.assign($('dk-full').dataset, { ctOpen: ctKey, index: String(dk.i) }); // the Full view tile opens this dua
  $('dk-listen').hidden = !AUDIO[dk.key];
  // Full screen: the dua is its own state, one minute in every five and never in the last 15 minutes before an event,
  // so the board has the whole screen the rest of the time. Tapping Next shows it for a minute (see dxPeek).
  const toEvent = nextEvent(shownRows(), tomorrow.rows[0].adhan, nowMin, day.sunrise).at - nowMin;
  const duaTurn = Math.floor(nowMin) % 5 === 2 || Date.now() < dxPeek;
  $('dx-dhikr').hidden = !show || !(toEvent > 15 && duaTurn);
  $('dx-ar').textContent = it.ar;
  $('dx-ar').hidden = !it.ar;
  $('dx-en').textContent = it.en;
  $('dx-pos').textContent = `${dk.i + 1} of ${set.items.length}`;
}
let dxPeek = 0; // ms: until then the dua stays up in full screen
const stepAdhkar = (by) => { const n = SETS[dk.key].items.length; dk.i = (dk.i + by + n) % n; renderAdhkar(clock(new Date(), place().zone).sec / 60); };
// Phones: a sideways swipe on the Home dua moves to the next or previous one, round and round like the buttons
onSwipe($('adhkar'), (dir) => { stepAdhkar(dir); slideIn($('adhkar'), dir); }, () => matchMedia(PHONE_Q).matches);
// Full screen: the same swipe; like Next, it keeps the dua up for a minute. No size check: it is touch-only, and tablets use full screen too
onSwipe($('dx-dhikr'), (dir) => { dxPeek = Date.now() + 60e3; stepAdhkar(dir); slideIn($('dx-dhikr'), dir); });
$('dk-prev').addEventListener('click', () => stepAdhkar(-1));
$('dk-next').addEventListener('click', () => stepAdhkar(1));
$('dx-next').addEventListener('click', () => { dxPeek = Date.now() + 60e3; stepAdhkar(1); });
$('dk-tr-toggle').addEventListener('click', () => { settings.translit = !settings.translit; $('set-translit').checked = settings.translit; save(); tick(); });
function shareDua() { const it = dkItem(); share(it.title || SETS[dk.key].title, [it.ar, it.tr, it.en, it.src].filter(Boolean).join('\n')); } // from the Share menu at the top
$('set-adhkar').checked = settings.adhkar;
fillPicker('set-wxsky', { real: 'Realistic sky', print: 'Printed', off: 'Off' }, settings.wxSky, (k, name) => `class="wx-card" aria-label="${name}"><i class="wx-thumb wx-thumb-${k}"></i><span>${name}</span>`, (v) => {
  settings.wxSky = v; const off = v === 'off'; $('set-wxmove').disabled = $('set-wxamount').disabled = off; $('set-wxglass').disabled = v !== 'real'; save(); applyLook(); tick();
});
document.querySelector('.wx-try').addEventListener('click', (e) => {
  const b = e.target.closest('[data-wx]');
  if (!b) return;
  wxTry = b.dataset.wx;
  document.querySelectorAll('[data-wx]').forEach(x => x.setAttribute('aria-pressed', x === b));
  tick();
});
$('set-wxmove').checked = settings.wxMove; $('set-wxmove').disabled = settings.wxSky === 'off';
$('set-wxglass').checked = settings.wxGlass; $('set-wxglass').disabled = settings.wxSky !== 'real'; // the window is part of the realistic sky
$('set-wxamount').value = settings.wxAmount; $('set-wxamount').setAttribute('aria-valuetext', WX_AMOUNT_NAMES[settings.wxAmount]); $('set-wxamount').disabled = settings.wxSky === 'off';
$('set-seconds').checked = settings.seconds;
$('bg-group').hidden = !hasSky(settings.look);
$('set-translit').checked = settings.translit;
const AR_SIZES = ['s', 'm', 'l'], AR_NAMES = ['Small', 'Medium', 'Large'];
$('set-arsize').value = AR_SIZES.indexOf(settings.arSize);
$('set-arsize').setAttribute('aria-valuetext', AR_NAMES[AR_SIZES.indexOf(settings.arSize)]);
$('set-adhkar').addEventListener('change', () => { settings.adhkar = $('set-adhkar').checked; save(); tick(); });
$('set-wxamount').addEventListener('input', () => { const i = +$('set-wxamount').value; settings.wxAmount = i; $('set-wxamount').setAttribute('aria-valuetext', WX_AMOUNT_NAMES[i]); save(); tick(); });
$('set-wxmove').addEventListener('change', () => { settings.wxMove = $('set-wxmove').checked; save(); applyLook(); tick(); });
$('set-wxglass').addEventListener('change', () => { settings.wxGlass = $('set-wxglass').checked; save(); tick(); });
const volText = (v) => `${Math.round(v * 100)}%`;
$('set-wxvol').value = Math.round(settings.wxVol * 100);
$('set-wxvol').setAttribute('aria-valuetext', volText(settings.wxVol));
$('set-wxsound').addEventListener('change', () => {
  settings.wxSound = $('set-wxsound').checked;
  if (settings.wxSound) settings.wxPause = false;
  save(); syncWx();
  say(settings.wxSound ? 'Weather sound is on. It plays when there is rain, wind, hail or thunder.' : 'Weather sound is off.', null, settings.wxSound);
});
$('set-wxvol').addEventListener('input', () => { settings.wxVol = +$('set-wxvol').value / 100; $('set-wxvol').setAttribute('aria-valuetext', volText(settings.wxVol)); save(); syncWx(); });
$('wx-snd').addEventListener('click', () => {
  settings.wxPause = !settings.wxPause; save(); syncWx();
  say(settings.wxPause ? 'Weather sound paused.' : wx && !wx.wxAudible() ? 'Weather sound plays when there is rain, wind, hail or thunder.' : 'Weather sound playing.');
});
$('wx-allow').addEventListener('click', () => { if (wx) wx.wxResume().then(wxFeed); });
syncWx();
$('set-seconds').addEventListener('change', () => { settings.seconds = $('set-seconds').checked; save(); tick(); });
$('set-translit').addEventListener('change', () => { settings.translit = $('set-translit').checked; save(); tick(); });
$('set-dxcard').value = settings.dxCard;
$('set-dxcard').addEventListener('change', () => { settings.dxCard = $('set-dxcard').value; save(); tick(); });
$('set-big').value = ['time', 'count'].includes(settings.big) ? settings.big : 'auto';
$('set-big').addEventListener('change', () => { settings.big = $('set-big').value; save(); tick(); if (displayOpen && !timesLayout()) fitDisplay(); });
$('set-dxlayout').value = settings.dxLayout;
$('set-dxlayout').addEventListener('change', () => { settings.dxLayout = $('set-dxlayout').value; save(); applyLayout(); });
$('set-arsize').addEventListener('input', () => { const i = +$('set-arsize').value; settings.arSize = AR_SIZES[i]; $('set-arsize').setAttribute('aria-valuetext', AR_NAMES[i]); save(); tick(); });
bubble($('set-dim'), 'rng-dim');
bubble($('set-arsize'), 'rng-ar');
bubble($('set-wxamount'), 'rng-amt');
bubble($('set-wxvol'), 'rng-vol');

// Keep screen on (Screen Wake Lock); also held while full screen is open. The browser drops it when the app is hidden.
let lock = null, locking = false, displayOpen = false, dxSleep = false; // dxSleep: Screen on was turned off inside this full screen visit
const wantAwake = () => settings.awake || (displayOpen && !dxSleep);
async function updateLock() {
  if (wantAwake() && !lock && !locking && document.visibilityState === 'visible' && 'wakeLock' in navigator) {
    locking = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; syncAwake(); });
    } catch (e) {
      say('The screen could not be kept on, for example while battery saver is on.');
    }
    locking = false;
  } else if (!wantAwake() && lock) {
    lock.release().catch(() => {});
    lock = null;
  }
  syncAwake();
}
// Slow pixel shift while the screen is kept on (Keep screen on, or Full screen); centred otherwise
function applyShift() {
  const [x, y] = wantAwake() ? burnShift(clock(new Date(), place().zone).sec, root.dataset.theme === 'dark' ? 6 : 4) : [0, 0];
  root.style.setProperty('--shift', `${x}px ${y}px`);
}
function syncAwake() {
  applyShift();
  $('awake').setAttribute('aria-pressed', settings.awake);
  $('awake-label').textContent = settings.awake ? 'Screen stays on' : 'Keep screen on';
  $('awake-switch').checked = settings.awake;
  // Full screen's Screen on tile: pressed while the screen is kept on; hidden where the browser cannot keep it on
  $('dx-awake').hidden = !('wakeLock' in navigator);
  $('dx-awake').setAttribute('aria-pressed', !!lock);
  $('dx-awake-label').textContent = lock ? 'Screen stays on' : 'Keep screen on';
}
function setAwake(on) {
  settings.awake = on;
  save();
  if (on && !('wakeLock' in navigator)) say('This browser cannot keep the screen on. Try a current Chrome, Edge, Safari or Firefox.');
  else say(on ? 'The screen stays on while this app is open.' : 'The screen can sleep again.', null, on);
  updateLock();
}
$('awake').addEventListener('click', () => setAwake(!settings.awake));
// In full screen: off lets the screen sleep (and turns off Keep screen on); on keeps it on again for this visit
$('dx-awake').addEventListener('click', () => {
  if (wantAwake()) { dxSleep = true; if (settings.awake) return setAwake(false); say('The screen can sleep again.'); }
  else { dxSleep = false; say('The screen stays on while full screen is open.', null, true); }
  updateLock();
});
$('awake-switch').addEventListener('change', () => setAwake($('awake-switch').checked));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  updateLock();
  if (Date.now() - lastSync > SYNC_EVERY) sync(); // the device was asleep or the app was in the background
});

// Full screen: the chosen clock scaled to fill the screen, with the adhkar line. iPhone has no full screen for web pages, so it opens in the page.
function fitDisplay() {
  if (timesLayout()) return;
  const el = $('dx-clock'), box = $('dx-main');
  el.style.zoom = 1;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  let z = Math.max(0.35, Math.min(3, 0.96 * Math.min(box.clientWidth / r.width, box.clientHeight / r.height)));
  el.style.zoom = z.toFixed(3);
  // second pass: some clocks (text sized in vw) do not scale exactly with zoom
  const after = el.getBoundingClientRect(), over = Math.max(after.width / box.clientWidth, after.height / box.clientHeight);
  if (over > 1) el.style.zoom = Math.max(0.35, z / over * 0.97).toFixed(3);
  // the box is the judge: shrink until nothing is cut off (rows that grow with their text, a late font)
  for (let k = +el.style.zoom; (box.scrollHeight - box.clientHeight > 1 || box.scrollWidth - box.clientWidth > 1) && k > 0.35;) el.style.zoom = (k *= 0.96).toFixed(3);
}
// The dua comes and goes under the board, which changes the room: fit again at once, not at the next 10 s check
if (window.ResizeObserver) new ResizeObserver(() => { if (displayOpen && !timesLayout()) fitDisplay(); }).observe($('dx-main'));
let cursorTimer = 0;
function wakeCursor() {
  $('display').classList.remove('idle');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => $('display').classList.add('idle'), 3000);
}
// Phones and tablets get the times-only view: a touch screen under 800 CSS pixels on its shorter side, or one whose main pointer is a finger. A TV or desktop keeps the full clock.
// shortcut: the screen's size is used, not the window's, so entering full screen cannot flip the layout; inches are not available to a web page.
const handheld = () => matchMedia('(any-pointer: coarse)').matches && (Math.min(screen.width, screen.height) < 800 || matchMedia('(pointer: coarse)').matches);
const timesLayout = () => settings.dxLayout === 'times' || (settings.dxLayout === 'auto' && handheld());
function applyLayout() {
  const want = timesLayout() ? 'times' : 'full';
  // the plain view (alert below, controls on tap) on phones and tablets
  $('display').toggleAttribute('data-plain', want === 'times' && handheld());
  if ($('display').dataset.layout === want) return;
  $('display').dataset.layout = want;
  if (displayOpen) { tick(); requestAnimationFrame(fitDisplay); }
}
const DISPLAY_KEY = 'iqama-display'; // set while the full screen view is open, so a reload or restart puts it back
const flagDisplay = (on) => { try { on ? localStorage.setItem(DISPLAY_KEY, '1') : localStorage.removeItem(DISPLAY_KEY); } catch (e) {} };
async function openDisplay() {
  if (!placeKnown()) return openLocation(); // nothing to show yet
  displayOpen = true;
  dxSleep = false;
  flagDisplay(true);
  mountSky($('display')); // the moving sky goes with the view
  applyLayout();
  $('display').hidden = false;
  dkSig = '';
  tick();
  requestAnimationFrame(fitDisplay);
  wakeCursor();
  try { if ($('display').requestFullscreen && !document.fullscreenElement) await $('display').requestFullscreen({ navigationUI: 'hide' }); } catch (e) {}
  updateLock();
  $('dx-exit').focus();
}
// The sky sits behind the page, in full screen view, or in the preview on Settings › Weather background
function skyHome() { mountSky(displayOpen ? $('display') : previewing() ? $('wx-preview') : document.body); }
function closeDisplay() {
  if (!displayOpen) return;
  displayOpen = false;
  flagDisplay(false);
  skyHome();
  $('display').hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  updateLock();
  $('fullscreen').focus();
}
$('fullscreen').addEventListener('click', openDisplay);
$('dx-exit').addEventListener('click', () => wallExit());
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) requestAnimationFrame(fitDisplay); else if (!settings.wall.on) closeDisplay(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && displayOpen && !settings.wall.on && !$('pin-dlg').open) closeDisplay(); });

// ---- Full screen locked for a wall or masjid (Settings, Theme and clock, Full screen options): opens at start and stays, buttons hidden, a name at the top, an optional PIN to leave ----
const wallName = () => settings.wall.name.trim() || usedMasjid()?.name || (masjidTimes() ? nearMasjid().name : '');
function wallApply() {
  root.dataset.wall = settings.wall.on ? 'on' : 'off'; // styles.css: the display without its buttons
  $('wall-on').checked = settings.wall.on; $('wall-more').hidden = !settings.wall.on;
  $('wall-name').value = settings.wall.name; $('wall-name').placeholder = masjidTimes() ? nearMasjid().name : 'Your masjid';
  $('wall-lock').checked = !!settings.wall.pin || !$('wall-pin-row').hidden; $('wall-pin-row').hidden = !$('wall-lock').checked;
}
$('wall-on').addEventListener('change', () => { settings.wall.on = $('wall-on').checked; save(); wallApply(); dkSig = ''; tick(); if (settings.wall.on) openDisplay(); });
$('wall-name').addEventListener('change', () => { settings.wall.name = $('wall-name').value.slice(0, 40); save(); tick(); });
$('wall-lock').addEventListener('change', () => { $('wall-pin-row').hidden = !$('wall-lock').checked; if (!$('wall-lock').checked) { settings.wall.pin = ''; $('wall-pin').value = ''; save(); } else $('wall-pin').focus(); });
$('wall-pin').addEventListener('change', () => {
  const v = $('wall-pin').value;
  if (!/^\d{4,8}$/.test(v)) return say('Use 4 to 8 digits for the PIN.');
  settings.wall.pin = v; $('wall-pin').value = ''; save(); say('PIN set. It is asked for before leaving full screen.');
});
// Exit: with a PIN, only after it is entered; the PIN is compared on this device, it is a deterrent, not security
function wallExit() {
  if (!settings.wall.on || !settings.wall.pin) return closeDisplay();
  $('pin-in').value = ''; $('pin-err').hidden = true;
  $('pin-dlg').showModal(); $('pin-in').focus();
}
$('pin-form').addEventListener('submit', (e) => { // Leave, or Enter in the box
  e.preventDefault();
  if ($('pin-in').value === settings.wall.pin) { $('pin-dlg').close(); closeDisplay(); }
  else { $('pin-err').hidden = false; $('pin-in').select(); }
});
$('pin-cancel').addEventListener('click', () => $('pin-dlg').close());
wallApply();
addEventListener('resize', () => { if (displayOpen) { applyLayout(); fitDisplay(); } });
for (const e of ['pointermove', 'pointerdown', 'keydown']) $('display').addEventListener(e, wakeCursor);

// Install and offline
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('install').hidden = false; });
$('install').addEventListener('click', async () => { installEvent.prompt(); await installEvent.userChoice; $('install').hidden = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Iqama times come from the nearby masjid's source on MASJIDS (for ISCJ, our own /api/iqama, which reads iscj.org live);
// its daily copy (iqama.json) is the fallback. Returns true when the masjid itself answered, or when no masjid is near (nothing to read).
// fresh asks the server to skip its 5 hour cache. The weather is refreshed every 15 minutes. The masjid is read at start,
// on a new day, on Sync now, when the connection returns, and about hourly (its times change only when it publishes, so this
// costs the masjid little: the server keeps a copy for 5 hours).
const SYNC_EVERY = 15 * 60e3, IQAMA_EVERY = 55 * 60e3;
let lastSync = 0, lastIqama = 0, syncedAt = 0, syncFailed = false;
// "Last synced 2:14 PM" beside Sync now; in the warning colour when the last try failed or the last good sync is over a day old
function showSynced() {
  const el = $('synced'), old = !syncedAt || Date.now() - syncedAt > 864e5;
  el.textContent = !syncedAt ? (syncFailed ? `Not synced yet: ${masjidName()} could not be reached.` : '')
    : `${syncFailed ? 'Could not sync. ' : ''}Last synced ${stamp(syncedAt)}.`;
  el.classList.toggle('iq-warn', syncFailed || old && !!syncedAt);
}
async function loadIqama(fresh) {
  const m = nearMasjid();
  if (!m) return true;
  if (masjid.id !== m.id) masjid = { id: m.id, iqama: {}, sunday: {}, jumuah: [], updated: '', checked: 0, stale: false, failed: false };
  let j = null, live = false;
  try { const r = await fetch(`${m.source}${fresh ? '?fresh=1' : ''}`); if (r.ok) { j = await r.json(); live = !j.stale; } } catch (e) { /* fall back below */ }
  if ((!j || !j.iqama || j.stale) && m.daily) { // a stale live copy is older than the daily file; keep it only if that fails too
    live = false;
    try { const r = await fetch(m.daily, { cache: 'no-cache' }), d = r.ok && await r.json(); if (d && d.iqama) j = d; } catch (e) { if (!j || !j.iqama) j = null; }
  }
  if (!j || !j.iqama || typeof j.iqama !== 'object') { masjid.failed = !Object.keys(masjid.iqama).length; return false; }
  masjid = { id: m.id, iqama: j.iqama, sunday: j.sunday && typeof j.sunday === 'object' ? j.sunday : {}, jumuah: Array.isArray(j.jumuah) ? j.jumuah : [], updated: /^\d{4}-\d{2}-\d{2}$/.test(j.updated) ? j.updated : '', checked: Number.isFinite(j.fetched) ? j.fetched : 0, stale: !!j.stale, failed: false };
  return live;
}
// Weather every time; iqama times when asked (fresh, newDay) or when the last good read is about an hour old, or none has succeeded yet.
async function sync(fresh, newDay) {
  lastSync = Date.now();
  const wantIqama = fresh || newDay || lastSync - lastIqama > IQAMA_EVERY;
  // the Home screen's duas are entries of Hisn al-Muslim, read from the Adhkar tab's file; asked again until it has loaded once
  if (!SETS.adhan.items[0].ar) loadHisnText().then(fillSets).then(() => { dkSig = ''; tick(); queueAlarms(); }).catch((e) => console.warn('IqamaHub: adhkar text failed', e));
  const [live] = await Promise.all([wantIqama ? loadIqama(fresh) : null, loadWeather()]);
  if (wantIqama && live) lastIqama = lastSync;
  if (wantIqama) { syncFailed = !live; if (live) syncedAt = lastSync; }
  showSynced();
  if (today && wantIqama) loadDay(today);
  return wantIqama ? live : true;
}

// Start with calculated times at once, then fill in the masjid's iqama times and the weather when they arrive
save();
route();
buildForm();
buildAlerts();
showAlertLog();
syncSound();
tick();
updateLock();
setInterval(tick, 1000);
setInterval(applyShift, 30e3);
sync();
setInterval(sync, SYNC_EVERY);
setInterval(showSynced, 60e3); // turns to the warning colour once the last good sync is a day old
// Connection, beside the date (and on the full screen view): nothing while online. Offline, a crossed-out signal and
// "Offline: using saved times", so no one wonders whether a time is current. When the connection comes back, the signal's
// arcs light in turn while everything syncs, then "Up to date" shows for a few seconds and the note goes away.
const NET_ICON = '<svg class="net-ic" viewBox="0 0 24 24" aria-hidden="true"><path class="n3" d="M2.5 9a14 14 0 0 1 19 0"/><path class="n2" d="M5.5 12.5a9.5 9.5 0 0 1 13 0"/>'
  + '<path class="n1" d="M8.7 16a5 5 0 0 1 6.6 0"/><circle class="n0" cx="12" cy="19.5" r="1.4"/><path class="nx" d="M4 4l16 16"/></svg>';
const NET_TEXT = { off: 'Offline: using saved times', on: 'Back online, syncing…', ok: 'Up to date' };
let netTimer = 0;
function showNet(state) { // 'off', 'on' (syncing), 'ok', or '' for nothing
  clearTimeout(netTimer);
  document.querySelectorAll('[data-net]').forEach(el => {
    if (el.dataset.state === state) return;
    el.dataset.state = state; el.hidden = !state;
    el.innerHTML = state ? `${NET_ICON}<span>${NET_TEXT[state]}</span>` : '';
  });
  if (state === 'ok') netTimer = setTimeout(() => showNet(''), 4000);
}
addEventListener('offline', () => showNet('off'));
addEventListener('online', async () => { // the connection came back: bring everything up to date at once
  showNet('on');
  const live = await sync();
  showNet(!navigator.onLine ? 'off' : live ? 'ok' : ''); // not reaching the masjid is shown beside Sync now, in the warning colour
});
if (!navigator.onLine) showNet('off');

// Self-update, for a tablet that is never reloaded by hand. Every 30 minutes (and when the connection returns) the page asks the server
// whether any of its files changed since it loaded; if so, it reloads itself at a quiet moment: no sound playing, no alert,
// nobody touching it for a minute, no adhan or iqama within 2 minutes. The full screen view is restored after the reload.
const WATCHED = ['./', 'privacy', 'terms', 'boot.js', 'old-browser.js', 'tour.js', 'fonts.css', 'daisy.css', 'styles.css', 'look.css', 'app.js', 'logic.js', 'daytimes.js', 'sky.js', 'skyfx.js', 'wxsound.js', 'clocks.js', 'weather.js', 'qibla.js', 'ramadan.js', 'quran-data.js', 'ramadan-texts.js', 'nawawi.js', 'adhkar.js', 'hisn.js', 'quran.js', 'quran-native.js', 'quran-logic.js', 'quran-offline.js', 'quran-art.js', 'motion.js', 'vendor/motion.min.js', 'lib/PrayTimes.js', 'lib/CalculationMethods.js', 'icons.js', 'controls.js', 'remote.js', 'feedback.js', 'counter.js'];
let loadedVersion = '', updateWaiting = false, lastTouch = Date.now();
for (const t of ['pointerdown', 'keydown', 'touchstart']) addEventListener(t, () => { lastTouch = Date.now(); }, { passive: true });
// A wall tablet comes back to Today by itself: after 2 minutes untouched, off any other screen (but not while audio plays,
// a Settings field is being edited, or the feedback form is open)
const IDLE_HOME = 120e3;
setInterval(() => {
  if (tab === 'today' || Date.now() - lastTouch < IDLE_HOME || playing() || quran.isPlaying()) return;
  if (document.activeElement?.matches('input, select, textarea') || document.querySelector('dialog[open]')) return;
  go('today');
}, 10e3);
// The server gives every file but the home page a version tag; the home page is fingerprinted from its text instead
const fingerprint = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) | 0; return `${t.length}:${h}`; };
async function siteVersion() {
  try {
    const sigs = await Promise.all(WATCHED.map(async (f) => {
      if (f === './') { const r = await fetch(f, { cache: 'no-store' }); return r.ok ? fingerprint(await r.text()) : ''; }
      const r = await fetch(f, { method: 'HEAD', cache: 'no-store' });
      return r.ok ? r.headers.get('etag') || r.headers.get('last-modified') || '' : '';
    }));
    return sigs.every(Boolean) ? sigs.join('|') : ''; // empty: offline or the server gives no version, so no update is assumed
  } catch (e) { return ''; }
}
// A new version of the site: say so once, with Refresh; left alone, updateIfQuiet still refreshes when nothing is playing
let toldVersion = '';
const ICON_REFRESH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>';
const ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
async function checkUpdate() {
  const v = await siteVersion();
  if (!v) return;
  if (!loadedVersion) loadedVersion = v;
  else if (v !== loadedVersion) {
    updateWaiting = true;
    if (v !== toldVersion) {
      toldVersion = v;
      say('A new version of IqamaHub is ready.', { label: 'Refresh', icon: ICON_REFRESH, fn: () => { try { sessionStorage.setItem('iqama-reloaded', String(Date.now())); } catch (e) {} location.reload(); } }, false, true);
    }
  }
}

// The Android app: once a day, ask GitHub whether a newer version is out, and say so with a Download button (once per version).
// Test builds (IqamaHub (test)) are not offered the release. force: Settings, About, Check for updates, which also says when it is the latest.
const appInfo = () => { try { return JSON.parse(window.IqamaApp?.appInfo?.() || 'null'); } catch (e) { return null; } };
const newer = (a, b) => { const p = (s) => String(s).replace(/^v/, '').split(/[.-]/).map(n => parseInt(n, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
// The newest release the last check found ({ tag, url }), so About can offer it before the next check
const apkLatest = () => { try { return JSON.parse(localStorage.getItem('iqama-apk-latest') || 'null'); } catch (e) { return null; } };
// Settings › About inside the Android app: its version, then "Up to date" or the newer one with its Download button
function appStatus() {
  const info = appInfo(), l = apkLatest();
  if (!info) return;
  const up = l && newer(l.tag, info.version);
  $('app-version-text').textContent = `IqamaHub for Android, version ${info.version}${info.test ? ' (test build)' : ''}.${up ? ` Version ${l.tag.replace(/^v/, '')} is available.` : l && !info.test ? ' Up to date.' : ''}`;
  $('app-get').hidden = !up;
  if (up) { $('app-get').href = l.url; $('app-get').lastElementChild.textContent = `Download ${l.tag.replace(/^v/, '')}`; }
  $('app-check').hidden = !!info.test;
}
async function appUpdate(force = false) {
  const info = appInfo();
  if (!info || info.test) return;
  try { if (!force && Date.now() - Number(localStorage.getItem('iqama-apk-checked') || 0) < 864e5) return; localStorage.setItem('iqama-apk-checked', String(Date.now())); } catch (e) {}
  try {
    const r = await fetch('https://api.github.com/repos/sshafiuddin-dev/salahhub-android/releases/latest', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const rel = await r.json(), tag = String(rel.tag_name || ''), apk = (rel.assets || []).find(a => a.name === 'IqamaHub.apk'); // the file /android serves; a release may hold other APKs
    if (apk) { try { localStorage.setItem('iqama-apk-latest', JSON.stringify({ tag, url: apk.browser_download_url })); } catch (e) {} appStatus(); }
    if (!apk || !newer(tag, info.version)) { if (force) say(`You have the latest version (${info.version}).`, null, true); return; }
    let seen = ''; try { seen = localStorage.getItem('iqama-apk-told') || ''; } catch (e) {}
    if (!force && seen === tag) return;
    try { localStorage.setItem('iqama-apk-told', tag); } catch (e) {}
    say(`IqamaHub ${tag.replace(/^v/, '')} for Android is out. If it leaves Android Auto after the update, turn Unknown sources on again in Android Auto’s developer settings.`, { label: 'Download', icon: ICON_DOWNLOAD, fn: () => { location.href = apk.browser_download_url; } }, false, true);
  } catch (e) { if (force) say('Could not check for updates. Check the connection and try again.'); }
}
if (appInfo()) {
  appStatus();
  $('app-check').addEventListener('click', () => appUpdate(true));
  setTimeout(appUpdate, 20e3); // after the page has settled
  setInterval(appUpdate, 6 * 3600e3);
}
function updateIfQuiet() {
  if (!updateWaiting || !today) return;
  try { if (Date.now() - Number(sessionStorage.getItem('iqama-reloaded') || 0) < 3600e3) return; } catch (e) {} // never more than once an hour
  const nowMin = clock(new Date(), place().zone).sec / 60;
  const ev = nextEvent(shownRows(), tomorrow.rows[0].adhan, nowMin, day.sunrise);
  if (!safeToReload({ audio: playing() || quran.isPlaying(), alert: !!pending || !!alertNow, idleMs: Date.now() - lastTouch, minToEvent: ev ? ev.at - nowMin : null })) return;
  try { sessionStorage.setItem('iqama-reloaded', String(Date.now())); } catch (e) {}
  location.reload();
}
checkUpdate();
setInterval(checkUpdate, 30 * 60e3);
addEventListener('online', checkUpdate);
setInterval(updateIfQuiet, 30e3);
try { if (settings.wall.on || localStorage.getItem(DISPLAY_KEY) === '1') openDisplay(); } catch (e) {} // after a reload or restart, the full screen view comes back; locked, it always opens there
$('sync').addEventListener('click', async () => {
  $('sync').disabled = true;
  say('Syncing iqama times, prayer times and weather…');
  const live = await sync(true);
  $('sync').disabled = false;
  say(live && weather ? 'Synced.' : `${live ? '' : `Could not reach ${masjidName()}, so the iqama times are the last saved ones. `}${weather ? '' : 'Weather is not available right now.'}`.trim(), null, live && !!weather);
});

// The app's version is the offline cache's name (sw.js raises it with every release)
let swVersion = '';
try { caches.keys().then(k => { swVersion = k.find(n => n.startsWith('iqama-')) || ''; }).catch(() => {}); } catch (e) {}
// Feedback: what is listed here is shown in the form, and sent only if the person leaves it switched on.
// No coordinates: the place's name is enough to look into wrong times.
feedback = initFeedback({
  snapTarget: () => (displayOpen ? $('display') : document.querySelector('.app')),
  details: () => {
    const shown = tab === 'settings' ? `settings › ${sub}` : tab;
    return {
      version: swVersion || 'unknown', screen: displayOpen ? 'full screen' : shown, place: place().name,
      look: settings.look, brightness: DIM_NAMES[currentDim()] || '', 'clock style': settings.clock,
      'full screen layout': settings.dxLayout, 'keep screen on': settings.awake ? 'on' : 'off',
      alerts: settings.muted ? 'off' : 'on', units: settings.units,
      'screen size': `${innerWidth} × ${innerHeight}, ${devicePixelRatio || 1}x`, browser: navigator.userAgent,
      'time zone': place().zone, 'local time': new Date().toLocaleString('en-US', { timeZone: place().zone }),
      online: navigator.onLine ? 'yes' : 'no',
    };
  },
});
if (location.hash === '#feedback') route();

document.documentElement.classList.remove('loading'); // Home is drawn: the grey outline (look.css, .sk-today) goes
