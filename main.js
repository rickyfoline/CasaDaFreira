(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const INK = [22, 19, 15];

  /* ---------- hero entrance (once, on load) ---------- */
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('entered')));

  /* ---------- nav ---------- */
  const nav = document.querySelector('.nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const menuBtn = document.querySelector('.menu-btn');
  const menu = document.getElementById('menu-movel');
  const setMenu = (open) => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.querySelector('.menu-label').textContent = open ? 'Fechar' : 'Menu';
    menu.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  };
  menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });

  /* ---------- halftone prints: the photograph develops as ink dots ---------- */
  const test = document.createElement('canvas');
  if (!test.getContext || !test.getContext('2d')) { root.classList.add('no-canvas'); }

  const prints = [...document.querySelectorAll('[data-print]')];
  const state = new WeakMap();

  function sample(fig) {
    const img = fig.querySelector('img');
    const canvas = fig.querySelector('canvas');
    const rect = fig.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    if (!img.naturalWidth || w < 4 || h < 4) return null;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cell = w < 200 ? 4 : w < 520 ? 5 : 6;          // css px between dots
    const cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / (cell * 0.866)) + 1;
    // cover-fit the photograph into a tiny grid, one pixel per dot
    const off = document.createElement('canvas');
    off.width = cols; off.height = rows;
    const o = off.getContext('2d', { willReadFrequently: true });
    const ir = img.naturalWidth / img.naturalHeight, fr = w / h;
    let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
    if (ir > fr) { sw = sh * fr; sx = (img.naturalWidth - sw) / 2; } else { sh = sw / fr; sy = (img.naturalHeight - sh) / 2; }
    o.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
    const data = o.getImageData(0, 0, cols, rows).data;
    const lum = new Float32Array(cols * rows);
    let min = 1, max = 0;
    for (let i = 0; i < cols * rows; i++) {
      const l = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
      lum[i] = l; if (l < min) min = l; if (l > max) max = l;
    }
    const span = Math.max(0.2, max - min);
    for (let i = 0; i < lum.length; i++) lum[i] = Math.min(1, Math.max(0, (lum[i] - min) / span));
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas, ctx, w, h, cell, cols, rows, lum };
  }

  function draw(s, p) {
    const { ctx, w, h, cell, cols, rows, lum } = s;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgb(${INK.join(',')})`;
    const maxR = cell * 0.56;
    const rowH = cell * 0.866;
    ctx.beginPath();
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * cell / 2;
      for (let x = 0; x < cols; x++) {
        const dark = 1 - lum[y * cols + x];
        // darks arrive before the light tones
        const t = Math.min(1, Math.max(0, (p * 1.5 - (1 - dark) * 0.5)));
        const e = 1 - Math.pow(1 - t, 3);
        const r = maxR * Math.pow(dark, 1.15) * e;
        if (r < 0.25) continue;
        const cx = x * cell + off, cy = y * rowH;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  function develop(fig, instant) {
    let s = state.get(fig);
    if (!s || s.w !== Math.round(fig.getBoundingClientRect().width)) {
      s = sample(fig); if (!s) return; state.set(fig, s);
    }
    const toColour = () => { if (fig.dataset.print === 'photo') fig.classList.add('colour'); };
    if (instant || reduce) { draw(s, 1); s.done = true; toColour(); return; }
    const dur = 1500, delay = +(fig.dataset.delay || 0), t0 = performance.now() + delay;
    const tick = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / dur));
      draw(s, p);
      if (p < 1) requestAnimationFrame(tick); else { s.done = true; setTimeout(toColour, 350); }
    };
    requestAnimationFrame(tick);
  }

  function whenLoaded(fig, fn) {
    const img = fig.querySelector('img');
    if (img.complete && img.naturalWidth) fn(); else img.addEventListener('load', fn, { once: true });
  }

  const seen = new WeakSet();
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const fig = en.target;
      if (seen.has(fig)) return;
      seen.add(fig);
      io.unobserve(fig);
      whenLoaded(fig, () => develop(fig, false));
    });
  }, { threshold: 0.25 });
  prints.forEach(fig => {
    if (fig.classList.contains('medal-pic')) return; // the medallion develops with its chapter
    io.observe(fig);
  });

  // redraw at the new size after a resize
  let rz;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => prints.forEach(fig => { if (seen.has(fig) || fig.classList.contains('is-on')) whenLoaded(fig, () => { state.delete(fig); develop(fig, true); }); }), 150);
  });

  /* ---------- chapters: pinned for two screens, the medallion follows ---------- */
  const chapters = document.querySelector('.chapters');
  const steps = [...document.querySelectorAll('.step')];
  const medals = [...document.querySelectorAll('.medal-pic')];
  const ring = document.querySelector('.medal-ring');
  const cnt = document.querySelector('.medal-count .cnt');
  const mqPin = matchMedia('(min-width: 821px)');
  let active = -1;

  function setStep(i) {
    if (i === active) return;
    const prev = active; active = i;
    steps.forEach((s, k) => s.classList.toggle('is-on', k === i));
    medals.forEach((m, k) => {
      m.classList.remove('was-on');
      if (k === prev) m.classList.add('was-on');
      m.classList.toggle('is-on', k === i);
    });
    cnt.textContent = String(i + 1).padStart(2, '0');
    const fig = medals[i];
    if (!seen.has(fig)) { seen.add(fig); whenLoaded(fig, () => develop(fig, false)); }
  }

  function chapterScroll() {
    if (!mqPin.matches) return;
    const r = chapters.getBoundingClientRect();
    const total = r.height - innerHeight;
    const p = Math.min(1, Math.max(0, -r.top / total));
    ring.style.setProperty('--p', p.toFixed(4));
    setStep(Math.min(3, Math.floor(p * 4 * 0.999)));
  }
  addEventListener('scroll', chapterScroll, { passive: true });
  addEventListener('resize', chapterScroll);

  const chapIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && active < 0) { setStep(0); chapterScroll(); } }), { threshold: 0.1 });
  chapIO.observe(chapters);

  steps.forEach((s, i) => s.querySelector('button').addEventListener('click', () => {
    if (!mqPin.matches) return;
    const top = chapters.getBoundingClientRect().top + scrollY;
    const total = chapters.offsetHeight - innerHeight;
    scrollTo({ top: top + total * (i + 0.5) / 4, behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------- big word: letters rise once ---------- */
  const word = document.querySelector('.big-word span');
  if (word) {
    const text = word.textContent;
    word.textContent = '';
    [...text].forEach((c, i) => {
      const s = document.createElement('span');
      s.className = 'ch'; s.textContent = c;
      // a wave that tightens towards the end
      s.style.transitionDelay = (Math.pow(i, 0.8) * 0.07).toFixed(3) + 's';
      word.appendChild(s);
    });
    const wio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { word.parentElement.classList.add('in'); wio.disconnect(); } }), { threshold: 0.4 });
    wio.observe(word);
  }

  /* ---------- order form ---------- */
  const form = document.querySelector('.order-form');
  form.addEventListener('submit', e => {
    let ok = true;
    const nome = form.querySelector('#f-nome'), email = form.querySelector('#f-email');
    const check = (el, err, valid) => {
      el.setAttribute('aria-invalid', String(!valid));
      el.setAttribute('aria-describedby', err.id);
      err.hidden = valid; if (!valid && ok) { el.focus(); ok = false; }
    };
    check(nome, document.getElementById('e-nome'), nome.value.trim().length > 1);
    check(email, document.getElementById('e-email'), /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim()));
    e.preventDefault();
    document.getElementById('enviado').hidden = !ok;
  });
})();
