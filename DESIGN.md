# IqamaHub design

This is the baseline for every change to the app. New screens, settings and features use these pieces and follow
these rules; anything that does not fit is raised and agreed before it is built, and then added here.

The look was approved in November 2026 from a live preview of every control (the "micro-interactions" review); the app
now matches it everywhere. PRODUCT.md says who the app is for and what must never break; this file says how it looks
and moves.

## Two layers

| Layer | What | Look |
|---|---|---|
| **The sheet** | The clock, the timetable, the countdown, the month table, the dua card, ruled lists (reciters, surahs, adhkar chapters) | A printed masjid timetable: warm paper, ink, Newsreader numbers, ruled lines and double rules, square edges, Arabic prayer names. It does not change with the controls. |
| **The controls** | Everything you press, pick, type or drag: buttons, switches, tick boxes, choices, tabs, steppers, sliders, fields, menus, dialogs, messages | Rounded and soft, from the approved preview: pills, round knobs, green when on, each with its own small motion. |

Never mix them up: no rounded cards around timetable rows, no square or underlined controls.

**Exception: the Rounded theme** (`data-palette="rounded"`, saved as `look: 'rounded'`). It keeps Classic's colours and fonts
but draws panels as soft cards (`--card-r` 1.5rem). On phones Home follows the Stitch screens: clock and weather card, a
solid countdown card (`--hero`, dark at Darkest), the day as one row per prayer (`.sh-rows`, always open), the dua
(`--tint-dua`), and a bottom bar whose open tab is a pill (`--tint-on`) drawn behind it, inset so it never reaches the bar's ends. Settings, Adhkar and Quran group into
cards, their chosen tabs filled `--hero` (ink at Darkest), and an open dua keeps Listen and its counter pinned. Month, Weather, Qibla,
Ramadan and the pop-ups use the same cards; the main button in a pop-up and Live compass are filled `--hero`. On tablets and TVs Home is a clock card beside the countdown card, then one card per prayer, over a floating tab bar;
Adhkar lists in two columns. Short landscape screens (42rem or less, such as the Fire 7) still hide the prayer cards until
tapped, as in every theme. The tints are fixed colours at each brightness level
(no `color-mix()`, no blur) so the old Fire 7 shows them. Every rule is scoped to `data-palette="rounded"`: the other
themes must not change.

Rounded Home (tablet/desktop): the clock and countdown row is `minmax(min-content, 1fr)`, so it never runs into the prayer cards; app.js `fitBoard` also watches the whole board and zooms the cards down when the page would overflow (Firefox did not zoom on the row alone).

## The mark

The app's mark is the **countdown ring**: a small mihrab arch inside a ring that fills green toward the next prayer
(chosen from four options in November 2026).

- Icons: `icons/icon.svg` (rounded tile), `icons/icon-square.svg` (full bleed, for iOS), `icons/icon-maskable.svg`
  (the ring inside Android's safe area), `icons/favicon.svg`, and the PNGs made from them (`icon-192/512`,
  `icon-maskable-192/512`, `apple-touch-icon` 180, `favicon-32`). A still icon shows the ring three quarters full.
- Live: the mark at the start of the bottom bar, the browser tab's icon and the tab's title ("Isha in 12 min ·
  IqamaHub") follow the countdown, the same fraction as the bar under it (`paintMark` in app.js). The mark is a link to
  Today (on Today, to its top).
- It comes alive only when it matters: in the last 15 minutes before an adhan or iqama (the countdown's highlight) a
  soft light travels round the ring and its tip breathes; when the time comes the ring closes and the dot pops in with
  a ripple; when the screen is opened or touched after a quiet minute the ring sweeps round once. Otherwise it only
  fills. It never spins like a loading circle.
- Opening (Settings › About, each time it opens): the tile settles, the arch rises, the ring draws round, a dot pops in
  at the top with a ripple, the pill grows. About 2.5 s, once; no loop on a screen that stays on.
- Colours: paper tile, ink arch, `#1B6B52` ring on the fixed icons; in the app the mark uses `--line`, `--on` and `--ink`,
  so it follows the look and brightness.

## Colour

All colours live in `look.css`, per theme (Classic, Handwritten, High contrast, E-ink; Rounded takes Classic's colours plus its own card tints; Liquid Glass adds the `--lg-*` tokens) and per brightness level
(Bright, Soft, Dim, Darkest). Never write a new hex colour anywhere else; use the tokens.

| Token | Use |
|---|---|
| `--paper` | page ground; text on ink buttons |
| `--surface` | controls' ground: fields, pills, cards, dialogs, switch knobs |
| `--ink` | text, chosen tab or pill, primary button |
| `--muted` | secondary text, unticked boxes, off switches |
| `--line` | borders and rules |
| `--clear` | the look's accent (red ink in Classic): the next prayer, the player's progress, links |
| `--risk` | warnings and errors |
| `--alert-txt` | the countdown's alert colour (digits only, never a box): `--risk` on a light page, bright yellow on a dark one, a dimmer amber at Darkest; Rounded and Liquid Glass use yellow on the solid countdown card |
| `--on` | anything switched on: switch track, tick box, radio dot, slider fill, stepper focus. Green (`#1B6B52`) by day, the soft accent at night (no glow), ink in E-ink and High contrast |

At Darkest nothing may be bright: use the tokens and the level's colours follow.

## Shape

| Thing | Radius |
|---|---|
| Buttons | fully round pill, icon-only buttons a circle (see Buttons) |
| Text fields, dropdowns | `.625rem` (daisyUI `--radius-field`) |
| Cards, dialogs, the tour card, the feedback window | `1rem` (`--radius-box`) |
| Pills: segmented tabs, chips, menu entries, steppers, the Listen button, toasts, search | fully round (`99px`) |
| Switch knobs, radio dots, round icon buttons, play button | circles |
| Tick boxes | `6px` |
| The sheet | square |

Every control is at least 44px to touch, and has a visible focus ring (`--clear` or `--on`, 2px).

## Type

- Body and controls: IBM Plex Sans (`--body`), 500 for buttons and tabs, 600 for chosen or primary.
- The sheet and headings: Newsreader (`--display`).
- Arabic: Amiri (`--ar`; Marhey in the Handwritten look, a marker hand that reads clearly across a room), always with `lang="ar" dir="rtl"`.
- Arabic prayer names appear in every look; Quran and Adhkar carry their Arabic names in menus.

## Motion

Every duration, easing and distance comes from `motion.js` (`T`) or its CSS copies in `look.css`:
`--m-fast .18s`, `--m-normal .35s`, `--m-slow .6s`, `--m-ease`, `--m-pop`. Change both together, never a number in a rule.

- Calm, not bouncy. The small overshoot (`--m-pop`, `spring('bouncy')`) is kept for a switch knob, a radio dot, the
  favourite heart, a slider thumb and the count number on an Adhkar ring (`pop`, every tap); nothing else bounces.
- Animate only cheap properties: `opacity`, `transform`, `translate`, `scale`, `rotate`, `clip-path`, colours. Never
  width, height, top or left in a loop (the 2015 Fire 7 must stay smooth). The one exception is the search field opening.
- Named moves in `motion.js`: `rise`, `fade`, `pop`, `swap`, `turn`, `rows` (a list coming in one after another),
  `sheetIn`/`sheetOut`, `flip` (rows gliding to new places). Use these before writing a new one.
- **Reduce motion** (the device setting): nothing slides, springs, grows or shakes; colours change and things fade.
  Every new animation needs its `@media (prefers-reduced-motion: reduce)` rule, or goes through `motion.js`, which
  handles it.
- **E-ink look**: nothing animates at all (one rule in `look.css` turns off every transition and animation).
- The countdown's alert has no box: in the last 15 minutes before an adhan or iqama its digits take `--alert-txt`, and in the last 3 they
  blink once a second between that colour and the normal one (`ck-hl`, `ck-blink`, `clocks.js` `soon`). E-ink keeps its box and never blinks.
- Nothing moves on its own on a screen left running all day, except the clock, the countdown, the realistic sky and
  the mark in the last 15 minutes before a prayer, and the
  Today highlight, which eases in (`swap`) once when the next prayer changes.
- Phone bars: the pill behind the open dock tab glides from the tab it left (`glide`) and its icon rises into place. Scrolling down folds the
  whole dock into one small pill at the left (`.dock-mini`) that holds the open tab's icon; a tap on it, or scrolling up, opens the bar again, and the
  folded bar cannot be tapped or focused (`visibility`). The page title shrinks as the page scrolls (`--fa`) and moves to the middle of the screen, while the top bar's buttons keep only their icons (`data-bar="compact"`; the bar keeps its height). More is one card that grows out of its
  button (`mm-grow`). A sideways swipe on Today, Qibla or Weather moves to the next of the three (not on the board or the dua card). E-ink: none of this
  moves and the dock stays; Reduce motion: the dock and the pill only fade.
- Loading screen: while Home is not drawn yet (`html.loading`, set by `boot.js`, cleared at the end of `app.js`) a grey outline of the countdown card and the prayer rows (`.sk-today`) stands in for the half-built page. It pulses gently (opacity only) for as long as it shows, which is the one thing that moves on a screen that is still loading; E-ink and Reduce motion keep it still.
- Lists come in with `rows` when a screen opens: Today's times, the Month table from today on, the Ramadan table from tonight on.

## Components

Use these; do not build a second version of any of them.

| Component | Markup / call | Where it lives | Motion |
|---|---|---|---|
| Switch | `<input class="d-toggle" type="checkbox" role="switch">` | look.css | knob springs across, track turns `--on`, dips when pressed |
| Tick box | `<input class="tick" type="checkbox">` | look.css | box fills `--on`, tick draws in |
| Radio choices | `<div class="choices"><label class="choice"><input class="rad" type="radio">…` | look.css | dot pops in |
| Segmented choice | `.seg` with `.d-tab` buttons (`aria-selected`), or `.wx-units` / `.qp-tabs` buttons | look.css | chosen pill fills with ink; a phone scrolls the row, keeping the chosen one in view |
| Stepper (any whole number) | `<input type="number" min max>` then `stepper(input)` | controls.js | − / + in a pill; hold repeats; number slides; shakes at its limit; follows the box's `hidden` and `disabled` |
| Slider | `<input type="range">` then `bubble(input, cls, text?)` | controls.js | track fills `--on`, thumb grows, value label above it |
| Button | `.d-btn` (`-primary` ink, `-outline`, `-ghost`); see Buttons | look.css (Buttons: one system) | 44px pill; dips when pressed |
| Brightness | `.dn-pill` inside `.dim-btn` | look.css | day/night switch, steps across the four levels |
| More menu | `.more` › `.mm-btn` › `.mm-ic` and `.more-menu` | styles.css, app.js | lines turn into × in a round ink button; pill entries rise in, Quran nearest; the page behind dims and a tap there closes it. The bars sit on their own layer (`z-index: 30`) so a menu is never under the page |
| Message | `say(text, action?, ok?)` | app.js | rises; `ok` draws a tick; a replacement settles in |
| Stop while an alert sounds | `#alert-stop`, `#dx-stop` | styles.css | drops in; the bell rings three times |
| Connection note | `[data-net]`, `showNet()` | app.js | only offline, or briefly when back online; arcs light in turn while syncing |
| Loading placeholder | grey shapes that breathe (`.wx-skel`) | styles.css | opacity only; real content fades in |
| Search behind a magnifier | `<input type="search">` then `searchBox(input)` (Quran, Adhkar, and any new list) | controls.js, styles.css (`.sx`) | opens into a field, magnifier turns into ×; × or Escape clears and folds it |
| Favourite heart | `.qp-heart`, `love(b)` | quran.js | pops; sparks fly when it turns on |
| Download | `.qp-dl` (`data-state`, `--p`) | styles.css, quran.js | ring fills smoothly; the tick draws in once saved |
| Surah row extras (phones) | `.qp-rowmore` › `openRowMore(id)` | quran.js, styles.css | on a phone a surah row shows heart, add to playlist and ⋯; ⋯ opens a sheet with Keep offline (Stop while it downloads, Remove once kept) and Save file. Wider screens show all four icons on the row |
| Progress ring | `.qp-ring` (`pathLength="100"`) | styles.css, quran.js | fills as the surah plays |
| Listen | `.au-play`: an action tile under each dua, a row icon on each Adhkar chapter (`.is-on` while playing) | app.js (`syncSound`), styles.css | the speaker turns into a stop square (`turn`) and the word into Stop |
| Dhikr counter | `counterHtml(key, n, group, index)`; the full view is `#ctf` (`.ctf`, `.ct.ct-big`) | counter.js, styles.css (`.ct`) | ring fills `--on` with each tap (`pathLength="100"`); at the count the number gives way to a tick that pops; a dua said once ticks in one tap (`.is-once`); every dua has Full view, which steps through its group with a progress bar; key is `chapter:entry`, kept until the next Fajr |
| Category pills | `.qp-tabs.au-cats` buttons (`role="tab"`, `aria-selected`), data in `HISN_CATS` (hisn.js) | app.js, styles.css | as the Quran tabs; the chosen pill fills with ink |
| Back and breadcrumb | `crumbs(up, here)` inside `<nav class="crumbs" aria-label="Breadcrumb">`; `up` is the screens above, nearest last, each `{ label, href }` or `{ label, act }` | controls.js, styles.css (`.crumbs`) | Back dips when pressed; it steps back in the history when the screen above is the one you came from, so it never piles up steps; a TV remote's Back presses it when nothing is open on top; each Settings section has its own address (`#settings/display`) |
| Sheet | `sheet(dialog, { history, panel })` → `{ open, close, grab }` | controls.js, styles.css (`.sheet`, `.sheet-grab`) | on a phone (≤ 48rem) it slides up from the bottom edge with a grab handle and slides back down when closed: its buttons, a tap on the dimmed page, Escape or a remote's Back, a pull down by the handle (a third of the way, or a flick), or the back gesture (one history step); tablets and TVs keep the rounded card, which fades in. Every window uses it |
| Prayer sheet | `openPrayer(key)` → `#prs` | app.js, clocks.js (`data-pr`), styles.css (`.prs`) | a tap on a prayer's bell or any cell of its column on Today (OK on the bell with a remote) opens that prayer: adhan and iqama (khutbahs for Jumu'ah), the weather at adhan, its alert switches and minutes, and the adhan offset. It saves as it changes and Settings, Adhan and alerts shows the same; *More alert settings* opens the full card there. Closing puts the focus back on its bell |
| Share on phones | `#shs` | app.js, index.html | on a phone the share icon (a tray with an arrow) opens a sheet with the four share choices as rows; wider screens keep the pills |
| Settings list (phones) | `#set-hub`, `fillHub()` | app.js (`route`), index.html, styles.css (`.set-hub`, `.hub-tile`) | on a phone plain `#settings` is a list of the five sections, each with its current value; a section (`#settings/<sub>`) gets its name as the title with Back and *Settings / …* above. Tablets and TVs keep the row of section tabs, and plain `#settings` goes to the last section. Crossing the phone width redraws the screen |
| Swipe | `onSwipe(el, fn, ok)`, `slideIn(el, dir)` | controls.js | a clear sideways one-finger swipe (60px or more, mostly sideways, under 0.8 s). Never from a control, a sideways-scrolling row, an open window or the outer 24px (the system's back gesture); it also listens where the touch began, as a redraw can remove it. Phones: Settings sections (in place, so Back still goes to the list), Adhkar categories and the Quran library tabs, with the new view sliding in from that side. Any touch screen: Today's table to tomorrow's ("Tomorrow" in its corner) for 30 s, or until a swipe back. A remote and a mouse use the tabs and Month as before |
| Bar actions | `.tb-btn[data-short]` | index.html, look.css (Action tiles) | the top bar's own actions (Brightness, Screen on, Full screen, Exit) look like the tabs beside them: an icon over a short word, no box. Only these; everything else is a Button |
| Through a window and Amount | `#set-wxglass` switch (`settings.wxGlass`), `#set-wxamount` (`settings.wxAmount` 0–4 → `WX_AMOUNTS` .4/.7/1/1.5/2.2) | app.js, sky.js (`amount`, `pAmt`), skyfx.js (glass section, `AMT()`), index.html | the window has its own glass per weather: rain drops that run down, snow crystals that stick then melt into drops, hail that bounces and leaves drops, fog that mists it, clean dry glass otherwise. Amount scales only what falls (rain, snow, hail), in the sky and on the glass, in the realistic and printed skies; clouds and fog stay real. Five named stops under the slider; greyed out while the weather background is off. The glass is its own canvas in front of the page (`.sky-drops`, `fxHost` in skyfx.js, the full height of the screen, drawing only see-through marks); the sky stays behind |
| Weather background note | `#wxback-note`, `skyWhy()` | app.js, sky.js | the line under the Picture says "The realistic sky is running." or why it is not: no WebGL, the device looked slow (the printed sky is kept for a week), reduce motion, no sky for this theme or brightness |
| Qibla ring | `#tab-qibla`, `showQibla(place, units)` / `hideQibla()` | qibla.js, styles.css (`.qb`) | the sheet's ring with a green (`--on`) arc from north to a small mihrab at the Qibla; with a live compass the ring turns with the device (painted once a frame, no transitions) and closes in green, the mihrab at the top, when facing within 3°. The button shows only on an iPhone or a device that has sent a compass reading; the compass stops when the tab is left |
| Tab bars | `fitBar(nav)`, `markMore()` | app.js, index.html (`[data-slot]`), look.css (Tab bars) | phones (bottom bar) and tablets and TVs (the bottom line) hold Home, Adhkar, Quran, Weather, Qibla, Settings, Month, Feedback and Help in that order, each an icon over its name. As many as fit stay (a phone tab is at least 4.5rem wide; on the bottom line they stop 16px before the screen's buttons); the rest go under More, which shows only when it holds something and lights up while its screen is open. Refitted on any resize, a turn, the fonts loading or the buttons changing width. The More menu lists its entries top to bottom in the same order. On phones both bars float over the page (see Floating bars) |
| Floating bars (phones) | `.topbar`, `.dockbar`; `barSizes()`, `edgeFade()` | app.js, look.css (before the Liquid Glass section) | the page runs under the top bar and the bottom bar, which float over it; their heights pad the page (`--bar-t`, `--bar-b`). The top bar's glass fades in as the page scrolls (`--fa`, 0 to 1), so at rest the sky reaches the top of the screen; the bottom bar is a blurred, translucent veil, except at Darkest, where Classic and Rounded show an amber gradient pill held in from the sides (Liquid Glass keeps its own glass pill, held in the same way at every brightness). The blur is dropped where `color-mix()` is missing (the Fire 7's Chrome 108): a plain tint instead. The open tab is an inset pill behind it (`::before`; a clear glass lens in Liquid Glass) |
| Dialog | `.qp-dlg` › `.qp-dlg-in`, `.fb`, `.ctf`, each opened and closed through `sheet()` | styles.css | rounded card, ink primary button on the right |

## Buttons

One system, so every button has the same size and shape. It lives at the end of look.css (Buttons: one system) and its
sizes are tokens: `--btn-h` 2.75rem (44px), `--btn-px`, `--btn-fs` .875rem, `--btn-ic` 1.15rem.

| Kind | Markup | Looks like | Use for |
|---|---|---|---|
| Button | `<button class="d-btn d-btn-outline">` + optional icon `<svg>` + words | 44px pill, 1px ink-35% border, words in ink, 600 weight | every action with words: Read aloud, Play, Fix, Search, Save, Try again |
| Main button | add `d-btn-primary` | the same pill filled with ink | the one main action of a view or window (Send, Create and add); at most one per view |
| On | `aria-pressed="true"` | the same pill filled with `--clear` | a button that toggles (on while it is pressed) |
| Remove | `.act-tile.act-danger` | the same pill in `--risk` | deletes or removes; acts at once and offers Undo |
| Icon button | `.qp-ic` (icon only, name in `aria-label` and `title`) | 44px circle, no border | an action repeated on every row of a list: heart, add to playlist, download, more |
| Bar action | `.tb-btn[data-short]` | icon over a short word, like the tabs | only the top bar's own actions (Brightness, Screen on, Full screen) |

- `.act-tile` (the older name) draws the same pill as `.d-btn`, so either class gives the standard button. New code uses `.d-btn`.
- Do not set a height, padding, radius or font size on a button in a screen's own CSS. Position it (margin, `align-self`,
  `position`) and nothing else. If a screen needs a different size, it is a new kind: add it here and to the tokens first.
- Not buttons, and keeping their own shape: segmented tabs and filter pills (`.d-tab`, `.qp-tabs`, `.d-join`), list rows,
  choice cards (`.ck-opt`, swatches), steppers, links in text (`.link-btn`), the big red Stop for a sounding adhan
  (`.d-btn-error`), the player's round Play, and the tab bars.
- A button that is busy or not available is `disabled`: faded, and it does not dip when pressed.
- Something that removes or deletes acts at once and offers Undo through `say(text, { label: 'Undo', fn })` for
  8 seconds; it is deleted for good only once the message has gone. It never asks "Are you sure?" first.
- An icon that changes with its state (play and pause, Keep offline and Stop) turns into place with `mo.turn`.

## TV remote and keyboard

`remote.js` moves the focus with the arrow keys, as a TV's own menus do, because many TV browsers only scroll with them.

- ↑ ↓ ← → go to the nearest control that way; OK (Enter) presses it; Back (Escape) closes what is open.
- The arrows keep to the part of the screen they are in (the page, the player, the bottom bar, the top-bar buttons) and
  cross to the next part at its edge; ← and → keep to the row unless nothing on the row is that way.
- An open window (Now playing, a dialog, the More menu) keeps the arrows inside it. A window opens with the focus on
  its likeliest control (Now playing: Play/Pause); choosing from a menu with OK puts the focus back on the menu's button.
- Controls keep the arrows they need: text being typed (← → move the caret until its end), a slider (← →), a number
  box (↑ ↓), a time box, the tour, a playlist row being moved.
- Anything new must be reachable this way: a real `button`, `a`, `input`, `select` or `summary`, visible, not
  `tabindex="-1"`. Check it with the keyboard only, at 1280×720 and 1920×1080.

## Words

Plain words that explain themselves (no one is there to help): "this device", never "this tablet"; a control's name
says what it does ("Before iqama", "Tap − for earlier or + for later"). When a control changes, update its note in
Settings and its page in the guide (`scripts/guide/chapters`, then `node scripts/guide/build.mjs`).

## Liquid Glass

`look: 'liquid'` is the Rounded theme's layout (`data-palette="rounded"`) with `data-liquid="on"`: Stitch's green and blue colours and soft glows, and glass (blur
behind a see-through fill). Home is one frosted sheet (`#clock .sh`, the only blur besides the bars) holding see-through cards (clock, five prayer cards, phone
rows) with no lines between rows; the countdown and next prayer are a green (light) or teal (Dim) gradient. Light by day (sage), navy at Dim; Darkest stays amber
on black with no glass. The colours are the `--lg-*` tokens in look.css, fixed `rgb()` values so the Fire 7's Chrome 108 reads them (no `color-mix()` after the
Liquid Glass comment; selfcheck fails if one appears). It keeps the app's own fonts and the weather background (choosing the theme leaves it as it was). Full screen:
the Board clock style gets the same sheet and backdrop (`#dx-clock`); the other five clock styles keep their plain look on the glass backdrop. The open tab in the
bottom bar is a clear glass lens. Without blur support, or with reduced transparency asked for, the same surfaces are solid.

## Before you open a PR

- [ ] Uses the components and tokens above; no new hex colours, radii or durations
- [ ] Every new button is a `.d-btn` pill (or a `.qp-ic` circle in a list row), with no size or shape of its own
- [ ] Controls are rounded, the sheet stays printed
- [ ] 44px targets, visible focus, labelled for screen readers
- [ ] Every new control reachable with the arrow keys alone (TV remote), and a new window opens with the focus inside it
- [ ] Checked by day and at Darkest, in the Classic, E-ink, Rounded and Liquid Glass themes, at phone (390px) and Fire 7 (1024×648) sizes
- [ ] Nothing the Fire 7's Chrome 108 lacks outside an `@supports` fallback: no `color-mix()` after the Liquid Glass comment, no `@starting-style`
- [ ] Reduce motion: nothing moves; E-ink: nothing animates
- [ ] `node scripts/selfcheck.mjs` passes; `sw.js` cache name raised; a new file added to `SHELL` and `WATCHED`
- [ ] Settings notes and the guide match what is on screen
