# Working on IqamaHub (web app)

Read [PRODUCT.md](PRODUCT.md) (who it is for, what must never break) and [DESIGN.md](DESIGN.md) (the components, tokens and the checklist at its end) before changing anything.

- **No build step.** Static site on Cloudflare Pages; edit the files and they ship. The guide is the one built output: edit `scripts/guide/chapters/*.html`, then run `node scripts/guide/build.mjs` and commit `guide/`.
- **Test:** `node scripts/selfcheck.mjs` must pass. Lines about iscj.org, nominatim or open-meteo failing to load are network noise when offline.
- **Every shipped change:** raise `CACHE` in `sw.js` (`iqama-vNNN`); a new file goes into `SHELL` and `WATCHED` there.
- **Oldest screen: a 2015 Fire 7 (Chrome 108).** No `color-mix()` after the Liquid Glass comment in `look.css` (selfcheck fails), no `@starting-style`; use `@supports` with a plain fallback for anything newer. Animate only opacity, transform and colour.
- **LG TVs from 2022 and 2023 (Chrome 87 and 94)** work through `old-browser.js`, which `boot.js` loads only before Chrome 105 and which rewrites the stylesheets for them. No top-level `await` (selfcheck fails), and no script syntax newer than Chrome 87.
- **Themes** are `data-palette` on `<html>` (paper = Classic, eink, hand, rounded, contrast); Liquid Glass is `rounded` plus `data-liquid="on"`. Brightness is `data-dim` 0 to 4. Every Rounded or Liquid rule is scoped to its attribute so the other themes do not change.
- **Words:** "this device", never "this tablet". Religious text is never typed from memory: copy it from a named source and show the reference (PRODUCT.md, principle 6).
- **Quick look:** `python3 -m http.server 8767` in the repo root, then open `http://localhost:8767/`. Weather, ISCJ and OpenStreetMap need network access.

## Pull requests

- The repo is public: no private links, tokens or session links in commits or PR text.
- One change per PR; the owner merges them one at a time. If PRs are stacked on each other, merge the bottom one first and retarget the next to `main` before merging it, then check that `main` has the change (two stacked PRs were once merged into their own branches and never reached `main`).
- State what was checked and what was not (devices, themes, the Fire 7).

The Android app is a separate repo, [salahhub-android](https://github.com/sshafiuddin-dev/salahhub-android); it shows this site, so a web change reaches it without an app release.
