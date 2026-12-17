# IqamaHub

Your salah companion: adhan and iqama times on any screen, even your smart TV. An installable web app that turns a spare
tablet, phone, computer or smart TV into a prayer clock for your home or masjid: adhan and iqama times, a countdown,
alerts, weather, adhkar, a Quran player, the Qibla direction, and Ramadan and Eid al-Fitr.
No account, no tracking: settings stay on the device.

- App: https://iqamahub.app
- Guide: https://iqamahub.app/guide/
- Android app (a sideloaded app that shows this site, with its own alarms, widgets and Android Auto): https://github.com/sshafiuddin-dev/salahhub-android, latest build at https://iqamahub.app/android
- Made by [Shafiuddin Syed](https://sshafiuddin.pages.dev)

## Design

[DESIGN.md](DESIGN.md) is the baseline for every change: colours, shapes, type, motion and the controls to use. [PRODUCT.md](PRODUCT.md) says who the app is for and what must never break.

Six themes (Settings › Theme and clock): Classic (the default, a printed timetable), E-ink, Handwritten, Rounded, Liquid Glass and High contrast, each at five brightness levels (Bright, Soft, Dim, Darkest, Black). The oldest supported screen is a 2015 Fire 7 (Chrome 108), so new CSS needs a fallback there.

## How it is built

A static site with no build step (the output of the two small build scripts is committed), hosted on Cloudflare Pages.

```
/                  the app (index.html, app.js, styles.css, ...)
/guide/            the user guide, built from scripts/guide/chapters by scripts/guide/build.mjs
/functions/api/    /api/iqama (reads iscj.org or another listed masjid's site, cached at the edge), /api/where (approximate city for a new device, keeps nothing)
                  and /api/csp-report (logs policy reports, stores nothing)
/scripts/          selfcheck.mjs (tests), fetch-iqama.mjs and fetch-hisn.mjs (daily and monthly data jobs), daisy/ (CSS build)
/_headers          security headers
```

Cloudflare Pages settings: connect this repo, leave the build command empty, output directory `/` (the repo root).

## Tests

`node scripts/selfcheck.mjs` (needs only Node; some lines about iscj.org or open-meteo failing to load are network noise when offline). Raise the cache name in `sw.js` with every change that ships.

## Data jobs (GitHub Actions)

- `iqama.yml` copies today's ISCJ iqama times into `iqama.json` every day.
- `hisn.yml` refreshes `hisn-text.json` (Hisn al-Muslim text) once a month.

## Credits

Every outside source (Quran recitations, Hisn al-Muslim, hadith and Quran text, adhan recordings, prayer-time calculator, iqama times, weather data,
libraries and fonts) is listed with its licence in [CREDITS.md](CREDITS.md).
