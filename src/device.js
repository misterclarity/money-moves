/* ---------------- 📱 the device ----------------
   Everything that adapts the game to a phone, tablet or computer: which layout is used, how sharp the picture is,
   how often it is drawn, where the board goes on the screen, vibration, keeping the screen on and the back button. */
const mq = q => window.matchMedia ? window.matchMedia(q) : {matches:false, addEventListener(){}};
const MQ = {      // the same limits as in layout.css
  phone:mq('(max-width: 700px), (max-height: 520px)'), side:mq('(max-height: 520px) and (min-aspect-ratio: 5/4)'),
  wide:mq('(min-width: 980px) and (min-height: 521px)'), touch:mq('(pointer: coarse)'), calm:mq('(prefers-reduced-motion: reduce)') };
const isPhone = () => MQ.phone.matches, isTouch = () => MQ.touch.matches, calm = () => MQ.calm.matches;

/** picture quality: small touch screens get smaller textures and shadow maps; Pace lowers it further on slow devices */
const Q = (() => { const small = isTouch() && Math.min(screen.width, screen.height) < 700, low = (navigator.deviceMemory || 4) <= 2;
  return { small, px:low ? 1.5 : 2, tile:low ? 256 : small ? 384 : 512, art:small ? 768 : 1024, shadow:small ? 1024 : 2048, step:0 }; })();
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, Q.px);
/** line icons for the round buttons (emoji such as 🎥 are nearly black on some phones) */
const svgIcon = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  cam:svgIcon('<rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="M15.5 10.8l5.6-3.1v8.6l-5.6-3.1"/>'),
  music:svgIcon('<path d="M9 17.5V5.6l10.5-2.1v11.8"/><circle cx="6.3" cy="17.5" r="2.7"/><circle cx="16.8" cy="15.3" r="2.7"/>'),
  sound:svgIcon('<path d="M11 5L6.5 9H3v6h3.5L11 19z"/><path d="M15 9.2a4 4 0 010 5.6M17.8 6.4a8 8 0 010 11.2"/>'),
  mute:svgIcon('<path d="M11 5L6.5 9H3v6h3.5L11 19z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>'),
  log:svgIcon('<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.6 6h.01M3.6 12h.01M3.6 18h.01"/>'),
  help:svgIcon('<path d="M8.6 9a3.5 3.5 0 116.2 2.2c-.9 1-2.8 1.5-2.8 3.3"/><path d="M12 18.6h.01"/>'),
  menu:svgIcon('<path d="M4 7h16M4 12h16M4 17h16"/>') };
const CAM = () => { const c = document.getElementById('cam'); return c && c.components ? c.components['orbit-cam'] : null; };

/** Frame pacing: full speed while something moves, fewer frames while the town only idles, very few behind a dialog. */
const Pace = {
  sc:null, last:0, prev:0, until:0, n:0, sum:0, frame:0, shadowAt:0, probe:0, beat:0, slow:0, fine:0,
  /** draw at full speed for the next ms milliseconds */
  wake(ms = 500){ this.until = Math.max(this.until, performance.now() + ms); },
  moving(){ const c = CAM(); return W3.anim.size > 0 || TWEENS > 0 || performance.now() < this.until || !!(c && c.moving); },
  /** the shortest time between two frames in ms (10 = every frame of a 60 or 90 Hz screen, every other one at 120 Hz) */
  gap(){ if (this.moving()) return 10; const covered = modalOpen() && !peeking();
    if (calm()) return covered ? 500 : 100;
    return Q.small ? (covered ? 100 : 31) : (covered ? 31 : 10); },
  start(sc){ this.sc = sc; sc.renderer.setPixelRatio(pixelRatio()); sc.resize();
    sc.renderer.setAnimationLoop((t, f) => { const raw = t - this.prev, dt = t - this.last; this.prev = t;
      if (this.probe > 0){ if (--this.probe < 4) this.beat = Math.min(this.beat, raw); if (!this.probe) this.judge(); return; }
      if (dt < this.gap() - 1) return; this.last = t; sc.render(t, f); this.watch(dt); }); },
  /** shadows are redrawn while things move, and only now and then for the idle animations */
  shadows(){ const r = this.sc && this.sc.renderer; if (!r || !r.shadowMap.enabled) return; const now = performance.now(), every = Q.small || Q.step > 1 ? 2 : 1;
    if (this.moving() ? this.frame++ % every === 0 : now - this.shadowAt > 260){ r.shadowMap.needsUpdate = true; this.shadowAt = now; } },
  /** a device that can't keep up gets fewer pixels first, then no shadows */
  watch(dt){ if (Q.step > 2 || dt > 250 || this.last < this.fine || !this.moving()){ this.n = 0; this.sum = 0; return; }
    this.sum += dt; if (++this.n < 50) return; const avg = this.sum/this.n; this.n = 0; this.sum = 0;
    if (avg > 26){ this.slow = avg; this.beat = 1e3; this.probe = 6; } },      // slow, or just a phone that saves battery and refreshes its screen only 30 times a second? Skip a few pictures and see
  judge(){ if (this.slow < Math.max(15, this.beat)*1.6){ this.fine = this.last + 120000; return; }
    const r = this.sc.renderer; Q.step++;
    if (Q.step < 3){ Q.px = Math.max(Q.step === 1 ? 1 : .8, pixelRatio()*.75); r.setPixelRatio(Q.px); return; }
    r.shadowMap.enabled = false; this.sc.object3D.traverse(o => { if (o.isLight) o.castShadow = false; if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
};

/** The part of the screen the HUD leaves free. The camera centres the board in it; messages are placed with the CSS variables. */
const Layout = { rect:{x:0, y:0, w:innerWidth, h:innerHeight},
  measure(){ const vw = innerWidth, vh = innerHeight, g = 8, css = document.documentElement.style; let l = g, t = g, r = vw - g, b = vh - g;
    const box = q => $(q).getBoundingClientRect(), side = MQ.side.matches, wide = MQ.wide.matches;
    if (S.phase !== 'setup' && !$('#ui').classList.contains('hidden')){ const bar = box('#bar'), pl = box('#players'), ac = box('#action');
      if (side){ t = bar.bottom + 4; l = pl.right + g; r = ac.left - g; }
      else if (wide){ t = bar.bottom + 4; l = pl.right + g; b = ac.top - g; }
      else { t = pl.bottom + 4; b = ac.top - g; }
      css.setProperty('--hud-top', Math.round(side || wide ? bar.bottom : pl.bottom) + 'px'); css.setProperty('--hud-bottom', Math.round(side ? 8 : vh - ac.top) + 'px'); }
    else { const hero = document.querySelector('#setup:not(.hidden) .setup-top, #lobby:not(.hidden) .setup-top');      // phones: the board shows above the start screen
      if (hero && isPhone() && !side){ const h = hero.getBoundingClientRect().height; if (h > 120){ t = 52; b = h + 4; } } }
    if (r - l < 100 || b - t < 80){ l = g; t = g; r = vw - g; b = vh - g; }
    this.rect = {x:l, y:t, w:r - l, h:b - t};
    css.setProperty('--board-x', Math.round((l + r)/2) + 'px'); css.setProperty('--board-w', Math.round(r - l) + 'px');
    const c = CAM(); if (c) c.dirty = true; Pace.wake(900); },
  init(){ const again = () => this.measure(); window.addEventListener('resize', again);
    if (window.ResizeObserver){ const ro = new ResizeObserver(again); ['#bar', '#players', '#action'].forEach(q => ro.observe($(q))); }
    this.measure(); }
};

/* vibration (Android; iPhones don't offer it to web pages) */
const canBuzz = () => isTouch() && typeof navigator.vibrate === 'function';
function buzz(pattern){ if (!Prefs.buzz || !canBuzz() || document.hidden || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; try { navigator.vibrate(pattern); } catch(e){} }

/** keep the screen on during a game, until nothing has happened for four minutes (nobody touched it, no friend made a move);
    while friends are gathering on the start screen, for ten */
const Awake = { lock:null, touched:0, busy:false,
  async sync(){ const setup = S.phase === 'setup', quiet = performance.now() - Math.max(this.touched, NET.role ? NET.alive : 0), want = !document.hidden && (setup ? (NET.role === 'guest' || Room.on) && quiet < 600000 : !S.over && quiet < 240000);
    if (!navigator.wakeLock || this.busy || want === !!this.lock) return; this.busy = true;
    try { if (want){ const l = await navigator.wakeLock.request('screen'); this.lock = l; l.addEventListener('release', () => { if (this.lock === l) this.lock = null; }); }
      else { const l = this.lock; this.lock = null; await l.release(); } } catch(e){ this.lock = null; } finally { this.busy = false; } },
  init(){ window.addEventListener('pointerdown', () => { this.touched = performance.now(); if (!this.lock) this.sync(); }, {passive:true});
    document.addEventListener('visibilitychange', () => this.sync()); setInterval(() => this.sync(), 20000); }
};

/** The back button (or back swipe) closes what is open, or shows the menu, instead of leaving a running game.
    One history entry is kept ready for that; browsers only allow adding it after a tap. */
const Back = { armed:false,
  arm(){ if (this.armed || (S.phase === 'setup' && !modalOpen())) return; try { history.pushState({mm:1}, ''); this.armed = true; } catch(e){} },
  init(){ document.addEventListener('click', () => setTimeout(() => this.arm(), 0), true);
    window.addEventListener('popstate', () => { this.armed = false;
      if (!$('#scanner').classList.contains('hidden')) return $('#scX').click();
      if (modalOpen()) return dismissDialog();
      if (!$('#info').classList.contains('hidden')) return $('#info').classList.add('hidden');
      if (S.phase !== 'setup') openMenu(); }); }
};
