// Magia de Verdad · web interactiva (portada, explorador, landings y cotizador)
// El mismo archivo sirve a las dos webs: D.variant = 'avatar' (Jey presenta con su voz) o 'clasica' (texto escrito).
(() => {
  const D = window.MDV;
  const AV = D.variant === 'avatar';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = name => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${D.icons[name] || ''}</svg>`;
  const eventById = Object.fromEntries(D.events.map(e => [e.id, e]));
  const track = (name, data) => { try { window.va && window.va('event', { name, data: { ...data, web: D.variant } }); } catch (e) {} };
  const store = {
    get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} },
  };
  const currentEvent = () => {
    const q = new URLSearchParams(location.search).get('evento');
    if (q && eventById[q]) { store.set('mdv_evento', q); return q; }
    const s = store.get('mdv_evento');
    return s && eventById[s] ? s : '';
  };
  // Temporadas: primero la que corresponde al mes actual, luego las siguientes en orden de calendario
  const seasonNow = () => D.temporadaPorMes[new Date().getMonth()];
  const seasonOrder = () => {
    const ids = D.byEvent.temporada || [];
    const k = Math.max(0, ids.indexOf(seasonNow()));
    return [...ids.slice(k), ...ids.slice(0, k)];
  };
  const servicesFor = ev => (ev === 'temporada' ? seasonOrder() : D.byEvent[ev] || []);

  // ---------------- Transición "corte de video" (todas las páginas) ----------------
  const root = document.documentElement;
  const cutEl = $('.cut');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const sceneIn = el => { if (!el || reduce) return; el.classList.remove('scene-in'); void el.offsetWidth; el.classList.add('scene-in'); };
  let stopVoice = () => {};
  async function cut(swap) {
    if (!cutEl || reduce) { swap(); return; }
    cutEl.classList.add('on');
    await wait(480);
    swap();
    await wait(650);
    cutEl.classList.remove('on');
  }
  const goTo = href => {
    stopVoice();
    store.set('mdv_cut', '1');
    if (!cutEl || reduce) { location.href = href; return; }
    cutEl.classList.add('on');
    setTimeout(() => { location.href = href; }, 520);
  };
  // Links internos a otra página: cerrar cortinas, navegar, y la página nueva abre las cortinas
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    e.preventDefault();
    goTo(u.href);
  });
  const openCurtains = () => {
    if (!root.classList.contains('cutting')) return;
    setTimeout(() => { root.classList.remove('cutting'); sceneIn($('.explorer:not([hidden]) .ex-step:not([hidden])') || $('main')); }, 700);
  };
  addEventListener('pageshow', e => { if (e.persisted) { cutEl && cutEl.classList.remove('on'); root.classList.remove('cutting'); } });

  // ---------------- Portada: slider ----------------
  if (document.body.classList.contains('home')) {
    const explorer = $('#explorer');
    const slides = $$('.hc-slide'), dots = $$('.hc-dot'), label = $('#hc-label');
    let i = 0, timer;
    const show = n => {
      slides[i].classList.remove('is-active'); dots[i].classList.remove('is-active');
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('is-active'); dots[i].classList.add('is-active');
      if (label) {
        label.style.opacity = 0;
        setTimeout(() => { label.textContent = D.slides[i].label; label.style.opacity = 1; }, 250);
      }
    };
    const play = () => { clearInterval(timer); timer = setInterval(() => { if (!document.hidden && !explorer.classList.contains('is-open')) show(i + 1); }, 6000); };
    dots.forEach((d, n) => d.addEventListener('click', () => { show(n); play(); }));
    play();

    const steps = { name: $('[data-step="name"]', explorer), show: $('[data-step="show"]', explorer), all: $('[data-step="all"]', explorer) };
    const showEl = $('.show', explorer), colL = $('#col-l'), colR = $('#col-r'), sub = $('#pj-sub'), recoEl = $('#pj-reco');
    const getName = () => (AV ? store.get('mdv_nombre') || '' : '');
    let idleText = '', mode = 'events', currentEv = '', autoVoice = false;
    let speaking = () => false, speak = () => {}, unlock = () => {}, heardHas = () => true;
    const say = html => { sub.innerHTML = html; };
    const idle = html => { idleText = html; if (!speaking()) say(html); };

    // ---------------- Presentador (solo web con avatar): Jey al centro, habla y señala ----------------
    if (AV) {
      const pj = $('#presenter');
      const fig = $('.pj-fig', pj), vid = $('.pj-vid', pj);
      const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
      const au = new Audio(); au.preload = 'auto';
      let muted = false, voice = null, raf = 0, userScrolled = false, unlocked = false;
      const heard = new Set((store.get('mdv_oido') || '').split(',').filter(Boolean));
      heardHas = k => heard.has(k);
      speaking = () => !!voice;
      const setMuted = m => {
        muted = m; au.muted = m; pj.classList.toggle('muted', m); store.set('mdv_mute', m ? '1' : '0');
        $('[data-pj="mute"]', pj).setAttribute('aria-label', m ? 'Activar sonido' : 'Silenciar');
      };
      setMuted(store.get('mdv_mute') === '1');
      // iOS solo deja sonar un audio si el primer play() ocurre dentro de un toque del usuario
      unlock = () => {
        if (unlocked || !D.nombres.hola) return; unlocked = true;
        try {
          au.muted = true; au.src = D.nombres.hola.src;
          const p = au.play();
          if (p) p.then(() => { if (!voice) au.pause(); au.muted = muted; }).catch(() => { au.muted = muted; unlocked = false; });
        } catch (e) { au.muted = muted; }
      };
      const greeting = () => {
        const n = getName(), clip = D.nombres[slug(n)] || D.nombres.hola;
        return { src: clip.src, subs: [{ t: 0, text: n ? `¡Hola, ${n}!` : '¡Hola!' }], cues: [], talk: clip.talk };
      };
      const playlist = key => {
        const n = D.narracion[key], list = [{ src: n.audio, subs: n.subs, cues: n.cues, talk: n.talk, video: n.video }];
        if (key === 'bienvenida' && D.nombres.hola) list.unshift(greeting());
        return list;
      };
      // Video de Jey hablando: siempre mudo; la voz sale del audio, así funcionan el botón de silencio y el saludo con nombre
      const stopVid = () => { fig.classList.remove('vid-on', 'talk'); try { vid.pause(); } catch (e) {} };
      const rest = () => { fig.classList.remove('lean-l', 'lean-r'); };
      const cards = () => $$('.sc', showEl);
      const revealAll = () => cards().forEach(c => c.classList.remove('wait'));
      const clearCues = () => {
        cards().forEach(x => x.classList.remove('is-cued'));
        showEl.classList.remove('cue-all'); pj.classList.remove('cue');
      };
      // Señalar: Jey se inclina hacia el lado y una chispa mágica viaja de él a la opción que menciona
      const pointAt = el => {
        const r = el.getBoundingClientRect(), f = fig.getBoundingClientRect();
        const x0 = f.left + f.width / 2, y0 = f.top + f.height * 0.62, x1 = r.left + r.width / 2, y1 = r.top + r.height / 2;
        fig.classList.remove('lean-l', 'lean-r'); fig.classList.add(x1 < x0 ? 'lean-l' : 'lean-r');
        if (reduce) return;
        const b = document.createElement('span');
        b.className = 'pj-beam'; b.style.left = `${x0}px`; b.style.top = `${y0}px`;
        document.body.appendChild(b);
        requestAnimationFrame(() => requestAnimationFrame(() => { b.style.transform = `translate(${(x1 - x0).toFixed(0)}px,${(y1 - y0).toFixed(0)}px)`; b.classList.add('go'); }));
        setTimeout(() => b.remove(), 1000);
      };
      const applyCue = id => {
        const ids = [].concat(id);
        clearCues();
        if (ids[0] === 'all') { revealAll(); showEl.classList.add('cue-all'); rest(); return; }
        const els = ids.map(x => $(`[data-cue="${x}"]`, showEl)).filter(Boolean);
        if (!els.length) return;
        els.forEach(x => { x.classList.remove('wait'); x.classList.add('is-cued'); });
        const t = els[0], r = t.getBoundingClientRect();
        if (!userScrolled && (r.top < 60 || r.bottom > innerHeight - 10)) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
        void pj.offsetWidth; pj.classList.add('cue');
        pointAt(t); setTimeout(() => { if (voice) pointAt(t); }, 450);
      };
      const tick = () => {
        if (!voice) return;
        const it = voice.it, t = au.currentTime;
        let si = -1;
        for (let k = 0; k < it.subs.length; k++) if (t >= it.subs[k].t - 0.05) si = k;
        if (si >= 0 && si !== voice.sub) { voice.sub = si; say(esc(it.subs[si].text)); }
        while (voice.cue < it.cues.length && it.cues[voice.cue].t <= t + 0.05) applyCue(it.cues[voice.cue++].id);
        if (it.video) {
          // el video sigue al audio: si se separan más de 1/4 de segundo, se corrige
          if (!au.paused && vid.paused && !vid.ended) vid.play().catch(() => {});
          if (au.paused && !vid.paused) vid.pause();
          if (Math.abs(vid.currentTime - t) > 0.25 && t < (vid.duration || 1e9)) vid.currentTime = t;
        } else {
          const talking = !au.paused && (it.talk || []).some(([a, b]) => t >= a - 0.03 && t <= b + 0.02);
          fig.classList.toggle('talk', talking);
        }
        raf = requestAnimationFrame(tick);
      };
      const playItem = () => {
        const it = voice.it = voice.list[voice.i];
        voice.cue = 0; voice.sub = -1;
        au.src = it.src; au.muted = muted;
        fig.classList.remove('talk');
        if (it.video) {
          if (!vid.src.endsWith(it.video)) vid.src = it.video;
          try { vid.currentTime = 0; } catch (e) {}
          vid.play().then(() => fig.classList.add('vid-on')).catch(() => {});
        } else stopVid();
        const p = au.play();
        if (p) p.catch(() => { if (voice && voice.it === it) stopVoice(); }); // bloqueado: queda "Escuchar a Jey"
        cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
      };
      speak = key => {
        stopVoice();
        if (!D.narracion[key]) return;
        voice = { key, list: playlist(key), i: 0 };
        const conVideo = voice.list.find(x => x.video);   // se carga desde ya, mientras suena el saludo
        if (conVideo && !vid.src.endsWith(conVideo.video)) { vid.src = conVideo.video; vid.load(); }
        heard.add(key); store.set('mdv_oido', [...heard].join(','));
        userScrolled = false;
        cards().forEach(c => c.classList.add('wait'));   // cada opción aparece cuando Jey la menciona
        pj.classList.add('speaking');
        playItem();
        track('narracion', { clave: key });
      };
      const finish = () => {
        cancelAnimationFrame(raf); voice = null;
        pj.classList.remove('speaking'); stopVid();
        revealAll(); say(idleText);
        setTimeout(() => { if (!voice) { rest(); clearCues(); } }, 1600);
      };
      stopVoice = () => {
        cancelAnimationFrame(raf);
        if (!voice) return;
        voice = null; au.pause();
        pj.classList.remove('speaking'); stopVid();
        rest(); clearCues(); revealAll(); say(idleText);
      };
      au.addEventListener('ended', () => { if (!voice) return; if (++voice.i < voice.list.length) playItem(); else finish(); });
      au.addEventListener('error', () => { if (voice && au.src) finish(); });
      ['wheel', 'touchmove'].forEach(ev => explorer.addEventListener(ev, () => { userScrolled = true; }, { passive: true }));
      const stepKey = () => (steps.show.hidden ? '' : mode === 'services' ? currentEv : 'bienvenida');
      pj.addEventListener('click', e => {
        const b = e.target.closest('[data-pj]');
        if (!b) { if (e.target.closest('.pj-fig') && !voice && stepKey()) { unlock(); speak(stepKey()); } return; }
        if (b.dataset.pj === 'mute') setMuted(!muted);
        else if (b.dataset.pj === 'skip') { stopVoice(); track('narracion_saltar', { clave: stepKey() }); }
        else if (stepKey()) { unlock(); speak(stepKey()); }
      });
      // Sin grabación para esta pantalla: se ocultan los controles de voz
      explorer.addEventListener('mdv:step', () => { pj.classList.toggle('no-voice', !D.narracion[stepKey()]); });
    }

    // ---------------- Explorador (nombre → eventos → servicios, o catálogo completo) ----------------
    const card = o => `<a class="sc${o.hot ? ' hot' : ''}" data-cue="${o.id}" href="${o.href}"${o.ev ? ` data-evento="${o.id}"` : ''} style="--g:${o.grad}">
      <span class="sc-th">${o.img ? `<img src="/img/${o.img}" alt="" loading="lazy" style="object-position:${o.pos}">` : icon(o.icon)}</span>
      <span class="sc-tx">${o.tag ? `<span class="tag">${o.hot ? icon('star') : ''}${esc(o.tag)}</span>` : ''}<b>${esc(o.name)}</b>${o.small ? `<small>${esc(o.small)}</small>` : ''}</span></a>`;
    const svcItem = (id, ev, badge, withShort) => {
      const s = D.services[id];
      return { id, href: `/servicios/${id}${ev ? `?evento=${ev}` : ''}`, name: s.name, tag: badge || s.tag, hot: !!badge, img: s.img, pos: s.pos, icon: s.icon, grad: s.grad, small: withShort ? s.short : '' };
    };
    const fill = items => {   // se reparten izquierda / derecha en el orden en que se presentan
      colL.innerHTML = items.filter((_, i) => i % 2 === 0).map(card).join('');
      colR.innerHTML = items.filter((_, i) => i % 2 === 1).map(card).join('');
    };
    const waFoot = (txt, link, msg) => `${txt} <a href="${D.site.wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${link}</a>`;
    const setReco = ev => {
      const ids = ((D.guion[ev] && D.guion[ev].reco) || []).filter(id => D.services[id]);
      if (!ids.length) { recoEl.hidden = true; recoEl.innerHTML = ''; return; }
      const names = ids.map(id => D.services[id].name);
      const nota = `Me interesa la recomendación para ${eventById[ev].name.toLowerCase()}: ${names.join(' + ')}.`;
      recoEl.innerHTML = `<span class="rc-k">${icon('star')} ${AV ? 'Jey recomienda' : 'Te recomendamos'}</span>
        <b>${names.map(esc).join(' <i>+</i> ')}</b>
        <button class="btn btn-gold btn-sm" type="button" data-cotizar="${ids[0]}" data-nota="${esc(nota)}">Cotizar esta combinación</button>`;
      recoEl.hidden = false;
    };
    const setPhoto = key => {
      const img = $('#gd-img'), f = D.guion[key] && D.guion[key].foto;
      if (img && f && !img.src.endsWith(`/img/${f}`)) img.src = `/img/${f}`;
    };
    const showStep = name => {
      Object.entries(steps).forEach(([k, el]) => { if (el) el.hidden = k !== name; });
      $('.ex-scroll', explorer).scrollTop = 0;
      if (!root.classList.contains('cutting')) sceneIn(steps[name]);
    };
    const renderAll = () => {
      $('#cat-list').innerHTML = D.categorias.map(c => {
        const ids = c.id === 'temporada' ? seasonOrder() : Object.values(D.services).filter(s => s.cat === c.id).map(s => s.id);
        if (!ids.length) return '';
        return `<section class="cat-sec"><h3>${esc(c.name)}</h3><div class="cat-grid">${ids.map((id, n) => card(svcItem(id, '', c.id === 'temporada' && n === 0 ? 'Temporada actual' : '', true))).join('')}</div></section>`;
      }).join('');
    };
    const render = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      const ev = h.startsWith('evento=') ? h.slice(7) : '';
      const view = eventById[ev] ? 'event' : h === 'explorar' ? 'events' : h === 'servicios' ? 'all' : '';
      const wantVoice = autoVoice; autoVoice = false;
      stopVoice();
      if (!view) {
        explorer.classList.remove('is-open');
        setTimeout(() => { if (!explorer.classList.contains('is-open')) explorer.hidden = true; }, 350);
        return;
      }
      explorer.hidden = false;
      requestAnimationFrame(() => explorer.classList.add('is-open'));
      if (view === 'all') {
        showStep('all'); renderAll();
        track('ver_todos', {});
        $('.ex-close', explorer).focus({ preventScroll: true });
        return;
      }
      const n = getName();
      if (AV && view === 'events' && store.get('mdv_nombre_ok') !== '1') {
        showStep('name');
        if (innerWidth > 900) setTimeout(() => $('#nm-input').focus({ preventScroll: true }), 500);
        return;
      }
      showStep('show');
      const nameTxt = n ? `, <b>${esc(n)}</b>` : '';
      if (view === 'event') {
        const e = eventById[ev], g = D.guion[ev] || {}, reco = g.reco || [];
        mode = 'services'; currentEv = ev; store.set('mdv_evento', ev);
        $('#ex-hello').textContent = n ? `${n} · ${e.name}` : e.name;
        $('#ex-title').innerHTML = `Experiencias para <em class="serif">${esc(e.para)}</em>`;
        $('.ex-back', explorer).hidden = false;
        const ids = servicesFor(ev), now = ev === 'temporada' ? ids[0] : '';
        fill(ids.map(id => svcItem(id, ev, id === now ? 'Temporada actual' : reco.includes(id) ? 'Recomendado' : '')));
        setReco(ev); setPhoto(ev);
        $('#ex-foot').innerHTML = waFoot('¿No sabes cuál elegir?', 'Te asesoramos por WhatsApp', 'Hola, quiero que me asesoren para mi evento');
        // Con avatar: si Jey ya habló, queda una indicación corta (la recomendación sigue en el recuadro). Sin voz grabada o sin avatar: el mensaje escrito.
        idle(AV && D.narracion[ev] ? `Toca la experiencia que más te guste${nameTxt}. Puedes combinar varias.` : esc(g.escrito || 'Toca la experiencia que más te guste. Puedes combinar varias.'));
        track('evento', { evento: ev });
        explorer.dispatchEvent(new Event('mdv:step'));
        if (wantVoice) speak(ev);
      } else {
        mode = 'events'; currentEv = '';
        $('#ex-hello').textContent = n ? `¡Hola, ${n}! Gracias por tu interés` : 'Gracias por tu interés en nuestros servicios';
        $('#ex-title').innerHTML = '¿Qué evento estás <em class="serif">planificando?</em>';
        $('.ex-back', explorer).hidden = true;
        fill(D.events.map(e => ({ id: e.id, ev: true, href: `#evento=${e.id}`, name: e.name, small: e.hint, icon: e.icon, grad: 'linear-gradient(135deg,#3a2bb5,#c043e0)' })));
        setReco(''); setPhoto('bienvenida');
        $('#ex-foot').innerHTML = waFoot('¿Es otro tipo de evento?', 'Cuéntanos por WhatsApp', 'Hola, quiero cotizar un evento');
        idle(AV && D.narracion.bienvenida ? `Toca el evento que estás planificando${nameTxt}.` : esc(D.guion.bienvenida.escrito));
        explorer.dispatchEvent(new Event('mdv:step'));
        if (wantVoice || !heardHas('bienvenida')) speak('bienvenida');
      }
      $('.ex-close', explorer).focus({ preventScroll: true });
    };
    // Cambiar de escena con el corte de video
    const nav = (hash, withVoice, replace) => cut(() => {
      const url = hash ? `#${hash}` : location.pathname + location.search;
      if (url !== location.hash) history[replace ? 'replaceState' : 'pushState'](null, '', url);
      autoVoice = !!withVoice; render();
    });
    const close = () => { stopVoice(); nav('', false); setTimeout(() => $('#explore-btn').focus(), 1200); };
    const cleanName = v => {
      let s = String(v || '').trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, '').slice(0, 20);
      if (!s) return '';
      if (s === s.toUpperCase() || s === s.toLowerCase()) s = s.toLowerCase();
      return s.charAt(0).toUpperCase() + s.slice(1);
    };
    if (AV) {
      const startTour = name => {
        unlock();
        if (name) store.set('mdv_nombre', name);
        store.set('mdv_nombre_ok', '1');
        track('nombre', { dado: !!name });
        nav('explorar', true, true);
      };
      $('.name-form', explorer).addEventListener('submit', e => { e.preventDefault(); startTour(cleanName($('#nm-input').value)); });
      $('.ex-skip-name', explorer).addEventListener('click', () => startTour(''));
    }
    function magicBurst(btn, cb) {
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const W = innerWidth, H = innerHeight;
      const diag = Math.sqrt(W * W + H * H);
      const heroEl = document.querySelector('.hero--full');
      const heroVisible = heroEl && heroEl.getBoundingClientRect().bottom > 0;
      const mobile = matchMedia('(pointer: coarse)').matches;
      const scale = mobile ? 0.5 : 1;
      const c = document.createElement('canvas');
      c.style.cssText = 'position:fixed;inset:0;z-index:199;pointer-events:none;';
      c.width = W; c.height = H;
      document.body.appendChild(c);
      const g = c.getContext('2d');
      const ps = [];
      // Wave 1: central explosion
      for (let i = 0, n = Math.floor(120 * scale); i < n; i++) {
        const a = (Math.PI * 2 * i) / 120 + (Math.random() - 0.5) * 0.5;
        const sp = 10 + Math.random() * 20;
        ps.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: Math.random() * 4 + 2, life: 1, decay: 0.007 + Math.random() * 0.007, gold: Math.random() > 0.2 });
      }
      // Wave 2: decomposition particles — spawn from ALL over the screen
      for (let i = 0, n = Math.floor(200 * scale); i < n; i++) {
        const sx = Math.random() * W, sy = Math.random() * H;
        const dist = Math.sqrt((sx - cx) ** 2 + (sy - cy) ** 2);
        const delay = dist / diag * 20;
        const a = Math.atan2(sy - cy, sx - cx) + (Math.random() - 0.5) * 0.8;
        const sp = 2 + Math.random() * 6;
        ps.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, s: Math.random() * 3 + 1, life: 1, decay: 0.006 + Math.random() * 0.006, gold: Math.random() > 0.4, decomp: true, delay: Math.floor(delay), glow: Math.random() > 0.6 });
      }
      // Wave 3: glowing orbs rising
      for (let i = 0, n = Math.floor(40 * scale); i < n; i++) {
        const sx = Math.random() * W, sy = Math.random() * H;
        ps.push({ x: sx, y: sy, vx: (Math.random() - 0.5) * 3, vy: -(2 + Math.random() * 4), s: Math.random() * 3 + 2, life: 1, decay: 0.004 + Math.random() * 0.004, gold: true, glow: true, delay: Math.floor(Math.random() * 15) });
      }
      let frame = 0, flash = 1;
      const rings = [{ r: 0, a: 1, speed: 22, w: 5 }, { r: 0, a: 0.6, speed: 16, w: 3 }, { r: 0, a: 0.4, speed: 10, w: 2 }];
      // Hero dissolution via CSS
      let dissolved = false;
      function tick() {
        g.clearRect(0, 0, W, H);
        // Golden flash
        if (flash > 0.01) {
          g.fillStyle = `rgba(232,194,106,${flash * 0.35})`;
          g.fillRect(0, 0, W, H);
          flash *= 0.85;
        }
        // Hero dissolves: scale up, blur, fade (only when hero is visible)
        if (!dissolved && heroVisible && frame > 0) {
          const prog = Math.min(frame / 30, 1);
          heroEl.style.transform = `scale(${1 + prog * 0.08})`;
          heroEl.style.filter = `blur(${prog * 12}px)`;
          heroEl.style.opacity = 1 - prog * 0.9;
          if (prog >= 1) dissolved = true;
        }
        // Rings
        for (const rn of rings) {
          rn.r += rn.speed; rn.a *= 0.955;
          if (rn.a > 0.01 && rn.r < diag) {
            g.beginPath(); g.arc(cx, cy, rn.r, 0, Math.PI * 2);
            g.strokeStyle = `rgba(232,194,106,${rn.a * 0.6})`;
            g.lineWidth = rn.w; g.stroke();
            g.beginPath(); g.arc(cx, cy, rn.r, 0, Math.PI * 2);
            const rg = g.createRadialGradient(cx, cy, Math.max(0, rn.r - 20), cx, cy, rn.r + 20);
            rg.addColorStop(0, 'rgba(232,194,106,0)');
            rg.addColorStop(0.5, `rgba(232,194,106,${rn.a * 0.08})`);
            rg.addColorStop(1, 'rgba(232,194,106,0)');
            g.fillStyle = rg; g.fill();
          }
        }
        let alive = false;
        for (const p of ps) {
          if (p.life <= 0) continue;
          if (p.delay && p.delay > frame) { alive = true; continue; }
          alive = true;
          p.x += p.vx; p.y += p.vy;
          p.vy += 0.04;
          p.vx *= 0.997; p.vy *= 0.997;
          p.life -= p.decay;
          if (p.glow) {
            const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * 5);
            gr.addColorStop(0, `rgba(232,194,106,${p.life * 0.25})`);
            gr.addColorStop(1, 'rgba(232,194,106,0)');
            g.beginPath(); g.arc(p.x, p.y, p.s * 5, 0, Math.PI * 2);
            g.fillStyle = gr; g.fill();
          }
          const pr = Math.max(0, p.s * p.life);
          g.beginPath(); g.arc(p.x, p.y, pr, 0, Math.PI * 2);
          g.fillStyle = p.gold ? `rgba(232,194,106,${p.life})` : `rgba(255,255,255,${p.life * 0.85})`;
          g.fill();
        }
        frame++;
        if (frame === 15) cb();
        if (alive && frame < 180) requestAnimationFrame(tick);
        else {
          c.remove();
          if (heroEl) { heroEl.style.transform = ''; heroEl.style.filter = ''; heroEl.style.opacity = ''; }
        }
      }
      tick();
    }
    $('#explore-btn').addEventListener('click', function() { unlock(); track('explorar', {}); magicBurst(this, () => nav('explorar', true)); });
    $('#all-btn').addEventListener('click', function() { track('ver_todos_portada', {}); magicBurst(this, () => nav('servicios', false)); });
    explorer.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (go) { unlock(); nav(go.dataset.go, go.dataset.go === 'explorar'); return; }
      const a = e.target.closest('.sc[data-evento]');
      if (a) { e.preventDefault(); unlock(); magicBurst(a, () => nav(`evento=${a.dataset.evento}`, true)); return; }
      const svc = e.target.closest('.sc[href^="/servicios/"]');
      if (svc) { e.preventDefault(); magicBurst(svc, () => { location.href = svc.href; }); }
    });
    $('.ex-close', explorer).addEventListener('click', close);
    $('.ex-back', explorer).addEventListener('click', () => nav('explorar', false));
    addEventListener('hashchange', render);
    addEventListener('keydown', e => { if (e.key === 'Escape' && explorer.classList.contains('is-open') && !$('.q-modal.open')) close(); });
    render();
    openCurtains();
  }

  // ---------------- Landing ----------------
  const pageService = document.body.dataset.servicio || '';
  if (document.body.classList.contains('lp')) {
    const q = new URLSearchParams(location.search).get('evento');
    const ev = q && eventById[q] ? q : '';
    currentEvent();
    // Volver: al evento del que vino, o al catálogo completo
    $$('[data-back]').forEach(a => { a.href = ev ? `/#evento=${ev}` : '/#servicios'; });
    $$('.cross-sec .box').forEach(a => { if (ev) a.href += `?evento=${ev}`; });
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
    $$('.reveal').forEach(el => (io ? io.observe(el) : el.classList.add('in')));
    openCurtains();
  }

  // ---------------- Ventana "Con quién hemos trabajado" ----------------
  let clModal;
  const closeCl = () => { if (!clModal) return; clModal.classList.remove('open'); root.style.overflow = ''; };
  function openClientes() {
    if (!clModal) {
      const C = D.clientes;
      clModal = document.createElement('div');
      clModal.className = 'q-modal cl-modal';
      clModal.setAttribute('role', 'dialog'); clModal.setAttribute('aria-modal', 'true'); clModal.setAttribute('aria-labelledby', 'cl-title');
      const list = C.logos.length
        ? `<div class="cl-logos">${C.logos.map(l => `<img src="/img/clientes/${esc(l.img)}" alt="${esc(l.alt)}" loading="lazy">`).join('')}</div>`
        : `<ul class="cl-sectores">${C.sectores.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
      clModal.innerHTML = `<div class="q-card">
        <button class="q-close" type="button" aria-label="Cerrar">×</button>
        <span class="eyebrow">Con quién hemos trabajado</span>
        <h3 id="cl-title">${esc(C.titulo)}</h3>
        <p class="sub">${esc(C.texto)}</p>
        ${list}
        <div class="q-actions"><button class="btn btn-gold" type="button" data-cotizar>Cotiza tu evento</button></div></div>`;
      clModal.addEventListener('click', e => { if (e.target === clModal || e.target.closest('.q-close') || e.target.closest('[data-cotizar]')) closeCl(); });
      document.body.appendChild(clModal);
    }
    clModal.classList.add('open');
    root.style.overflow = 'hidden';
    setTimeout(() => $('.q-close', clModal).focus({ preventScroll: true }), 200);
    track('clientes_ver', {});
  }

  // ---------------- Cotizador ----------------
  const onlyDigits = v => String(v || '').replace(/\D/g, '');
  const normWa = v => { let d = onlyDigits(v); if (d.length === 10 && /^(809|829|849)/.test(d)) d = '1' + d; return d; };
  const today = () => { const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
  const fmtDate = iso => (iso ? iso.split('-').reverse().join('/') : '');
  const waLink = text => `${D.site.wa}?text=${encodeURIComponent(text)}`;

  const isPreview = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  async function sendLead(fields) {
    if (isPreview) return 'preview';
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
    try {
      await fetch(D.site.leadUrl, { method: 'POST', mode: 'no-cors', body: new URLSearchParams(fields), signal: ctl.signal, keepalive: true });
      return true;
    } catch (e) { return false; } finally { clearTimeout(t); }
  }

  let modal, lead = null;
  function buildModal() {
    modal = document.createElement('div');
    modal.className = 'q-modal';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'q-title');
    const svcOpts = D.categorias.map(c => {
      const opts = Object.values(D.services).filter(s => s.cat === c.id).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
      return opts ? `<optgroup label="${esc(c.name)}">${opts}</optgroup>` : '';
    }).join('') + '<option value="asesoria">Quiero que me asesoren</option>';
    const evOpts = D.events.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('') + '<option value="otro">Otro tipo de evento</option>';
    modal.innerHTML = `<div class="q-card">
      <button class="q-close" type="button" aria-label="Cerrar">×</button>
      <div class="q-body"></div></div>`;
    modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('.q-close') || e.target.closest('[data-q-close]')) closeModal(); });
    document.body.appendChild(modal);
    modal._formHtml = `<span class="eyebrow">Cotiza ahora</span>
      <h3 id="q-title">Cuéntanos sobre tu evento</h3>
      <p class="sub">Te tomará un minuto. Un asesor del equipo te contacta con tu cotización.</p>
      <form class="q-form" novalidate>
        <div class="full"><label for="q-nombre">Nombre</label><input id="q-nombre" name="nombre" autocomplete="name" maxlength="80" placeholder="Tu nombre y apellido"></div>
        <div><label for="q-wa">WhatsApp</label><input id="q-wa" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="809 000 0000"></div>
        <div><label for="q-correo">Correo</label><input id="q-correo" name="correo" type="email" autocomplete="email" maxlength="120" placeholder="tu@correo.com"></div>
        <div><label for="q-evento">Tipo de evento</label><select id="q-evento" name="evento">${evOpts}</select></div>
        <div><label for="q-fecha">Fecha del evento</label><input id="q-fecha" name="fecha" type="date" min="${today()}"></div>
        <div><label for="q-lugar">Lugar</label><input id="q-lugar" name="lugar" maxlength="100" placeholder="Ciudad o sector"></div>
        <div><label for="q-inv">Cantidad de invitados</label><input id="q-inv" name="invitados" type="number" inputmode="numeric" min="1" max="20000" placeholder="Ej.: 40"></div>
        <div><label for="q-svc">Servicio que te interesa</label><select id="q-svc" name="servicio">${svcOpts}</select></div>
        <div><label for="q-como">¿Cómo nos conociste?</label><select id="q-como" name="como"><option value="">Elige una opción</option><option>Instagram</option><option>Facebook</option><option>TikTok</option><option>Google</option><option>Me recomendaron</option><option>Ya fui cliente</option><option>Otro</option></select></div>
        <div class="full"><label for="q-com">Comentarios <small>(opcional)</small></label><textarea id="q-com" name="comentario" maxlength="500" placeholder="Edad del cumpleañero, temática, horario..."></textarea></div>
        <div class="hp" aria-hidden="true"><label for="q-web">No llenar</label><input id="q-web" name="web" tabindex="-1" autocomplete="off"></div>
        <p class="q-err" role="alert"></p>
        <div class="full"><button class="btn btn-gold" type="submit">Enviar solicitud</button></div>
        <p class="q-note">Usamos tus datos solo para responder tu solicitud.</p>
      </form>`;
  }

  function openModal(serviceId, nota) {
    if (!modal) buildModal();
    const body = $('.q-body', modal);
    body.innerHTML = modal._formHtml;
    const f = $('form', body);
    f.servicio.value = D.services[serviceId] ? serviceId : (pageService || 'asesoria');
    const svcData = D.services[f.servicio.value];
    f.evento.value = currentEvent() || (svcData && svcData.events && svcData.events[0]) || 'cumpleanos';
    if (nota) f.comentario.value = nota;
    if (lead) { f.nombre.value = lead.nombre; f.whatsapp.value = lead.waRaw; f.correo.value = lead.correo; }
    else if (store.get('mdv_nombre')) f.nombre.value = store.get('mdv_nombre');
    f.addEventListener('submit', submit);
    modal.classList.add('open');
    root.style.overflow = 'hidden';
    setTimeout(() => f.nombre.focus({ preventScroll: true }), 250);
    track('cotizar_abrir', { servicio: f.servicio.value, combinacion: !!nota });
  }
  function closeModal() {
    modal.classList.remove('open');
    root.style.overflow = '';
  }

  async function submit(e) {
    e.preventDefault();
    const f = e.currentTarget, err = $('.q-err', f), btn = $('button[type=submit]', f);
    $$('.bad', f).forEach(x => x.classList.remove('bad'));
    const v = k => (f[k].value || '').trim();
    const wa = normWa(v('whatsapp'));
    const bad = [];
    if (v('nombre').length < 2) bad.push('nombre');
    if (wa.length < 10 || wa.length > 15) bad.push('whatsapp');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('correo'))) bad.push('correo');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v('fecha'))) bad.push('fecha');
    if (v('lugar').length < 2) bad.push('lugar');
    if (!(+v('invitados') >= 1)) bad.push('invitados');
    if (!v('como')) bad.push('como');
    if (bad.length) {
      bad.forEach(k => f[k].classList.add('bad'));
      err.textContent = 'Revisa los campos marcados para poder enviar tu solicitud.';
      f[bad[0]].focus();
      return;
    }
    err.textContent = '';
    const svc = D.services[v('servicio')];
    const evName = eventById[v('evento')]?.name || 'Otro';
    lead = {
      nombre: v('nombre'), waRaw: v('whatsapp'), wa, correo: v('correo'), fecha: v('fecha'),
      evento: evName, lugar: v('lugar'), invitados: v('invitados'), como: v('como'), comentario: v('comentario'),
      servicioId: svc ? svc.id : '', servicio: svc ? svc.name : 'Asesoría para elegir servicio',
      adicionales: [],
    };
    const mensaje = [
      `Tipo de evento: ${lead.evento}`,
      `Lugar: ${lead.lugar}`,
      `Invitados: ${lead.invitados}`,
      `Cómo nos conoció: ${lead.como}`,
      lead.comentario ? `Comentarios: ${lead.comentario}` : '',
      `Página: ${location.pathname} (${D.site.label})`,
    ].filter(Boolean).join('\n').slice(0, 1000);
    btn.disabled = true; btn.textContent = 'Enviando...';
    const ok = await sendLead({ nombre: lead.nombre, whatsapp: lead.wa, correo: lead.correo, servicio: lead.servicio, fecha: lead.fecha, mensaje, web: v('web') });
    track('cotizacion_enviada', { servicio: lead.servicioId || 'asesoria', evento: v('evento') });
    ok ? renderDone(ok === 'preview' ? 'Solicitud de prueba' : 'Solicitud recibida') : renderFail();
  }

  const waSummary = () => {
    const extra = lead.adicionales.length ? ` También me interesa: ${lead.adicionales.join(', ')}.` : '';
    return `Hola, soy ${lead.nombre}. Acabo de pedir una cotización en la web: ${lead.servicio} para un evento de ${lead.evento.toLowerCase()} el ${fmtDate(lead.fecha)} en ${lead.lugar}, con ${lead.invitados} invitados.${extra}`;
  };

  function renderDone(eyebrow) {
    const body = $('.q-body', modal);
    const svc = D.services[lead.servicioId];
    const crossIds = svc ? svc.cross : ['magia-y-burbujas', 'chica-candy', 'animacion', 'glitter'];
    const first = esc(lead.nombre.split(/\s+/)[0]);
    const thumb = s => (s.img ? `<span class="th" style="background-image:url('/img/${s.img}')"></span>` : `<span class="th" style="--g:${s.grad};background:${s.grad}">${icon(s.icon)}</span>`);
    body.innerHTML = `<div class="q-done">
        <div class="ok-ico">${icon('check')}</div>
        <span class="eyebrow">${esc(eyebrow)}</span>
        <h3 id="q-title">¡Gracias, ${first}!</h3>
        <p class="sub">En breve alguien del equipo de Magia de Verdad te va a contactar con tu cotización${svc ? `: <b>${esc(svc.name)}</b>` : ''}.</p>
      </div>
      <div class="upsell">
        <h4>¿Quieres hacerlo aún más especial? Los clientes${svc ? ` que eligen ${esc(svc.short_name)}` : ''} también agregan:</h4>
        <div class="up-grid">${crossIds.map(id => D.services[id]).filter(Boolean).map(s => `<label class="up-item"><input type="checkbox" value="${esc(s.name)}">${thumb(s)}<span>${esc(s.name)}</span></label>`).join('')}</div>
        <div class="up-chips">${D.extras.filter(x => !(x === 'Burbujas gigantes' && /burbujas/.test(lead.servicioId)) && !(x === 'Pintacaritas' && (lead.servicioId === 'glitter' || crossIds.includes('glitter')))).map(x => `<label class="up-item"><input type="checkbox" value="${esc(x)}"><span>${esc(x)}</span></label>`).join('')}</div>
      </div>
      <div class="q-actions">
        <button class="btn btn-royal" type="button" id="q-add" disabled>Agregar a mi cotización</button>
        <p class="q-added" id="q-added" hidden></p>
        <a class="btn btn-wa" id="q-wa-link" href="${waLink(waSummary())}" target="_blank" rel="noopener">${icon('wa')} Seguir por WhatsApp</a>
        <button class="btn-line" type="button" data-q-close>Listo, gracias</button>
      </div>`;
    const add = $('#q-add', body);
    const checked = () => $$('.upsell input:checked', body).map(i => i.value);
    body.addEventListener('change', () => { add.disabled = !checked().length; });
    add.addEventListener('click', async () => {
      const items = checked().filter(x => !lead.adicionales.includes(x));
      if (!items.length) return;
      add.disabled = true; add.textContent = 'Agregando...';
      const mensaje = `El cliente agregó a su cotización:\n- ${items.join('\n- ')}\n\nTipo de evento: ${lead.evento}\nLugar: ${lead.lugar}\nInvitados: ${lead.invitados}\nPágina: ${location.pathname} (${D.site.label})`;
      const ok = await sendLead({ nombre: lead.nombre, whatsapp: lead.wa, correo: lead.correo, servicio: `Adicionales · ${lead.servicio}`.slice(0, 80), fecha: lead.fecha, mensaje });
      track('venta_cruzada', { servicio: lead.servicioId, items: items.length });
      if (ok) {
        lead.adicionales.push(...items);
        const msg = $('#q-added', body); msg.hidden = false; msg.textContent = `✓ Agregamos a tu cotización: ${lead.adicionales.join(', ')}.`;
        $('#q-wa-link', body).href = waLink(waSummary());
        add.textContent = 'Agregar a mi cotización';
        $$('.upsell input:checked', body).forEach(i => { i.disabled = true; });
      } else {
        add.disabled = false; add.textContent = 'No se pudo enviar. Intenta de nuevo';
      }
    });
  }

  function renderFail() {
    $('.q-body', modal).innerHTML = `<div class="q-done">
        <span class="eyebrow">No pudimos enviar</span>
        <h3 id="q-title">Escríbenos por WhatsApp</h3>
        <p class="sub">Hubo un problema de conexión. Toca el botón y te enviamos la cotización por WhatsApp; tu mensaje ya va escrito.</p>
      </div>
      <div class="q-actions">
        <a class="btn btn-wa" href="${waLink(waSummary())}" target="_blank" rel="noopener">${icon('wa')} Enviar por WhatsApp</a>
        <button class="btn-line" type="button" data-q-close>Cerrar</button>
      </div>`;
  }

  document.addEventListener('click', e => {
    const c = e.target.closest('[data-clientes]');
    if (c) { e.preventDefault(); openClientes(); return; }
    const b = e.target.closest('[data-cotizar]');
    if (b) { e.preventDefault(); openModal(b.dataset.cotizar || pageService, b.dataset.nota || ''); }
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (modal && modal.classList.contains('open')) closeModal();
    else if (clModal && clModal.classList.contains('open')) closeCl();
  });
})();

// Hero 3D parallax + golden particles
(() => {
  if (!document.body.classList.contains('home')) return;
  const hero = document.querySelector('.hero--full');
  if (!hero) return;
  const carousel = hero.querySelector('.hero-carousel');
  const content = hero.querySelector('.hero-center');
  const canvas = document.getElementById('hero-particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w, h, mx = 0.5, my = 0.5, raf;
  const isMobile = matchMedia('(pointer: coarse)').matches;

  function resize() {
    w = canvas.width = hero.offsetWidth;
    h = canvas.height = hero.offsetHeight;
  }
  resize();
  addEventListener('resize', resize);

  // Parallax on mouse move (desktop only)
  if (!isMobile) {
    hero.addEventListener('mousemove', e => {
      const r = hero.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width;
      my = (e.clientY - r.top) / r.height;
    });
    hero.addEventListener('mouseleave', () => { mx = 0.5; my = 0.5; });
  }

  let cx = 0.5, cy = 0.5;
  function applyParallax() {
    cx += (mx - cx) * 0.06;
    cy += (my - cy) * 0.06;
    const dx = (cx - 0.5) * 2;
    const dy = (cy - 0.5) * 2;
    if (carousel) carousel.style.transform = `scale(1.05) translate(${dx * -15}px, ${dy * -10}px)`;
    if (content) content.style.transform = `translate3d(${dx * 8}px, ${dy * 5}px, 0)`;
  }

  // Golden particles
  const particles = [];
  const COUNT = isMobile ? 25 : 50;
  for (let i = 0; i < COUNT; i++) {
    particles.push({
      x: Math.random(), y: Math.random(),
      s: Math.random() * 2.5 + 0.8,
      vx: (Math.random() - 0.5) * 0.15,
      vy: -(Math.random() * 0.3 + 0.1),
      a: Math.random() * 0.5 + 0.15,
      phase: Math.random() * Math.PI * 2
    });
  }

  let t = 0;
  function draw() {
    ctx.clearRect(0, 0, w, h);
    t += 0.008;
    for (const p of particles) {
      p.x += p.vx / w;
      p.y += p.vy / h;
      if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
      if (p.x < -0.02 || p.x > 1.02) p.x = Math.random();
      const flicker = 0.5 + 0.5 * Math.sin(t * 3 + p.phase);
      const alpha = p.a * flicker;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.s, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(232, 194, 106, ${alpha})`;
      ctx.fill();
    }
    applyParallax();
    raf = requestAnimationFrame(draw);
  }

  const obs = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { if (!raf) draw(); }
    else { cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.1 });
  obs.observe(hero);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    cancelAnimationFrame(raf); raf = 0;
  }
})();
