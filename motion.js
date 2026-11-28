// Motion for the Iqama app, on the self-hosted vendor/motion.min.js (Motion, MIT).
// Every duration, distance and spring lives here; nothing else in the app writes its own numbers.
// It is an extra: with no bundle, or an error, the page simply does not animate. With "reduce motion" on, nothing moves
// or scales; the only thing left is a short fade.
const M = globalThis.Motion;

export const T = {
  dur: { instant: .08, fast: .18, normal: .35, slow: .6 },
  ease: [.22, 1, .36, 1],
  dist: { xs: 4, sm: 8, md: 16, lg: 24, xl: 34 },
  scale: { press: .95, pop: 1.3 },
  gap: .05, // seconds between list rows; the motion rules keep this between .05 and .10
  staggerMax: 14, // only the first screenful of a list animates in
  // no bounce: a calm hub settles, it does not wobble. bouncy is kept only for the favourite heart's pop, by choice.
  spring: { snappy: { bounce: 0, duration: .4 }, gentle: { bounce: 0, duration: .55 }, bouncy: { bounce: .5, duration: .6 } },
};
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const spring = (name) => (M ? { type: M.spring, ...T.spring[name] } : { duration: T.dur.normal, ease: T.ease });
const stagger = () => (M ? M.stagger(T.gap) : 0);

// animate(el or [els], keyframes, options). Returns the Motion animation (it has a .finished promise), or null.
// The E-ink look changes everything at once, like an e-ink page: no animation at all, not even a fade
const still = () => document.documentElement.dataset.palette === 'eink';
export function animate(target, keyframes, options = {}) {
  const none = !target || (target.length === 0);
  if (!M || none || still()) return null;
  try {
    if (calm()) {
      if (!keyframes.opacity) return null;
      return M.animate(target, { opacity: keyframes.opacity }, { duration: T.dur.fast * .8 });
    }
    return M.animate(target, keyframes, options);
  } catch (e) { return null; }
}
export const done = (anim) => (anim && anim.finished ? Promise.resolve(anim.finished).catch(() => {}) : Promise.resolve());

// Named moves, so the same thing looks the same everywhere
export const rise = (el, dist = T.dist.md) => animate(el, { opacity: [0, 1], translate: [`0 ${dist}px`, '0 0'] }, spring('gentle'));
export const fade = (el) => animate(el, { opacity: [0, 1] }, { duration: T.dur.fast, ease: T.ease });
export const pop = (el) => animate(el, { scale: [1, T.scale.pop, 1] }, spring('bouncy'));
export const swap = (el) => animate(el, { scale: [T.scale.press, 1], opacity: [.4, 1] }, { duration: T.dur.fast, ease: T.ease });
// a new icon turns into place as the old one goes (play to pause and back)
export const turn = (el) => animate(el, { rotate: ['-90deg', '0deg'], scale: [.5, 1], opacity: [0, 1] }, spring('snappy'));
// The share plane flies like a plane: it banks through a turn to the left over the top, then leaves along an S, speeding up,
// shrinking and fading, and comes back in from below left, nose first (a fade with "reduce motion", nothing in E-ink).
// Its heading is the path's direction and the path is built from small steps along that heading. The drawing points
// 45 degrees above level (the airliner's nose), so the turn is the heading plus 45.
export async function fly(el) {
  const n = 36, steps = n * 8, L = 64, W = 48, sm = (k) => k * k * (3 - 2 * k), rad = Math.PI / 180;
  const heading = (s) => { const k = sm(Math.min(1, s / .4)); return -45 - 150 * k + W * Math.sin(2 * Math.PI * s) * k; }; // degrees
  const f = { translate: [], rotate: [], scale: [], opacity: [] };
  let x = 0, y = 0, prev = -45;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, h = heading(t ** 1.6); // t ** 1.6: it speeds up as it goes
    if (i % 8 === 0) {
      const sc = 1 - .4 * t, lean = Math.cos(Math.min(50, Math.abs(h - prev) * n * .5) * rad); // leaning into a turn squashes it a little
      f.translate.push(`${x}px ${y}px`); f.rotate.push(`${h + 45}deg`); f.scale.push(`${sc} ${sc * lean}`);
      f.opacity.push(t < .55 ? 1 : 1 - (t - .55) / .45);
      prev = h;
    }
    const v = 1.6 * Math.max(t, 1e-6) ** .6 * L / steps;
    x += Math.cos(h * rad) * v; y += Math.sin(h * rad) * v;
  }
  await done(animate(el, f, { duration: T.dur.slow * 1.8, ease: 'linear' }));
  const d = T.dist.xl;
  animate(el, { translate: [`-${d * .9}px ${d * .6}px`, '0 0'], rotate: ['-12deg', '0deg'], scale: ['.6 .6', '1 1'], opacity: [0, 1] }, { duration: T.dur.normal * 1.3, ease: T.ease });
}
export const rows = (els) => animate([...els].slice(0, T.staggerMax), { opacity: [0, 1], translate: [`0 ${T.dist.sm}px`, '0 0'] }, { duration: T.dur.normal, ease: T.ease, delay: stagger() });
export const sheetIn = (el) => animate(el, { opacity: [0, 1], translate: ['0 100%', '0 0'] }, spring('gentle'));
export const sheetOut = (el) => animate(el, { opacity: [1, 0], translate: ['0 0', '0 100%'] }, { duration: T.dur.fast, ease: T.ease });
// FLIP: read where things are, change the DOM, then call the returned function to glide them from the old place to the new
export function flip(els) {
  const before = new Map([...els].map(el => [el, el.getBoundingClientRect().top]));
  return () => {
    for (const [el, top] of before) {
      const dy = top - el.getBoundingClientRect().top;
      if (dy) animate(el, { translate: [`0 ${dy}px`, '0 0'] }, spring('snappy'));
    }
  };
}
