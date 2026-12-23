/* =====================================================================
   MULTIPLAYER
   One device is the host: it runs the game. The others are guests: they mirror the board and send their moves.
   Everyone reads the game in their own language. There are two ways to connect; the game doesn't notice which one is used:
   · ROOM (internet): everyone opens the same room at the meeting point (folder relay/) with a game code of six characters or its QR code.
     The meeting point only passes messages on. They are encrypted with a key made from the code, and the code never leaves the devices.
     Broken connections come back by themselves, and so do the seats.
   · DIRECT (same Wi-Fi, no internet needed): host and guest scan each other's QR code once, then talk over a WebRTC data channel.
   ===================================================================== */
const RELAY = String(window.MM_RELAY !== undefined ? window.MM_RELAY : '').replace(/\/+$/, '');      // address of the meeting point; '' = direct connections only
const SITE = 'https://misterclarity.github.io/money-moves/', PROTO = 2, BOOT = newId();
/** in ms: a sign of life every …, silent for … = away, the computer does what is due after …, a CPU plays the seat after …, the host may step in after …;
    the line to the meeting point: ask after …, broken without an answer after …, give up opening it after … */
const TM = {beat:9000, silent:24000, grace:30000, hand:180000, idle:20000, ping:10000, pong:6000, dial:10000};
const canRoom = () => !!(RELAY && window.WebSocket && window.crypto && crypto.subtle);
const ICE = RELAY ? [] : [{urls:'stun:stun.l.google.com:19302'}];      // with a meeting point, direct connections are only for the same Wi-Fi and ask nobody for help

/* ---------------- codes and packages ---------------- */
const te = new TextEncoder(), td = new TextDecoder();
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const zip = b => through(b, new CompressionStream('deflate-raw')), unzip = b => through(b, new DecompressionStream('deflate-raw'));
/** small helpers around storage that may be blocked or full */
const stash = {
  get(where, key){ try { const o = JSON.parse(window[where].getItem(key) || 'null'); return o && typeof o === 'object' ? o : null; } catch(e){ return null; } },
  set(where, key, o){ try { if (o) window[where].setItem(key, JSON.stringify(o)); else window[where].removeItem(key); } catch(e){} } };
const randomText = (abc, n) => { let s = ''; const max = 256 - 256 % abc.length; while (s.length < n){ const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < max) s += abc[b % abc.length]; } return s; };
const newKey = () => randomText('abcdefghijklmnopqrstuvwxyz0123456789', 24);
/** game codes use characters that can't be mixed up and don't make words */
const CODE_ABC = 'BCDFGHJKLMNPRSTVWXY23479', LOOKS = {Z:'2', 5:'S', 8:'B', 6:'G', 1:'L', I:'L', 0:'D', O:'D', Q:'D', U:'V', E:'F', A:'4'};
const showCode = c => c.slice(0, 3) + ' ' + c.slice(3);
/** a game code as somebody typed it; small letters, spaces and look-alikes don't matter ('' = not a code) */
function readCode(t){ const m = String(t || '').match(/room=([A-Za-z0-9]{6})/), s = (m ? m[1] : String(t || '')).toUpperCase().replace(/[\s·.–—_-]/g, '').replace(/[Z58615I0OQUEA]/g, c => LOOKS[c] || c);
  return s.length === 6 && [...s].every(c => CODE_ABC.includes(c)) ? s : ''; }
/** what a QR code, link or typed text means: {code} = a room, {direct} = a direct invite, null = nothing we know */
const DIRECT = /MM[12]z?\.[A-Za-z0-9_-]{20,}/;
function readInvite(t){ const d = String(t || '').match(DIRECT); if (d) return {direct:d[0]}; const code = readCode(t); return code ? {code} : null; }
const pageLink = () => (/^https?:/.test(location.protocol) ? location.origin + location.pathname : SITE);
const roomLink = code => pageLink() + '#room=' + code;

/** room number and key for a game code (made slow on purpose, so that codes can't be tried out in bulk) */
const keyCache = {};
const roomKeys = code => keyCache[code] || (keyCache[code] = (async () => {
  const base = await crypto.subtle.importKey('raw', te.encode('money-moves ' + code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:te.encode('money-moves/room/1'), iterations:150000}, base, 384));
  return {id:[...bits.subarray(0, 16)].map(b => b.toString(16).padStart(2, '0')).join(''), key:await crypto.subtle.importKey('raw', bits.subarray(16), 'AES-GCM', false, ['encrypt', 'decrypt'])}; })());
/** package: [2 bytes: for whom][12 bytes: used once][encrypted: 1 byte "compressed?" + text] */
async function seal(key, text, squash){ let b = te.encode(text), z = 0;
  if (squash && b.length > 700){ const c = await zip(b); if (c.length < b.length){ b = c; z = 1; } }
  const iv = crypto.getRandomValues(new Uint8Array(12)), plain = new Uint8Array(b.length + 1); plain[0] = z; plain.set(b, 1);
  const c = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, plain)), out = new Uint8Array(14 + c.length); out.set(iv, 2); out.set(c, 14); return out; }
async function unseal(key, d, mayUnzip){ const p = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM', iv:d.subarray(0, 12)}, key, d.subarray(12)));
  if (p[0] === 1 && !mayUnzip) throw new Error('compressed'); return JSON.parse(td.decode(p[0] === 1 ? await unzip(p.subarray(1)) : p.subarray(1))); }

/* ---------------- the way through the meeting point ----------------
   Keeps one WebSocket open and opens it again whenever it breaks. hear = {sys, msg, down, end}: what the room says, what others say,
   the connection broke (it is being repaired), it is over for good (with the code from relay/src/index.js). */
const Room = { on:false, up:false, role:'', code:'', hk:'', k:null, ws:null, hear:null, zip:false, gen:0, tries:0, timer:0, rx:0, born:0, ping:0, out:Promise.resolve(), inn:Promise.resolve(),
  async open(role, code, hk, hear){ this.close(); const g = this.gen; Object.assign(this, {on:true, role, code, hk, hear, tries:0, zip:false});
    const k = await roomKeys(code); if (g !== this.gen) return; this.k = k; this.dial(); },
  dial(){ clearTimeout(this.timer); if (!this.on || this.ws) return;
    let ws; try { ws = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/room/${this.k.id}?as=${this.role}${this.role === 'host' ? '&key=' + this.hk : ''}`); } catch(e){ return this.again(); }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.born = this.rx = performance.now(); this.ping = 0; const host = this.role === 'host', key = this.k.key;
    ws.onmessage = e => { if (this.ws !== ws) return; this.rx = performance.now(); this.ping = 0; const text = typeof e.data === 'string'; if (text && e.data === 'pong') return;
      this.inn = this.inn.then(async () => { if (this.ws !== ws) return;      // one after the other, also while the previous one is still being decrypted
        if (text){ const o = JSON.parse(e.data); if (o.bye) return this.lost(o.bye); if (o.hi){ this.up = true; this.tries = 0; } this.hear.sys(o); return; }
        const d = new Uint8Array(e.data); let m; try { m = await unseal(key, host ? d.subarray(2) : d, !host); } catch(x){ return; }      // not from somebody with our code
        if (this.ws === ws && m && typeof m === 'object') this.hear.msg(m, host ? d[0] << 8 | d[1] : 0); }).catch(x => console.error(x)); };
    ws.onclose = e => { if (this.ws === ws) this.lost(e.code); }; },
  lost(code){ const ws = this.ws; this.ws = null; this.up = false; if (ws) try { ws.close(); } catch(e){}
    if (code >= 4000 && code <= 4004){ this.on = false; return this.hear.end(code); }
    this.hear.down(); this.again(code === 4008 ? 5000 : 0); },
  again(least = 0){ clearTimeout(this.timer); if (!this.on) return; const ms = [200, 1000, 2000, 4000, 8000][Math.min(this.tries++, 4)]*(.8 + Math.random()*.4); this.timer = setTimeout(() => this.dial(), Math.max(least, ms)); },
  /** every second: is the line still alive? */
  check(now){ const ws = this.ws; if (!this.on || !ws) return;
    if (ws.readyState === 0){ if (now - this.born > TM.dial) this.lost(0); }
    else if (ws.readyState === 1){ if (this.ping){ if (now - this.ping > TM.pong) this.lost(0); } else if (now - this.rx > TM.ping){ this.ping = now; try { ws.send('ping'); } catch(e){} } } },
  /** the device woke up or is online again: don't wait for the next try */
  wake(){ if (!this.on || !this.k) return; const ws = this.ws; if (!ws){ this.tries = 0; return this.dial(); } if (ws.readyState !== 1) return;
    const t = performance.now(); try { ws.send('ping'); } catch(e){} setTimeout(() => { if (this.ws === ws && this.rx < t) this.lost(0); }, 2500); },
  /** to: number of a guest, 0 = everyone (guests always write to the host) */
  send(m, to = 0){ const ws = this.ws; if (!this.up || !ws) return; const text = typeof m === 'string' ? m : JSON.stringify(m), host = this.role === 'host', key = this.k.key, squash = host && this.zip;
    this.out = this.out.then(async () => { const b = await seal(key, text, squash); if (ws.readyState !== 1) return; if (host){ b[0] = to >> 8; b[1] = to & 255; ws.send(b); } else ws.send(b.subarray(2)); }).catch(x => console.error(x)); },
  order(o){ const ws = this.ws; if (this.up && ws) this.out = this.out.then(() => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }); },
  busy(){ return !!this.ws && this.ws.bufferedAmount > 120000; },
  close(){ this.on = false; this.up = false; this.gen++; clearTimeout(this.timer); const ws = this.ws; this.ws = null; if (ws) this.out = this.out.then(() => { try { ws.close(1000); } catch(e){} }); }      // after what is still to be sent
};

/* ---------------- direct connections: codes with everything the browsers need to find each other ---------------- */
function b64url(bytes){ let s = ''; for (let i=0; i<bytes.length; i+=0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i+0x8000));
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function unb64url(str){ str = str.replace(/-/g,'+').replace(/_/g,'/'); while (str.length % 4) str += '='; const bin = atob(str); const out = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) out[i] = bin.charCodeAt(i); return out; }
/** phrases that are in every connection description. Each one travels as a single character (its place in this list), which makes the QR codes
    much coarser and easier to scan. Nothing is lost: what isn't in the list is sent as it is. Never change the order without a new prefix. */
const PHRASES = ['v=0\r\no=- ', ' 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n', 'a=group:BUNDLE 0\r\n', 'a=extmap-allow-mixed\r\n', 'a=msid-semantic: WMS\r\n', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\n', 'a=candidate:', ' 1 udp ', ' 1 UDP ', ' 1 tcp ',
  '.local ', ' typ host', ' generation 0', ' network-cost ', ' tcptype active', '\r\na=ice-pwd:', 'a=ice-ufrag:', '\r\na=ice-options:trickle\r\n', 'a=fingerprint:sha-256 ', 'a=setup:actpass\r\n', 'a=setup:active\r\n', 'a=mid:0\r\n', 'a=sctp-port:5000\r\na=max-message-size:', 'a=end-of-candidates\r\n', 'a=sendrecv\r\n'];
const MARKS = [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31].map(k => String.fromCharCode(k)), PRINT = '\x7f';      // control characters: they don't occur in the text itself
const shrink = sdp => PHRASES.reduce((s, p, k) => s.split(p).join(MARKS[k]), sdp).replace(/(?:[0-9A-F]{2}:){31}[0-9A-F]{2}/, m => PRINT + b64url(Uint8Array.from(m.split(':'), h => parseInt(h, 16))));
const grow = s => PHRASES.reduceRight((t, p, k) => t.split(MARKS[k]).join(p), s.replace(/\x7f([\w-]{43})/, (m, b) => [...unb64url(b)].map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(':')));
async function encodeSig(o){ const text = [o.t, o.v, o.id, o.host || '', shrink(o.sdp)].join('\n'); let bytes = te.encode(text), prefix = 'MM2.';
  if (window.CompressionStream){ try { const z = await zip(bytes); if (z.length < bytes.length){ bytes = z; prefix = 'MM2z.'; } } catch(e){} }
  return prefix + b64url(bytes); }
async function decodeSig(str){ const m = String(str || '').match(DIRECT);
  if (!m) throw new Error(L('That doesn’t look like a Money Moves code. Copy the whole code and try again.'));
  const [pre, data] = m[0].split('.'); if (pre.startsWith('MM1')) throw new Error(L('The two devices have different versions of the game. Please reload the page on both.'));
  if (pre === 'MM2z' && !window.DecompressionStream) throw new Error(L('This browser is too old to read compressed codes. Please update it.'));
  try { const bytes = unb64url(data), [t, v, id, host, ...sdp] = td.decode(pre === 'MM2z' ? await unzip(bytes) : bytes).split('\n'); if ((t === 'o' || t === 'a') && sdp.length) return {t, v:+v, id, host, sdp:grow(sdp.join('\n'))}; } catch(e){}
  throw new Error(L('That doesn’t look like a Money Moves code. Copy the whole code and try again.')); }
function waitIce(pc, ms=4000){ return new Promise(res => { if (pc.iceGatheringState === 'complete') return res();
  const t = setTimeout(res, ms); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete'){ clearTimeout(t); res(); } }); }); }

/* ---------------- host: who is connected and who sits where ----------------
   NET.peers: every connected guest {id, via:'room'|'rtc', n, rid, token, name, lang, joined, open, last}
   NET.seats: the secret of the device each friend's seat belongs to {rid: token}; with it a device gets its seat back
   NET.away:  friends' seats without a connection {rid: {t: last sign of life, told}} */
const ROOM_KEY = 'moneymoves-room-v1', GUEST_KEY = 'moneymoves-guest-v1', HOSTING = 'moneymoves-hosting';
const openPeers = () => Object.values(NET.peers).filter(p => p.open);
const peerAt = rid => (rid && Object.values(NET.peers).find(p => p.rid === rid && p.open)) || null;
const seatOf = rid => (rid ? S.players.findIndex(p => p.rid === rid && p.ctrl === 'remote') : -1);
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const cleanName = n => [...String(n || '').replace(/[\p{Cc}\p{Cf}]/gu, '')].slice(0, 14).join('').trim() || L('Friend');
function hostName(){ const all = S.phase === 'setup' ? setupRows.map(r => [r.kind, r.name]) : S.players.map(p => [p.ctrl, p.name]), me = all.find(([k, n]) => k === 'local' && String(n || '').trim()); return me ? me[1].trim() : L('Host'); }

function sendPeer(peer, msg){ const s = typeof msg === 'string' ? msg : JSON.stringify(msg);
  if (peer.via === 'room') Room.send(s, peer.n); else if (peer.dc.readyState === 'open'){ try { peer.dc.send(s); } catch(e){} } }
/** send to every guest */
function bcast(msg){ if (NET.role !== 'host') return; const ps = openPeers(); if (!ps.length) return; const s = JSON.stringify(msg); NET.sent = performance.now();
  if (ps.some(p => p.via === 'room')) Room.send(s); ps.forEach(p => { if (p.via !== 'room') sendPeer(p, s); }); }
/** send to every guest a message built in that guest's language (built at most once per language) */
function bcastL(build){ if (NET.role !== 'host') return; const ps = openPeers(), langs = [...new Set(ps.map(p => p.lang))]; if (langs.length === 1) return bcast(build(langs[0]));
  const all = {}; langs.forEach(l => { all[l] = JSON.stringify(build(l)); }); ps.forEach(p => sendPeer(p, all[p.lang])); }

/** the game as guests get it: without the card decks, and with only those log entries that are new */
let stateTimer = null;
function wireState(full){ const {log:all, lifeDeck, quizDeck, tradeCool, ...s} = S, k = full ? all.length : Math.min(all.length, LOGN - NET.logN); return {t:'state', s, lg:{n:LOGN, full:!!full, add:k > 0 ? all.slice(-k) : []}}; }
function flushState(){ if (NET.role !== 'host' || S.phase === 'setup') return; if (stateTimer){ clearTimeout(stateTimer); stateTimer = null; }
  if (!openPeers().length) return; const full = NET.logGame !== S.gameId, m = wireState(full); NET.logGame = S.gameId; NET.logN = LOGN; bcast(m); }
function syncSoon(){ if (NET.role !== 'host' || S.phase === 'setup' || stateTimer) return; stateTimer = setTimeout(() => { stateTimer = null; if (Room.busy()) syncSoon(); else flushState(); }, 60); }
function sendLobby(){ if (NET.role !== 'host' || S.phase !== 'setup') return;
  bcast({t:'lobby', host:hostName(), diff:setupDiff, rounds:setupRounds, cur:CUR, rows:setupRows.map((r, k) => ({k, rid:r.id, name:r.name, kind:r.kind, shape:r.shape, goal:r.goal, conn:!!peerAt(r.id)}))}); }
/** tell a guest where it sits */
function hello(peer){ sendPeer(peer, {t:'hello', v:PROTO, host:hostName(), code:Room.code, rid:peer.rid, seat:S.phase === 'setup' ? -1 : seatOf(peer.rid), ask:askOpen(peer.rid)}); }
const askOpen = rid => { for (const [id, pd] of NET.pending) if (pd.rid === rid) return id; return ''; };
/** everything a guest needs after (re)joining: the game as it is and the question it still has to answer */
function catchUp(peer){ peer.fed = performance.now(); if (S.phase === 'setup') return sendLobby(); sendPeer(peer, wireState(true)); const id = askOpen(peer.rid); if (id) sendPeer(peer, {t:'prompt', id, opts:NET.pending.get(id).opts}); if (S.over) sendPeer(peer, {t:'over'}); }

/* --- the room --- */
function keepRoom(){ if (Room.role !== 'host' || !Room.on) return; stash.set('localStorage', ROOM_KEY, {code:Room.code, hk:Room.hk, seats:NET.seats, t:Date.now()}); stash.set('sessionStorage', HOSTING, {code:Room.code}); }
/** open a room, or the one this device had before */
function hostRoom(rec){ const old = rec && readCode(rec.code) === rec.code && /^[\w-]{16,64}$/.test(rec.hk) ? rec : null; NET.role = 'host'; if (old && old.seats && typeof old.seats === 'object') NET.seats = {...old.seats, ...NET.seats};
  const p = Room.open('host', old ? old.code : randomText(CODE_ABC, 6), old ? old.hk : newKey(), hostHear); keepRoom(); return p; }
const hostHear = {
  sys(o){ if (o.hi) Object.values(NET.peers).forEach(p => { if (p.via === 'room'){ delete NET.peers[p.id]; if (p.open) peerGone(p, 'line'); } });      // our own connection was away: everyone says hello again
    else if (o.out){ const p = NET.peers['n' + o.out]; if (p){ delete NET.peers[p.id]; peerGone(p, 'lost'); } }
    friendsChanged(); },
  msg(m, n){ const id = 'n' + n; hostOnMsg(NET.peers[id] || (NET.peers[id] = {id, via:'room', n, rid:null, token:'', name:'', lang:LANG, joined:false, open:false, last:0, fed:0}), m); },
  down(){ friendsChanged(); },
  end(code){ if (code === 4001){ const had = Object.keys(NET.seats).length > 0; hostRoom(null); if (had) toast(() => L('📡 The old game code no longer works. The new one is {c}.', {c:`<b>${showCode(Room.code)}</b>`}), 'warn', true); friendsChanged(); return; }      // somebody else has this code by now
    Object.values(NET.peers).forEach(p => { if (p.via === 'room'){ delete NET.peers[p.id]; peerGone(p, 'lost'); } }); stash.set('sessionStorage', HOSTING, null); friendsChanged();
    if (code === 4002) modal({icon:'📡', title:L('Opened somewhere else'), body:`<p>${L('This game was opened in another tab or window, so your friends are connected there now.')}</p>`}); } };

/* --- the start screen: friends take the seats of computer players --- */
function seatRow(name, fresh = true){ let r = setupRows.find(r => r.kind === 'remote' && !NET.seats[r.id] && !Object.values(NET.peers).some(p => p.rid === r.id && (fresh || p.open))) || setupRows.find(r => r.kind === 'cpu');
  if (r && r.kind === 'cpu') r.was = {name:r.name, goal:r.goal};
  if (!r && setupRows.length < 4){ const used = setupRows.map(x => x.shape); r = {id:newId(), shape:[0, 1, 2, 3].find(s => !used.includes(s)) ?? 3, goal:3, added:true}; setupRows.push(r); }
  if (r){ r.kind = 'remote'; r.name = name; } return r || null; }
function freeRow(r){ delete NET.seats[r.id]; keepRoom(); if (r.added && setupRows.length > 2) setupRows.splice(setupRows.indexOf(r), 1); else { r.kind = 'cpu'; r.name = (r.was && r.was.name) || 'Penny Bot'; r.id = newId(); delete r.was; } }
/** the host takes a seat away from a friend */
function dropFriend(rid, why = 'removed'){ delete NET.seats[rid]; Object.values(NET.peers).filter(p => p.rid === rid).forEach(p => closePeer(p, why)); keepRoom(); }
function closePeer(p, why){ if (why && p.joined) sendPeer(p, {t:'gone', why}); delete NET.peers[p.id]; p.open = false;
  if (p.via === 'room') Room.order({drop:p.n}); else setTimeout(() => { try { p.dc.close(); } catch(e){} try { p.pc.close(); } catch(e){} }, 300); }

/** after a game: every friend who is here gets a row on the start screen again */
function backToRows(){ setupRows.filter(r => r.kind === 'remote' && (NET.away[r.id] || {}).left && !peerAt(r.id)).forEach(freeRow); NET.away = {};
  openPeers().forEach(x => { let r = setupRows.find(r => r.id === x.rid); if (r && r.kind === 'cpu'){ r.was = {name:r.name}; r.kind = 'remote'; } if (!r || r.kind !== 'remote') r = seatRow(x.name);
    if (r){ r.name = x.name; x.rid = r.id; if (x.token) NET.seats[r.id] = x.token; } else x.rid = null; hello(x); }); keepRoom(); }
/** a saved game goes on: friends who are already here get their seats, the others can still come */
function reseat(){ const friends = S.players.filter(p => p.ctrl === 'remote'), rec = stash.get('localStorage', ROOM_KEY); NET.away = {}; NET.sub = ''; NET.turn = ''; NET.acted = 0; NET.logGame = null; if (!friends.length && !openPeers().length) return friends;
  NET.role = 'host'; if (!(Room.on && Room.role === 'host') && canRoom() && rec && rec.seats && friends.some(p => rec.seats[p.rid])) hostRoom(rec);
  const here = openPeers(); here.forEach(x => { x.rid = null; });
  const sit = (p, x) => { x.rid = p.rid; if (x.token) NET.seats[p.rid] = x.token; p.away = p.cpu = false; };
  friends.forEach(p => { p.away = true; const x = here.find(x => !x.rid && x.token && x.token === NET.seats[p.rid]); if (x) sit(p, x); });
  friends.forEach(p => { const x = p.away && here.find(x => !x.rid && sameName(x.name, p.name)); if (x) sit(p, x); });
  friends.forEach(p => { if (!p.away) return; p.cpu = !(Room.on && NET.seats[p.rid]); NET.away[p.rid] = {t:performance.now(), told:true, room:Room.on}; });
  keepRoom(); here.forEach(hello); return friends; }
const offerRest = () => openPeers().forEach(x => { if (!x.rid) offerSeats(x); });

/* --- messages from guests --- */
function hostOnMsg(peer, m){
  peer.last = performance.now(); if (m.t !== 'hb') NET.alive = peer.last;
  if (m.t === 'join') return hostJoin(peer, m);
  if (!peer.joined) return;
  if (m.t === 'bye'){ closePeer(peer); return peerGone(peer, 'bye'); }
  if (!peer.open){ if (peer.rid && peerAt(peer.rid)) return; peer.open = true; const k = S.phase === 'setup' ? -1 : seatOf(peer.rid);      // it was asleep: bring it up to date
    if (k >= 0) sitDown(peer, k); else { hello(peer); catchUp(peer); if (S.phase === 'setup') renderSetup(); friendsChanged(); } }
  const pi = S.phase === 'setup' ? -1 : seatOf(peer.rid);
  switch (m.t){
    case 'lang': peer.lang = m.lang === 'de' ? 'de' : 'en'; return;
    case 'sync': if (performance.now() - peer.fed > 900) catchUp(peer); return;
    case 'mine': { const r = S.phase === 'setup' && setupRows.find(r => r.id === peer.rid); if (!r) return;      // the friend chose a token or a savings goal
      if (Number.isInteger(m.shape) && SHAPES[m.shape]) r.shape = m.shape; if (Number.isInteger(m.goal) && GOALS[m.goal]) r.goal = m.goal; renderSetup(); return; }
    case 'take': { if (pi >= 0 || S.phase === 'setup') return; const p = Number.isInteger(m.pi) && S.players[m.pi]; if (p && isFree(p)) sitDown(peer, m.pi); else offerSeats(peer); return; }
    case 'answer': { const pd = NET.pending.get(m.id); if (pd && pd.rid === peer.rid){ NET.pending.delete(m.id); NET.sub = ''; NET.acted = performance.now(); pd.res(m.v); } return; }
    case 'act': if (!m.a || typeof m.a !== 'object' || pi < 0 || !actAllowed(pi, m.a)) return; NET.sub = ''; NET.acted = performance.now(); applyAct(pi, m.a); if (PANEL) PANEL.rerender(); return;
  } }
const isFree = p => !p.out && (p.ctrl === 'cpu' || (p.ctrl === 'remote' && p.away));
function offerSeats(peer){ sendPeer(peer, {t:'free', seats:S.players.map((p, pi) => ({pi, name:p.name, cpu:p.ctrl === 'cpu', ok:isFree(p)})).filter(x => x.ok)}); }
function hostJoin(peer, m){
  if (m.v !== PROTO) return sendPeer(peer, {t:'no', why:'version'});
  const again = peer.joined && peer.open; peer.joined = true; peer.name = cleanName(m.name); peer.lang = m.lang === 'de' ? 'de' : 'en'; peer.zip = !!m.zip; peer.token = /^[\w-]{16,64}$/.test(m.token) ? m.token : '';
  Room.zip = !!window.CompressionStream && Object.values(NET.peers).every(p => p.via !== 'room' || !p.joined || p.zip);
  if (again){ if (performance.now() - peer.fed < 900) return; hello(peer); return catchUp(peer); }
  const mine = peer.via === 'rtc' ? [peer.rid] : Object.keys(NET.seats).filter(r => peer.token && NET.seats[r] === peer.token);
  if (S.phase === 'setup'){
    let row = setupRows.find(r => r.kind === 'remote' && mine.includes(r.id)); const back = !!row && NET.seats[row.id] === peer.token; if (row && !back && peer.via === 'rtc' && peerAt(row.id)) row = null;
    if (!row) row = seatRow(peer.name); if (!row){ peer.joined = false; return sendPeer(peer, {t:'no', why:'full'}); }
    otherDevice(row.id, peer); row.name = peer.name; peer.rid = row.id; peer.open = true; NET.seats[row.id] = peer.token; keepRoom();
    hello(peer); renderSetup(); friendsChanged(); Sound.play('good'); if (!back) toast(() => L('📡 {n} joined!', {n:B(peer.name)}), 'good', true); return; }
  let pi = S.players.findIndex(p => p.ctrl === 'remote' && mine.includes(p.rid));
  if (pi < 0) pi = S.players.findIndex(p => p.ctrl === 'remote' && p.away && !p.out && sameName(p.name, peer.name));      // the same person on another device
  if (pi < 0 && peer.via === 'rtc') pi = S.players.findIndex(p => p.rid === peer.rid && isFree(p));      // a direct invite is for one seat
  if (pi >= 0) return sitDown(peer, pi);
  peer.rid = null; peer.open = true; hello(peer); catchUp(peer); offerSeats(peer); friendsChanged(); }
/** the same seat was opened on another device or in another tab: the older one stops */
function otherDevice(rid, peer){ Object.values(NET.peers).forEach(p => { if (p !== peer && p.rid === rid) closePeer(p, 'elsewhere'); }); }
/** a friend sits down in a running game: back again, or in the seat of a computer player */
function sitDown(peer, pi){ const p = S.players[pi], a = NET.away[p.rid], was = p.name, cpu = p.ctrl === 'cpu'; otherDevice(p.rid, peer);
  if (!cpu && a && !a.told && sameName(was, peer.name)) a.quiet = true;
  peer.rid = p.rid; peer.open = true; if (peer.token) NET.seats[p.rid] = peer.token; delete NET.away[p.rid]; keepRoom();
  p.ctrl = 'remote'; p.away = p.cpu = false; if (cpu) p.askBudget = true;
  if (!sameName(was, peer.name) && (cpu || peer.via === 'room')){ let n = peer.name; while (S.players.some(x => x !== p && sameName(x.name, n))) n += '+'; p.name = n; }
  hello(peer); catchUp(peer); NET.acted = performance.now();
  if (was !== p.name){ toast(() => L('📡 {a} takes over from {b}.', {a:B(p.name), b:B(was)}), 'good'); log(() => L('{a} took over from {b}.', {a:p.name, b:was})); }
  else if (!(a && a.quiet)) toast(() => L('📡 {n} is back!', {n:B(p.name)}), 'good');
  updateUI(); friendsChanged(); }

/** a guest is gone. how: 'bye' = left on purpose, 'lost' = connection broke, 'line' = our own connection broke */
function peerGone(peer, how){ peer.open = false; const rid = peer.rid; if (!rid || peerAt(rid)) return friendsChanged();
  if (S.phase === 'setup'){ const r = setupRows.find(r => r.id === rid); if (r && how === 'bye'){ freeRow(r); toast(() => L('📡 {n} left.', {n:B(peer.name)}), '', true); } renderSetup(); return friendsChanged(); }
  const pi = seatOf(rid), p = S.players[pi]; if (!p) return friendsChanged();
  const known = p.away && NET.away[rid]; p.away = true; if (!known) NET.away[rid] = {t:how === 'lost' ? Math.max(peer.last, performance.now() - TM.silent) : performance.now(), told:false, room:peer.via === 'room'};
  if (how === 'bye' && !S.over && !p.out){ NET.away[rid].left = NET.away[rid].told = p.cpu = true; toast(() => L('📡 {n} left. A CPU plays on in that seat.', {n:B(p.name)}), 'warn'); log(() => L('{n} left; a CPU took over.', {n:p.name})); playFor(pi); }
  updateUI(); friendsChanged(); }

/** do what is due for this seat right now: answer its question, roll or end the turn */
function playFor(pi){ const p = S.players[pi]; if (!p || S.over || S.phase === 'setup') return;
  for (const [id, pd] of NET.pending) if (pd.rid === p.rid){ NET.pending.delete(id); const peer = peerAt(p.rid); if (peer) sendPeer(peer, {t:'cancel', id}); pd.res(defaultAnswer(pd.opts)); return; }
  if (S.turn !== pi) return;
  if (S.phase === 'roll') doRoll(); else if (S.phase === 'manage'){ if (p.cpu) cpuManage(p); S.phase = 'busy'; updateUI(); endTurn(); } }
const turnTag = () => [S.gameId, S.round, S.turn].join('|');
/** the friend everybody is waiting for right now, and since when (or null) */
function waitingFor(){ if (NET.role !== 'host' || S.over || S.phase === 'setup') return null; for (const [, pd] of NET.pending){ const p = S.players[seatOf(pd.rid)]; if (p) return {p, t:pd.t}; }
  const p = cur(); return p && p.ctrl === 'remote' && !p.cpu && !p.out && (S.phase === 'roll' || S.phase === 'manage') ? {p, t:Math.max(NET.acted, NET.turnAt)} : null; }
/** the host may let the computer play a turn for a friend who doesn't react */
const mayStepIn = () => { const w = waitingFor(); return !!w && !NET.sub && performance.now() - w.t > TM.idle; };
function stepIn(){ const w = waitingFor(); if (!w) return; NET.sub = turnTag() + '|' + pidx(w.p); toast(() => L('🤖 The computer plays this turn for {n}.', {n:B(w.p.name)})); playFor(pidx(w.p)); updateUI(); }

function hostTick(now, gap){
  if (gap > 4000){ Object.values(NET.peers).forEach(p => { p.last += gap; }); Object.values(NET.away).forEach(a => { a.t += gap; }); NET.acted += gap; NET.turnAt += gap; }      // this device was asleep, not the others
  if (now - NET.sent > TM.beat) bcast({t:'hb'});
  Object.values(NET.peers).forEach(p => { if (p.open && now - p.last > TM.silent) peerGone(p, 'lost'); else if (!p.open && p.via === 'rtc' && p.joined && now - p.last > 90000) closePeer(p); });
  if (S.phase === 'setup' || S.over) return;
  const key = turnTag(); if (NET.turn !== key){ NET.turn = key; NET.turnAt = now; }
  if (NET.sub && !NET.sub.startsWith(key + '|')) NET.sub = '';
  const w = waitingFor(); if (NET.sub && w && NET.sub === key + '|' + pidx(w.p)) playFor(pidx(w.p));
  S.players.forEach((p, pi) => { const a = p.ctrl === 'remote' && p.away && !p.out ? NET.away[p.rid] || (NET.away[p.rid] = {t:now, told:false, room:Room.on}) : null; if (!a) return;
    if (a.room && Room.on && !Room.up){ a.t += gap; return; }      // our own line is down: nobody else's fault
    const age = now - a.t;
    if (!a.told && age > 6000){ a.told = true; toast(() => L('📡 {n} lost the connection. The seat stays reserved.', {n:B(p.name)}), 'warn'); updateUI(); }
    if (!p.cpu && age > TM.hand){ p.cpu = true; toast(() => L('🤖 {n} is still away, so a CPU plays for now.', {n:B(p.name)}), 'warn'); log(() => L('{n} is away; a CPU plays for now.', {n:p.name})); playFor(pi); updateUI(); }
    else if (!p.cpu && age > TM.grace) playFor(pi); });
  if (mayStepIn() !== ($('#action').dataset.phase === 'step')) updateUI(); }

/* ---------------- guest ----------------
   NET.st: 'off', 'dial' = connecting, 'wait' = the host's device doesn't answer, 'join' = asked to be let in, 'on' = playing along, 'none' = no such game */
const hostSleeps = () => NET.st === 'wait' || (NET.st === 'join' && NET.late);
function setNet(st){ if (NET.st === st) return; NET.st = st; NET.late = false; if (NET.onst) NET.onst(st); renderNet(); if (S.phase !== 'setup') updateUI(); else if (!$('#lobby').classList.contains('hidden')) showLobby(); }
function netSend(msg){ NET.sent = performance.now(); if (NET.link){ const dc = NET.link.dc; if (dc && dc.readyState === 'open'){ try { dc.send(JSON.stringify(msg)); } catch(e){} } } else Room.send(msg); }
function guestReset(){ if (Room.role === 'guest') Room.close(); const k = NET.link; if (k) setTimeout(() => { try { if (k.dc) k.dc.close(); } catch(e){} try { k.pc.close(); } catch(e){} }, 300);
  Object.assign(NET, {link:null, me:null, mySeat:-1, myRid:null, inGame:false, joined:false, known:false, asking:'', answered:null, onst:null, onno:null, lobby:null}); if (NET.role === 'guest') NET.role = null; GQ.length = 0; NET.st = 'off'; renderNet(); }
/** go into a room. known: this device was in the game before, so waiting for the host makes sense */
function guestRoom(rec, known){ guestReset(); NET.me = {code:rec.code, token:rec.token || newKey(), name:rec.name, host:rec.host || ''}; NET.known = known; NET.hostSeen = performance.now(); setNet('dial'); return Room.open('guest', rec.code, '', guestHear); }
const guestHear = {
  sys(o){ if (o.host) return sayJoin(); NET.joined = false; if (o.hi && !o.room && !NET.known){ setNet('none'); return; } setNet('wait'); },
  msg(m){ guestMsg(m); },
  down(){ NET.joined = false; if (NET.st === 'dial' && NET.onst) NET.onst('dial'); else setNet('dial'); },
  end(code){ guestEnd(code === 4002 ? 'elsewhere' : code === 4003 ? 'full' : 'ended'); } };
function sayJoin(){ const me = NET.me; if (!me) return; NET.joined = false; NET.asked = performance.now(); netSend({t:'join', v:PROTO, name:me.name, lang:LANG, token:me.token, zip:!!window.DecompressionStream}); setNet('join'); }
function guestMsg(m){ NET.hostSeen = performance.now(); if (m.t !== 'hb') NET.alive = NET.hostSeen;
  if (m.t === 'hello') NET.joined = true; else if (!NET.joined && m.t !== 'no' && m.t !== 'gone') return;      // meant for those who are in already
  if (m.t === 'no' || m.t === 'gone') return guestEnd(String(m.why));      // doesn't wait behind animations
  if (NET.joined && NET.st === 'wait') setNet('on');
  if (m.t !== 'hb'){ GQ.push(m); pumpGuest(); } }
function keepGuest(on = true){ const me = NET.me; if (!me || !me.code) return; const rec = {code:me.code, token:me.token, name:me.name, host:me.host, t:Date.now()}; stash.set('sessionStorage', GUEST_KEY, on ? rec : null); stash.set('localStorage', GUEST_KEY, rec); }
/** the game this device was in lately, to go back to */
function lastGame(){ const r = stash.get('localStorage', GUEST_KEY); return r && canRoom() && readCode(r.code) === r.code && Date.now() - r.t < 12*3600*1000 ? r : null; }
const forgetGame = () => { stash.set('localStorage', GUEST_KEY, null); stash.set('sessionStorage', GUEST_KEY, null); };
/** straight back into the game after the page was reloaded, or from the button on the start screen */
function rejoin(rec){ guestRoom(rec, true); NET.role = 'guest'; $('#setup').classList.add('hidden'); showLobby(); }
/** the connection is over for good */
function guestEnd(why){ const host = NET.me && NET.me.host || L('Host'), me = NET.me; if (NET.onno) return NET.onno(why);
  leaveToMenu(); if (why === 'ended' || why === 'removed'){ forgetGame(); renderSetup(); }
  const text = {ended:L('{n} has ended the game.', {n:esc(host)}), removed:L('{n} has removed you from the game.', {n:esc(host)}), full:L('This game is already full.'), version:L('The two devices have different versions of the game. Please reload the page on both.'),
    elsewhere:L('You opened this game in another tab or on another device.'), broken:L('The direct connection to {n} broke. Your seat stays reserved: ask {n} to tap 📡 and connect you again.', {n:esc(host)})}[why] || L('The connection to the host was lost.');
  const again = why === 'elsewhere' && me && me.code, scan = why === 'broken';
  modal({icon:'📡', title:why === 'ended' ? L('Game over') : L('Disconnected'), body:`<p>${text}</p>`, buttons:[{label:L('OK'), value:'ok', kind:again || scan ? '' : 'primary'}, ...(again ? [{label:L('Continue here'), value:'here', kind:'primary'}] : scan ? [{label:'📷 ' + L('Scan QR'), value:'scan', kind:'primary'}] : [])], dismiss:'ok'})
    .then(v => { if (v === 'here') rejoin(me); else if (v === 'scan') openJoin(); }); }
function leaveToMenu(){ const guest = !!NET.me; if (guest){ netSend({t:'bye'}); if (NET.joined) keepGuest(false); else stash.set('sessionStorage', GUEST_KEY, null); } guestReset(); PANEL = null;
  dropDialog(); clearTokens(); S.players = []; S.over = false; const sv = savedLocale(); if (guest && sv) applyLocale(sv.lang, sv.cur, false);
  showSetup(); if (guest) $('#lobby').classList.add('hidden'); }

const GQ = []; let gqBusy = false;
async function pumpGuest(){ if (gqBusy) return; gqBusy = true;
  while (GQ.length){ if (GQ.length > 30 || performance.now() < NET.nap) skipAhead(); const m = GQ.shift(); try { await guestHandle(m); } catch(e){ console.error(e); } }
  gqBusy = false; }
/** after a nap: don't replay every move, go to the latest state (log entries are kept) */
function skipAhead(){ let last = GQ.length - 1; while (last >= 0 && GQ[last].t !== 'state') last--; let from = last; while (from > 0 && ['state', 'roll', 'hop', 'jump', 'toast', 'sfx', 'fx', 'prompt', 'cancel'].includes(GQ[from - 1].t)) from--;
  if (last - from < 2) return; const old = GQ.splice(from, last - from), keep = old.filter(m => m.t === 'prompt' || m.t === 'cancel'); old.forEach(m => { if (m.t === 'state' && m.s && m.s.gameId === S.gameId) takeLog(m.lg); }); GQ.splice(from, 0, ...keep); }
function takeLog(lg){ if (!lg || !Array.isArray(lg.add)) return; const n = Math.floor(+lg.n) || 0, add = lg.add.slice(-120).map(l => l && typeof l === 'object' ? {en:String(l.en || '').slice(0, 600), de:String(l.de || l.en || '').slice(0, 600)} : String(l).slice(0, 600));
  if (lg.full) S.log = add; else { const miss = n - NET.logN; if (miss > 0) S.log.push(...add.slice(-miss)); if (miss > add.length) netSend({t:'sync'}); }
  while (S.log.length > 120) S.log.shift(); NET.logN = n; }
async function guestHandle(m){
  switch (m.t){
    case 'hello': NET.role = 'guest'; stash.set('sessionStorage', HOSTING, null); NET.myRid = m.rid || null; NET.mySeat = Number.isInteger(m.seat) ? m.seat : -1; NET.me.host = cleanName(m.host); NET.onno = null; keepGuest();
      if (NET.asking && NET.asking !== m.ask) closeAsk(NET.asking); setNet('on'); return;
    case 'free': openSeats(m.seats); return;      // not awaited either
    case 'lobby': NET.lobby = m; NET.mySeat = -1; NET.asking = ''; NET.me.host = cleanName(m.host);
      if ((m.cur === 'USD' || m.cur === 'EUR') && m.cur !== CUR) applyLocale(LANG, m.cur, false);    // the game's currency; each guest keeps their own language
      if (NET.inGame){ NET.inGame = false; clearTokens(); S.phase = 'setup'; S.over = false; $('#ui').classList.add('hidden'); $('#info').classList.add('hidden'); dropDialog(); Awake.sync(); }
      showLobby(); return;
    case 'state': applyState(m.s, m.lg); return;
    case 'roll': await rollDice((m.vals || []).map(v => clamp(Math.floor(+v) || 1, 1, 6))); return;
    case 'hop': await hop(Math.floor(+m.pi), Math.floor(+m.a) % 24, Math.floor(+m.b) % 24); return;
    case 'jump': await jumpTo(Math.floor(+m.pi), Math.floor(+m.to) % 24); return;
    case 'toast': toast(() => (clean(m.html)), String(m.kind || '').replace(/[^a-z]/g, ''), true); return;
    case 'sfx': if (SFX[m.n]) Sound[m.n](true); return;
    case 'fx': playFx(String(m.kind || ''), m.d && typeof m.d === 'object' ? m.d : {}); return;
    case 'prompt': answerPrompt(m); return;        // not awaited: the queue keeps flowing while the dialog is open
    case 'cancel': if (NET.asking === m.id){ closeAsk(m.id); toast(() => L('🤖 The computer answered for you, because you were away.'), '', true); } return;
    case 'over': showReport(false); return;
  }
}
/** a question that no longer needs an answer */
function closeAsk(id){ if (NET.asking !== id) return; NET.asking = ''; NET.panelOpen = {}; PANEL = null; dropDialog(); }
async function answerPrompt(m){ const o = m.opts || {}, id = String(m.id); let v;
  if (NET.asking === id && modalOpen()) return;      // asked again after a break in the connection: the dialog is still open
  if (NET.answered && NET.answered.id === id) return netSend({t:'answer', id, v:NET.answered.v});      // the answer got lost
  NET.asking = id;
  if (o.panel){ const pi = NET.mySeat; NET.panelOpen[pi] = true; v = await openAnyPanel(pi, o); NET.panelOpen[pi] = false; }
  else v = await modal({icon:clean(o.icon), title:clean(o.title), body:clean(o.body), stack:!!o.stack, wide:!!o.wide,
    auto:clamp(Math.floor(+o.auto || 0), 0, 10000), autoValue:o.autoValue, guide:GUIDE_STEPS[o.guide] ? o.guide : '',
    buttons:(Array.isArray(o.buttons) && o.buttons.length ? o.buttons : [{label:L('OK'), value:'ok'}]).slice(0, 8).map(b => ({label:clean(b.label), value:b.value, kind:String(b.kind || '').replace(/[^a-z ]/g, ''), disabled:!!b.disabled}))});
  if (NET.asking === id) NET.asking = ''; NET.answered = {id, v}; netSend({t:'answer', id, v}); }
function sanitizeState(s){
  if (!s || !Array.isArray(s.players)) throw new Error('bad state');
  if (!DIFFS[s.diff]) s.diff = 'medium';
  const num = (v, d=0) => Number.isFinite(+v) ? +v : d, n = s.players.length;
  const deck = (d, src) => (Array.isArray(d) ? d : []).map(Number).filter(k => src[k]); s.lifeDeck = deck(s.lifeDeck, LIFE); s.quizDeck = deck(s.quizDeck, QUIZ);
  s.tradeCool = s.tradeCool && typeof s.tradeCool === 'object' ? s.tradeCool : {}; s.gameId = num(s.gameId, 1);
  s.fast = !!s.fast; s.round = num(s.round, 1); s.maxRounds = num(s.maxRounds, 20); s.priceLevel = Math.max(1, num(s.priceLevel, 1)); s.turn = clamp(Math.floor(num(s.turn)), 0, Math.max(0, n-1));
  s.owners = Array.from({length:24}, (_,i) => { const o = Math.floor(num(s.owners && s.owners[i], -1)); return o >= 0 && o < n ? o : -1; });
  s.levels = Array.from({length:24}, (_,i) => clamp(Math.floor(num(s.levels && s.levels[i])), 0, 3));
  s.log = Array.isArray(s.log) ? s.log.slice(-120).map(l => l && typeof l === 'object' ? {en:String(l.en || ''), de:String(l.de || l.en || '')} : String(l)) : []; s.phase = String(s.phase || 'busy'); s.over = !!s.over;
  s.lang = s.lang === 'de' ? 'de' : 'en'; s.cur = s.cur === 'EUR' ? 'EUR' : 'USD';
  const mp = x => ({idx:Math.max(1, num(x && x.idx, MKT_START)), stk:Math.max(1, num(x && x.stk, MKT_START))});
  s.mkt = s.mkt && typeof s.mkt === 'object' ? {p:mp(s.mkt.p), h:(Array.isArray(s.mkt.h) ? s.mkt.h.slice(-80) : []).map(mp), last:{idx:num(s.mkt.last && s.mkt.last.idx), stk:num(s.mkt.last && s.mkt.last.stk)}} : newMarket();
  s.hist = (Array.isArray(s.hist) ? s.hist.slice(-80) : []).filter(h => h && Number.isFinite(+h.r) && Array.isArray(h.v))
    .map(h => ({r:+h.r, v:Array.from({length:n}, (_,k) => Number.isFinite(+h.v[k]) && h.v[k] !== null ? +h.v[k] : null)}));
  s.players.forEach((p,k) => { ['cash','savings','debt','credit','pos','paycheck','skip','funMoney','treats','impulse','planned','wants','skipped','quizRight','quizTotal','intEarned','intPaid','borrowed','autoSaved','paidFun','missed','safety','given','trades','insPaid','insSaved','claims','eduSpent','eduDisc','skips','goodBudgets','smart','invIn','invOut','divs','holdRounds','clubPaid','paydays','burnouts','wbSpent','wbStreak','taxPaid','hustleSinceTax'].forEach(f => p[f] = num(p[f]));
    p.skipWhy = p.skipWhy === 'burnout' || p.skipWhy === 'bootcamp' ? p.skipWhy : ''; p.toBootcamp = !!p.toBootcamp; p.iou = p.iou && num(p.iou.amount) > 0 ? {amount:num(p.iou.amount), repay:!!p.iou.repay} : null;
    p.wb = clamp(num(p.wb, WB_START), 0, 100); p.club = !!p.club; p.wbAt = num(p.wbAt, -1); p.parkAt = num(p.parkAt, -1);
    p.units = {idx:Math.max(0, num(p.units && p.units.idx)), stk:Math.max(0, num(p.units && p.units.stk))};
    p.ins = !!p.ins; p.hadDebt = !!p.hadDebt; p.insDecided = !!p.insDecided;
    p.courses = [...new Set(Array.isArray(p.courses) ? p.courses.map(String) : [])].filter(id => COURSES.some(c => c.id === id));
    p.badges = [...new Set(Array.isArray(p.badges) ? p.badges.map(String) : [])].filter(id => BADGES.some(b => b.id === id));
    p.pos = clamp(Math.floor(p.pos), 0, 23); p.credit = clamp(p.credit, 300, 850); p.out = !!p.out; p.cpu = !!p.cpu; p.away = !!p.away; p.ctrl = ['local','cpu','remote'].includes(p.ctrl) ? p.ctrl : 'cpu';
    p.budget = {save:clamp(Math.floor(num(p.budget && p.budget.save, 20)), 0, 100), fun:clamp(Math.floor(num(p.budget && p.budget.fun, 30)), 0, 100)}; p.askBudget = p.askBudget !== false;
    p.name = String(p.name || L('Player')).slice(0, 20); if (!/^#[0-9a-f]{6}$/i.test(p.color)) p.color = COLORS[k % 4];
    if (!SHAPES.some(x => x.id === p.shape)) p.shape = 'orb';
    const g = GOALS.find(x => x.id === (p.goal && p.goal.id)) || GOALS[0]; p.goal = {...g, amount: Math.max(10, +(p.goal && p.goal.amount) || g.amount)}; });
  return s; }
const SAFE_TAGS = new Set(['B','I','EM','STRONG','SMALL','SPAN','DIV','P','BR','UL','LI','TABLE','TBODY','TR','TD','LABEL','H3']);
/** Keep only harmless markup from the network: whitelisted tags, class/style attributes, no url() in styles. */
function clean(html){ const t = document.createElement('template'); t.innerHTML = String(html == null ? '' : html);
  const walk = n => [...n.children].forEach(el => { if (!SAFE_TAGS.has(el.tagName)){ el.replaceWith(document.createTextNode(el.textContent)); return; }
    [...el.attributes].forEach(a => { if (!(a.name === 'class' || (a.name === 'style' && !/url\s*\(|expression|@import/i.test(a.value)))) el.removeAttribute(a.name); }); walk(el); });
  walk(t.content); return t.innerHTML; }
function applyState(s, lg){
  s = sanitizeState(s); delete s.log;      // log entries travel separately
  const first = !NET.inGame || s.gameId !== S.gameId; if (first) S.log = [];
  const sig = JSON.stringify([S.owners, S.levels, S.priceLevel, S.diff, S.players.map(p => p.color), S.mkt && S.mkt.p.idx]);
  const prevTurn = S.turn;
  if (s.cur !== CUR) applyLocale(LANG, s.cur, false);
  Object.assign(S, s); takeLog(lg);
  if (first){ NET.inGame = true; $('#lobby').classList.add('hidden'); enterGame(); focusCam(cur()); buzz([60, 80, 60]); }
  else {
    if (JSON.stringify([S.owners, S.levels, S.priceLevel, S.diff, S.players.map(p => p.color), S.mkt && S.mkt.p.idx]) !== sig) refreshAllTiles();
    S.players.forEach((p,pi) => { const t = TOK[pi]; if (!t || t.object3D.userData.toppling) return; t.object3D.visible = !p.out; t.object3D.position.copy(tokenWorld(pi, p.pos)); });
    if (prevTurn !== S.turn){ $('#diceOut').textContent = ''; focusCam(cur()); }
    updateUI();
  }
  const me = S.players[NET.mySeat]; if (me && Array.isArray(me.badges)) me.badges.forEach(id => recordTrophy(me.name, id, S.gameId));
  if (PANEL) PANEL.rerender();
}

/* ---------------- both sides ---------------- */
/** once a second: signs of life, who is away, is the line still open */
function netTick(){ const now = performance.now(), gap = now - (NET.tick || now); NET.tick = now; Room.check(now);
  if (NET.role === 'host') return hostTick(now, gap);
  if (!NET.me) return; if (gap > 4000){ NET.hostSeen += gap; NET.nap = now + 2500; }      // this device was asleep
  if (NET.st === 'on'){ if (now - NET.sent > TM.beat) netSend({t:'hb'}); if (now - NET.hostSeen > TM.silent) setNet('wait'); }
  else if (NET.st === 'join' && now - NET.asked > 5000){ sayJoin(); NET.late = true; if (NET.onst) NET.onst('wait'); renderNet(); if (S.phase === 'setup' && !$('#lobby').classList.contains('hidden')) showLobby(); }
  const k = NET.link; if (k && NET.joined){ k.bad = k.pc.connectionState === 'failed' ? k.bad || now : 0; if (k.bad && now - k.bad > 45000) guestEnd('broken'); } }
/** the strip that says when a connection is being repaired */
function renderNet(){ const el = $('#netbar'); if (!el) return; const lobby = !$('#lobby').classList.contains('hidden'), host = NET.role === 'host' && Room.on && !Room.up && S.phase !== 'setup' && S.players.some(p => p.ctrl === 'remote');
  const t = lobby ? '' : host || (NET.role === 'guest' && NET.st === 'dial') ? L('Connection lost. Reconnecting…') : NET.role === 'guest' && hostSleeps() ? L('Waiting for {n}’s device…', {n:esc(NET.me && NET.me.host || L('Host'))}) : NET.role === 'guest' && NET.st === 'join' ? L('Reconnecting…') : '';
  setHtml(el, t && `<i></i> ${t}`); el.classList.toggle('hidden', !t); }
let FRIENDS = null;      // redraws the open “friends” dialog
function friendsChanged(){ renderNet(); if (FRIENDS) FRIENDS(); if (S.phase !== 'setup' && NET.role === 'host') updateUI(); }
function netInit(){ setInterval(netTick, 1000);
  const up = () => { if (!document.hidden) Room.wake(); }; document.addEventListener('visibilitychange', up); ['online', 'pageshow', 'focus'].forEach(e => window.addEventListener(e, up));
  const read = () => { const h = readInvite((location.hash.match(/(?:room|join)=.*/) || [''])[0]); if (!h) return false; try { history.replaceState(null, '', location.pathname + location.search); } catch(e){}
    if (S.phase !== 'setup' || NET.role === 'guest') return true; const g = stash.get('sessionStorage', GUEST_KEY); if (g && h.code && g.code === h.code && canRoom()) rejoin(g); else openJoin(h); return true; };
  window.addEventListener('hashchange', read);
  if (read() || !canRoom()) return;
  const g = stash.get('sessionStorage', GUEST_KEY), r = stash.get('localStorage', ROOM_KEY);      // the page was reloaded: back to where we were
  if (g && readCode(g.code) === g.code) rejoin(g); else if (r && (stash.get('sessionStorage', HOSTING) || {}).code === r.code) hostRoom(r).then(renderSetup); }

/* ---------------- QR codes: drawing and scanning ---------------- */
function drawQR(canvas, text){
  try { const q = qrcode(0, text.length > 300 ? 'L' : 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), m = 4, cell = Math.max(3, Math.floor(600/(n + 2*m)));
    canvas.width = canvas.height = (n + 2*m)*cell; const x = canvas.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0,0,canvas.width,canvas.height); x.fillStyle = '#000';
    for (let r=0;r<n;r++) for (let c=0;c<n;c++) if (q.isDark(r,c)) x.fillRect((c+m)*cell, (r+m)*cell, cell, cell);
  } catch(e){ canvas.width = canvas.height = 0; } }
async function scanQR(){ let res; const result = new Promise(r => { res = r; }); openScanner(res).catch(() => res(null)); return result; }
async function openScanner(res){
  const ov = $('#scanner'), vid = $('#scv'), msg = $('#scs'); let stream = null, stop = false;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently:true});
  const finish = v => { if (stop) return; stop = true; if (stream) stream.getTracks().forEach(t => t.stop()); vid.srcObject = null; ov.classList.add('hidden'); res(v); };
  $('#scX').onclick = () => finish(null);
  ov.classList.remove('hidden'); msg.textContent = L('Starting camera…');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ msg.textContent = L('The camera isn’t available here (it needs https or a local file). Paste the code instead.'); return; }
  try { stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}, audio:false}); }
  catch(e){ msg.textContent = L('Couldn’t open the camera ({e}). Paste the code instead.', {e:e.name}); return; }
  if (stop){ stream.getTracks().forEach(t => t.stop()); return; }
  vid.srcObject = stream; try { await vid.play(); } catch(e){}
  msg.textContent = L('Point the camera at the QR code');
  let det = null; try { if ('BarcodeDetector' in window){ const f = await BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) det = new BarcodeDetector({formats:['qr_code']}); } } catch(e){}
  const tick = async () => { if (stop) return;
    if (vid.readyState >= 2 && vid.videoWidth){ const sc = Math.min(1, 900/Math.max(vid.videoWidth, vid.videoHeight));
      cv.width = vid.videoWidth*sc|0; cv.height = vid.videoHeight*sc|0; cx.drawImage(vid, 0, 0, cv.width, cv.height);
      try { if (det){ const r = await det.detect(cv); if (r[0] && r[0].rawValue) return finish(r[0].rawValue); }
            else if (window.jsQR){ const img = cx.getImageData(0,0,cv.width,cv.height); const r = jsQR(img.data, img.width, img.height, {inversionAttempts:'dontInvert'}); if (r && r.data) return finish(r.data); } } catch(e){} }
    setTimeout(tick, 150); };
  tick(); }
async function copyText(t, btn){ let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch(e){
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch(e2){} ta.remove(); }
  if (btn){ const old = btn.dataset.t || btn.textContent; btn.dataset.t = old; btn.textContent = ok ? L('✓ Copied') : L('Select & copy manually'); setTimeout(() => { btn.textContent = old; }, 1500); } }
function shareText(o){ if (navigator.share) navigator.share({title:'Money Moves', ...o}).catch(() => {}); }

/* ---------------- 📡 invite friends (host) / who is playing (guests) ---------------- */
let savedName = (() => { try { return localStorage.getItem('moneymoves-name') || ''; } catch(e){ return ''; } })();
function keepName(n){ if (!n || isDefaultName(n)) return; savedName = n; try { localStorage.setItem('moneymoves-name', n); } catch(e){} }
const stateTag = (cls, text) => `<span class="tag ${cls}">${text}</span>`;
/** one line per friend: connected, away, or still free */
function friendList(direct){ const setup = S.phase === 'setup', dot = k => `<span class="dot" style="background:${COLORS[k]};--pc:${COLORS[k]}"></span>`, btn = rid => direct ? `<button class="btn sm" data-seat="${rid}">${L('Connect')}</button>` : '';
  if (setup) return setupRows.map((r, k) => r.kind !== 'remote' ? '' : `<div class="lrow">${dot(k)}<b>${esc(r.name)}</b><span class="spacer"></span>${peerAt(r.id) ? stateTag('ok', L('✓ Connected')) : (NET.seats[r.id] ? stateTag('warn', L('💤 Away')) : stateTag('', L('📡 Waiting'))) + btn(r.id)}</div>`).join('');
  return S.players.map((p, k) => p.ctrl === 'local' && NET.role !== 'guest' ? '' : `<div class="lrow">${dot(k)}<b>${esc(p.name)}</b><span class="spacer"></span>${NET.role === 'guest' && k === NET.mySeat ? stateTag('', L('You')) : ''}${p.out ? stateTag('', L('Bankrupt')) : p.ctrl === 'cpu' ? stateTag('', 'CPU') + (NET.role === 'host' ? btn(p.rid) : '')
    : p.ctrl === 'local' ? stateTag('', L('Host device')) : p.away ? stateTag('warn', L('💤 Away')) + btn(p.rid) : stateTag('ok', L('✓ Connected'))}</div>`).join(''); }
const inviteHtml = () => `<div class="inv"><canvas id="qr" role="img" aria-label="${L('QR code to join')}"></canvas><div><div class="gcode"><small>${L('Game code')}</small><b id="fCode"></b></div>
    <button class="btn ${navigator.share ? '' : 'hidden'}" id="fShare">📤 ${L('Send link')}</button><button class="btn" id="fCopy">📋 ${L('Copy link')}</button></div></div>`;
function fillInvite(sheet, code){ const q = s => sheet.querySelector(s), c = q('#fCode'); if (!c || c.dataset.c === code) return; c.dataset.c = code; c.textContent = showCode(code); const link = roomLink(code); drawQR(q('#qr'), link); q('#qr').dataset.link = link;
  q('#fShare').onclick = () => shareText({text:L('Play Money Moves with me! The game code is {c}.', {c:showCode(code)}), url:link}); q('#fCopy').onclick = e => copyText(link, e.currentTarget); }
async function openFriends(direct = !canRoom()){
  if (NET.role === 'guest') return modal({icon:'📡', title:L('{n}’s game', {n:esc(NET.me && NET.me.host || L('Host'))}), body:`${NET.me && NET.me.code ? inviteHtml() + `<p class="muted tight">${L('More friends can join with this code, even now.')}</p>` : ''}<div class="msect">${L('Players')}</div>${friendList(false)}`, buttons:[...(S.phase !== 'setup' && NET.mySeat < 0 && !S.over ? [{label:'🪑 ' + L('Take a seat'), value:'seat', kind:'gold'}] : []), {label:L('Close'), value:'ok', kind:'primary'}], dismiss:'ok',
    onRender:sheet => { if (NET.me && NET.me.code) fillInvite(sheet, NET.me.code); }}).then(v => { if (v === 'seat') netSend({t:'take', pi:-1}); });
  const setup = S.phase === 'setup', me = setupRows.find(r => r.kind === 'local');
  if (!direct && !(Room.on && Room.role === 'host')){ const rec = setup ? null : stash.get('localStorage', ROOM_KEY); hostRoom(rec && Object.keys(rec.seats || {}).some(r => seatOf(r) >= 0) ? rec : null); }      // a running game keeps its code
  const r = await modal({icon:'📡', title:L('Play with friends'), body:`
    ${setup && me ? `<label class="step" for="fName">${L('Your name')}</label><input id="fName" class="finput" maxlength="14" autocomplete="nickname" placeholder="${L('e.g. Sam')}" value="${esc(isDefaultName(me.name) ? '' : me.name)}">` : ''}
    ${direct ? `<p class="muted tight">${canRoom() ? L('For devices on the same Wi-Fi, also without internet: you and your friend scan each other’s QR code.') : L('You and your friend scan each other’s QR code. On the same Wi-Fi this works without internet, in different networks you need internet.')}</p>` : `<div id="fRoom">${inviteHtml()}
    <p class="muted tight">${setup ? L('Friends scan this with their camera, or open the game, tap <b>Join a game</b> and type the code.') : L('Friends who dropped out get their seat back. New friends can take over a CPU.')}</p></div>`}
    <div class="cst opt" id="cst" role="status"></div>
    <div class="msect" id="fHead">${L('Who’s in')}</div><div id="fWho"></div>
    ${direct && setup ? `<div class="rowb"><button class="btn gold" id="fAdd">＋ ${L('Connect a friend')}</button></div>` : ''}
    ${direct ? (canRoom() ? `<button class="linkb" data-way="room">${L('Use a game code instead')}</button>` : '') : `<button class="linkb" data-way="direct">${L('No internet? Connect directly')}</button>`}`,
    buttons: setup ? [{label:L('Back'), value:'no'}, {label:L('▶ Start game'), value:'start', kind:'primary'}] : [{label:L('Close'), value:'no', kind:'primary'}], dismiss:'no',
    onRender:(sheet, done) => { const q = s => sheet.querySelector(s), nm = q('#fName'), t0 = performance.now();
      if (nm) nm.oninput = () => { me.name = nm.value.trim() || defaultName(setupRows.indexOf(me)); keepName(nm.value.trim()); sendLobby(); };
      sheet.querySelectorAll('[data-way]').forEach(b => { b.onclick = () => done(b.dataset.way); }); if (q('#fAdd')) q('#fAdd').onclick = () => done('add');
      const draw = () => { if (!sheet.isConnected){ if (FRIENDS === draw) FRIENDS = null; clearInterval(timer); return; }
        if (!direct){ const up = Room.up; q('#fRoom').classList.toggle('off', !up); fillInvite(sheet, Room.code); setText(q('#cst'), up ? '' : performance.now() - t0 < 4000 ? L('Opening the room…') : L('No connection. Check the internet on this device.')); q('#cst').className = 'cst opt' + (up || performance.now() - t0 < 4000 ? '' : ' bad'); }
        const list = friendList(direct); setHtml(q('#fWho'), list || `<p class="muted tight">${L('Nobody yet. Friends show up here as soon as they join.')}</p>`);
        q('#fWho').querySelectorAll('[data-seat]').forEach(b => { b.onclick = () => done('seat:' + b.dataset.seat); });
        const go = sheet.querySelector('.sheet-btns .btn.primary'); if (setup) go.disabled = !openPeers().length; };
      const timer = setInterval(draw, 1000); FRIENDS = draw; draw(); }});
  FRIENDS = null; if (setup) renderSetup();
  if (r === 'start') return startGame();
  if (r === 'room' || r === 'direct') return openFriends(r === 'direct');
  if (r === 'add'){ const row = seatRow(L('Friend'), false); if (!row){ toast(L('All four seats are taken.'), 'warn', true); return openFriends(true); } renderSetup(); await openDirect(row.id); renderSetup(); return openFriends(true); }
  if (String(r).startsWith('seat:')){ await openDirect(r.slice(5)); return openFriends(true); } }

/* --- direct: the host's side --- */
function directPeer(rid){ Object.values(NET.peers).filter(p => p.via === 'rtc' && p.rid === rid && !p.open).forEach(p => closePeer(p)); NET.role = 'host';
  const pc = new RTCPeerConnection({iceServers:ICE}), dc = pc.createDataChannel('mm', {ordered:true}), peer = {id:'d' + newId(), via:'rtc', rid, pc, dc, iid:newId(), code:'', token:'', name:'', lang:LANG, joined:false, open:false, last:performance.now(), fed:0}; NET.peers[peer.id] = peer;
  dc.onmessage = e => { if (NET.peers[peer.id] !== peer) return; let m; try { m = JSON.parse(e.data); } catch(x){ return; } if (m && typeof m === 'object') hostOnMsg(peer, m); };
  dc.onclose = () => { if (NET.peers[peer.id] !== peer) return; delete NET.peers[peer.id]; peerGone(peer, 'lost'); };
  return peer; }
/** the invite for a seat; opening the dialog again shows the same one, so a code that was already sent stays good */
async function directInvite(rid){ let peer = Object.values(NET.peers).find(p => p.via === 'rtc' && p.rid === rid && !p.open && !p.joined && p.code && p.pc.signalingState === 'have-local-offer'); if (peer) return peer;
  peer = directPeer(rid); await peer.pc.setLocalDescription(await peer.pc.createOffer()); await waitIce(peer.pc); peer.code = await encodeSig({t:'o', v:PROTO, id:peer.iid, host:hostName(), sdp:peer.pc.localDescription.sdp}); return peer; }
async function directAccept(peer, text){ const o = await decodeSig(text);
  if (o.t !== 'a') throw new Error(L('That’s an invite code. Paste your friend’s REPLY code here.'));
  if (o.id !== peer.iid) throw new Error(L('This reply belongs to an older invite. Let your friend scan the code above again.'));
  if (peer.pc.signalingState !== 'have-local-offer') throw new Error(L('This invite was already used. Close this and create a new invite.'));
  await peer.pc.setRemoteDescription({type:'answer', sdp:o.sdp}); peer.used = performance.now(); }
function openDirect(rid){
  return modal({icon:'📡', title:L('Connect directly'), body:`
    <div class="step">${L('1. Your friend scans this')}</div>
    <p class="muted tight">${L('In the game under <b>Join a game</b> → 📷, or with the phone’s camera.')}</p>
    <div class="qrbox big"><canvas id="qr" role="img" aria-label="${L('QR code to join')}"></canvas></div>
    <div class="step">${L('2. Then scan the reply on their screen')}</div>
    <div class="rowb"><button class="btn primary" id="cScan">📷 ${L('Scan reply QR')}</button></div>
    <div class="cst" id="cst" role="status"></div>
    <details class="more"><summary>${L('Without a camera: send the codes as text')}</summary>
      <textarea class="code" id="inv" readonly aria-label="${L('Invite')}"></textarea>
      <div class="rowb"><button class="btn" id="cCopy">📋 ${L('Copy')}</button><button class="btn ${navigator.share ? '' : 'hidden'}" id="cShare">📤 ${L('Share')}</button></div>
      <textarea class="code" id="rep" placeholder="${L('Paste the reply code here (starts with MM2)')}"></textarea>
      <div class="rowb"><button class="btn" id="cGo">${L('Connect')}</button></div></details>`, dismiss:null, buttons:[{label:L('Close'), value:'close'}],
    onRender: async (sheet, done) => {
      const q = s => sheet.querySelector(s), st = (t, c='') => { q('#cst').innerHTML = t; q('#cst').className = 'cst ' + c; };
      st(L('Creating invite…')); let peer;
      const make = async () => { peer = await directInvite(rid); if (!sheet.isConnected) return; const text = pageLink() + '#join=' + peer.code; q('#inv').value = text; drawQR(q('#qr'), text); st(L('Waiting for your friend’s reply code…')); };
      try { await make(); } catch(e){ st(L('Could not create an invite: {e}', {e:esc(e.message)}), 'bad'); return; }
      q('#cCopy').onclick = e => copyText(q('#inv').value, e.currentTarget); q('#cShare').onclick = () => shareText({text:q('#inv').value});
      const go = async text => { try { st(L('Connecting…')); await directAccept(peer, text); } catch(e){ st(esc(e.message), 'bad'); } };
      q('#cScan').onclick = async () => { const t = await scanQR(); if (t) go(t); }; q('#cGo').onclick = () => go(q('#rep').value);
      const timer = setInterval(async () => {
        if (!sheet.isConnected){ clearInterval(timer); return; }
        if (peer.open){ clearInterval(timer); st(L('✅ Connected to {n}!', {n:`<b>${esc(peer.name)}</b>`}), 'good'); setTimeout(() => done('ok'), 900); }
        else if (peer.used && (peer.pc.connectionState === 'failed' || performance.now() - peer.used > 25000)){ peer.used = 0; closePeer(peer); try { await make(); } catch(e){} st(L('That didn’t work. Are both devices on the same Wi-Fi? The code above is new: let your friend scan it again.'), 'bad'); }
      }, 300);
    }});
}

/* --- joining (guests) --- */
async function directJoin(code, name){ const o = await decodeSig(code); if (o.t !== 'o') throw new Error(L('That’s a reply code. Paste the HOST’s invite code here.'));
  guestReset(); const pc = new RTCPeerConnection({iceServers:ICE}), link = {pc, dc:null, bad:0}; NET.link = link; NET.me = {code:'', token:newKey(), name, host:cleanName(o.host)}; NET.hostSeen = performance.now(); setNet('dial');
  pc.ondatachannel = e => { const dc = e.channel; link.dc = dc; dc.onopen = () => { if (NET.link === link) sayJoin(); }; dc.onclose = () => { if (NET.link === link) guestEnd('broken'); };
    dc.onmessage = ev => { if (NET.link !== link) return; let m; try { m = JSON.parse(ev.data); } catch(x){ return; } if (m && typeof m === 'object') guestMsg(m); }; };
  await pc.setRemoteDescription({type:'offer', sdp:o.sdp}); await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc);
  return encodeSig({t:'a', v:PROTO, id:o.id, sdp:pc.localDescription.sdp}); }
function openJoin(pre = null){
  if (openPeers().length){ toast(L('📡 Friends are connected to this device. It can’t join another game now.'), 'warn', true); return; }
  const code = pre && pre.code || '', room = canRoom(); let going = null;
  modal({icon:'📡', title:L('Join a friend’s game'), body:`
    <label class="step" for="jName">${L('Your name')}</label>
    <input id="jName" class="finput" maxlength="14" autocomplete="nickname" placeholder="${L('e.g. Sam')}" value="${esc(savedName)}">
    ${code ? `<div class="gcode one"><small>${L('Game code')}</small><b>${showCode(code)}</b></div>` : ''}
    <div id="jAsk" class="${pre ? 'hidden' : ''}"><label class="step" for="jCode">${room ? L('Game code') : L('Invite')}</label>
      <div class="rowb"><input id="jCode" class="finput ${room ? 'gin' : ''}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${room ? 'BCD 234' : 'MM2…'}" value="${esc(!pre ? '' : pre.code ? showCode(pre.code) : pre.direct)}"><button class="btn cam" id="jScan" title="${L('Scan QR')}" aria-label="${L('Scan QR')}">📷</button></div>
      <p class="muted tight">${room ? L('You’ll find the code on your friend’s screen, under 📡.') : L('Scan the QR code on your friend’s screen, or paste the invite.')}</p></div>
    <div class="rowb"><button class="btn primary big" id="jGo">${L('Join')}</button></div>
    <div id="jStep2" class="hidden">
      <div class="step">${L('Now show this to your friend')}</div>
      <p class="muted tight">${L('They tap 📷 on their screen and scan it.')}</p>
      <div class="qrbox big"><canvas id="qr" role="img" aria-label="${L('Reply')}"></canvas></div>
      <details class="more"><summary>${L('Without a camera: send it as text')}</summary><textarea class="code" id="jRep" readonly aria-label="${L('Reply')}"></textarea>
      <div class="rowb"><button class="btn" id="jCopy">📋 ${L('Copy')}</button><button class="btn ${navigator.share ? '' : 'hidden'}" id="jShare">📤 ${L('Share')}</button></div></details>
    </div>
    <div class="cst" id="cst" role="status"></div>`, dismiss:null, buttons:[{label:L('Cancel'), value:'cancel'}],
    onRender: (sheet, done) => {
      const q = s => sheet.querySelector(s), st = (t, c='') => { q('#cst').innerHTML = t; q('#cst').className = 'cst ' + c; }, go = q('#jGo');
      const fail = text => { guestReset(); st(text, 'bad'); go.disabled = false; q('#jAsk').classList.remove('hidden'); };
      const listen = () => { NET.onno = why => fail(why === 'full' ? L('This game is already full.') : why === 'version' ? L('The two devices have different versions of the game. Please reload the page on both.') : L('That didn’t work. Please try again.'));
        NET.onst = s => { if (!sheet.isConnected){ NET.onst = null; return; }
          if (s === 'on'){ NET.onst = null; st(L('✅ Connected!'), 'good'); done('ok'); }
          else if (s === 'none') fail(L('There’s no game with this code right now. Check the code, or ask your friend to open the game again.'));
          else if (s === 'wait') st(L('Your friend’s device isn’t answering, maybe it’s asleep. You’ll get in as soon as it’s back.'));
          else if (s === 'dial' && Room.tries > 2) st(L('No connection. Check the internet on this device.'), 'bad'); }; };
      const join = async inv => { const name = cleanName(q('#jName').value); if (q('#jName').value.trim()) keepName(name); go.disabled = true; st(L('Connecting…'));
        if (inv.code){ if (!canRoom()) return fail(L('Game codes don’t work here. Please open the game on its website.')); const old = lastGame(), mine = old && old.code === inv.code && sameName(old.name, name); going = guestRoom({code:inv.code, name, token:mine ? old.token : ''}, !!mine).catch(() => fail(L('That didn’t work. Please try again.'))); listen(); return; }
        st(L('Creating your reply… (a few seconds)'));
        try { const ans = await directJoin(inv.direct, name); if (!sheet.isConnected) return; listen(); const text = ans; go.closest('.rowb').classList.add('hidden'); q('#jAsk').classList.add('hidden'); q('#jStep2').classList.remove('hidden'); q('#jRep').value = text; drawQR(q('#qr'), text);
          q('#jCopy').onclick = e => copyText(text, e.currentTarget); q('#jShare').onclick = () => shareText({text}); st(L('Waiting for the host to connect…')); q('#jStep2').scrollIntoView({behavior:'smooth', block:'start'}); }
        catch(e){ fail(esc(e.message)); } };
      let asked = !!savedName; const typed = () => { if (!asked && !q('#jName').value.trim()){ asked = true; st(L('Please type your name first.')); q('#jName').focus(); return; }
        const inv = pre && q('#jAsk').classList.contains('hidden') ? pre : readInvite(q('#jCode').value); if (inv) join(inv); else st(room ? L('A game code has 6 letters and numbers, like {c}.', {c:'BCD 234'}) : L('That doesn’t look like a Money Moves code. Copy the whole code and try again.'), 'bad'); };
      q('#jScan').onclick = async () => { const t = await scanQR(); if (!t) return; q('#jCode').value = (readInvite(t) || {}).code ? showCode(readInvite(t).code) : t; typed(); };
      go.onclick = typed; sheet.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); if (!go.disabled) typed(); } }));
      if (!savedName) q('#jName').focus({preventScroll:true}); else if (!pre) q('#jCode').focus({preventScroll:true});
    }}).then(v => { if (v === 'cancel' && NET.role !== 'guest') guestReset(); }); return going; }
/** joining a game that already runs: choose a seat */
async function openSeats(seats){ const list = (Array.isArray(seats) ? seats : []).slice(0, 4).filter(x => x && Number.isInteger(x.pi)); if (!list.length){ toast(L('👀 All seats are taken, so you’re watching.'), '', true); return; }
  const v = await modal({icon:'🪑', title:L('The game is already running'), body:`<p>${L('Which seat would you like?')}</p>`, stack:true, dismiss:-1,
    buttons:[...list.map(x => ({label:`${esc(String(x.name).slice(0, 20))} <small>${x.cpu ? 'CPU' : L('away right now')}</small>`, value:x.pi, kind:'gold'})), {label:L('👀 Just watch'), value:-1}]});
  if (v >= 0) netSend({t:'take', pi:v}); }

/* --- the waiting room (guests) --- */
function showLobby(){ $('#setup').classList.add('hidden'); $('#lobby').classList.remove('hidden'); Layout.measure(); const Lb = NET.lobby, host = esc(NET.me && NET.me.host || L('Host')), on = NET.st === 'on'; renderNet();
  $('#lobbyLang').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.lang === LANG));
  setHtml($('#lobbyMsg'), on ? L('You’re in! Waiting for {n} to start the game…', {n:`<b>${host}</b>`}) : hostSleeps() ? L('Waiting for {n}’s device…', {n:`<b>${host}</b>`}) : L('Reconnecting…'));
  if (!Lb || !Array.isArray(Lb.rows)){ setHtml($('#lobbyList'), ''); return; }
  const d = DIFFS[Lb.diff] || DIFFS.medium, feats = LANG === 'de' ? d.de.feats : d.feats, rounds = +Lb.rounds || 20;
  setHtml($('#lobbyList'), Lb.rows.slice(0, 4).map(r => { const k = clamp(Math.floor(+r.k) || 0, 0, 3), mine = r.rid === NET.myRid, sh = SHAPES[r.shape] || SHAPES[0], g = GOALS[r.goal] || GOALS[0];
      return `<div class="lrow ${mine ? 'me' : ''}"><${mine ? 'button data-pick="shape"' : 'span'} class="shape-btn" style="background:${COLORS[k]}" ${mine ? `title="${L('Change token')}" aria-label="${L('Change token')}"` : ''}>${sh.icon}</${mine ? 'button' : 'span'}>
        <span class="who"><b>${esc(String(r.name).slice(0, 20))}</b>${mine ? `<select data-pick="goal" aria-label="${L('Savings goal')}">${GOALS.map((x, i) => `<option value="${i}" ${x === g ? 'selected' : ''}>${x.emoji} ${goalName(x)} (${money(goalAmt(x, rounds))})</option>`).join('')}</select>` : `<small>${g.emoji} ${goalName(g)}</small>`}</span>
        ${mine ? stateTag('ok', L('You')) : stateTag(r.conn ? 'ok' : '', r.kind === 'cpu' ? 'CPU' : r.kind === 'remote' ? (r.conn ? L('✓ Connected') : L('💤 Away')) : L('Host device'))}</div>`; }).join('')
    + `<div class="lrow">${d.emoji} <b>${tx(d,'name')}</b> · ${L('{r} rounds', {r:rounds})}</div><ul class="dfeat">${feats.map(f => `<li>${f}</li>`).join('')}</ul>`);
  const row = Lb.rows.find(r => r.rid === NET.myRid), a = $('#lobbyList [data-pick=shape]'), b = $('#lobbyList [data-pick=goal]'); if (!row || !a) return;
  a.onclick = () => { row.shape = ((+row.shape || 0) + 1) % SHAPES.length; netSend({t:'mine', shape:row.shape, goal:row.goal}); showLobby(); }; b.onchange = () => { row.goal = +b.value; netSend({t:'mine', shape:row.shape, goal:row.goal}); }; }
