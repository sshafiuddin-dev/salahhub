// Runs first, before the page paints. Kept out of index.html so the Content-Security-Policy can forbid inline scripts.
// Apply the saved theme and clock style before first paint
// The look and the last brightness level shown; app.js works out the right level once the prayer times are known
try { var s = JSON.parse(localStorage.getItem('iqama-settings') || '{}'), d = document.documentElement, dim = +localStorage.getItem('iqama-dim') || 0;
  const look = s.look || (s.palette === 'contrast' ? 'contrast' : 'paper');
  d.dataset.palette = look === 'liquid' ? 'rounded' : look; d.dataset.liquid = look === 'liquid' ? 'on' : 'off'; d.dataset.clock = s.clock || 'board';
  d.dataset.dim = String(dim); d.dataset.theme = dim === 3 || (dim === 2 && (look === 'contrast' || look === 'liquid')) ? 'dark' : 'light'; } catch (e) {}
// Until app.js has drawn Home, a grey outline stands in for it (look.css, .sk-today); if app.js never runs, the page shows as it is after 15 seconds
document.documentElement.classList.add('loading'); setTimeout(function () { document.documentElement.classList.remove('loading'); }, 15000);
// Browsers before Chrome 105 (LG TVs up to 2023) skip much of the stylesheets: old-browser.js rewrites them there, and only there
if (!(window.CSS && CSS.supports('height', '1cqh'))) document.head.appendChild(Object.assign(document.createElement('script'), { src: document.currentScript.src.replace('boot.js', 'old-browser.js') }));
