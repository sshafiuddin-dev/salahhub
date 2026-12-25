// Loaded by boot.js only in browsers before Chrome 105, such as LG TVs up to 2023 (webOS 22 is Chrome 87, webOS 23 is Chrome 94).
// They drop any rule that uses CSS they do not know, so each stylesheet is fetched and put back in words they do.
// Tested down to Chrome 87; app.js itself needs 85 (??=). Newer browsers never load this file.
(() => {
  const has = (sel) => { try { document.querySelector(sel); return true; } catch (e) { return false; } };
  const noIs = !has(':is(a)'), noMove = !CSS.supports('translate', '1px'), noDvh = !CSS.supports('height', '1dvh'), noLayer = !window.CSSLayerBlockRule;

  // @layer name { rules } becomes just the rules (daisy.css). Rules outside a layer always win over those inside, so every
  // other stylesheet's selectors get an id's worth of extra weight (lift)
  function unlayer(css) {
    for (let m; (m = /@layer [a-z]+\{/.exec(css));) {
      let end = m.index + m[0].length;
      for (let depth = 1; depth && end < css.length; end++) depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0;
      css = css.slice(0, m.index) + css.slice(m.index + m[0].length, end - 1) + css.slice(end);
    }
    return css;
  }
  // Before Chrome 88 there is no :is() and no list in :not(), and their stand-ins weigh differently: :not(a):not(b) counts
  // both, :-webkit-any() always counts as one class. Each selector is padded so that all end up the same amount too heavy.
  const NOT_LIST = /:not\(([^()]*,[^()]*)\)/g, IS = /:is\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;
  function weight(sel) {
    let over = 0, ids = 1;
    for (const [, list] of sel.matchAll(NOT_LIST)) over += list.split(',').length - 1;
    for (const [, list] of sel.matchAll(IS)) { if (list.includes('#')) ids++; else if (!/[.[:]/.test(list)) over++; }
    return ':not(#x)'.repeat(ids) + ':not(.x)'.repeat(Math.max(0, 6 - over));
  }
  const lift = (css) => css.replace(/([^{};]+)\{/g, (all, sel) => {
    if (/^\s*(@|from\b|to\b|[\d.]+%)/.test(sel)) return all; // @media and the like, and the steps of @keyframes
    return `${sel.trim().split(/,(?![^(]*\))/).map(s => s.trim()).map(s => {
      const w = noIs ? weight(s) : ':not(#x)';
      return /^(:root|html\b|\[[^\]]*\])/.test(s) ? s.replace(/^(:root|html|\[[^\]]*\])/, (a) => a + w) : `:root${w} ${s}`;
    }).join(', ')} {`;
  });
  // translate, rotate and scale become one transform, in the order the browser applies them
  function move(body) {
    const got = {};
    const rest = body.replace(/(^|[;\s])(translate|rotate|scale|transform):\s*([^;}]+);?/g, (all, pre, prop, val) => { got[prop] = val.trim(); return pre; });
    if (!got.translate && !got.rotate && !got.scale) return body;
    const args = (v) => v.replace(/ (?![^(]*\))/g, ', '); // the spaces between values, not those inside calc()
    const all = ['translate', 'rotate', 'scale'].filter(k => got[k] && got[k] !== 'none').map(k => `${k}(${args(got[k])})`);
    if (got.transform && got.transform !== 'none') all.push(got.transform);
    return `${rest.replace(/;?\s*$/, ';')} transform: ${all.join(' ') || 'none'}; `;
  }
  function rewrite(css) {
    css = css.replace(/\/\*[\s\S]*?\*\//g, '');
    if (noLayer) css = css.includes('@layer') ? unlayer(css) : lift(css);
    css = css.replace(/container-type:\s*size/g, 'contain: size layout; --cq: 1').replace(/(\d*\.?\d+)cq([hw])\b/g, 'calc($1 * var(--cq$2, 1v$2))');
    if (noDvh) css = css.replace(/(\d)[ds]v([hw])\b/g, '$1v$2');
    if (noIs) css = css.replace(/:(is|where)\(/g, ':-webkit-any(');
    if (noIs) css = css.replace(NOT_LIST, (all, list) => list.split(',').map(s => `:not(${s.trim()})`).join(''));
    if (noMove) css = css.replace(/\{([^{}]*)\}/g, (all, body) => `{${move(body)}}`)
      .replace(/(transition:|,)(\s*)(translate|rotate|scale)(?= )/g, '$1$2transform');
    return css;
  }
  const start = () => {
    // The size of the boxes the clock is measured from (container units), again whenever one changes or its styles arrive
    const boxes = [...document.querySelectorAll('#tab-today, .dx-main, .dx-small')];
    const measure = () => boxes.forEach((el) => {
      const s = getComputedStyle(el), on = s.getPropertyValue('--cq') && el.clientWidth;
      const set = (k, px) => (on ? el.style.setProperty(k, `${px / 100}px`) : el.style.removeProperty(k));
      set('--cqw', el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight));
      set('--cqh', el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom));
    });
    const ro = new ResizeObserver(measure);
    boxes.forEach(el => ro.observe(el));
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      if (link.href.endsWith('fonts.css')) continue; // nothing new in it, and its addresses are relative
      fetch(link.href).then(r => (r.ok ? r.text() : Promise.reject())).then(css => {
        link.replaceWith(Object.assign(document.createElement('style'), { textContent: rewrite(css) }));
        measure();
      }).catch(() => {}); // left as it was
    }
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start(); // this file can arrive after the page is read
})();
