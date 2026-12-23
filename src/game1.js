/* ---------------- state ---------------- */
const S = { players:[], turn:0, round:1, maxRounds:20, diff:'medium', priceLevel:1, gameId:0, phase:'setup', lang:'en', cur:'USD',
            owners:Array(24).fill(-1), levels:Array(24).fill(0), lifeDeck:[], quizDeck:[], log:[], over:false, tradeCool:{} };
const TOK = [];          // token entities by player index
const TILE_EL = [];      // tile entities
let autoCam = true, PANEL = null;
const SAVE_KEY = 'moneymoves-save-v3';
/* Bumped whenever a game is abandoned, started or resumed. Async turn flows from an older generation
   stop at their next await instead of playing ghost turns inside the new game. */
let GEN = 0;
const halt = () => new Promise(() => {});

/* network state (see net.js): role = null (single device) | 'host' | 'guest' */
const NET = { role:null, pending:new Map(), panelOpen:{}, seq:0, sent:0, alive:0, tick:0, logN:0,
              /* host */ peers:{}, seats:{}, away:{}, logGame:null, sub:'', turn:'', turnAt:0, acted:0,
              /* guest */ st:'off', me:null, link:null, mySeat:-1, myRid:null, inGame:false, joined:false, known:false, asking:'', answered:null, asked:0, hostSeen:0, late:false, nap:0, onst:null, onno:null, lobby:null };
let LOGN = 0;      // log entries written so far (guests only get the new ones)

/* ---------------- helpers ---------------- */
const $ = s => document.querySelector(s);
/** ⚡ fast mode shortens every wait and animation (it is part of the game state, so guests animate at the same pace);
    HURRY does the same for the CPU turns until a person is up (⏩ button, single device only) */
let HURRY = false;
const SPD = () => (HURRY ? 0.2 : S.fast ? 0.35 : 1);
const sleep = ms => { const g = GEN; return new Promise(r => setTimeout(r, ms*SPD())).then(() => g === GEN ? undefined : halt()); };
const rnd = n => Math.floor(Math.random()*n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const poss = n => LANG === 'de' ? n : (n === 'You' ? 'Your' : n + (/s$/i.test(n) ? '’' : '’s'));
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const ease = t => t<.5 ? 2*t*t : 1 - Math.pow(-2*t+2, 2)/2;
const shuffle = a => { for (let i=a.length-1;i>0;i--){ const j=rnd(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const newId = () => Math.random().toString(36).slice(2, 9);
/* animation helper that also finishes if the tab is hidden (requestAnimationFrame pauses) */
let TWEENS = 0;      // how many are running (the picture is drawn at full speed meanwhile)
function tween(ms, fn){ const g = GEN; ms = Math.max(60, ms*SPD()); TWEENS++; return new Promise(res => { const t0 = performance.now(); let done = false;
  const fin = () => { if (done) return; done = true; TWEENS--; fn(1); res(); };
  const safety = setTimeout(fin, ms + 250);
  (function f(now){ if (done) return; const t = Math.min(1, (now - t0)/ms); if (t >= 1){ clearTimeout(safety); return fin(); } fn(t); requestAnimationFrame(f); })(t0); })
  .then(() => g === GEN ? undefined : halt()); }
const cur = () => S.players[S.turn];
const pidx = p => S.players.indexOf(p);
const alive = () => S.players.filter(p => !p.out);
const D = () => DIFFS[S.diff] || DIFFS.medium;
const LVL = () => D().lvl;
const infl = n => Math.round(n * (S.priceLevel || 1));
const groupName = g => tx(GROUPS[g], 'name');
const tname = i => tx(TILES[i], 'name');
const goalName = g => tx(g, 'name');
function angDiff(a,b){ let d = a - b; while (d > Math.PI) d -= 2*Math.PI; while (d < -Math.PI) d += 2*Math.PI; return d; }
/** Can this device act for player p right now? */
function canControl(p){ if (!p || S.over || p.out) return false; if (NET.role === 'guest') return pidx(p) === NET.mySeat && NET.st === 'on'; return p.ctrl === 'local'; }

function tilePos(i){ let gx,gz;
  if (i<=6){ gx=3-i; gz=3; } else if (i<=12){ gx=-3; gz=3-(i-6); } else if (i<=18){ gx=-3+(i-12); gz=-3; } else { gx=3; gz=-3+(i-18); }
  return {x:gx*TILE, z:gz*TILE}; }
function tileYaw(i){ return [0, -Math.PI/2, Math.PI, Math.PI/2][Math.floor(i/6)]; }
const SLOT = [-.42, -.14, .14, .42];      // four tokens side by side: on the picture of a tile, so its name and price stay readable
function tokenWorld(pi, i){ const tp = tilePos(i), y = tileYaw(i), c = Math.cos(y), s = Math.sin(y), lx = SLOT[pi] ?? 0, lz = i % 6 === 0 ? .24 : -.16;
  return new THREE.Vector3(tp.x + lx*c + lz*s, 0.12, tp.z - lx*s + lz*c); }
/** Tile as it appears at the current difficulty, price level and language */
function T(i){ const t = TILES[i], name = tname(i);
  const sub = { payday:() => L('Collect {m}', {m:money(PAYCHECK)}), quiz:() => L('Answer right: +{m}', {m:money(QUIZ_REWARD)}),
    bill:() => L('Pay {m}', {m:money(infl(t.amount))}), bootcamp:() => L('Just visiting'), life:() => L('Draw a card'), mall:() => L('Want it… or skip it?'),
    market:() => L('Index {p}', {p:signedPct((mktPrice('idx') - MKT_START)/MKT_START)}), bank:() => L('+10% on savings'), gobootcamp:() => L('Go to Bootcamp'), tax:() => L('Tax on side hustles') }[t.t];
  if (t.t === 'tax' && !D().tax) return {...t, t:'give', name:L('Give Back'), emoji:'💝', sub:L('Donate {m}?', {m:money(GIVE_AMT)})};
  if (t.t === 'bill') return {...t, name, amount:infl(t.amount), sub:sub()};
  return {...t, name, sub: sub ? sub() : ''}; }

/* ---------------- sound & music ----------------
   Recorded sounds are embedded (window.MM_AUDIO, base64 MP3) or, in the web/app build, music is loaded
   from separate files (MM_BUILD.audioFiles) so the first load is small.
   - Sound effects: Kenney (kenney.nl) Casino / UI / Digital / RPG audio packs — CC0 public domain
   - Fanfares: Beatscribe "Homebrew Free Jingle and Fanfare Music Assets" — CC0 public domain
   - Music: Kevin MacLeod (incompetech.com) — CC BY 4.0; lo-fi: HoliznaCC0 — CC0 public domain */
const SFX = {
  dice:{s:['k_dieShuffle1','k_dieShuffle2'], g:.7},  land:{s:['k_diceThrow1','k_diceThrow2','k_diceThrow3'], g:.8},
  step:{s:['k_chipLay1','k_chipLay2','k_chipLay3'], g:.4},  coin:{s:['k_handleCoins','k_handleCoins2'], g:.55},
  lose:{s:['k_chipsHandle1','k_chipsHandle2','k_chipsHandle3'], g:.55},  buy:{s:['k_chipsStack1','k_chipsStack2'], g:.7},
  payday:{s:['k_chipsCollide1','k_handleCoins2'], g:.6},  card:{s:['k_cardSlide1','k_cardSlide2','k_cardSlide3'], g:.6},
  click:{s:['k_click3'], g:.16},  toggle:{s:['k_switch3'], g:.3},
  good:{s:['k_powerUp2'], g:.35},  badge:{s:['k_powerUp7'], g:.38},  bad:{s:['k_lowDown'], g:.3},  upgrade:{s:['k_powerUp7'], g:.4},
  set:{s:['b_treasure'], g:.33, duck:true},  fail:{s:['b_failure'], g:.33, duck:true},  bankrupt:{s:['b_game_over'], g:.33, duck:true},
  inflation:{s:['b_time_running_out'], g:.3, duck:true},  start:{s:['b_level_start'], g:.28, duck:true},  win:{s:['b_victory'], g:.33, duck:true}
};
const NET_SFX = new Set(['badge','coin','lose','good','bad','buy','payday','card','upgrade','set','fail','bankrupt','inflation','start','win']);
const TRACKS = [
  {id:'m_sergio',    title:'Sergio’s Magic Dustbin', artist:'Kevin MacLeod', style:'upbeat'},
  {id:'m_fireplace', title:'Fire Place',             artist:'HoliznaCC0',    style:'lofi'},
  {id:'m_seamus',    title:'Club Seamus',            artist:'Kevin MacLeod', style:'upbeat'},
  {id:'m_purpose',   title:'Sense Of Purpose',       artist:'HoliznaCC0',    style:'lofi'}
];
const MUSIC_STYLES = {upbeat:'🎉 Upbeat', lofi:'☕ Calm lo-fi', mix:'🔀 Mix'};
const AUDIO_KEY = 'moneymoves-audio-v1';
const Sound = {
  ctx:null, buf:{}, sfxBus:null, musicBus:null,
  pref: Object.assign({sfx:true, music:!(navigator.connection && navigator.connection.saveData && BUILD.audioFiles), sfxVol:.8, musicVol:.5, musicStyle:'mix'}, (() => { try { return JSON.parse(localStorage.getItem(AUDIO_KEY)) || {}; } catch(e){ return {}; } })()),
  music:{src:null, idx:rnd(TRACKS.length), playing:false, starting:false},
  savePref(){ try { localStorage.setItem(AUDIO_KEY, JSON.stringify(this.pref)); } catch(e){} updateSoundIcon(); },
  init(){ try {
      if (!this.ctx){ const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C();
        this.sfxBus = this.ctx.createGain(); this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0;
        this.sfxBus.connect(this.ctx.destination); this.musicBus.connect(this.ctx.destination); this.applyVol();
        [...new Set(Object.values(SFX).flatMap(x => x.s))].forEach(n => this.decode(n).catch(() => {})); }
      if (this.ctx.state !== 'running' && !document.hidden){ const r = this.ctx.resume(); if (r && r.catch) r.catch(() => {}); }      // also after a phone call ("interrupted" on iPhones)
      if (this.pref.music) this.startMusic();
    } catch(e){} },
  musicLevel(){ return this.pref.music ? this.pref.musicVol*.55 : 0; },
  applyVol(){ if (!this.ctx) return; const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.pref.sfx ? this.pref.sfxVol : 0, t, .05);
    this.musicBus.gain.cancelScheduledValues(t); this.musicBus.gain.setTargetAtTime(this.musicLevel(), t, .4); },
  async bytes(name){
    const b64 = window.MM_AUDIO && window.MM_AUDIO[name];
    if (b64){ const bin = atob(b64), u = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u[i] = bin.charCodeAt(i); return u.buffer; }
    const url = BUILD.audioFiles && BUILD.audioFiles[name];
    if (url){ const r = await fetch(url); if (!r.ok) throw new Error('audio ' + r.status); return r.arrayBuffer(); }
    throw new Error('no audio ' + name); },
  async decode(name){ if (this.buf[name]) return this.buf[name]; if (!this.ctx) throw new Error('no audio context');
    const data = await this.bytes(name);
    const b = await new Promise((res, rej) => this.ctx.decodeAudioData(data, res, rej)); this.buf[name] = b; return b; },
  play(ev){ const def = SFX[ev]; if (!def || !this.pref.sfx || !this.ctx || this.ctx.state !== 'running') return;
    const b = this.buf[def.s[rnd(def.s.length)]];
    if (!b) return this.synth(ev);
    try { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; g.gain.value = def.g;
      src.connect(g); g.connect(this.sfxBus); src.start(); if (def.duck) this.duck(b.duration); } catch(e){} },
  /** lower the music under a fanfare, then bring it back */
  duck(sec){ if (!this.pref.music || !this.ctx) return; const t = this.ctx.currentTime, g = this.musicBus.gain, full = this.musicLevel();
    g.cancelScheduledValues(t); g.setTargetAtTime(full*.2, t, .08); g.setTargetAtTime(full, t + sec, .5); },
  tone(f,d=.12,type='sine',v=.12,when=0){ try {
    const t=this.ctx.currentTime+when, o=this.ctx.createOscillator(), g=this.ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(f,t); g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(0.0001,t+d);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t+d+.03); } catch(e){} },
  synth(ev){
    const up = () => [523,659,784,1047].forEach((f,k) => this.tone(f,.18,'triangle',.09,k*.08)), down = () => { this.tone(220,.2,'triangle',.1); this.tone(175,.35,'triangle',.1,.15); };
    ({ coin:() => { this.tone(988,.08,'square',.05); this.tone(1319,.28,'square',.05,.08); }, lose:() => { this.tone(330,.14,'sawtooth',.05); this.tone(220,.3,'sawtooth',.05,.12); },
       step:() => this.tone(560+rnd(220),.05,'triangle',.07), dice:() => { for (let k=0;k<7;k++) this.tone(180+rnd(320),.035,'square',.035,k*.07); },
       land:() => this.tone(140,.08,'square',.05), click:() => this.tone(1200,.02,'square',.02), toggle:() => this.tone(900,.03,'square',.03), card:() => this.tone(700,.06,'triangle',.04),
       buy:() => this.tone(988,.12,'square',.05), payday:() => this.tone(1319,.25,'square',.05), good:up, set:up, start:up, win:up, upgrade:up, badge:up,
       bad:down, fail:down, bankrupt:down, inflation:down }[ev] || (() => {}))(); },
  async startMusic(){
    if (!this.ctx || this.music.playing || this.music.starting || Date.now() < (this.music.retry || 0)) return; this.music.starting = true;
    try { const tr = this.track(), b = await this.decode(tr.id);
      TRACKS.forEach(x => { if (x.id !== tr.id) delete this.buf[x.id]; });      // keep only one decoded track in memory
      if (this.pref.music && !this.music.playing){
        const src = this.ctx.createBufferSource(); src.buffer = b; src.connect(this.musicBus);
        src.onended = () => { if (this.music.src !== src) return; this.music.src = null; this.music.playing = false; this.music.idx++; if (this.pref.music) this.startMusic(); };
        this.music.src = src; this.music.playing = true; this.musicBus.gain.setValueAtTime(0, this.ctx.currentTime); src.start(); this.applyVol(); }
      this.music.fails = 0;
    } catch(e){
      // e.g. offline and this track isn't saved yet: try the next one (each once)
      this.music.fails = (this.music.fails || 0) + 1;
      if (this.music.fails < this.playlist().length){ this.music.idx++; this.music.starting = false; return this.startMusic(); }
      this.music.fails = 0; this.music.retry = Date.now() + 30000;      // nothing could be loaded: don't ask again with every tap
    }
    this.music.starting = false; refreshNowPlaying(); },
  stopMusic(){ const s = this.music.src; this.music.src = null; this.music.playing = false; if (s){ try { s.stop(); } catch(e){} } },
  playlist(){ const st = this.pref.musicStyle; const l = TRACKS.filter(t => st === 'mix' || t.style === st); return l.length ? l : TRACKS; },
  track(){ const l = this.playlist(); return l[this.music.idx % l.length]; },
  nextTrack(){ this.stopMusic(); this.music.idx++; this.music.retry = 0; if (this.pref.music) this.startMusic(); refreshNowPlaying(); },
  setStyle(st){ if (!MUSIC_STYLES[st] || st === this.pref.musicStyle) return; this.pref.musicStyle = st; this.savePref(); this.music.idx = rnd(this.playlist().length); this.stopMusic(); if (this.pref.music){ this.init(); this.startMusic(); } refreshNowPlaying(); },
  nowPlaying(){ const t = this.track(); return `${t.title} — ${t.artist}`; }
};
// one method per event; event sounds are mirrored to guests (step/dice/land/click play with each device's own animations and taps)
Object.keys(SFX).forEach(ev => { Sound[ev] = (fromNet) => { Sound.play(ev); if (fromNet !== true && NET_SFX.has(ev)) bcast({t:'sfx', n:ev}); }; });
function updateSoundIcon(){ const b = document.getElementById('bSound'); if (!b) return; const on = Sound.pref.sfx || Sound.pref.music;
  b.innerHTML = Sound.pref.music ? ICON.music : on ? ICON.sound : ICON.mute; b.classList.toggle('on', on); }
function refreshNowPlaying(){ const el = document.getElementById('nowPlaying'); if (el) el.textContent = Sound.pref.music ? Sound.nowPlaying() : L('Music is off'); }
// browsers only allow sound after a tap has ended (touch) or a click / key press, so all of these try to start it
['pointerup', 'touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => Sound.init(), {passive:true, capture:true}));
document.addEventListener('visibilitychange', () => { if (!Sound.ctx) return; const r = document.hidden ? Sound.ctx.suspend() : Sound.ctx.resume(); if (r && r.catch) r.catch(() => {}); });
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && !b.disabled) Sound.click(); }, true);

/* ---------------- canvas textures ---------------- */
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
const TEXT_FONT = 'ui-rounded,"SF Pro Rounded","Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif';
function canvasTex(c){ const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** set a font size so the longest single word fits in maxW (long German words) */
function fitFont(x, text, weight, size, maxW){ const longest = String(text).split(' ').reduce((a,b) => b.length > a.length ? b : a, '');
  let s = size; x.font = `${weight} ${s}px ${TEXT_FONT}`; while (s > 20 && x.measureText(longest).width > maxW){ s -= 2; x.font = `${weight} ${s}px ${TEXT_FONT}`; } return s; }
function wrapText(x, text, cx, y, maxW, lh){ const words = String(text).split(' '); const lines = []; let line = '';
  for (const w of words){ const test = line ? line + ' ' + w : w; if (x.measureText(test).width > maxW && line){ lines.push(line); line = w; } else line = test; }
  lines.push(line); const y0 = y - (lines.length-1)*lh/2; lines.forEach((l,k) => x.fillText(l, cx, y0 + k*lh)); return lines.length; }

/** what a tile shows; it is only drawn again when this changes */
function tileKey(i){ const t = T(i), o = S.owners[i], p = o >= 0 && S.players[o];
  return [LANG, CUR, t.name, t.sub, t.emoji, p ? p.color : '', S.levels[i], t.t === 'venture' ? fee(i) : ''].join('|'); }
function drawTile(c, i){
  const x = c.getContext('2d'), W = 512, k = c.width/W, t = T(i);      // drawn in 512 units, whatever the size of the canvas
  const bgs = {venture:'#fbf6ec',quiz:'#e3f1ff',life:'#ffeede',mall:'#ffe4ef',bank:'#dff8ee',bill:'#ece6ff',tax:'#ece6ff',give:'#ffe6f0',
               payday:'#dcf7dc',bootcamp:'#fff3cc',market:'#e2f5e6',gobootcamp:'#ffdcdc'};
  x.setTransform(k,0,0,k,0,0); x.fillStyle = bgs[t.t]; x.fillRect(0,0,W,W);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const corner = i % 6 === 0;
  if (t.t === 'venture'){
    const owner = S.owners[i], L2 = S.levels[i], op = owner >= 0 && S.players[owner];
    x.fillStyle = GROUPS[t.g].color; x.fillRect(0,0,W,118);
    x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0,110,W,8);
    if (L2 > 0){ x.fillStyle = '#fff'; x.font = `900 70px ${TEXT_FONT}`; x.fillText('★'.repeat(L2), W/2, 62); }
    else { x.fillStyle = 'rgba(255,255,255,.85)'; const gn = groupName(t.g).toUpperCase(); fitFont(x, gn.replace(/ /g,' '), 800, 34, 470); x.fillText(gn, W/2, 60); }
    x.font = `108px ${EMOJI_FONT}`; x.fillText(t.emoji, W/2, 196);
    x.fillStyle = '#1d2b44'; const fs = fitFont(x, t.name, 800, 62, 456); wrapText(x, t.name, W/2, 328, 456, fs);
    if (op){ x.fillStyle = op.color; fitFont(x, L('Fee {m}', {m:money(fee(i))}).replace(/ /g,' '), 900, 64, 446); x.fillText(L('Fee {m}', {m:money(fee(i))}), W/2, 448); }
    else { x.fillStyle = '#1d3557'; x.font = `900 70px ${TEXT_FONT}`; x.fillText(money(t.price), W/2, 452); }
    x.strokeStyle = '#1d3557'; x.lineWidth = 8; x.strokeRect(4,4,W-8,W-8);
    if (op){ x.strokeStyle = op.color; x.lineWidth = 26; x.strokeRect(13,13,W-26,W-26); }
  } else if (corner){
    x.strokeStyle = '#1d3557'; x.lineWidth = 8; x.strokeRect(4,4,W-8,W-8);
    x.translate(W/2, W/2); x.rotate(-Math.PI/4);
    x.font = `150px ${EMOJI_FONT}`; x.fillText(t.emoji, 0, -70);
    x.fillStyle = '#1d2b44'; const fs = fitFont(x, t.name.toUpperCase(), 900, 58, 420); wrapText(x, t.name.toUpperCase(), 0, 70, 420, fs + 2);
    x.fillStyle = '#41506b'; fitFont(x, t.sub.replace(/ /g,' '), 700, 34, 430); x.fillText(t.sub, 0, 150);
  } else {
    x.font = `130px ${EMOJI_FONT}`; x.fillText(t.emoji, W/2, 128);
    x.fillStyle = '#1d2b44'; const fs = fitFont(x, t.name, 800, 62, 456); wrapText(x, t.name, W/2, 288, 456, fs);
    x.fillStyle = '#41506b'; const fs2 = fitFont(x, t.sub, 700, 42, 456); wrapText(x, t.sub, W/2, 424, 456, fs2 + 3);
    x.strokeStyle = '#1d3557'; x.lineWidth = 8; x.strokeRect(4,4,W-8,W-8);
  }
}
function dieFace(v){ const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.fillRect(0,0,256,256); x.strokeStyle = '#d9d3c5'; x.lineWidth = 10; x.strokeRect(5,5,246,246);
  const P = {1:[[2,2]],2:[[1,1],[3,3]],3:[[1,1],[2,2],[3,3]],4:[[1,1],[3,1],[1,3],[3,3]],5:[[1,1],[3,1],[2,2],[1,3],[3,3]],6:[[1,1],[3,1],[1,2],[3,2],[1,3],[3,3]]}[v];
  x.fillStyle = v === 1 ? '#e63946' : '#1d2b44';
  P.forEach(([a,b]) => { x.beginPath(); x.arc(a*64, b*64, v===1?30:22, 0, Math.PI*2); x.fill(); });
  return c; }
/** all dice share one cube and one picture with the six faces (3 × 2), so a die is a single draw call */
const DICE = {};
function diceKit(){ if (DICE.geo) return DICE;
  const c = document.createElement('canvas'); c.width = 384; c.height = 256; const x = c.getContext('2d');
  for (let v = 0; v < 6; v++) x.drawImage(dieFace(v + 1), (v % 3)*128, Math.floor(v/3)*128, 128, 128);
  const g = new THREE.BoxGeometry(1, 1, 1), uv = g.attributes.uv;
  [3,4,1,6,2,5].forEach((v, f) => { const col = (v - 1) % 3, row = Math.floor((v - 1)/3);
    for (let n = f*4; n < f*4 + 4; n++) uv.setXY(n, (col + uv.getX(n))/3, 1 - (row + 1 - uv.getY(n))/2); });
  g.clearGroups(); g.userData.shared = true; DICE.geo = g;
  DICE.mat = new THREE.MeshLambertMaterial({map:canvasTex(c)}); DICE.mat.userData.shared = true; return DICE; }
function centerArt(c){ c.width = c.height = Q.art; const x = c.getContext('2d'); x.setTransform(Q.art/1024, 0, 0, Q.art/1024, 0, 0);
  const g = x.createRadialGradient(512,512,80,512,512,720); g.addColorStop(0,'#1f4e6b'); g.addColorStop(1,'#11283f');
  x.fillStyle = g; x.fillRect(0,0,1024,1024);
  x.globalAlpha = .07; x.fillStyle = '#fff'; x.font = `900 60px ${TEXT_FONT}`; x.textAlign='center'; x.textBaseline='middle';
  const sym = CUR === 'EUR' ? '€' : '$';
  for (let r=0;r<9;r++) for (let k=0;k<9;k++) x.fillText(sym, 60+k*113+(r%2)*56, 60+r*113);
  x.globalAlpha = 1;
  x.fillStyle = '#ffbf3c'; x.font = `900 132px ${TEXT_FONT}`; x.fillText('MONEY', 512, 420);
  x.fillStyle = '#ffffff'; x.fillText('MOVES', 512, 548);
  x.fillStyle = '#9fd8d1'; const sub = L('EARN · SAVE · INVEST · GROW'); fitFont(x, sub.replace(/ /g,' '), 800, 40, 820); x.fillText(sub, 512, 640);
  x.setLineDash([18,14]); x.lineWidth = 6; x.strokeStyle = 'rgba(255,255,255,.35)';
  const rr = (cx,cy) => { x.save(); x.translate(cx,cy); x.rotate(-Math.PI/4); x.strokeRect(-95,-130,190,260); x.restore(); };
  rr(232,232); rr(792,792);
  return c; }
/** the top of a card deck, drawn at (dx, 0) in a picture both decks share */
function deckArt(c, dx, title, emoji, color){ const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, dx, 0);
  x.fillStyle = color; x.fillRect(0,0,256,360); x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 10; x.strokeRect(14,14,228,332);
  x.textAlign='center'; x.textBaseline='middle'; x.font = `110px ${EMOJI_FONT}`; x.fillText(emoji, 128, 140);
  x.fillStyle = '#fff'; const fs = fitFont(x, title, 900, 40, 210); wrapText(x, title, 128, 270, 210, fs + 4); }

/* ---------------- A-Frame components ---------------- */
let TILE_TOP = null;
AFRAME.registerComponent('tile', {
  schema:{ i:{type:'int', default:0} },
  init(){ const i = this.data.i;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = Q.tile;
    this.tex = canvasTex(this.canvas); this.key = '';
    this.g = new THREE.Group();
    if (!TILE_TOP){ TILE_TOP = new THREE.PlaneGeometry(TILE*.95, TILE*.95); TILE_TOP.rotateX(-Math.PI/2); }
    const top = new THREE.Mesh(TILE_TOP, new THREE.MeshLambertMaterial({map:this.tex, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2}));
    top.position.y = .124; top.receiveShadow = true; this.g.add(top);
    this.el.setObject3D('mesh', this.g);
    const p = tilePos(i); this.el.object3D.position.set(p.x, 0, p.z); this.el.object3D.rotation.y = tileYaw(i);
    this.refresh();
  },
  refresh(){ const i = this.data.i, key = tileKey(i);
    if (key !== this.key){ this.key = key; drawTile(this.canvas, i); this.tex.needsUpdate = true; Pace.wake(); }
    syncLot(this, i);      // the building or landmark on this tile's lot (world.js)
  }
});

const DECKS = [[-2.05, -2.05], [2.05, 2.05]];      // Life Happens, Money Quiz
AFRAME.registerComponent('board-center', {
  init(){ const g = new THREE.Group();
    this.artC = document.createElement('canvas'); this.deckC = document.createElement('canvas'); this.deckC.width = 512; this.deckC.height = 360;
    this.textures = [this.artC, this.deckC].map(canvasTex);
    const flat = (geo, tex) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({map:tex})); m.receiveShadow = true; g.add(m); };
    const art = new THREE.PlaneGeometry(7.5, 7.5); art.rotateX(-Math.PI/2); art.translate(0, .005, 0); flat(art, this.textures[0]);
    // both card decks: one mesh for the stacks, one for their printed tops
    const k = new Kit(); DECKS.forEach(([x, z]) => k.box('#f2ede2', 1, .22, 1.4, x, .005, z, Math.PI/4)); g.add(k.build());
    flat(joinGeos(DECKS.map(([x, z], n) => { const p = new THREE.PlaneGeometry(1, 1.4), uv = p.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + n)/2);
      p.rotateX(-Math.PI/2); p.rotateY(Math.PI/4); p.translate(x, .228, z); return p; })), this.textures[1]);
    this.el.setObject3D('mesh', g); this.redraw();
  },
  redraw(){ const key = LANG + CUR; if (key === this.key) return; this.key = key;
    centerArt(this.artC); deckArt(this.deckC, 0, L('LIFE HAPPENS'), '🎲', '#e76f51'); deckArt(this.deckC, 256, L('MONEY QUIZ'), '🧠', '#3a86ff');
    this.textures.forEach(t => t.needsUpdate = true); }
});

const FACE_ROT = {1:[0,0,0], 6:[Math.PI,0,0], 2:[-Math.PI/2,0,0], 5:[Math.PI/2,0,0], 3:[0,0,Math.PI/2], 4:[0,0,-Math.PI/2]};
AFRAME.registerComponent('die', {
  init(){ const d = diceKit(); this.inner = new THREE.Mesh(d.geo, d.mat); this.inner.scale.setScalar(.55); this.inner.castShadow = true; this.inner.receiveShadow = true;
    const r = FACE_ROT[1 + rnd(6)]; this.inner.rotation.set(r[0], r[1], r[2]);
    this.el.setObject3D('mesh', this.inner); }
});

/** The camera circles the board and always keeps it inside the part of the screen the HUD leaves free (Layout.rect).
    With the automatic camera on (🎥) it turns to the side of the active token; on phones it also moves in close.
    With it off, the whole board is shown and the player turns it. Drag = turn, pinch or wheel = zoom. */
const FOV = 50, BOARD = 5.8;
AFRAME.registerComponent('orbit-cam', {
  init(){ this.yaw = .35; this.pitch = this.goalP = .92; this.radius = this.goalR = 24; this.zoom = 1; this.goalYaw = null;
    this.target = new THREE.Vector3(); this.goalTarget = new THREE.Vector3(); this.off = {x:0, y:0}; this.goalOff = {x:0, y:0}; this.view = '';
    this.side = 0; this.who = -1; this.free = true; this.close = false; this.lookZ = 1.5; this.userPitch = false; this.dirty = true; this.moving = true; this.slow = false;
    this.pointers = new Map(); this.drag = 0;      // drag: how far the current touch has moved (a tap on a tile is a touch that didn't)
    const sc = this.el.sceneEl; if (sc.canvas) this.bind(sc.canvas); else sc.addEventListener('render-target-loaded', () => this.bind(sc.canvas)); },
  bind(c){ c.style.touchAction = 'none';
    const dist = () => { const [a, b] = [...this.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    c.addEventListener('pointerdown', e => { this.pointers.set(e.pointerId, {x:e.clientX, y:e.clientY}); if (this.pointers.size === 1) this.drag = 0; Pace.wake(); });
    c.addEventListener('pointermove', e => { const p = this.pointers.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, two = this.pointers.size === 2, d0 = two ? dist() : 0;
      p.x = e.clientX; p.y = e.clientY; this.drag += Math.abs(dx) + Math.abs(dy);
      if (two){ const d1 = dist(); if (d0 > 0 && d1 > 0) this.zoomBy(d0/d1); }
      else if (this.pointers.size === 1 && this.drag > 6){ this.yaw -= dx*.006; this.pitch = this.goalP = clamp(this.pitch + dy*.005, .3, 1.5); this.userPitch = true; this.goalYaw = null; this.free = true; } });
    const up = e => { if (this.pointers.delete(e.pointerId) && this.free) this.dirty = true; };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => c.addEventListener(n, up));
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(1 + Math.sign(e.deltaY)*.08); Pace.wake(); }, {passive:false}); },
  zoomBy(k){ const z = clamp(this.zoom*k, .35, 1.9); k = z/this.zoom; this.zoom = z; this.goalR *= k; this.radius *= k; if (this.close) this.dirty = true; },
  /** look at this player's side of the board (and stay with the token while it moves) */
  focus(p){ this.side = tileYaw(p.pos); this.goalYaw = this.side; this.who = pidx(p); this.free = false; this.dirty = true; },
  /** 🎥 on: back to the active player · off: the whole board from the nearest side */
  reset(){ this.zoom = 1; this.userPitch = false; this.dirty = true; if (!autoCam){ this.free = true; this.goalYaw = Math.round(this.yaw/(Math.PI/2))*Math.PI/2; this.goalTarget.set(0, 0, 0); } },
  /** start high above the town and glide down to the playing view */
  swoop(){ this.zoom = 1; this.userPitch = false; this.plan(); if (calm()) return; this.slow = true; this.radius = this.goalR*1.6; this.pitch = 1.38; this.yaw = (this.goalYaw === null ? this.yaw : this.goalYaw) - .9; },
  /** the distance at which the whole board fits into the rectangle R, and where its middle lands on the screen */
  fit(yaw, pitch, R, F){ const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), P = [];
    for (const x of [-BOARD, BOARD]) for (const z of [-BOARD, BOARD]) for (const y of [-.3, .7]) P.push([x*cy - z*sy, y*cp - (x*sy + z*cy)*sp, y*sp + (x*sy + z*cy)*cp]);      // right, up, towards the camera
    const box = r => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b, d] of P){ const u = a/(r - d)*F, v = b/(r - d)*F; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); } return {x0, x1, y0, y1}; };
    let lo = 9, hi = 120; for (let n = 0; n < 22; n++){ const r = (lo + hi)/2, b = box(r); if (b.x1 - b.x0 <= R.w && b.y1 - b.y0 <= R.h) hi = r; else lo = r; }
    const b = box(hi); return {r:hi, x:(b.x0 + b.x1)/2, y:(b.y0 + b.y1)/2}; },
  /** work out where the camera should go (after a move, a new layout, a zoom…) */
  plan(){ this.dirty = false; const R = Layout.rect, w = innerWidth, h = innerHeight, F = h/2/Math.tan(FOV*Math.PI/360), setup = S.phase === 'setup';
    if (!this.userPitch || setup) this.goalP = setup ? .8 : R.h > R.w*.95 ? 1.1 : R.w > R.h*1.5 ? .88 : .96;
    const f = this.fit(setup ? Math.PI/4 : this.goalYaw === null ? this.yaw : this.goalYaw, this.goalP, R, F);
    this.close = !setup && autoCam && isPhone();
    let r = f.r, x = f.x, y = f.y;
    if (this.close){ r = Math.min(r, Math.max(6.5*F/R.w, 7*F/R.h)); x = y = 0;      // about four tiles wide, with the near row just above the bottom panel
      const half = R.h/2 - 6, z = r*this.zoom; this.lookZ = clamp(5.3 - half*z/(Math.sin(this.goalP)*F + half*Math.cos(this.goalP)), 0, 3.4); }
    else if (!setup && autoCam) r *= .94;
    else if (setup && R.w > 500) r *= .8;
    if (setup || !autoCam) this.goalTarget.set(0, 0, 0);
    this.goalR = r*this.zoom; this.goalOff.x = w/2 - (R.x + R.w/2 - x); this.goalOff.y = h/2 - (R.y + R.h/2 + y); },
  /** where the automatic camera looks: close to the token on phones, gently towards it on larger screens */
  track(){ const t = TOK[this.who]; if (!t) return; const v = t.object3D.position, s = Math.sin(this.side), c = Math.cos(this.side);
    if (this.close){ const along = clamp((v.x*c - v.z*s)*.85, -2.7, 2.7); this.goalTarget.set(c*along + s*this.lookZ, 0, -s*along + c*this.lookZ); }
    else this.goalTarget.set(v.x*.16, 0, v.z*.16); },
  tick(t, dt){ dt = Math.min(dt || 16, 50)/1000; const cam = this.el.getObject3D('camera'); if (!cam) return;
    const setup = S.phase === 'setup', still = calm(), rate = this.slow ? 1.4 : S.fast ? 4 : 2.6, k = still ? 1 : 1 - Math.exp(-rate*dt);
    if (this.dirty) this.plan(); if (!setup && autoCam && !this.free) this.track();
    if (this.goalYaw !== null){ const d = angDiff(this.goalYaw, this.yaw); this.yaw += d*k; if (Math.abs(d) < .002){ this.yaw = this.goalYaw; this.goalYaw = null; } }
    else if (setup && !still) this.yaw += dt*.12;
    const dr = this.goalR - this.radius, dp = this.goalP - this.pitch, dx = this.goalOff.x - this.off.x, dy = this.goalOff.y - this.off.y, far = this.target.distanceTo(this.goalTarget);
    this.moving = this.pointers.size > 0 || this.goalYaw !== null || Math.abs(dr) > .03 || Math.abs(dp) > .003 || Math.abs(dx) + Math.abs(dy) > .6 || far > .015;
    const q = this.moving ? k : 1; if (!this.moving) this.slow = false;
    this.radius += dr*q; this.pitch += dp*q; this.off.x += dx*q; this.off.y += dy*q; this.target.lerp(this.goalTarget, q);
    const cp = Math.cos(this.pitch), o = this.el.object3D, w = innerWidth, h = innerHeight;
    o.position.set(this.target.x + this.radius*Math.sin(this.yaw)*cp, this.target.y + this.radius*Math.sin(this.pitch), this.target.z + this.radius*Math.cos(this.yaw)*cp);
    o.updateMatrixWorld(true); cam.lookAt(this.target);
    const ox = Math.round(this.off.x*2)/2, oy = Math.round(this.off.y*2)/2, view = [w, h, ox, oy].join(); if (view !== this.view){ this.view = view; cam.setViewOffset(w, h, ox, oy, w, h); }
    const fog = this.el.sceneEl.object3D.fog; if (fog){ fog.near = this.radius + 6.5; fog.far = this.radius + 44; } }      // the haze starts behind the board
});

/** marks the active token with a glowing ring on its tile (easy to see from above, where the camera is) */
AFRAME.registerComponent('follow-turn', {
  init(){ const g = new THREE.RingGeometry(.21, .28, 36); g.rotateX(-Math.PI/2);
    this.ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({color:'#ffc93c', transparent:true, opacity:.9, depthWrite:false})); this.el.setObject3D('mesh', this.ring); },
  tick(t){ const p = cur(), tok = p && TOK[pidx(p)], o = this.el.object3D, on = !!(tok && !p.out && S.phase !== 'setup' && !S.over); o.visible = on; if (!on) return;
    o.position.copy(tok.object3D.position); this.ring.position.y = .135 - o.position.y; const k = calm() ? .5 : (t/1400) % 1; this.ring.scale.setScalar(.9 + k*.35); this.ring.material.opacity = .95 - k*.6; }
});

/* ---------------- 3D builders ---------------- */
function buildBoard(){ const board = $('#board');
  const k = new Kit(); TILES.forEach((t, i) => { const p = tilePos(i); k.box('#e6dcc6', TILE*.965, .12, TILE*.965, p.x, 0, p.z); }); board.object3D.add(k.build());      // all 24 blocks in one mesh
  TILES.forEach((t,i) => { const e = document.createElement('a-entity'); e.setAttribute('tile', {i}); e.dataset.tile = i; board.appendChild(e); TILE_EL[i] = e; }); }
function refreshTile(i){ const c = TILE_EL[i] && TILE_EL[i].components.tile; if (c) c.refresh(); }
function refreshAllTiles(){ for (let i=0;i<24;i++) refreshTile(i); const bc = $('#center') && $('#center').components['board-center']; if (bc) bc.redraw(); }
function refreshSet(g){ TILES.forEach((t,j) => { if (t.g === g) refreshTile(j); }); }

function makeToken(p, pi){
  const e = document.createElement('a-entity');
  const base = document.createElement('a-entity');
  base.setAttribute('geometry', 'primitive: cylinder; radius: 0.17; height: 0.06; segmentsRadial: 28');
  base.setAttribute('material', `color: ${p.color}; metalness: 0.35; roughness: 0.35`);
  base.setAttribute('position', '0 0.03 0'); base.setAttribute('shadow', 'cast: true');
  const s = document.createElement('a-entity');
  const geo = { orb:'primitive: sphere; radius: 0.17; segmentsWidth: 28; segmentsHeight: 20',
                rocket:'primitive: cone; radiusBottom: 0.16; radiusTop: 0.01; height: 0.5; segmentsRadial: 24',
                gem:'primitive: octahedron; radius: 0.2',
                donut:'primitive: torus; radius: 0.13; radiusTubular: 0.055; segmentsTubular: 32' }[p.shape];
  const y = { orb:.24, rocket:.31, gem:.28, donut:.25 }[p.shape];
  s.setAttribute('geometry', geo); s.setAttribute('position', `0 ${y} 0`);
  s.setAttribute('material', `color: ${p.color}; metalness: 0.45; roughness: 0.25; emissive: ${p.color}; emissiveIntensity: 0.12`);
  s.setAttribute('shadow', 'cast: true');
  if ((p.shape === 'gem' || p.shape === 'donut') && !calm()) s.setAttribute('animation', 'property: rotation; to: 0 360 0; loop: true; dur: 6000; easing: linear');
  e.appendChild(base); e.appendChild(s);
  e.object3D.position.copy(tokenWorld(pi, p.pos));
  $('a-scene').appendChild(e); TOK[pi] = e; return e; }
function clearTokens(){ TOK.forEach(t => { if (!t) return; Object.values(t.object3D.userData.gear || {}).forEach(disposeTree); if (t.parentNode) t.parentNode.removeChild(t); }); TOK.length = 0; }
function spawnTokens(){ clearTokens(); S.players.forEach((p,i) => { const e = makeToken(p,i); if (p.out) e.object3D.visible = false; }); }

function focusCam(p){ const c = CAM(); if (autoCam && p && c) c.focus(p); }

/* ---------------- animations (mirrored to guests) ---------------- */
async function rollDice(vals){
  vals = vals || [1+rnd(6), 1+rnd(6)];
  bcast({t:'roll', vals});
  Sound.dice();
  const dice = [$('#dieA'), $('#dieB')];
  // the dice land in front of the active player's side of the board, where the camera is looking
  const y = tileYaw((cur() || {pos:0}).pos), jit = () => Math.random()*.3 - .15, spot = (x, z) => new THREE.Vector3(x*Math.cos(y) + z*Math.sin(y), .285, z*Math.cos(y) - x*Math.sin(y));
  const rest = [spot(-.55 + jit(), 1.5 + jit()), spot(.6 + jit(), 1.75 + jit())];
  const from = dice.map(d => d.object3D.position.clone());
  const spins = dice.map(() => new THREE.Vector3(.25+Math.random()*.3, .2+Math.random()*.3, .25+Math.random()*.3));
  dice.forEach(d => d.object3D.rotation.y = Math.random()*Math.PI*2);
  await tween(950, t => dice.forEach((d,k) => {
    const o = d.object3D, inner = d.components.die.inner;
    o.position.x = lerp(from[k].x, rest[k].x, t) + Math.sin(t*9+k)*.35*(1-t);
    o.position.z = lerp(from[k].z, rest[k].z, t) + Math.cos(t*7+k)*.35*(1-t);
    o.position.y = .285 + Math.abs(Math.sin(t*Math.PI*2.5))*1.6*(1-t);
    inner.rotation.x += spins[k].x*(1-t*.6); inner.rotation.y += spins[k].y*(1-t*.6); inner.rotation.z += spins[k].z*(1-t*.6);
  }));
  Sound.land(); buzz(18);
  const qs = dice.map(d => d.components.die.inner.quaternion.clone());
  const qe = vals.map(v => new THREE.Quaternion().setFromEuler(new THREE.Euler(...FACE_ROT[v])));
  await tween(220, t => dice.forEach((d,k) => { d.object3D.position.y = .285; d.components.die.inner.quaternion.slerpQuaternions(qs[k], qe[k], ease(t)); }));
  $('#diceOut').innerHTML = `🎲 <span class="bt">${vals[0]} + ${vals[1]} = </span>${vals[0]+vals[1]}`;
  return vals;
}
async function hop(pi, a, b){ bcast({t:'hop', pi, a, b}); const e = TOK[pi]; if (!e) return;
  const A = tokenWorld(pi, a), B = tokenWorld(pi, b);
  const o = e.object3D; o.userData.squash = true;
  await tween(230, t => { const k = ease(t); o.position.set(lerp(A.x,B.x,k), A.y + Math.sin(Math.PI*t)*.55, lerp(A.z,B.z,k));
    const st = t < .15 ? 1 - t/.15*.22 : t > .85 ? 1 - (t - .85)/.15*.22 : 1.12; o.scale.set(2 - st, st, 2 - st); });
  o.scale.set(1, 1, 1); o.userData.squash = false;
  Sound.step(); focusCam(S.players[pi]); }
async function jumpTo(pi, i){ bcast({t:'jump', pi, to:i}); const e = TOK[pi]; if (!e) return;
  const A = e.object3D.position.clone(), B = tokenWorld(pi, i);
  await tween(900, t => { const k = ease(t); e.object3D.position.set(lerp(A.x,B.x,k), A.y + Math.sin(Math.PI*t)*3, lerp(A.z,B.z,k)); });
  if (S.players[pi]){ S.players[pi].pos = i; focusCam(S.players[pi]); } }

/* ---------------- money mechanics ---------------- */
const MULT = [1, 4, 8, 14];
const baseFee = i => Math.round(TILES[i].price/10);
const upgradeCost = i => Math.round(TILES[i].price/2);
const setTiles = g => TILES.map((t,j) => j).filter(j => TILES[j].g === g);
function ownsSet(pi, g){ return setTiles(g).every(j => S.owners[j] === pi); }
function fee(i){ const o = S.owners[i]; if (o < 0) return baseFee(i); const lv = S.levels[i], set = ownsSet(o, TILES[i].g);
  let f = baseFee(i)*MULT[lv]; if (lv === 0 && set) f *= 2; if (lv > 0 && !set) f = Math.round(f/2); return f; }
const hustle = i => Math.max(1, Math.round(fee(i)/3));
const owned = pi => S.owners.map((o,i) => o === pi ? i : -1).filter(i => i >= 0);
const assetValue = i => TILES[i].price + S.levels[i]*upgradeCost(i);
function netWorth(p){ const pi = pidx(p); return p.cash + p.savings + (p.funMoney || 0) + investValue(p) - p.debt + owned(pi).reduce((s,i) => s + assetValue(i), 0); }
function canUpgrade(pi, i){ return D().upgrades && S.owners[i] === pi && S.levels[i] < 3 && (S.levels[i] === 0 || ownsSet(pi, TILES[i].g)); }
/* credit (Hard) */
function creditTier(score){ return score >= 740 ? {rate:.08, limit:800, label:L('Excellent')} : score >= 670 ? {rate:.12, limit:600, label:L('Good')}
                                 : score >= 580 ? {rate:.18, limit:400, label:L('Fair')} : {rate:.25, limit:200, label:L('Poor')}; }
const loanRate = p => creditTier(p.credit).rate;
const creditLimit = p => creditTier(p.credit).limit;
const minPayment = p => p.debt > 0 ? Math.min(p.debt, Math.max(10, Math.ceil(p.debt*.1))) : 0;
function bumpCredit(p, d){ if (!D().credit) return; p.credit = clamp(Math.round(p.credit + d), 300, 850); }
/* 🛡️ insurance: a premium at sign-up and at every Payday; covered Life cards cost only the deductible */
const premium = () => infl(INS_PREMIUM);
const deductible = () => infl(LVL() === 0 ? 10 : 25);
function setInsurance(p, on){
  if (!!on === !!p.ins) return false;
  if (on){ const pr = premium(); if (p.cash < pr) return false; p.cash -= pr; p.insPaid += pr; p.ins = true; Sound.good();
    log(() => (L('{n} bought insurance ({m} per Payday).', {n:p.name, m:money(pr)}))); toast(() => (L('🛡️ {n} is now insured.', {n:B(p.name)})), 'good'); }
  else { p.ins = false; log(() => (L('{n} cancelled the insurance.', {n:p.name}))); toast(() => (L('🛡️ {n} cancelled the insurance.', {n:B(p.name)}))); }
  return true; }
/* 🎓 courses: pay once, earn more at every Payday after */
const courseCost = (p, c) => Math.max(0, infl(c.cost) - (p.eduDisc || 0));
/** '' = can take it now; otherwise why not: done | level | needs */
function courseState(p, c){ const done = p.courses || []; return done.includes(c.id) ? 'done' : LVL() < c.lvl ? 'level' : c.needs && !done.includes(c.needs) ? 'needs' : ''; }
const paydaysLeft = () => Math.max(0, Math.round((S.maxRounds - S.round + 1)*7/24));
function takeCourse(p, id){ const c = COURSES.find(x => x.id === id); if (!c || courseState(p, c)) return false;
  const cost = courseCost(p, c); if (p.cash < cost) return false;
  p.cash -= cost; p.eduSpent += cost; p.eduDisc = 0; p.courses.push(c.id); p.paycheck += c.raise; Sound.upgrade();
  log(() => (L('{n} finished the course “{c}” — paycheck +{r}.', {n:p.name, c:tx(c,'name'), r:money(c.raise)})));
  toast(() => (L('🎓 {n} finished “{c}”: paycheck +{r}, now {m}.', {n:B(p.name), c:tx(c,'name'), r:money(c.raise), m:money(p.paycheck)})), 'good'); return true; }
/* 📈 stock market: an index fund (all levels) and a single stock (Medium+); prices move once per round */
const mktOn = a => LVL() >= a.lvl;
const mktPrice = id => (S.mkt && S.mkt.p && S.mkt.p[id]) || MKT_START;
const holdValue = (p, id) => Math.round(((p.units && p.units[id]) || 0)*mktPrice(id));
const investValue = p => MARKET.reduce((s, a) => s + holdValue(p, a.id), 0);
const signedPct = r => { const v = Math.round(r*100); return v === 0 ? pct(0) : (v > 0 ? '+' : '−') + pct(Math.abs(r)); };
function newMarket(){ return {p:{idx:MKT_START, stk:MKT_START}, h:[{idx:MKT_START, stk:MKT_START}], last:{idx:0, stk:0}}; }
function buyInvest(p, id, amt){ const a = MARKET.find(x => x.id === id); if (!a || !mktOn(a)) return 0;
  amt = Math.min(Math.floor(amt), p.cash); if (amt <= 0) return 0;
  p.cash -= amt; p.units[id] = (p.units[id] || 0) + amt/mktPrice(id); p.invIn += amt; return amt; }
function sellInvest(p, id, amt){ const have = holdValue(p, id); amt = Math.min(Math.floor(amt), have); if (amt <= 0) return 0;
  if (amt >= have) p.units[id] = 0; else p.units[id] = Math.max(0, p.units[id] - amt/mktPrice(id));
  p.cash += amt; p.invOut += amt; return amt; }
/** sell what is needed to cover a shortfall (riskier holdings first) */
function sellInvestments(p, need){ let got = 0; for (const id of ['stk', 'idx']){ if (got >= need) break; got += sellInvest(p, id, need - got); } return got; }
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
/** once per round: move the prices (small drift up, random swings, rare crashes and booms) */
function marketMove(){
  if (!S.mkt) S.mkt = newMarket();
  const crash = Math.random() < .05, boom = !crash && Math.random() < .05;
  let ri = .03 + gauss()*.045; if (crash) ri = -.14 - Math.random()*.1; else if (boom) ri = .09 + Math.random()*.06; ri = clamp(ri, -.3, .2);
  let rs = .02 + ri*.8 + gauss()*.14; const sh = Math.random(); if (sh < .06) rs -= .35; else if (sh < .12) rs += .3; rs = clamp(rs, -.6, .8);
  const m = S.mkt; m.p.idx = Math.max(5, Math.round(m.p.idx*(1 + ri)*100)/100); m.p.stk = Math.max(2, Math.round(m.p.stk*(1 + rs)*100)/100);
  m.last = {idx:ri, stk:rs}; m.h.push({...m.p}); if (m.h.length > 80) m.h.shift();
  S.players.forEach(p => { normPlayer(p); if (holdValue(p, 'idx') >= 50) p.holdRounds++; else p.holdRounds = 0; });
  refreshTile(TILES.findIndex(t => t.t === 'market'));
  const stockOn = mktOn(MARKET[1]), invested = S.players.some(p => !p.out && investValue(p) > 0);
  const line = () => L('📈 Market: index {i}', {i:signedPct(ri)}) + (stockOn ? ' · ' + L('TrendTech {s}', {s:signedPct(rs)}) : '');
  if (crash || boom) fx('market', {up:boom});
  if (crash) toast(() => L('📉 <b>Market crash!</b> The index fell {i}. Prices often recover — selling in a panic locks in the loss.', {i:pct(-ri)}), 'warn');
  else if (boom) toast(() => L('🚀 <b>Market boom!</b> The index rose {i}.', {i:pct(ri)}), 'good');
  else if (invested) toast(line, ri >= 0 ? '' : 'warn');
  log(line);
}
async function doMarket(p){
  const div = Math.round(holdValue(p, 'idx')*DIVIDEND);
  if (div > 0){ p.divs += div; gain(p, div, () => L('index fund dividend')); }
  if (p.cpu){ toast(() => div > 0 ? L('📈 {n} got a {m} dividend from the index fund.', {n:B(p.name), m:money(div)}) : L('📈 {n} checks the stock market.', {n:B(p.name)})); cpuInvest(p, true); return; }
  const r = await ask(p, () => ({icon:'📈', title:L('Stock Market'), body:`<p>${div > 0 ? L('Your index fund paid a {m} dividend (3%) — companies share part of their profit with owners.', {m:`<b>${money(div)}</b>`}) : L('Own part of many companies with an index fund, or take a bigger risk with a single stock.')}</p>
      ${mktSummary(p)}${lessonBox(pick(LESSON.market))}`,
    buttons:[{label:L('📈 Buy or sell'), value:'inv', kind:'gold'}, {label:L('OK'), value:'ok', kind:'primary'}], dflt:'ok'}));
  if (r === 'inv') await ask(p, {panel:'invest'});
}
/** a short table of prices and what this player owns */
function mktSummary(p){ return `<div class="kv">${MARKET.filter(mktOn).map(a => `<span>${a.e} ${tx(a,'name')}</span><b>${money(mktPrice(a.id))} <small class="${S.mkt && S.mkt.last[a.id] < 0 ? 'bad-t' : 'good-t'}">${signedPct(S.mkt ? S.mkt.last[a.id] : 0)}</small></b>
  <span>${L('You own')}</span><b>${money(holdValue(p, a.id))}</b>`).join('')}</div>`; }
/** CPU: invest spare cash now and then (more often on the Market tile); take profits on the stock sometimes */
function cpuInvest(p, onTile=false){ const pi = pidx(p); if (p.debt > 0 || p.out) return; const risk = [.3, .6, .9][pi % 3];
  const spare = p.cash - 170;
  if (spare >= 30 && Math.random() < (onTile ? .7 : .3)){ const amt = Math.min(spare, 30 + rnd(4)*20), stk = mktOn(MARKET[1]) && Math.random() < risk*.4;
    const a = MARKET[stk ? 1 : 0]; if (buyInvest(p, a.id, amt)){ log(() => L('{n} invested {m} in {a}.', {n:p.name, m:money(amt), a:tx(a,'name')}));
      toast(() => L('🤖 {n} invested {m} in {a}.', {n:B(p.name), m:money(amt), a:tx(a,'name')})); } }
  const sv = holdValue(p, 'stk'); if (sv > 0 && mktPrice('stk') > MKT_START*1.6 && Math.random() < .3){ sellInvest(p, 'stk', sv);
    log(() => L('{n} sold TrendTech for {m}.', {n:p.name, m:money(sv)})); toast(() => L('🤖 {n} took profits: sold TrendTech for {m}.', {n:B(p.name), m:money(sv)})); }
}
/* 😊 wellbeing */
const wbFace = v => v >= 75 ? '😄' : v >= 50 ? '🙂' : v >= 30 ? '😐' : v >= 15 ? '😟' : '😵';
const turnKey = () => S.round*10 + S.turn;
const wbCost = a => infl(a.cost);
const clubFee = () => infl(CLUB.fee);
const wbBonus = p => Math.max(0, Math.round(((p.wb ?? WB_START) - 50)*2));
function addWb(p, d){ p.wb = clamp(Math.round((p.wb ?? WB_START) + d), 0, 100); }
/** why an activity can't be done right now ('' = it can) */
function wbBlock(p, a){ if (p.wbAt === turnKey()) return 'turn'; if (a.free && p.parkAt === p.paydays) return 'payday';
  if (p.funMoney + p.cash < wbCost(a)) return 'money'; return ''; }
/** pay for something fun: fun money first, the rest from cash (over the fun budget) */
function payFun(p, amt){ const fromFun = Math.min(p.funMoney, amt), rest = amt - fromFun; p.funMoney -= fromFun; p.cash -= rest; p.wbSpent += amt; if (rest > 0){ p.impulse++; p.treats++; } return rest; }
function doWellbeing(p, id){ const a = WELLBEING.find(x => x.id === id); if (!a || wbBlock(p, a)) return false;
  const cost = wbCost(a), over = cost ? payFun(p, cost) : 0; p.wbAt = turnKey(); if (a.free) p.parkAt = p.paydays;
  addWb(p, a.gain); Sound.good(); fx('badge', {pi:pidx(p), e:a.e});
  if (cost) fx('coins', {from:{pi:pidx(p)}, to:{tile:p.pos}, n:3});
  log(() => L('{n} enjoyed: {a} (+{g} wellbeing).', {n:p.name, a:tx(a,'name'), g:a.gain}));
  toast(() => `${a.e} ` + L('{n} enjoyed: {a}. Wellbeing +{g} → {v} {f}', {n:B(p.name), a:`<b>${tx(a,'name')}</b>`, g:a.gain, v:p.wb, f:wbFace(p.wb)}) + (over ? '<br><small>' + L('{m} of it came from cash — over the fun budget.', {m:money(over)}) + '</small>' : ''), 'good');
  return true; }
function setClub(p, on){ if (!!on === !!p.club) return false;
  if (on){ const f = clubFee(); if (p.funMoney + p.cash < f) return false; payFun(p, f); p.clubPaid += f; p.club = true; Sound.good(); fx('badge', {pi:pidx(p), e:CLUB.e});
    log(() => L('{n} joined a sports club ({m} per Payday).', {n:p.name, m:money(f)})); toast(() => L('⚽ {n} joined a sports club.', {n:B(p.name)}), 'good'); }
  else { p.club = false; log(() => L('{n} left the sports club.', {n:p.name})); toast(() => L('⚽ {n} left the sports club.', {n:B(p.name)})); }
  return true; }
/** fill in fields added in later versions (old saves) */
function normPlayer(p){
  const d0 = {away:false, skipWhy:'', wb:WB_START, club:false, clubPaid:0, wbAt:-1, parkAt:-1, paydays:0, burnouts:0, wbSpent:0, wbStreak:0, taxPaid:0, hustleSinceTax:0, invIn:0, invOut:0, divs:0, holdRounds:0, funMoney:0, trades:0, ins:false, insPaid:0, insSaved:0, claims:0, insDecided:false, eduSpent:0, eduDisc:0, skips:0, goodBudgets:0, smart:0, hadDebt:false};
  for (const k in d0) if (p[k] === undefined) p[k] = d0[k];
  if (!Array.isArray(p.courses)) p.courses = []; if (!Array.isArray(p.badges)) p.badges = [];
  if (!p.units || typeof p.units !== 'object') p.units = {idx:0, stk:0}; return p; }
/* 📈 net worth after every round, for the end-of-game chart */
function snapHist(r){ if (!Array.isArray(S.hist)) S.hist = []; const last = S.hist[S.hist.length - 1]; if (last && last.r === r) S.hist.pop();
  S.hist.push({r, v:S.players.map(p => p.out ? null : netWorth(p))}); if (S.hist.length > 80) S.hist.shift(); }
/* 🏅 badges */
const TROPHY_KEY = 'moneymoves-badges-v1';
function trophies(){ try { const t = JSON.parse(localStorage.getItem(TROPHY_KEY) || '{}'); return t && typeof t === 'object' ? t : {}; } catch(e){ return {}; } }
/** remember a badge in this device's trophy case (once per game and name) */
function recordTrophy(name, id, gid){ if (!BADGES.some(b => b.id === id)) return; const t = trophies();
  const e = t[id] && typeof t[id] === 'object' ? t[id] : {n:0, who:[], seen:[]}; e.who = Array.isArray(e.who) ? e.who : []; e.seen = Array.isArray(e.seen) ? e.seen : [];
  const key = gid + '|' + name; if (e.seen.includes(key)) return;
  e.seen.push(key); if (e.seen.length > 40) e.seen.shift(); e.n = (+e.n || 0) + 1; e.who = [name, ...e.who.filter(x => x !== name)].slice(0, 4); t[id] = e;
  try { localStorage.setItem(TROPHY_KEY, JSON.stringify(t)); } catch(e2){} }
const badgeOk = b => b.only !== undefined ? b.only === LVL() : (b.lvl || 0) <= LVL();
function award(p, id){
  if (NET.role === 'guest' || !p || S.phase === 'setup') return; normPlayer(p);
  const b = BADGES.find(x => x.id === id); if (!b || !badgeOk(b) || p.badges.includes(id)) return;
  p.badges.push(id); Sound.badge(); fx('badge', {pi:pidx(p), e:b.e});
  log(() => (L('{n} earned the badge {b}.', {n:p.name, b:`${b.e} ${tx(b,'name')}`})));
  toast(() => (`<span class="bdg">${b.e}</span> ${L('{n} earned a badge: {b}', {n:B(p.name), b:`<b>${tx(b,'name')}</b>`})}<br><small>${tx(b,'how')}</small>`), 'gold');
  if (p.ctrl === 'local') recordTrophy(p.name, id, S.gameId); }
/** award every badge whose condition is met (host or single device; runs with each UI update) */
function checkBadges(){
  if (NET.role === 'guest' || S.phase === 'setup' || !Array.isArray(S.players)) return;
  S.players.forEach((p, pi) => { if (p.out) return; normPlayer(p); if (p.debt > 0) p.hadDebt = true;
    const mine = owned(pi), chk = (id, ok) => { if (ok && !p.badges.includes(id)) award(p, id); };
    chk('goal', p.savings >= p.goal.amount); chk('budget', p.goodBudgets >= 3); chk('rainy', p.savings >= 2*p.paycheck);
    chk('interest', p.intEarned >= 100); chk('willpower', p.skips >= 3); chk('planned', p.planned > 0); chk('quiz', p.quizRight >= 3);
    chk('smart', p.smart >= 2); chk('owner', mine.length >= 3); chk('set', Object.keys(GROUPS).some(g => ownsSet(pi, g)));
    chk('investor', mine.some(i => S.levels[i] > 0)); chk('deal', p.trades > 0); chk('covered', p.claims > 0); chk('learner', p.courses.length > 0);
    chk('balanced', p.wbStreak >= 4); chk('longterm', p.holdRounds >= 8); chk('diverse', p.savings >= 50 && investValue(p) >= 50 && mine.length > 0);
    chk('giver', p.given > 0); chk('debtfree', p.hadDebt && p.debt === 0); chk('credit', p.credit >= 750); }); }
/* payday budget: shares in percent; needs (cash) = the rest */
const budgetOf = p => { const b = p.budget || {save:20, fun:30}; const save = clamp(Math.round(b.save), 0, 100); return {save, fun:clamp(Math.round(b.fun), 0, 100 - save)}; };
function splitPay(gross, b){ gross = Math.max(0, Math.round(gross)); const s = Math.min(gross, Math.round(gross*b.save/100)), f = Math.min(gross - s, Math.round(gross*b.fun/100)); return {save:s, fun:f, needs:gross - s - f}; }

/** game log: every entry is kept in both languages, so each device shows its own */
function log(msg){ const f = typeof msg === 'function' ? msg : () => String(msg), r = `R${S.round} · `;
  S.log.push({en:r + inLang('en', f), de:r + inLang('de', f)}); LOGN++; if (S.log.length > 120) S.log.shift(); }
const logText = l => typeof l === 'string' ? l : (l && (l[LANG] || l.en)) || '';
/** show a message (tap = close); h may be a function so the host can build it again in each guest's language; local = not sent to guests */
function toast(h, kind='', local=false){ const html = typeof h === 'function' ? h() : String(h);
  const box = $('#toasts'), max = isPhone() ? 2 : 3; const t = document.createElement('div'); t.className = 'toast ' + kind; t.innerHTML = html; t.onclick = () => t.remove(); box.appendChild(t);
  while (box.children.length > max) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, S.fast ? 3400 : 4600);
  if (!local) bcastL(lang => ({t:'toast', html: typeof h === 'function' ? inLang(lang, h) : html, kind})); }
const B = n => `<b>${esc(n)}</b>`;

function sellVenture(p, i, silent){ const v = Math.round(assetValue(i)/2); fx('coins', {from:{tile:i}, to:{pi:pidx(p)}, n:4}); S.owners[i] = -1; S.levels[i] = 0; p.cash += v; refreshSet(TILES[i].g);
  log(() => (L('{n} sold {v} for {m}.', {n:p.name, v:tname(i), m:money(v)}))); Sound.coin();
  if (!silent) toast(() => (L('🏷️ {n} sold {v} for {m}.', {n:B(p.name), v:tname(i), m:money(v)}))); return v; }
function bankrupt(p){ if (p.out) return; const pi = pidx(p); p.out = true;
  owned(pi).forEach(i => { S.owners[i] = -1; S.levels[i] = 0; }); refreshAllTiles();
  fx('topple', {pi}); if (TOK[pi] && !W3.ready) TOK[pi].object3D.visible = false;
  toast(() => (L('💥 {n} couldn’t pay and went bankrupt. Out of the game.', {n:B(p.name)})), 'warn'); log(() => (L('{n} went bankrupt.', {n:p.name}))); Sound.bankrupt(); }

/** Take money from a player. Shortfalls are covered according to the difficulty. Returns notes. */
function charge(p, amt, reason, to=null){
  amt = Math.round(amt); if (amt <= 0 || p.out) return [];
  const d = D(), why = typeof reason === 'function' ? reason : () => String(reason); p.cash -= amt; if (to) to.cash += amt;
  fx('coins', {from:{pi:pidx(p)}, to:{tile:p.pos}, n:clamp(Math.round(amt/25), 2, 7)});
  const notes = [];      // functions, so each language can render them
  if (p.cash < 0 && p.funMoney > 0){ const pull = Math.min(p.funMoney, -p.cash); p.funMoney -= pull; p.cash += pull; notes.push(() => L('{m} of fun money was used', {m:money(pull)})); }
  if (p.cash < 0 && p.savings > 0){ const pull = Math.min(p.savings, -p.cash); p.savings -= pull; p.cash += pull; notes.push(() => L('{m} came out of savings', {m:money(pull)})); }
  if (p.cash < 0 && investValue(p) > 0){ const got = sellInvestments(p, -p.cash); if (got > 0) notes.push(() => L('sold {m} of investments', {m:money(got)})); }
  if (p.cash < 0 && d.credit){ const room = Math.max(0, creditLimit(p) - p.debt), loan = Math.min(room, -p.cash), rate = loanRate(p);
    if (loan > 0){ p.debt += loan; p.borrowed += loan; p.cash += loan; notes.push(() => L('borrowed {m} at {r} per Payday', {m:money(loan), r:pct(rate)})); bumpCredit(p, -5); } }
  if (p.cash < 0 && d.sellOff){ const mine = owned(pidx(p)).sort((a,b) => assetValue(a) - assetValue(b));
    for (const i of mine){ if (p.cash >= 0) break; const v = sellVenture(p, i, true); notes.push(() => L('had to sell {v} for {m}', {v:tname(i), m:money(v)})); } }
  if (p.cash < 0){ const short = -p.cash;
    if (!d.sellOff){ notes.push(() => L('the family safety net covered {m} — you’re off to Budget Bootcamp and skip your next turn', {m:money(short)})); p.safety += short; p.cash = 0; p.skip = Math.max(p.skip, 1); p.skipWhy = 'bootcamp'; p.toBootcamp = true; }
    else { notes.push(() => L('still couldn’t cover {m}', {m:money(short)})); if (to) to.cash -= short; p.cash = 0; bankrupt(p); }      // the owner only gets what was there
  }
  const nj = sep => notes.map(f => f()).join(sep);
  log(() => L('{n} paid {m} — {why}', {n:p.name, m:money(amt), why:why()}) + (notes.length ? ' (' + nj(', ') + ')' : ''));
  if (notes.length) toast(() => L('⚠️ {n} was short on cash: {notes}.', {n:B(p.name), notes:nj('; ')}), 'warn');
  Sound.lose(); updateUI();
  return notes;
}
function gain(p, amt, reason, toSavings=false){ amt = Math.round(amt); const why = typeof reason === 'function' ? reason : () => String(reason);
  fx('coins', toSavings ? {from:{tile:p.pos}, to:{piggy:1}, n:3, color:'blue'} : {from:{tile:p.pos}, to:{pi:pidx(p)}, n:clamp(Math.round(amt/20), 2, 6)});
  if (toSavings) p.savings += amt; else p.cash += amt; log(() => L('{n} got {m} — {why}', {n:p.name, m:money(amt), why:why()})); Sound.coin(); updateUI(); }

/** Hard mode: if debt grows far past the limit, collections forces sales, then bankruptcy */
function checkDebt(p){
  if (p.out || !D().credit || p.debt <= creditLimit(p)*1.5) return;
  const mine = owned(pidx(p)).sort((a,b) => assetValue(b) - assetValue(a));
  for (const i of mine){ if (p.debt <= creditLimit(p)) break; const v = Math.round(assetValue(i)/2); S.owners[i] = -1; S.levels[i] = 0; p.debt -= v; refreshSet(TILES[i].g);
    toast(() => (L('🏚️ Debt collectors made {n} sell {v} for {m}.', {n:B(p.name), v:tname(i), m:money(v)})), 'warn'); }
  if (p.debt < 0){ p.cash += -p.debt; p.debt = 0; }
  if (p.debt > creditLimit(p)*1.5) bankrupt(p);
  updateUI();
}

async function payday(p){
  const d = D(), pi = pidx(p), gross = p.paycheck, tax = d.tax ? Math.round(gross*TAX_RATE) : 0, net = gross - tax, after = [], bad = x => `<span class="bad-t">${x}</span>`;   // after: functions (each language renders them)
  // 1. interest on what was already saved
  const interest = Math.round(p.savings*SAVE_RATE); p.savings += interest; p.intEarned += interest;
  // 2. Hard: loan interest and the minimum payment are due BEFORE the paycheck arrives (cash first, then fun money)
  if (d.credit && p.debt > 0){
    p.hadDebt = true;
    const li = Math.ceil(p.debt*loanRate(p)); p.debt += li; p.intPaid += li; const lr = loanRate(p); after.push(() => bad(L('−{m} loan interest ({r})', {m:money(li), r:pct(lr)})));
    const mp = minPayment(p);
    if (p.cash + p.funMoney >= mp){ const c = Math.min(p.cash, mp); p.cash -= c; p.funMoney -= mp - c; p.debt -= mp; bumpCredit(p, 8);
      after.push(() => L('paid {m} minimum ✓ credit +8', {m:money(mp)})); if (p.debt === 0) bumpCredit(p, 10); }
    else { const lf = infl(LATE_FEE); p.debt += lf; p.missed++; bumpCredit(p, -45); addWb(p, -8); Sound.bad();
      after.push(() => bad(L('MISSED the {m} minimum! +{f} late fee, credit −45', {m:money(mp), f:money(lf)}))); }
    if (p.debt > creditLimit(p)*.8){ bumpCredit(p, -10); after.push(() => bad(L('maxed-out credit −10'))); }
  }
  // 3. the player budgets the paycheck (people are asked unless they chose “use automatically”)
  if (!p.cpu && p.askBudget !== false){
    const r = await ask(p, {panel:'budget', gross:net, pay:gross, tax});
    if (r && typeof r === 'object'){ const save = clamp(Math.floor(+r.save || 0), 0, 100); p.budget = {save, fun:clamp(Math.floor(+r.fun || 0), 0, 100 - save)}; p.askBudget = r.ask !== false; }
  }
  p.taxPaid += tax; p.paydays++;
  const b = budgetOf(p), sp = splitPay(net, b);
  p.savings += sp.save; p.funMoney += sp.fun; p.cash += sp.needs; p.autoSaved += sp.save; p.paidFun += sp.fun;
  fx('payday', {pi, save:sp.save});
  if (b.save >= 30) p.goodBudgets++;
  // 4. ventures pay side-hustle income into cash
  let hust = 0; owned(pi).forEach(i => hust += hustle(i)); p.cash += hust; if (d.tax) p.hustleSinceTax += hust;
  // 5. insurance premium (from cash; no cash = the policy lapses)
  if (p.ins){ const pr = premium();
    if (p.cash >= pr){ p.cash -= pr; p.insPaid += pr; after.push(() => L('−{m} insurance', {m:money(pr)})); }
    else { p.ins = false; after.push(() => bad(L('insurance cancelled — no cash for the {m} premium', {m:money(pr)}))); log(() => (L('{n} cancelled the insurance.', {n:p.name}))); } }
  // 6. wellbeing: everyday life wears you down a little; a sports club keeps you going
  const wbDrop = WB_DECAY[LVL()] || 12; addWb(p, -wbDrop);
  if (p.club){ const f = clubFee();
    if (p.funMoney + p.cash >= f){ const over = payFun(p, f); p.clubPaid += f; addWb(p, CLUB.gain); after.push(() => L('⚽ sports club −{m}, wellbeing +{g}', {m:money(f), g:CLUB.gain}) + (over ? ' ' + L('(over the fun budget)') : '')); }
    else { p.club = false; after.push(() => bad(L('⚽ left the sports club — no money for the {m} fee', {m:money(f)}))); } }
  p.wbStreak = p.wb >= 60 ? p.wbStreak + 1 : 0;
  const wbNow = p.wb; after.push(() => L('😊 wellbeing {v} {f}', {v:wbNow, f:wbFace(wbNow)}));
  let burnout = false;
  if (p.wb <= WB_BURNOUT){ burnout = true; p.burnouts++; p.skip = Math.max(p.skip, 1); p.skipWhy = 'burnout'; p.wb = 35; }
  const parts = () => [tax ? L('+{m} paycheck − {t} income tax → {c} cash · {f} fun money · {s} savings', {m:money(gross), t:money(tax), c:money(sp.needs), f:money(sp.fun), s:money(sp.save)})
                           : L('+{m} paycheck → {c} cash · {f} fun money · {s} savings', {m:money(gross), c:money(sp.needs), f:money(sp.fun), s:money(sp.save)}),
                 interest ? L('+{m} interest', {m:money(interest)}) : '', hust ? L('+{m} side hustles', {m:money(hust)}) : '', ...after.map(x => x())].filter(Boolean);
  let iouMsg = () => '';
  if (p.iou){ const io = p.iou; if (io.repay){ p.cash += io.amount; iouMsg = () => ' · ' + L('🤝 friend paid back {m}', {m:money(io.amount)}); }
              else iouMsg = () => ' · ' + L('😬 your friend “forgot” the {m}', {m:money(io.amount)}); p.iou = null; }
  Sound.payday();
  toast(() => (`💵 <b>${L('{n} — Payday!', {n:esc(p.name)})}</b><br>${parts().join(' · ')}${iouMsg()}`), 'gold');
  log(() => (L('{n} Payday: {parts}', {n:p.name, parts:parts().join(', ').replace(/<[^>]+>/g,'')}) + iouMsg()));
  if (burnout){ fx('badge', {pi, e:'😵'}); if (canControl(p)) buzz([80, 60, 120]);
    let splurge = 0; if (d.tax && p.cash > 0){ splurge = Math.min(p.cash, Math.max(15, Math.round(p.cash*.1))); p.cash -= splurge; p.impulse++; p.treats++; p.wbSpent += splurge; }
    log(() => L('{n} burned out.', {n:p.name}));
    if (p.cpu) toast(() => L('😵 {n} burned out and skips the next turn.', {n:B(p.name)}), 'warn');
    else await info(p, () => ({icon:'😵', title:L('Burnout!'), body:`<p>${L('No time off for too long: you’re exhausted and skip your next turn to recover.')}</p>${splurge ? `<p>${L('You also spent {m} on comfort food and stress buys.', {m:`<b>${money(splurge)}</b>`})}</p>` : ''}${lessonBox(pick(LESSON.wellbeing))}`})); }
  checkDebt(p); updateUI(); await sleep(350);
}

/* ---------------- dialogs ----------------
   A card in the middle of the screen, or a sheet that slides up from the bottom on phones. The text scrolls, the buttons stay in view.
   dismiss = the answer when it is closed without a button: Escape, a tap beside it, swiping it down, the phone's back button.
   Decisions have none. They can be pushed down with the same gestures (or 👁) to look at the board first.
   dismiss: null = only its buttons close it (connecting devices). */
let DLG = null;      // the open dialog: {done, dismiss}
const modalOpen = () => $('#modal').classList.contains('open'), peeking = () => $('#modal').classList.contains('peek');
const behindDialog = on => ['#ui', '#setup', '#lobby'].forEach(q => { $(q).inert = on; });
function peekDialog(on){ const m = $('#modal'); if (!modalOpen()) return; m.classList.toggle('peek', on);      // the HUD stays out of reach: only the board can be turned and tapped
  m.querySelectorAll('.sheet-body, .sheet-foot').forEach(e => { e.inert = on; });
  const b = m.querySelector('.peekb'); if (b){ b.textContent = on ? '▲' : '👁'; b.title = on ? L('Back to the question') : L('Look at the board first'); b.setAttribute('aria-label', b.title); } Pace.wake(); }
function dismissDialog(){ if (!DLG || DLG.dismiss === null) return; if (DLG.dismiss !== undefined) DLG.done(DLG.dismiss); else peekDialog(!peeking()); }
/** close whatever is open without an answer (the game it belonged to is gone) */
function dropDialog(){ const m = $('#modal'); m.classList.remove('open', 'peek'); m.innerHTML = ''; DLG = null; behindDialog(false); }
function modal({icon='', title='', body='', buttons=[{label:L('OK'), value:'ok', kind:'primary'}], stack=false, wide=false, onRender=null, auto=0, autoValue, guide='', dismiss, decision=false}){
  return new Promise(res => {
    const m = $('#modal'), before = document.activeElement, opened = performance.now(), early = e => e.isTrusted && performance.now() - opened < 320;      // a hasty tap meant for the board
    if (dismiss === undefined && buttons.length === 1 && !decision) dismiss = buttons[0].value;
    const look = L('Look at the board first');
    m.innerHTML = `<div class="sheet ${wide ? 'wide' : ''} ${stack ? 'stacked' : ''}" role="dialog" aria-modal="true" aria-labelledby="dlgT" tabindex="-1">
      <div class="sheet-head">${icon ? `<div class="sheet-icon" aria-hidden="true">${icon}</div>` : ''}<h2 id="dlgT">${title}</h2>${dismiss === undefined ? `<button class="icon-btn peekb" title="${look}" aria-label="${look}">👁</button>` : ''}</div>
      <div class="sheet-body">${body}</div>
      <div class="sheet-foot"><div class="sheet-note" role="status"></div><div class="sheet-btns ${stack ? 'stack' : ''}">${buttons.map((b, k) => `<button class="btn ${b.kind || ''}" data-k="${k}" ${b.disabled ? 'disabled' : ''}>${b.label}</button>`).join('')}</div></div></div>`;
    m.classList.remove('peek'); m.classList.add('open'); $('#info').classList.add('hidden'); behindDialog(true);
    const sheet = m.querySelector('.sheet'); let timer = null;
    const done = v => { if (!sheet.isConnected) return; clearTimeout(timer); dropDialog(); Guide.modalClosed(); Pace.wake();
      if (before && before.isConnected && before !== document.body && before.offsetParent) before.focus({preventScroll:true}); res(v); };
    DLG = {done, dismiss};
    m.querySelectorAll('.sheet-btns > button').forEach(b => b.onclick = e => { if (!early(e)) done(buttons[+b.dataset.k].value); });
    let beside = false; m.onpointerdown = e => { beside = e.target === m; };      // the tap has to start and end beside the dialog
    m.onclick = e => { if (beside && e.target === m && !early(e)) dismissDialog(); };
    const eye = m.querySelector('.peekb'); if (eye) eye.onclick = () => peekDialog(!peeking());
    dragSheet(sheet);
    if (onRender) onRender(sheet, done);
    if (auto > 0){ const av = autoValue !== undefined ? autoValue : (buttons.find(b => !b.disabled) || {value:'ok'}).value;
      sheet.querySelector('.sheet-foot').insertAdjacentHTML('beforeend', `<div class="autobar"><i style="animation-duration:${auto}ms"></i></div>`); timer = setTimeout(() => done(av), auto);
      sheet.addEventListener('pointerdown', () => { clearTimeout(timer); const bar = sheet.querySelector('.autobar'); if (bar) bar.remove(); }, {once:true}); }
    if (Guide.cur && !Guide.inModal) Guide.hide();      // a dialog covers the board: put board tips away for now
    if (guide && Guide.show(guide, (guide === 'budget' && sheet.querySelector('[data-pre]')) || sheet.querySelector('.sheet-btns .btn.primary') || sheet)){
      const tip = Guide.el, show = () => { tip.style.visibility = ''; Guide.place(); };      // wait until the sheet has slid in, then point at the right spot
      tip.style.visibility = 'hidden'; sheet.addEventListener('animationend', show, {once:true}); setTimeout(show, 450); }
    const text = m.querySelector('.sheet-body'); if (text.scrollHeight > text.clientHeight + 4 && !text.querySelector('button, input, select, textarea, a')) text.tabIndex = 0;      // so the arrow keys can scroll it
    const first = m.querySelector('.sheet-btns > button:not(:disabled)'); (first && !onRender ? first : sheet).focus({preventScroll:true});
  });
}
/** pull a sheet down by its header to close it or, for a decision, to look at the board; tap the header to bring it back */
function dragSheet(sheet){ const head = sheet.querySelector('.sheet-head'); let y0 = null, dy = 0;
  head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; if (isPhone() && !peeking()) try { head.setPointerCapture(e.pointerId); } catch(x){} });
  head.addEventListener('pointermove', e => { if (y0 === null || !isPhone() || peeking()) return; dy = Math.max(0, e.clientY - y0); sheet.style.transition = 'none'; sheet.style.transform = dy ? `translateY(${dy}px)` : ''; });
  const end = () => { if (y0 === null) return; y0 = null; sheet.style.transition = sheet.style.transform = ''; if (peeking()) peekDialog(false); else if (dy > 70) dismissDialog(); };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', () => { y0 = null; sheet.style.transition = sheet.style.transform = ''; }); }
/** a short confirmation above the buttons of the open panel */
function panelNote(sheet, text){ const n = sheet.querySelector('.sheet-note'); if (!n || n.textContent === text) return; n.textContent = text; n.classList.toggle('on', !!text); }

/* ---------------- 🧭 first-game guide ----------------
   One bubble at a time, pointing at the thing to tap. Progress is kept per device. */
const GUIDE_KEY = 'moneymoves-guide-v1';
const Guide = {
  st:(() => { try { const g = JSON.parse(localStorage.getItem(GUIDE_KEY) || 'null'); if (g && Array.isArray(g.seen)) return {seen:g.seen.filter(x => GUIDE_STEPS[x]), off:!!g.off}; } catch(e){} return {seen:[], off:false}; })(),
  cur:null, el:null, target:null, tf:null, inModal:false,
  persist(){ try { localStorage.setItem(GUIDE_KEY, JSON.stringify(this.st)); } catch(e){} },
  active(){ return !this.st.off && this.st.seen.length < Object.keys(GUIDE_STEPS).length; },
  seen(id){ return this.st.seen.includes(id); },
  setOn(on){ this.st = on ? {seen:[], off:false} : {seen:this.st.seen, off:true}; this.persist(); if (!on) this.hide(); },
  /** show a tip once; target = element to point at (or null for a centered bubble) */
  show(id, target, tf=null){
    if (!GUIDE_STEPS[id] || !this.active() || this.seen(id) || this.cur === id || S.phase === 'setup') return false;
    if (this.cur && !this.inModal && target && target.closest && target.closest('#modal')) this.hide();   // a dialog tip replaces a board tip
    else if (this.cur) return false;
    this.cur = id; this.target = target || null; this.tf = tf; this.inModal = !!(target && target.closest && target.closest('#modal'));
    const el = this.el || (this.el = document.createElement('div')); el.id = 'coach'; el.className = 'coach';
    el.innerHTML = `<div class="ct">🧭 ${pick(GUIDE_STEPS[id])}</div><div class="cb"><button class="btn ghost sm" data-g="skip">${L('Skip guide')}</button><button class="btn primary sm" data-g="ok">${L('Got it')}</button></div><i class="ca"></i>`;
    el.style.visibility = ''; document.body.appendChild(el); document.body.classList.add('coaching');
    el.querySelector('[data-g=ok]').onclick = () => this.finish();
    el.querySelector('[data-g=skip]').onclick = () => { this.finish(); this.setOn(false); toast(L('🧭 Guide turned off. You can turn it back on on the start screen.'), '', true); };
    if (this.target && this.target.classList){ this.target.classList.add('coach-target'); this.target.addEventListener('click', this.onTarget = () => this.finish(), {once:true}); }
    this.place(); return true; },
  place(){ const el = this.el; if (!el || !this.cur) return;
    const vw = innerWidth, vh = innerHeight, bw = Math.min(330, vw - 24); el.style.width = bw + 'px';
    const r = this.target && this.target.isConnected ? this.target.getBoundingClientRect() : null, bh = el.offsetHeight, ca = el.querySelector('.ca');
    if (!r || (!r.width && !r.height)){ el.style.left = (vw - bw)/2 + 'px'; el.style.top = Math.max(12, vh*0.3 - bh/2) + 'px'; ca.style.display = 'none'; return; }
    const below = r.bottom + 14 + bh < vh || r.top - 14 - bh < 0, top = clamp(below ? r.bottom + 14 : r.top - 14 - bh, 8, Math.max(8, vh - bh - 8));
    const left = clamp(r.left + r.width/2 - bw/2, 12, vw - bw - 12);
    el.style.left = left + 'px'; el.style.top = top + 'px'; ca.style.display = '';
    ca.className = 'ca ' + (below ? 'up' : 'down'); ca.style.left = clamp(r.left + r.width/2 - left - 8, 14, bw - 30) + 'px'; },
  finish(){ if (!this.cur) return; if (!this.seen(this.cur)) this.st.seen.push(this.cur); this.persist(); this.hide(); setTimeout(() => guideTick(), 400); },
  hide(){ if (this.target && this.target.classList) this.target.classList.remove('coach-target');
    if (this.target && this.onTarget) this.target.removeEventListener('click', this.onTarget);
    if (this.el) this.el.remove(); document.body.classList.remove('coaching'); this.cur = null; this.target = null; this.tf = null; this.inModal = false; },
  /** the board was re-drawn: point at the new copy of the element */
  retarget(){ if (!this.cur || !this.tf) return; const t = this.tf(); if (t && t !== this.target){ if (this.target) this.target.classList.remove('coach-target'); this.target = t; t.classList.add('coach-target'); } this.place(); },
  /** a dialog closed: its tip counts as seen */
  modalClosed(){ if (this.cur && this.inModal) this.finish(); }
};
window.addEventListener('resize', () => Guide.place());
/** the player this device is playing for right now (or null) */
function guideMe(){ if (S.phase === 'setup' || !Array.isArray(S.players) || !S.players.length) return null;
  if (NET.role === 'guest') return S.players[NET.mySeat] || null;
  const c = cur(); if (c && c.ctrl === 'local' && !c.cpu) return c;
  return S.players.find(p => p.ctrl === 'local' && !p.cpu) || null; }
/** pick the next tip that fits what is on screen */
function guideTick(){
  if (!Guide.active() || S.over || S.phase === 'setup') return;
  const me = guideMe(); if (!me || me.out) return;
  const myTurn = cur() === me && canControl(me), pi = pidx(me);
  // board tips go away when their moment has passed
  if (Guide.cur === 'roll' && !(myTurn && S.phase === 'roll')) Guide.finish();
  if (Guide.cur === 'manage' && !(myTurn && S.phase === 'manage')) Guide.finish();
  if (Guide.cur){ Guide.retarget(); return; }
  if (modalOpen()) return;
  const card = $('#players').children[pi], goalEl = () => { const c = $('#players').children[pidx(me)]; return c && c.querySelector('.goal'); };
  const moodEl = () => { const c = $('#players').children[pidx(me)], a = c && c.querySelector('.wbrow'); return a && a.offsetParent ? a : $('#mine [data-v=mood]'); };      // phones show it in the bottom panel
  const steps = [
    ['welcome', true, $('#players')],
    ['roll', myTurn && S.phase === 'roll', $('#bRoll')],
    ['manage', myTurn && S.phase === 'manage', $('#btns')],
    ['tile', myTurn && S.phase === 'manage' && Guide.seen('manage'), null],
    ['goal', me.savings > 0 && !!card, card && card.querySelector('.goal')],
    ['market', S.mkt && S.mkt.h.length > 1 && myTurn && (S.phase === 'roll' || S.phase === 'manage'), $('#mktChip')],
    ['trade', myTurn && S.phase === 'manage' && owned(pi).length >= 2, $('#bVent')],
    ['wellbeing', (me.wb ?? WB_START) < 45 && !!card, moodEl()]];
  for (const [id, ok, el] of steps) if (ok && !Guide.seen(id)){ Guide.show(id, el, id === 'goal' ? goalEl : id === 'wellbeing' ? moodEl : null); return; }
}
const lessonBox = s => `<div class="lesson">${s}</div>`;

/** Ask the player controlling p a question: a local dialog, or a prompt sent to their device. */
/** the language a player reads in: guests choose their own */
const langOf = p => (p && p.ctrl === 'remote' && (peerAt(p.rid) || {}).lang) || LANG;
function ask(p, opts){ const g = GEN; const o = typeof opts === 'function' ? inLang(langOf(p), opts) : opts;
  if (o && o.fastAuto && S.fast){ o.auto = o.fastAuto; } return askRaw(p, o).then(v => g === GEN ? v : halt()); }
function askRaw(p, opts){
  flushState();      // everyone sees the numbers this question is about
  if (p.ctrl === 'remote'){ if (p.cpu) return Promise.resolve(defaultAnswer(opts));
    const id = BOOT + '-' + (++NET.seq), pi = pidx(p), peer = peerAt(p.rid);      // without a connection the question waits: for the friend to come back, or for hostTick()
    if (opts.panel) NET.panelOpen[pi] = true;
    return new Promise(res => { NET.pending.set(id, {rid:p.rid, opts, t:performance.now(), res:v => { if (opts.panel) NET.panelOpen[pi] = false; res(v); }}); if (peer) sendPeer(peer, {t:'prompt', id, opts}); });
  }
  if (!opts.panel) return modal(opts);
  const pi = pidx(p); NET.panelOpen[pi] = true;
  return openAnyPanel(pi, opts).then(v => { NET.panelOpen[pi] = false; return v; });
}
function openAnyPanel(pi, o){ switch (o.panel){
  case 'ventures': return openVenturesUI(pi);
  case 'budget': return openBudgetUI(pi, +o.gross || 0, +o.tax || 0);
  case 'counter': return openTradeUI(pi, cleanOffer({...(o.offer || {}), from:pi}));
  case 'invest': return openMoneyUI(pi, 'invest');
  default: return openMoneyUI(pi); } }
function defaultAnswer(o){ if (o.panel) return o.panel === 'budget' || o.panel === 'counter' ? null : 'ok'; if ('dflt' in o) return o.dflt; const b = (o.buttons || []).find(x => !x.disabled); return b ? b.value : 'ok'; }
/** a notice with an OK button (closes by itself in fast mode) */
function info(p, opts){ if (p.cpu) return Promise.resolve(); return ask(p, () => ({...(typeof opts === 'function' ? opts() : opts), fastAuto:2600})); }

/* ---------------- turn flow (runs on the host / single device) ---------------- */
async function startTurn(){
  if (S.over) return;
  const p = cur();
  if (!p || p.out) return endTurn();
  S.phase = 'busy'; $('#diceOut').textContent = ''; if (!p.cpu) HURRY = false;
  updateUI(); focusCam(p); save(true);
  if (p.skip > 0 && p.skipWhy === 'burnout'){
    await info(p, () => ({icon:'😵', title:L('{n} is recovering from burnout', {n:esc(p.name)}), body:`<p>${L('You rest and sit out this turn. Your wellbeing is back at {v}.', {v:p.wb})}</p>${lessonBox(pick(LESSON.wellbeing))}`}));
    p.skip--; p.skipWhy = ''; toast(() => (L('😵 {n} rests and sits out this turn after a burnout.', {n:B(p.name)}))); log(() => (L('{n} sat out after a burnout.', {n:p.name}))); await sleep(p.cpu ? 1200 : 300); return endTurn();
  }
  if (p.skip > 0){
    const feeAmt = infl(BOOTCAMP_FEE);
    let leave = false;
    if (p.cpu) leave = p.cash >= 200;
    else { const r = await ask(p, () => ({icon:'🏕️', title:L('{n} is at Budget Bootcamp', {n:esc(p.name)}), body:`<p>${L('You overspent, so you sit out this turn.')}</p>
             <p>${L('Or pay {m} tuition to leave early and roll now.', {m:`<b>${money(feeAmt)}</b>`})}</p>${lessonBox(pick(LESSON.bootcamp))}`,
             buttons:[{label:L('Pay {m} & roll', {m:money(feeAmt)}), value:'pay', kind:'gold', disabled:p.cash < feeAmt},{label:L('Sit out this turn'), value:'sit'}], dflt:'sit'}));
           leave = r === 'pay' && p.cash >= feeAmt; }
    if (leave){ charge(p, feeAmt, () => (L('Bootcamp tuition'))); p.skip = 0; p.skipWhy = ''; toast(() => (L('🏕️ {n} paid {m} to leave Bootcamp early.', {n:B(p.name), m:money(feeAmt)}))); }
    else { p.skip--; toast(() => (L('🏕️ {n} sits out this turn at Budget Bootcamp.', {n:B(p.name)}))); log(() => (L('{n} sat out at Bootcamp.', {n:p.name}))); await sleep(p.cpu ? 1200 : 300); return endTurn(); }
  }
  S.phase = 'roll'; updateUI(); save();
  if (p.cpu){ await sleep(900); await doRoll(); }
}

async function doRoll(){
  if (S.phase !== 'roll' || S.over) return;
  const p = cur(), pi = pidx(p); S.phase = 'busy'; $('#info').classList.add('hidden'); updateUI(); flushState();
  const [a,b] = await rollDice();
  log(() => (L('{n} rolled {r}.', {n:p.name, r:a+b})));
  await sleep(250);
  for (let s=0; s<a+b; s++){ const from = p.pos; p.pos = (p.pos + 1) % 24; await hop(pi, from, p.pos); if (p.pos === 0) await payday(p); if (p.out) break; }
  focusCam(p);
  await sleep(200);
  if (!p.out) await resolveTile(p);
  if (p.toBootcamp && !p.out){ p.toBootcamp = false; Sound.fail(); if (p.pos !== 6){ await sleep(400); await jumpTo(pi, 6); } updateUI(); }
  if (S.over) return;
  if (p.out){ await sleep(800); return endTurn(); }
  if (p.cpu){ await cpuMaybeTrade(p); cpuManage(p); await sleep(900); return endTurn(); }
  S.phase = 'manage'; updateUI(); save();
}

function endTurn(){
  if (S.over) return;
  $('#info').classList.add('hidden');
  const p = cur(); if (p) checkDebt(p);
  if (p && !p.out && !p.cpu && D().credit && p.debt > 0 && p.cash + p.funMoney < minPayment(p))
    toast(() => (L('⚠️ {n}: your cash is less than your next minimum payment ({m}). Move money into cash before Payday!', {n:B(p.name), m:money(minPayment(p))})), 'warn');
  if (p && !p.out && !p.cpu && (p.wb ?? WB_START) < 30) toast(() => L('😟 {n}: your wellbeing is low ({v}). Plan some fun in 💰 Money before Payday, or you may burn out.', {n:B(p.name), v:p.wb}), 'warn');
  if (S.players.length > 1 && alive().length <= 1) return gameOver();
  const n = S.players.length; let next = S.turn, guard = 0, newRound = false;
  do { next = (next + 1) % n; if (next === 0){ S.round++; newRound = true; } guard++; } while (S.players[next].out && guard < 10);
  if (newRound){ marketMove(); snapHist(S.round - 1); }
  if (S.round > S.maxRounds) return gameOver();
  if (newRound && D().inflation && S.round > 1 && (S.round - 1) % 5 === 0){
    S.priceLevel = Math.round(S.priceLevel*1.1*100)/100; refreshTile(4); Sound.inflation();
    toast(() => (L('📈 <b>Inflation!</b> Prices rose 10% (bills, shopping, surprises). Your paycheck didn’t — that’s how inflation squeezes budgets.')), 'warn');
    log(() => (L('Inflation: price level is now ×{x}.', {x:S.priceLevel.toFixed(2)})));
  }
  S.turn = next; startTurn();
}

/* ---------------- tile resolution ---------------- */
async function resolveTile(p){
  const i = p.pos, t = T(i);
  switch (t.t){
    case 'venture': return landVenture(p, i);
    case 'quiz': return doQuiz(p);
    case 'life': return doLife(p);
    case 'mall': return doMall(p);
    case 'bank': return doBank(p);
    case 'bill': {
      charge(p, t.amount, () => (t.name));
      if (p.cpu) toast(() => (L('📱 {n} paid the {m} phone bill.', {n:B(p.name), m:money(t.amount)})));
      return info(p, () => ({icon:'📱', title:L('Phone bill due'), body:`<p>${L('You pay {m}.', {m:`<b>${money(t.amount)}</b>`})}</p>${lessonBox(pick(LESSON.bill))}`}));
    }
    case 'tax': {
      const base = p.hustleSinceTax || 0, amt = Math.round(base*TAX_RATE); p.hustleSinceTax = 0;
      if (amt > 0){ charge(p, amt, () => tname(p.pos)); p.taxPaid += amt; }
      if (p.cpu){ toast(() => amt ? L('🧾 {n} paid {m} tax on side-hustle income.', {n:B(p.name), m:money(amt)}) : L('🧾 {n} has no side-hustle income to declare.', {n:B(p.name)})); return; }
      return info(p, () => ({icon:'🧾', title:L('Tax Office'), body:`<p>${L('The income tax on your paycheck was already taken out at every Payday.')}</p><p>${amt ? L('Your ventures earned {b} in side-hustle income since your last visit. Tax on it (10%): {m}.', {b:`<b>${money(base)}</b>`, m:`<b>${money(amt)}</b>`}) : L('You have no side-hustle income to declare — nothing to pay!')}</p>${lessonBox(pick(LESSON.tax))}`}));
    }
    case 'give': {
      let give;
      if (p.cpu) give = p.cash >= 60 && Math.random() < .5;
      else give = (await ask(p, () => ({icon:'💝', title:L('Give Back'), body:`<p>${L('Donate {m} to a cause you care about?', {m:`<b>${money(GIVE_AMT)}</b>`})}</p>${lessonBox(pick(LESSON.give))}`,
                buttons:[{label:L('💝 Donate {m}', {m:money(GIVE_AMT)}), value:'yes', kind:'primary', disabled:p.cash < GIVE_AMT}, {label:L('Not this time'), value:'no'}], dflt:'no'}))) === 'yes';
      if (give && p.cash >= GIVE_AMT){ p.cash -= GIVE_AMT; p.given += GIVE_AMT; addWb(p, 5); Sound.good(); toast(() => (L('💝 {n} donated {m} to a good cause.', {n:B(p.name), m:money(GIVE_AMT)})), 'good'); log(() => (L('{n} donated {m}.', {n:p.name, m:money(GIVE_AMT)}))); updateUI(); }
      else toast(() => (L('💝 {n} skipped donating this time.', {n:B(p.name)})));
      return;
    }
    case 'bootcamp': toast(() => (L('🏕️ {n} is just visiting Budget Bootcamp.', {n:B(p.name)}))); return;
    case 'market': return doMarket(p);
    case 'payday': return;
    case 'gobootcamp': {
      addWb(p, -10);
      toast(() => (L('🚨 {n} overspent! Off to Budget Bootcamp.', {n:B(p.name)})), 'warn'); Sound.fail();
      await info(p, () => ({icon:'🚨', title:L('Overspent!'), body:`<p>${L('Your spending got out of hand. Go straight to <b>Budget Bootcamp</b> — no paycheck for passing Payday — and sit out your next turn.')}</p>${lessonBox(pick(LESSON.gobootcamp))}`}));
      await jumpTo(pidx(p), 6); p.skip = 1; p.skipWhy = 'bootcamp'; log(() => (L('{n} was sent to Budget Bootcamp.', {n:p.name}))); updateUI(); return;
    }
  }
}

function setBox(pi, g){
  const rows = setTiles(g).map(j => { const t = TILES[j], o = S.owners[j];
    const st = o === pi ? `<span class="good-t">${L('✅ yours')}</span>` : o >= 0 ? `🔒 ${esc(S.players[o].name)}` : L('🏷️ for sale');
    return `<div class="setrow"><span>${t.emoji} ${tname(j)} <span class="muted">${money(t.price)}</span></span><span>${st}</span></div>`; }).join('');
  const mine = setTiles(g).filter(j => S.owners[j] === pi).length;
  return `<div class="setbox"><div class="h"><span class="chip" style="background:${GROUPS[g].color}">${groupName(g)}</span> ${L('set — you own {k}/3', {k:mine})}</div>${rows}</div>`; }

async function landVenture(p, i){
  const t = TILES[i], pi = pidx(p), o = S.owners[i];
  if (o === pi){ toast(() => (L('{e} {n} checks on their {v}. Business is good!', {e:t.emoji, n:B(p.name), v:tname(i)}))); return; }
  if (o >= 0 && !S.players[o].out){
    const owner = S.players[o], f = fee(i);
    if (!p.cpu) await ask(p, () => ({icon:t.emoji, title:L('Customer at {p} {v}', {p:esc(poss(owner.name)), n:esc(owner.name), v:tname(i)}), body:`<p>${L('You’re a customer here — pay {m} to {n}.', {m:`<b>${money(f)}</b>`, n:esc(owner.name)})}</p>${lessonBox(L('Owning businesses means other people’s spending becomes your income.'))}`, buttons:[{label:L('Pay {m}', {m:money(f)}), value:'ok', kind:'primary'}], fastAuto:2600}));
    charge(p, f, () => (L('customer at {p} {v}', {p:poss(owner.name), n:owner.name, v:tname(i)})), owner);
    toast(() => (L('{e} {n} paid {m} to {o} at {v}.', {e:t.emoji, n:B(p.name), m:money(f), o:B(owner.name), v:tname(i)})));
    return;
  }
  const price = t.price;
  if (p.cpu){
    if (p.cash - price >= 60) buy(p, i);
    else if (p.debt === 0 && p.cash + p.savings - price >= 100){ const w = Math.max(0, Math.min(p.savings, price + 40 - p.cash));
      if (w > 0){ p.savings -= w; p.cash += w; toast(() => (L('🤖 {n} withdrew {m} from savings to invest.', {n:B(p.name), m:money(w)}))); } buy(p, i); }
    else if (D().credit && p.debt + price <= creditLimit(p)*.6 && Math.random() < .6){ const loan = Math.max(0, price + 40 - p.cash);
      p.debt += loan; p.borrowed += loan; p.cash += loan; bumpCredit(p, -5); log(() => (L('{n} borrowed {m}.', {n:p.name, m:money(loan)})));
      toast(() => (L('💳 {n} borrowed {m} to buy {v}.', {n:B(p.name), m:money(loan), v:tname(i)})), 'warn'); buy(p, i); }
    else toast(() => (L('{e} {n} passed on {v} (keeping a cash cushion).', {e:t.emoji, n:B(p.name), v:tname(i)})));
    return;
  }
  while (true){
    if (p.out) return;
    const can = p.cash >= price, d = D(), nOwned = owned(pi).length;
    const short = () => can ? '' : `<p class="bad-t">${d.credit ? L('<b>Not enough cash.</b> You could withdraw savings or <b>borrow</b> in 💰 Money — is it worth it?') : L('<b>Not enough cash.</b> You could withdraw from savings in 💰 Money — but is it worth dipping into your goal?')}</p>`;
    const body = () => `<div class="kv"><span>${L('Price')}</span><b>${money(price)}</b><span>${L('Customer fee')}</span><b>${money(baseFee(i))} <small>${L('(×2 with full set)')}</small></b>
      <span>${L('Side-hustle income')}</span><b>${L('{m}+ / Payday', {m:money(Math.max(1,Math.round(baseFee(i)/3)))})}</b><span>${L('Your cash')}</span><b>${money(p.cash)}</b></div>
      ${setBox(pi, t.g)}${short()}${lessonBox(d.credit && !can ? L('Borrowing to buy an asset can pay off — but only if it earns more than the loan costs in interest.') : pick(LESSON.venture))}`;
    const btns = () => [can ? {label:L('Buy for {m}', {m:money(price)}), value:'buy', kind:'primary'} : {label: d.credit ? L('💰 Money / Borrow') : L('💰 Open Money'), value:'money', kind:'gold'},
      {label:L('🏪 My ventures ({k})', {k:nOwned}), value:'mine'}, {label:L('Pass'), value:'pass'}];
    const r = await ask(p, () => ({icon:t.emoji, title:L('{v} is for sale', {v:tname(i)}), body:body(), buttons:btns(), dflt:'pass', guide:'venture'}));
    if (r === 'buy' && p.cash >= price){ buy(p, i); return; }
    if (r === 'money'){ await ask(p, {panel:'money'}); continue; }
    if (r === 'mine'){ await ask(p, {panel:'ventures'}); continue; }
    if (r === 'buy') continue;
    toast(() => (L('{e} {n} passed on {v}.', {e:t.emoji, n:B(p.name), v:tname(i)}))); return;
  }
}
function buy(p, i){ const t = TILES[i]; p.cash -= t.price; fx('coins', {from:{pi:pidx(p)}, to:{tile:i}, n:6}); S.owners[i] = pidx(p); log(() => (L('{n} bought {v} for {m}.', {n:p.name, v:tname(i), m:money(t.price)})));
  Sound.buy(); toast(() => (L('{e} {n} bought {v} for {m}!', {e:t.emoji, n:B(p.name), v:`<b>${tname(i)}</b>`, m:money(t.price)})), 'good');
  refreshSet(t.g);
  if (ownsSet(pidx(p), t.g)) announceSet(p, t.g);
  updateUI(); }
function announceSet(p, g){ Sound.set(); fx('set', {g}); toast(() => (L('🎉 {n} owns the full {g} set — fees doubled{u}!', {n:B(p.name), g:`<b>${groupName(g)}</b>`, u: D().upgrades ? L(' & upgrades unlocked') : ''})), 'gold'); }

function drawCard(deck, src){ if (!S[deck].length) S[deck] = shuffle(src.map((c,i) => i).filter(i => (src[i].lvl || 0) <= LVL())); return src[S[deck].pop()]; }

async function doQuiz(p){
  const q = drawCard('quizDeck', QUIZ), qa = () => LANG === 'de' && q.de ? q.de.a : q.a;
  p.quizTotal++; Sound.card();
  let right;
  if (p.cpu){ right = Math.random() < .7; toast((() => (right ? L('🧠 {n} aced a Money Quiz (+{m}): “{q}”', {n:B(p.name), m:money(QUIZ_REWARD), q:esc(tx(q,'q'))}) : L('🧠 {n} missed a Money Quiz: “{q}”', {n:B(p.name), q:esc(tx(q,'q'))}))), right ? 'good' : ''); }
  else {
    const n = D().quizOpts;
    const opts = shuffle([{k:0}, ...shuffle(q.a.slice(1).map((_,k) => ({k:k+1}))).slice(0, n-1)]);   // answer texts are looked up per language
    const pickA = await ask(p, () => ({icon:'🧠', title:L('Money Quiz'), body:`<p style="font-size:17px;font-weight:700">${esc(tx(q,'q'))}</p><p class="muted" style="font-size:13px">${L('Correct answer = +{m}', {m:money(QUIZ_REWARD)})}</p>`,
      stack:true, buttons: opts.map((o,m) => ({label:`${'ABCD'[m]}. ${esc(fmtTokens(qa()[o.k]))}`, value:o.k})), dflt:-1}));
    right = pickA === 0;
    await ask(p, () => ({icon: right ? '✅' : '❌', title: right ? L('Correct! +{m}', {m:money(QUIZ_REWARD)}) : L('Not quite'),
      body:`${right ? '' : `<p>${L('The answer is: {a}', {a:`<b>${esc(fmtTokens(qa()[0]))}</b>`})}</p>`}${lessonBox(esc(tx(q,'why')))}`, fastAuto:5500}));
  }
  if (right){ p.quizRight++; gain(p, QUIZ_REWARD, () => (L('Money Quiz'))); Sound.good(); } else Sound.bad();
}

/** Life card text in the current language, with {cost}/{gain} filled in */
function cardText(c, s){ return fmtTokens(s).replace(/\{cost\}/g, money(infl(Math.abs(c.amount || 0)))).replace(/\{gain\}/g, money(Math.abs(c.amount || 0))); }
async function doLife(p){
  const c = drawCard('lifeDeck', LIFE);
  let ch = null, chIdx = -1; Sound.card();
  const title = () => cardText(c, tx(c,'title')), text = () => cardText(c, tx(c,'text'));
  const chLabel = k => cardText(c, LANG === 'de' && c.de && c.de.choices ? c.de.choices[k].label : c.choices[k].label);
  const chLesson = k => cardText(c, LANG === 'de' && c.de && c.de.choices ? c.de.choices[k].lesson : c.choices[k].lesson);
  if (c.choices){
    const smartIdx = Math.max(0, c.choices.findIndex(x => x.smart));
    if (p.cpu){ chIdx = Math.random() < .75 ? smartIdx : rnd(c.choices.length); }
    else { const k = await ask(p, () => ({icon:c.e, title:esc(title()), body:`<p>${esc(text())}</p>`, stack:true, buttons:c.choices.map((x,n) => ({label:esc(chLabel(n)), value:n})), dflt:smartIdx})); chIdx = c.choices[k] ? k : smartIdx; }
    ch = c.choices[chIdx];
  }
  const eff = ch || c;
  const msgs = []; let bad = false;      // msgs: functions, rendered in each reader's language
  if (eff.raise){ p.paycheck += eff.raise; const pc = p.paycheck; msgs.push(() => L('Paycheck is now {m}', {m:money(pc)})); Sound.good(); log(() => (L('{n} got a raise.', {n:p.name}))); }
  if (eff.cash){ gain(p, eff.cash, title); msgs.push(() => L('+{m} cash', {m:money(eff.cash)})); }
  if (eff.amount > 0){ gain(p, eff.amount, title, !!eff.toSavings); msgs.push(() => eff.toSavings ? L('+{m} to savings', {m:money(eff.amount)}) : `+${money(eff.amount)}`); }
  let insNote = null;
  if (eff.amount < 0){ let amt = infl(-eff.amount);
    if (c.ins && !ch){ const ded = Math.min(amt, deductible());
      if (p.ins){ const covered = amt - ded;
        if (covered > 0){ p.insSaved += covered; p.claims++; fx('shield', {pi:pidx(p)}); msgs.push(() => L('🛡️ insurance paid {m}', {m:money(covered)})); Sound.good(); }
        else msgs.push(() => L('🛡️ below your {d} deductible', {d:money(ded)}));
        amt = ded; }
      else insNote = () => L('With 🛡️ insurance you would have paid only {m}.', {m:money(ded)}); }
    if (amt > 0){ const paid = amt, nt = charge(p, amt, title); bad = true; msgs.push(() => `−${money(paid)}` + (nt.length ? ` (${nt.map(f => f()).join(', ')})` : '')); } }
  if (eff.course){ if (COURSES.some(x => !courseState(p, x))){ p.eduDisc = Math.max(p.eduDisc || 0, eff.course); msgs.push(() => L('−{m} on your next 🎓 course', {m:money(eff.course)})); }
    else msgs.push(() => L('You’ve already taken every course.')); }
  if (ch && ch.smart) p.smart++;
  if (eff.debt){ p.debt += eff.debt; p.borrowed += eff.debt; p.treats += eff.fun || 0; p.impulse += eff.fun || 0; bad = true; msgs.push(() => L('+{m} debt', {m:money(eff.debt)})); log(() => (L('{n} took on {m} of debt.', {n:p.name, m:money(eff.debt)}))); Sound.lose(); checkDebt(p); }
  if (eff.credit){ bumpCredit(p, eff.credit); msgs.push(() => L('credit score +{k}', {k:eff.credit})); }
  if (eff.lend){ p.iou = {amount:eff.lend, repay: Math.random() < .6}; }
  updateUI();
  const msg = () => msgs.map(f => f()).join(' · '), lesson = () => ch ? chLesson(chIdx) : cardText(c, tx(c,'lesson'));
  if (p.cpu) toast(() => (`${c.e} ${B(p.name)} — ${esc(title())}${ch ? ': ' + L('chose “{c}”', {c:esc(chLabel(chIdx).replace(/^[^\p{L}\p{N}]+/u,''))}) : ''} ${msg()}`));
  else await ask(p, () => ({icon:c.e, title:esc(title()), body:`${ch ? '' : `<p>${esc(text())}</p>`}${msgs.length ? `<p class="big ${bad ? 'bad-t' : ''}" style="font-size:22px">${msg()}</p>` : ''}${insNote ? `<p class="muted">${insNote()}</p>` : ''}${lessonBox(esc(lesson()))}`, fastAuto:5500}));
}

async function doMall(p){
  const it = MALL[rnd(MALL.length)], price = infl(it.price), nm = () => tx(it, 'name');
  const fromFun = Math.min(p.funMoney, price), rest = price - fromFun;
  let buyIt;
  if (p.cpu){ buyIt = rest === 0 ? Math.random() < .6 : (p.cash > price + 150 && p.impulse < 3 && Math.random() < .3); }
  else {
    const cover = () => rest === 0 ? `<p class="good-t">${L('✅ Your fun money covers it — this treat is in your budget.')}</p>`
      : `<div class="warnbox">${fromFun > 0 ? L('⚠️ Your fun money covers {f}; the other {r} would come from your cash — that’s over budget.', {f:money(fromFun), r:money(rest)}) : L('⚠️ You have no fun money left — the whole {r} would come from your cash. That’s an impulse buy.', {r:money(rest)})}</div>`;
    const r = await ask(p, () => ({icon:it.e, title:L('Impulse Mall'), body:`<p>${L('You spot {i} for {m}. Want it?', {i:`<b>${nm()}</b>`, m:`<b>${money(price)}</b>`})}</p>
      <div class="kv"><span>🎉 ${L('Fun money')}</span><b>${money(p.funMoney)}</b><span>💵 ${L('Cash')}</span><b>${money(p.cash)}</b><span>${p.goal.emoji} ${goalName(p.goal)}</span><b>${money(p.savings)} / ${money(p.goal.amount)}</b></div>
      ${cover()}${lessonBox(pick(LESSON.mall))}`,
      buttons:[{label:L('🛍️ Treat yourself (−{m})', {m:money(price)}), value:'buy', kind: rest ? 'danger' : 'primary'}, {label:L('💪 Skip it'), value:'skip', kind: rest ? 'primary' : ''}], dflt:'skip'}));
    buyIt = r === 'buy';
  }
  if (buyIt){
    p.treats++; p.wants += price; p.funMoney -= fromFun; addWb(p, rest === 0 ? 5 : 2); if (fromFun > 0) fx('coins', {from:{pi:pidx(p)}, to:{tile:p.pos}, n:3});
    if (rest > 0){ p.impulse++; charge(p, rest, () => (L('bought {i}', {i:nm()}))); toast(() => (L('{e} {n} bought {i} — {r} over the fun budget.', {e:it.e, n:B(p.name), i:nm(), r:money(rest)})), 'warn'); }
    else { p.planned++; Sound.buy(); toast(() => (L('{e} {n} treated themselves to {i}, paid with fun money ✅', {e:it.e, n:B(p.name), i:nm()})), 'good'); log(() => (L('{n} bought {i} with fun money.', {n:p.name, i:nm()}))); }
    if (!p.cpu && p.impulse >= 3) toast(() => (L('😅 That’s a lot of over-budget treats. Planned fun is great — these add up!')), 'warn');
    updateUI();
  }
  else { p.skipped += price; p.skips++; toast(() => (L('💪 {n} skipped {i} and kept {m}.', {n:B(p.name), i:nm(), m:money(price)})), 'good'); log(() => (L('{n} skipped {i}.', {n:p.name, i:nm()}))); }
}

async function doBank(p){
  const bonus = Math.round(p.savings*BANK_BONUS);
  if (bonus > 0){ p.intEarned += bonus; gain(p, bonus, () => (L('Savings Bank bonus')), true); }
  if (p.cpu){ toast(() => (L('🏦 {n} earned a {m} savings bonus.', {n:B(p.name), m:money(bonus)})), 'good'); return; }
  const r = await ask(p, () => ({icon:'🏦', title:L('Savings Bank'), body:`<p>${bonus > 0 ? L('Your savings earned a {m} bonus (10%).', {m:`<b>${money(bonus)}</b>`}) : L('You have no savings yet, so there’s no bonus this time.')}</p>${lessonBox(pick(LESSON.bank))}`,
    buttons:[{label:L('💰 Deposit now'), value:'money', kind:'gold'}, {label:L('OK'), value:'ok', kind:'primary'}], dflt:'ok', fastAuto:3200, autoValue:'ok'}));
  if (r === 'money') await ask(p, {panel:'money'});
}

/* ---------------- CPU ---------------- */
function cpuManage(p){ const pi = pidx(p);
  if (p.debt > 0){ const r = Math.min(p.debt, Math.max(0, p.cash - 80)); if (r > 0){ p.cash -= r; p.debt -= r; if (p.debt === 0) bumpCredit(p, 10); log(() => (L('{n} repaid {m} of debt.', {n:p.name, m:money(r)}))); toast(() => (L('🤖 {n} repaid {m} of debt.', {n:B(p.name), m:money(r)}))); } }
  normPlayer(p);
  if (!p.insDecided){ p.insDecided = true; if (Math.random() < .5 && p.cash >= premium() + 60) setInsurance(p, true);
    if (Math.random() < .4 && p.funMoney + p.cash >= clubFee() + 80) setClub(p, true); }
  if (p.wb < 55){ const opts = WELLBEING.filter(a => !wbBlock(p, a) && (a.free || wbCost(a) <= p.funMoney || (p.wb < 30 && wbCost(a) <= p.cash - 60)));
    const pickA = opts.sort((a, b) => b.gain - a.gain)[0]; if (pickA && (pickA.id !== 'retreat' || p.wb < 35)) doWellbeing(p, pickA.id); }
  for (const c of COURSES){ const cost = courseCost(p, c);
    if (!courseState(p, c) && p.debt === 0 && S.round <= S.maxRounds*.45 && p.cash + p.savings - cost >= 120 && Math.random() < .5){
      if (p.cash < cost){ const w = Math.min(p.savings, cost - p.cash); p.savings -= w; p.cash += w; } takeCourse(p, c.id); } }
  for (const i of owned(pi)){ const c = upgradeCost(i), keep = ownsSet(pi, TILES[i].g) ? 150 : 220;
    if (canUpgrade(pi, i) && p.debt === 0 && p.cash + p.savings - c >= keep){ if (p.cash < c + 40){ const w = Math.min(p.savings, c + 40 - p.cash); p.savings -= w; p.cash += w; } upgrade(p, i); } }
  cpuInvest(p);
  if (p.cash > 260 && p.debt === 0){ const d = p.cash - 180; p.cash -= d; p.savings += d; log(() => (L('{n} deposited {m}.', {n:p.name, m:money(d)}))); toast(() => (L('🤖 {n} moved {m} into savings.', {n:B(p.name), m:money(d)}))); }
  updateUI(); }
function upgrade(p, i){ const c = upgradeCost(i); if (p.cash < c || !canUpgrade(pidx(p), i)) return false;
  p.cash -= c; fx('coins', {from:{pi:pidx(p)}, to:{tile:i}, n:5}); S.levels[i]++; refreshTile(i); Sound.upgrade();
  toast(() => (L('⭐ {n} upgraded {v} to level {l} — fee now {m}.', {n:B(p.name), v:tname(i), l:S.levels[i], m:money(fee(i))})), 'gold');
  log(() => (L('{n} upgraded {v} to L{l}.', {n:p.name, v:tname(i), l:S.levels[i]}))); updateUI(); return true; }
