// Video showcase (data in showcase-data.js) + playback rules.
(function () {
  const data = window.SHOWCASE || {sim: [], robot: []};
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  let refresh = () => {};

  // Sources are attached as the clips approach the viewport.
  function autoVideo(src, poster, cls) {
    const v = el('video', 'auto' + (cls ? ' ' + cls : ''));
    v.defaultMuted = v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    if (poster) v.poster = poster;
    v.dataset.src = src;
    return v;
  }

  // Simulation grid with dataset tabs.
  const grid = document.getElementById('sim-grid'), tabs = document.getElementById('sim-tabs');
  if (grid && tabs) {
    const sets = [...new Set(data.sim.map(c => c.ds))];
    const show = ds => {
      for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.ds === ds ? 'true' : 'false');
      for (const card of grid.children) card.hidden = card.dataset.ds !== ds;
      refresh();
    };
    for (const ds of sets) {
      const n = data.sim.filter(c => c.ds === ds).length;
      const b = el('button', 'seg', esc(ds) + ' <span>' + n + '</span>');
      b.type = 'button'; b.dataset.ds = ds; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => show(ds));
      tabs.appendChild(b);
    }
    for (const c of data.sim) {
      const card = el('figure', 'card'); card.dataset.ds = c.ds;
      card.appendChild(autoVideo(c.video || 'assets/video/pairs/' + c.id + '.mp4', c.poster || 'assets/video/pairs/' + c.id + '.jpg', 'pair'));
      card.appendChild(el('figcaption', '', '<b>' + esc(c.title) + '</b><span class="tag">' + esc(c.ds) + ' · ' + esc(c.id) + '</span>' +
        (c.note ? '<span class="small">' + esc(c.note) + '</span>' : '')));
      grid.appendChild(card);
    }
    if (sets.length) show(sets[0]);
  }

  // Real-robot slots: [human | simulation] pair (if any; `views` = switchable versions, first is the default) + real-robot panel.
  // A slot with `human` + `sim` (16:9 each) shows three equal panels instead of the pair.
  const rgrid = document.getElementById('robot-grid'), rslots = document.getElementById('robot-slots');
  if (rgrid && rslots) {
    for (const s of data.robot) {
      if (!s.real) continue;
      const views = s.views || (s.pair ? [{label: '', pair: s.pair, poster: s.pairPoster}] : []);
      const triple = !!(s.human && s.sim);     // 11-13: human | simulation | real robot, three 16:9 panels
      const card = el('figure', 'card' + (triple ? ' tri tri3' : views.length ? ' tri' : ''));
      const row = el('div', 'panels');
      let pv = null;
      const panel = (src, poster, label) => { const d = el('div', 'real'); d.appendChild(autoVideo(src, poster, 'wide')); d.appendChild(el('span', 'plabel', label)); return d; };
      if (triple) { row.appendChild(panel(s.human, s.humanPoster, 'Human video')); row.appendChild(panel(s.sim, s.simPoster, 'Simulation (MuJoCo)')); }
      else if (views.length) { pv = autoVideo(views[0].pair, views[0].poster, 'pair'); row.appendChild(pv); }
      const real = el('div', 'real');
      const recording = autoVideo(s.real, s.realPoster, 'wide');
      recording.setAttribute('aria-label', 'Real robot: ' + s.title + ' (3× speed)');
      recording.controls = !triple && !views.length;
      real.appendChild(recording);
      real.appendChild(el('span', 'plabel', 'Real robot · 3×'));
      row.appendChild(real);
      card.appendChild(row);
      card.appendChild(el('figcaption', '', '<b>' + esc(s.title) + '</b>' + (s.ds ? '<span class="tag">' + esc(s.ds) + '</span>' : '') +
        (s.note ? '<span class="small">' + esc(s.note) + '</span>' : '')));
      if (views.length > 1) {     // view switch: swap the pair video, keep playing if it was
        const bar = el('span', 'segbar mini');
        bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Camera view');
        views.forEach((vw, i) => {
          const b = el('button', 'seg', esc(vw.label || 'View ' + (i + 1)));
          b.type = 'button'; b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
          b.addEventListener('click', () => {
            for (const o of bar.children) o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
            if (pv.dataset.src === vw.pair) return;
            pv.dataset.src = vw.pair;
            if (vw.poster) pv.poster = vw.poster;
            if (pv.getAttribute('src')) { pv.src = vw.pair; refresh(); }
          });
          bar.appendChild(b);
        });
        card.querySelector('figcaption').appendChild(bar);
      }
      if (s.replay) {     // interactive 3D replay, loaded only on first click
        const btn = el('button', 'seg3d', '3D view');
        btn.type = 'button'; btn.setAttribute('aria-expanded', 'false');
        let wrap = null;
        btn.addEventListener('click', () => {
          if (!wrap) {
            wrap = el('div', 'replay-wrap');
            const f = el('iframe');
            f.allow = 'autoplay; fullscreen';
            f.src = 'replay/index.html?clip=' + encodeURIComponent(s.replay);
            f.title = 'Interactive 3D replay: ' + s.title;
            wrap.appendChild(f);
            card.appendChild(wrap);
          } else wrap.hidden = !wrap.hidden;
          btn.setAttribute('aria-expanded', wrap.hidden ? 'false' : 'true');
          btn.textContent = wrap.hidden ? '3D view' : 'Hide 3D view';
        });
        card.querySelector('figcaption').appendChild(btn);
      }
      (triple || views.length ? rgrid : rslots).appendChild(card);
    }
  }

  // Our recordings: clip picker + the 4D viewer (viewer/?set=self), created on the first click.
  const picker = document.getElementById('rec-picker');
  if (picker) {
    const frame = document.getElementById('rec-frame'), ph = document.getElementById('rec-ph'), cap = document.getElementById('rec-caption');
    let clips = [], current = null, iframe = null;
    const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
    const load = () => {
      if (!iframe) { iframe = el('iframe'); iframe.title = 'CoGeFlow 4D viewer: our recordings'; iframe.setAttribute('allow', 'autoplay; fullscreen'); frame.appendChild(iframe); ph.hidden = true; }
      iframe.src = 'viewer/index.html?v=31fee6e8862c&set=self&embed=1&clip=' + encodeURIComponent(current.id);
    };
    const select = (c, open) => {
      current = c;
      for (const b of picker.children) b.setAttribute('aria-selected', b.dataset.id === c.id ? 'true' : 'false');
      cap.innerHTML = '<b>' + esc(cap1(c.task)) + '.</b> ' + esc(c.caption) + ' <span class="tag">' + esc(c.model_description || c.model) + '</span>';
      document.getElementById('rec-ph-img').src = c.thumbnail.replace(/^data/, 'viewer/data');
      document.getElementById('rec-ph-size').textContent = c.frames + ' frames · ' + ((c.bytes) / 1048576).toFixed(1) + ' MB of geometry';
      if (open || iframe) load();
    };
    fetch('viewer/data/self/catalog.json?v=e6aa7786f078').then(r => r.json()).then(cat => {
      clips = cat.clips;
      for (const c of clips) {
        const b = el('button', 'rec-card', '<img src="' + esc(c.thumbnail.replace(/^data/, 'viewer/data')) + '" alt="" loading="lazy"><span><b>' + esc(cap1(c.task)) + '</b><small>' + c.frames + ' frames</small></span>');
        b.type = 'button'; b.dataset.id = c.id; b.setAttribute('role', 'tab');
        b.addEventListener('click', () => select(c, true));
        picker.appendChild(b);
      }
      if (clips.length) select(clips[0], false);
    }).catch(() => { cap.textContent = 'The recordings could not be loaded (serve the page over HTTP).'; });
    document.getElementById('rec-load').addEventListener('click', () => current && load());
  }

  // Buffer nearby clips, but only run visible panels in the foreground tab.
  const autos = [...document.querySelectorAll('video.auto')];
  const visible = new Set();
  const pausedByUser = new WeakSet();
  const prepare = v => {
    if (v.getAttribute('src')) return;
    v.preload = 'auto';
    v.src = v.dataset.src;
  };
  const play = v => {
    if (!v.autoplay || !v.paused || pausedByUser.has(v)) return;
    const src = v.src;
    v.play()?.catch(error => {
      if (error.name === 'AbortError' || v.src !== src || !v.autoplay) return;
      // Some mobile or power-saving settings require a tap.
      v.controls = true;
    });
  };
  const update = v => {
    const on = visible.has(v) && !document.hidden && !v.closest('[hidden]') && !pausedByUser.has(v);
    if (on === v.autoplay) return;
    v.autoplay = on;
    if (on) { prepare(v); play(v); }
    else v.pause();
  };
  refresh = () => autos.forEach(update);
  for (const v of autos) {
    v.addEventListener('canplay', () => play(v));
    v.addEventListener('play', () => {
      pausedByUser.delete(v);
      if (!v.autoplay) update(v);
    });
    v.addEventListener('pause', () => {
      if (v.controls && v.autoplay && v.paused && !v.ended && !document.hidden) {
        pausedByUser.add(v);
        v.autoplay = false;
      }
    });
  }
  if ('IntersectionObserver' in window) {
    const buffer = new IntersectionObserver(entries => {
      for (const {target: v, isIntersecting} of entries) {
        if (!isIntersecting || v.closest('[hidden]')) continue;
        prepare(v);
        buffer.unobserve(v);
      }
    }, {rootMargin: '320px 0px'});
    const observer = new IntersectionObserver(entries => {
      for (const {target: v, isIntersecting} of entries) {
        if (isIntersecting) visible.add(v); else visible.delete(v);
        update(v);
      }
    });
    autos.forEach(v => { buffer.observe(v); observer.observe(v); });
  } else {
    autos.forEach(v => visible.add(v));
    refresh();
  }
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
})();
