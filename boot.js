// Runs first, before the page paints. Kept out of index.html so the Content-Security-Policy can forbid inline scripts.
// Apply the saved theme and clock style before first paint
// The look and the last brightness level shown; app.js works out the right level once the prayer times are known
try { var s = JSON.parse(localStorage.getItem('iqama-settings') || '{}'), d = document.documentElement, dim = +localStorage.getItem('iqama-dim') || 0;
  const look = s.look || (s.palette === 'contrast' ? 'contrast' : 'paper');
  d.dataset.palette = look === 'liquid' ? 'rounded' : look; d.dataset.liquid = look === 'liquid' ? 'on' : 'off'; d.dataset.clock = s.clock || 'board';
  d.dataset.dim = String(dim); d.dataset.theme = dim === 3 || (dim === 2 && (look === 'contrast' || look === 'liquid')) ? 'dark' : 'light'; } catch (e) {}
