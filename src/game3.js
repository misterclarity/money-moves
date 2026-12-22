/* =====================================================================
   MULTIPLAYER — WebRTC data channels, no server.
   Host and guests swap a code (or scan a QR) once; the host's device runs the game,
   guests mirror the board and send their moves. Everyone reads the game in their own language.
   ===================================================================== */
function b64url(bytes){ let s = ''; for (let i=0; i<bytes.length; i+=0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i+0x8000));
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function unb64url(str){ str = str.replace(/-/g,'+').replace(/_/g,'/'); while (str.length % 4) str += '='; const bin = atob(str); const out = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) out[i] = bin.charCodeAt(i); return out; }
async function encodeSig(obj){ let bytes = new TextEncoder().encode(JSON.stringify(obj)), prefix = 'MM1.';
  if (window.CompressionStream){ try { const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); bytes = new Uint8Array(await new Response(s).arrayBuffer()); prefix = 'MM1z.'; } catch(e){} }
  return prefix + b64url(bytes); }
async function decodeSig(str){
  const m = String(str || '').match(/MM1z?\.[A-Za-z0-9_-]{20,}/);
  if (!m) throw new Error(L('That doesn’t look like a Money Moves code. Copy the whole code and try again.'));
  const [pre, data] = m[0].split('.'); let bytes = unb64url(data);
  if (pre === 'MM1z'){ if (!window.DecompressionStream) throw new Error(L('This browser is too old to read compressed codes. Please update it.'));
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); bytes = new Uint8Array(await new Response(s).arrayBuffer()); }
  return JSON.parse(new TextDecoder().decode(bytes)); }
function waitIce(pc, ms=4000){ return new Promise(res => { if (pc.iceGatheringState === 'complete') return res();
  const t = setTimeout(res, ms); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete'){ clearTimeout(t); res(); } }); }); }
const inviteText = code => /^https?:/.test(location.protocol) ? `${location.origin}${location.pathname}#join=${code}` : code;

/* --- host side --- */
function sendPeer(peer, msg){ if (peer && peer.open && peer.dc.readyState === 'open'){ try { peer.dc.send(JSON.stringify(msg)); } catch(e){} } }
/** send to every guest a message built in that guest's language (built at most once per language) */
function bcastL(build){ if (NET.role !== 'host') return; const cache = {};
  for (const k in NET.peers){ const pr = NET.peers[k]; if (!(pr.open && pr.dc.readyState === 'open')) continue;
    const lang = pr.lang === 'de' ? 'de' : pr.lang === 'en' ? 'en' : LANG;
    try { pr.dc.send(cache[lang] || (cache[lang] = JSON.stringify(build(lang)))); } catch(e){} } }
function bcast(msg){ if (NET.role !== 'host') return; const s = JSON.stringify(msg);
  for (const k in NET.peers){ const pr = NET.peers[k]; if (pr.open && pr.dc.readyState === 'open'){ try { pr.dc.send(s); } catch(e){} } } }
let stateTimer = null;
function flushState(){ if (NET.role !== 'host' || S.phase === 'setup') return; if (stateTimer){ clearTimeout(stateTimer); stateTimer = null; } bcast({t:'state', s:S}); }
function syncSoon(){ if (NET.role !== 'host' || S.phase === 'setup' || stateTimer) return; stateTimer = setTimeout(() => { stateTimer = null; flushState(); }, 40); }
function sendLobby(){ if (NET.role !== 'host' || S.phase !== 'setup') return;
  bcast({t:'lobby', diff:setupDiff, rounds:setupRounds, lang:LANG, cur:CUR, rows:setupRows.map((r,k) => ({k, rid:r.id, name:r.name, kind:r.kind, conn:!!(NET.peers[r.id] && NET.peers[r.id].open)}))}); }
function sendSeats(){ for (const rid in NET.peers) sendPeer(NET.peers[rid], {t:'seat', seat:S.players.findIndex(p => p.rid === rid && p.ctrl === 'remote')}); }
function hostNewPeer(rid){
  closePeer(rid); NET.role = 'host';
  const pc = new RTCPeerConnection({iceServers:ICE});
  const dc = pc.createDataChannel('mm', {ordered:true});
  const peer = {rid, pc, dc, open:false, name:''}; NET.peers[rid] = peer;
  dc.onopen = () => { peer.open = true; sendPeer(peer, {t:'hello', rid}); renderSetup(); updateUI(); };
  dc.onmessage = e => { try { hostOnMsg(rid, JSON.parse(e.data)); } catch(err){ console.error(err); } };
  dc.onclose = () => hostPeerLost(rid, peer);
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && peer.open) hostPeerLost(rid, peer); };
  return peer; }
async function hostMakeInvite(rid){ const peer = hostNewPeer(rid);
  await peer.pc.setLocalDescription(await peer.pc.createOffer()); await waitIce(peer.pc);
  return encodeSig({t:'o', v:1, sdp:peer.pc.localDescription.sdp}); }
async function hostAcceptReply(rid, code){ const o = await decodeSig(code);
  if (o.t !== 'a') throw new Error(L('That’s an invite code. Paste your friend’s REPLY code here.'));
  const peer = NET.peers[rid]; if (!peer) throw new Error(L('Create a new invite first.'));
  if (peer.pc.signalingState !== 'have-local-offer') throw new Error(L('This invite was already used. Close this and create a new invite.'));
  await peer.pc.setRemoteDescription({type:'answer', sdp:o.sdp}); }
function closePeer(rid){ const pr = NET.peers[rid]; if (!pr) return; pr.closing = true; delete NET.peers[rid];
  try { pr.dc.close(); } catch(e){} try { pr.pc.close(); } catch(e){} }
function hostPeerLost(rid, which){
  const pr = NET.peers[rid]; if (!pr || pr !== which || pr.closing) return; pr.closing = true; pr.open = false; delete NET.peers[rid];
  for (const [id, pd] of NET.pending) if (pd.rid === rid){ NET.pending.delete(id); pd.res(defaultAnswer(pd.opts)); }
  const pi = S.players.findIndex(p => p.rid === rid && p.ctrl === 'remote');
  if (pi >= 0 && S.phase !== 'setup' && !S.over){
    const p = S.players[pi]; p.ctrl = 'cpu'; p.cpu = true;
    toast(() => (L('📡 {n} disconnected — a CPU takes over their seat.', {n:B(p.name)})), 'warn'); log(() => (L('{n} disconnected; CPU took over.', {n:p.name})));
    if (S.turn === pi){ if (S.phase === 'roll') doRoll(); else if (S.phase === 'manage'){ cpuManage(p); S.phase = 'busy'; endTurn(); } }
    updateUI();
  } else { toast(() => (L('📡 {n} disconnected.', {n:esc(pr.name || L('A friend'))})), 'warn'); renderSetup(); }
}
function hostOnMsg(rid, m){
  const peer = NET.peers[rid]; if (!peer) return;
  if (m.t === 'bye'){ hostPeerLost(rid, peer); try { peer.pc.close(); } catch(e){} return; }
  if (m.t === 'lang'){ peer.lang = m.lang === 'de' ? 'de' : 'en'; return; }
  if (m.t === 'join'){ peer.name = String(m.name || L('Friend')).slice(0, 14); peer.lang = m.lang === 'de' ? 'de' : m.lang === 'en' ? 'en' : LANG;
    const row = setupRows.find(r => r.id === rid); if (row) row.name = peer.name;
    if (S.phase === 'setup') renderSetup(); return; }
  if (m.t === 'answer'){ const pd = NET.pending.get(m.id); if (pd && pd.rid === rid){ NET.pending.delete(m.id); pd.res(m.v); } return; }
  if (m.t === 'act' && m.a){ const pi = S.players.findIndex(p => p.rid === rid && p.ctrl === 'remote'); if (pi < 0 || !actAllowed(pi, m.a)) return; applyAct(pi, m.a); if (PANEL) PANEL.rerender(); }
}

/* --- guest side --- */
function netSend(msg){ if (NET.dc && NET.dc.readyState === 'open'){ try { NET.dc.send(JSON.stringify(msg)); } catch(e){} } }
function guestReset(){ try { NET.dc && NET.dc.close(); } catch(e){} try { NET.pc && NET.pc.close(); } catch(e){} NET.pc = NET.dc = null; NET.role = null; NET.mySeat = -1; NET.inGame = false; GQ.length = 0; gqBusy = false; }
async function guestCreateAnswer(code, name, onOpen){
  const o = await decodeSig(code);
  if (o.t !== 'o') throw new Error(L('That’s a reply code. Paste the HOST’s invite code here.'));
  guestReset(); NET.lost = false;
  const pc = new RTCPeerConnection({iceServers:ICE}); NET.pc = pc;
  pc.ondatachannel = e => { const dc = e.channel; NET.dc = dc;
    dc.onopen = () => { NET.role = 'guest'; dc.send(JSON.stringify({t:'join', name, lang:LANG})); onOpen(); };
    dc.onmessage = ev => { try { GQ.push(JSON.parse(ev.data)); pumpGuest(); } catch(err){ console.error(err); } };
    dc.onclose = () => guestLost(); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') guestLost(); };
  await pc.setRemoteDescription({type:'offer', sdp:o.sdp});
  await pc.setLocalDescription(await pc.createAnswer());
  await waitIce(pc);
  return encodeSig({t:'a', v:1, sdp:pc.localDescription.sdp}); }
function guestLost(){ if (NET.role !== 'guest' || NET.lost) return; NET.lost = true;
  leaveToMenu();
  modal({icon:'📡', title:L('Disconnected'), body:`<p>${L('The connection to the host was lost. If the host is still playing, a CPU has taken over your seat.')}</p><p>${L('To rejoin, ask the host for a new invite.')}</p>`}); }
function leaveToMenu(){ const wasGuest = NET.role === 'guest' || NET.pc; guestReset(); if (PANEL) PANEL = null;
  dropDialog(); clearTokens(); S.players = []; S.over = false;
  const sv = savedLocale(); if (wasGuest && sv) applyLocale(sv.lang, sv.cur, false);
  showSetup(); if (wasGuest) $('#lobby').classList.add('hidden'); }

const GQ = []; let gqBusy = false;
async function pumpGuest(){ if (gqBusy) return; gqBusy = true;
  while (GQ.length){ const m = GQ.shift(); try { await guestHandle(m); } catch(e){ console.error(e); } }
  gqBusy = false; }
async function guestHandle(m){
  switch (m.t){
    case 'hello': NET.myRid = m.rid; return;
    case 'lobby': NET.lobby = m; NET.mySeat = -1;
      if ((m.cur === 'USD' || m.cur === 'EUR') && m.cur !== CUR) applyLocale(LANG, m.cur, false);    // the game's currency; each guest keeps their own language
      if (NET.inGame){ NET.inGame = false; clearTokens(); S.phase = 'setup'; S.over = false; $('#ui').classList.add('hidden'); $('#info').classList.add('hidden'); dropDialog(); Awake.sync(); }
      showLobby(); return;
    case 'seat': NET.mySeat = Math.floor(+m.seat); return;
    case 'state': applyState(m.s); return;
    case 'roll': await rollDice((m.vals || []).map(v => clamp(Math.floor(+v) || 1, 1, 6))); return;
    case 'hop': await hop(Math.floor(+m.pi), Math.floor(+m.a) % 24, Math.floor(+m.b) % 24); return;
    case 'jump': await jumpTo(Math.floor(+m.pi), Math.floor(+m.to) % 24); return;
    case 'toast': toast(() => (clean(m.html)), String(m.kind || '').replace(/[^a-z]/g, ''), true); return;
    case 'sfx': if (SFX[m.n]) Sound[m.n](true); return;
    case 'fx': playFx(String(m.kind || ''), m.d && typeof m.d === 'object' ? m.d : {}); return;
    case 'prompt': answerPrompt(m); return;        // not awaited: the queue keeps flowing while the dialog is open
    case 'over': showReport(false); return;
  }
}
async function answerPrompt(m){ const o = m.opts || {}; let v;
  if (o.panel){ const pi = NET.mySeat; NET.panelOpen[pi] = true; v = await openAnyPanel(pi, o); NET.panelOpen[pi] = false; }
  else v = await modal({icon:clean(o.icon), title:clean(o.title), body:clean(o.body), stack:!!o.stack, wide:!!o.wide,
    auto:clamp(Math.floor(+o.auto || 0), 0, 10000), autoValue:o.autoValue, guide:GUIDE_STEPS[o.guide] ? o.guide : '',
    buttons:(Array.isArray(o.buttons) && o.buttons.length ? o.buttons : [{label:L('OK'), value:'ok'}]).slice(0, 8).map(b => ({label:clean(b.label), value:b.value, kind:String(b.kind || '').replace(/[^a-z ]/g, ''), disabled:!!b.disabled}))});
  netSend({t:'answer', id:m.id, v}); }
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
    p.pos = clamp(Math.floor(p.pos), 0, 23); p.credit = clamp(p.credit, 300, 850); p.out = !!p.out; p.cpu = !!p.cpu; p.ctrl = ['local','cpu','remote'].includes(p.ctrl) ? p.ctrl : 'cpu';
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
function applyState(s){
  s = sanitizeState(s);
  const first = !NET.inGame || s.gameId !== S.gameId;
  const sig = JSON.stringify([S.owners, S.levels, S.priceLevel, S.diff, S.players.map(p => p.color), S.mkt && S.mkt.p.idx]);
  const prevTurn = S.turn;
  if (s.cur !== CUR) applyLocale(LANG, s.cur, false);
  Object.assign(S, s);
  if (first){ NET.inGame = true; $('#lobby').classList.add('hidden'); enterGame(); focusCam(cur()); }
  else {
    if (JSON.stringify([S.owners, S.levels, S.priceLevel, S.diff, S.players.map(p => p.color), S.mkt && S.mkt.p.idx]) !== sig) refreshAllTiles();
    S.players.forEach((p,pi) => { const t = TOK[pi]; if (!t || t.object3D.userData.toppling) return; t.object3D.visible = !p.out; t.object3D.position.copy(tokenWorld(pi, p.pos)); });
    if (prevTurn !== S.turn){ $('#diceOut').textContent = ''; focusCam(cur()); }
    updateUI();
  }
  const me = S.players[NET.mySeat]; if (me && Array.isArray(me.badges)) me.badges.forEach(id => recordTrophy(me.name, id, S.gameId));
  if (PANEL) PANEL.rerender();
}
function showLobby(){ $('#setup').classList.add('hidden'); $('#lobby').classList.remove('hidden'); Layout.measure(); const Lb = NET.lobby;
  $('#lobbyLang').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.lang === LANG));
  if (!Lb){ $('#lobbyList').innerHTML = `<p class="muted">${L('Waiting for the host…')}</p>`; return; }
  const d = DIFFS[Lb.diff] || DIFFS.medium, feats = LANG === 'de' ? d.de.feats : d.feats;
  $('#lobbyList').innerHTML = Lb.rows.map(r => `<div class="lrow"><span class="dot" style="background:${COLORS[r.k] || '#888'};--pc:${COLORS[r.k] || '#888'}"></span><b>${esc(r.name)}</b>${r.rid === NET.myRid ? ` <span class="tag">${L('You')}</span>` : ''}<span class="spacer"></span><span class="tag">${r.kind === 'cpu' ? 'CPU' : r.kind === 'remote' ? (r.conn ? L('📡 Connected') : L('📡 Waiting')) : L('Host device')}</span></div>`).join('')
    + `<div class="lrow">${d.emoji} <b>${tx(d,'name')}</b> · ${L('{r} rounds', {r:+Lb.rounds || 20})}</div><ul class="dfeat">${feats.map(f => `<li>${f}</li>`).join('')}</ul>`; }

/* --- QR code drawing & scanning --- */
function drawQR(canvas, text){
  try { const q = qrcode(0, 'L'); q.addData(text); q.make(); const n = q.getModuleCount(), m = 3, cell = Math.max(3, Math.floor(600/(n + 2*m)));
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
  if (btn){ const old = btn.textContent; btn.textContent = ok ? L('✓ Copied') : L('Select & copy manually'); setTimeout(() => btn.textContent = old, 1500); } }
function shareText(t){ if (navigator.share) navigator.share({title:'Money Moves', text:t}).catch(() => {}); }

/* --- connect dialog (host) --- */
function openConnect(rid){
  const row = setupRows.find(r => r.id === rid);
  return modal({icon:'📡', title:L('Connect {n}’s device', {n:esc(row ? row.name : L('a friend'))}), body:`
    <p class="muted" style="font-size:13.5px;margin-top:0">${L('Both devices open this same Money Moves page. Same Wi-Fi works even without internet; different networks need internet.')}</p>
    <div class="step">${L('1. Send this invite to your friend')}</div>
    <p style="font-size:13.5px;margin:0">${L('They tap <b>📡 Join a friend’s game</b>, then scan this QR or paste the code.')}</p>
    <div class="qrbox"><canvas id="qr"></canvas></div>
    <textarea class="code" id="inv" readonly>${L('Creating invite… (a few seconds)')}</textarea>
    <div class="rowb"><button class="btn" id="cCopy">📋 ${L('Copy')}</button><button class="btn ${navigator.share?'':'hidden'}" id="cShare">📤 ${L('Share')}</button></div>
    <div class="step">${L('2. Paste or scan their reply code')}</div>
    <textarea class="code" id="rep" placeholder="${L('Paste the reply code here (starts with MM1)')}"></textarea>
    <div class="rowb"><button class="btn" id="cScan">📷 ${L('Scan reply QR')}</button><button class="btn primary" id="cGo">${L('Connect')}</button></div>
    <div class="cst" id="cst" role="status"></div>`, dismiss:null, buttons:[{label:L('Close'), value:'close'}],
    onRender: async (sheet, done) => {
      const q = s => sheet.querySelector(s), st = (t, c='') => { q('#cst').innerHTML = t; q('#cst').className = 'cst ' + c; };
      st(L('Creating invite…'));
      let code; try { code = await hostMakeInvite(rid); } catch(e){ st(L('Could not create an invite: {e}', {e:esc(e.message)}), 'bad'); return; }
      if (!sheet.isConnected) return;
      const text = inviteText(code); q('#inv').value = text; drawQR(q('#qr'), text); st(L('Waiting for your friend’s reply code…'));
      q('#cCopy').onclick = e => copyText(text, e.currentTarget);
      q('#cShare').onclick = () => shareText(text);
      q('#cScan').onclick = async () => { const t = await scanQR(); if (t){ q('#rep').value = t; q('#cGo').click(); } };
      q('#cGo').onclick = async () => { try { st(L('Connecting…')); await hostAcceptReply(rid, q('#rep').value); } catch(e){ st(esc(e.message), 'bad'); } };
      const peer = NET.peers[rid];
      const timer = setInterval(() => {
        if (!sheet.isConnected){ clearInterval(timer); return; }
        if (peer.open){ clearInterval(timer); st(peer.name ? L('✅ Connected to {n}!', {n:`<b>${esc(peer.name)}</b>`}) : L('✅ Connected!'), 'good'); setTimeout(() => done('ok'), 1100); }
        else if (peer.pc.connectionState === 'failed'){ clearInterval(timer); st(L('Connection failed. Check both devices are on the same Wi-Fi (or both online), then close this and try a new invite.'), 'bad'); }
      }, 300);
    }});
}

/* --- join dialog (guest) --- */
let savedName = (() => { try { return localStorage.getItem('moneymoves-name') || ''; } catch(e){ return ''; } })();
function openJoin(prefill=''){
  modal({icon:'📡', title:L('Join a friend’s game'), body:`
    <label class="step" for="jName" style="display:block">${L('Your name')}</label>
    <input id="jName" class="finput" maxlength="14" placeholder="${L('e.g. Sam')}" value="${esc(savedName)}">
    <div class="step">${L('1. Paste or scan the host’s invite')}</div>
    <textarea class="code" id="jInv" placeholder="${L('Paste the invite code here (starts with MM1)')}">${esc(prefill)}</textarea>
    <div class="rowb"><button class="btn" id="jScan">📷 ${L('Scan QR')}</button><button class="btn primary" id="jNext">${L('Next ➜')}</button></div>
    <div id="jStep2" class="hidden">
      <div class="step">${L('2. Send this reply back to the host')}</div>
      <p style="font-size:13.5px;margin:0">${L('The host pastes it (or scans this QR) under step 2 on their screen.')}</p>
      <div class="qrbox"><canvas id="qr"></canvas></div>
      <textarea class="code" id="jRep" readonly></textarea>
      <div class="rowb"><button class="btn" id="jCopy">📋 ${L('Copy')}</button><button class="btn ${navigator.share?'':'hidden'}" id="jShare">📤 ${L('Share')}</button></div>
    </div>
    <div class="cst" id="cst" role="status"></div>`, dismiss:null, buttons:[{label:L('Cancel'), value:'cancel'}],
    onRender: (sheet, done) => {
      const q = s => sheet.querySelector(s), st = (t, c='') => { q('#cst').innerHTML = t; q('#cst').className = 'cst ' + c; };
      q('#jScan').onclick = async () => { const t = await scanQR(); if (t){ q('#jInv').value = t; q('#jNext').click(); } };
      q('#jNext').onclick = async () => {
        const name = (q('#jName').value || '').trim() || L('Friend'); savedName = name; try { localStorage.setItem('moneymoves-name', name); } catch(e){}
        q('#jNext').disabled = true; st(L('Creating your reply… (a few seconds)'));
        try {
          const ans = await guestCreateAnswer(q('#jInv').value, name, () => { st(L('✅ Connected!'), 'good'); setTimeout(() => { done('ok'); showLobby(); }, 800); });
          if (!sheet.isConnected) return;
          q('#jStep2').classList.remove('hidden'); q('#jRep').value = ans; drawQR(q('#qr'), ans);
          q('#jCopy').onclick = e => copyText(ans, e.currentTarget); q('#jShare').onclick = () => shareText(ans);
          st(L('Waiting for the host to connect…')); q('#jStep2').scrollIntoView({behavior:'smooth', block:'start'});
        } catch(e){ st(esc(e.message), 'bad'); q('#jNext').disabled = false; }
      };
    }}).then(v => { if (v === 'cancel' && NET.role !== 'guest') guestReset(); });
}

/* ---------------- sound settings & credits ---------------- */
const MUSIC_CREDIT = () => L('Music: “Sergio’s Magic Dustbin” and “Club Seamus” by Kevin MacLeod ({a}), licensed under {b} (re-encoded to a smaller file size). Lo-fi: “Fire Place” and “Sense Of Purpose” by {c}, public domain (CC0).',
  {a:'<a href="https://incompetech.com" target="_blank" rel="noopener">incompetech.com</a>', b:'<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons: By Attribution 4.0</a>', c:'<a href="https://freemusicarchive.org/music/holiznacc0" target="_blank" rel="noopener">HoliznaCC0</a>'});
const SFX_CREDIT = () => L('Sound effects: {k} (Casino, UI, Digital &amp; RPG audio) and Beatscribe (fanfares) — both public domain (CC0).', {k:'<a href="https://kenney.nl" target="_blank" rel="noopener">Kenney</a>'});
function openSoundSettings(){
  const render = sheet => { const body = sheet.querySelector('.sheet-body'), P = Sound.pref;
    body.innerHTML = `
      <div class="sndrow"><label><input type="checkbox" id="sMusic" ${P.music?'checked':''}> 🎵 ${L('Music')}</label><input type="range" id="sMusicVol" min="0" max="1" step="0.05" value="${P.musicVol}" aria-label="${L('Music volume')}"></div>
      <div class="sndrow"><label><input type="checkbox" id="sSfx" ${P.sfx?'checked':''}> 🔔 ${L('Sound effects')}</label><input type="range" id="sSfxVol" min="0" max="1" step="0.05" value="${P.sfxVol}" aria-label="${L('Sound effects volume')}"></div>
      <div class="segs" id="sStyle" style="margin:8px 0">${Object.entries(MUSIC_STYLES).map(([k,v]) => `<button data-st="${k}" class="${P.musicStyle===k?'sel':''}" ${P.music?'':'disabled'}>${L(v)}</button>`).join('')}</div>
      <div class="kv"><span>${L('Now playing')}</span><b id="nowPlaying">${P.music ? Sound.nowPlaying() : L('Music is off')}</b></div>
      <div class="rowb"><button class="btn" id="sNext" ${P.music?'':'disabled'}>⏭ ${L('Next track')}</button><button class="btn" id="sTest">🎲 ${L('Test sounds')}</button></div>
      <p class="credits">${MUSIC_CREDIT()}<br>${SFX_CREDIT()}</p>`;
    const q = x => body.querySelector(x);
    q('#sMusic').onchange = e => { P.music = e.target.checked; Sound.savePref(); if (P.music){ Sound.init(); Sound.startMusic(); } else Sound.stopMusic(); Sound.applyVol(); render(sheet); };
    q('#sSfx').onchange = e => { P.sfx = e.target.checked; Sound.savePref(); Sound.applyVol(); };
    q('#sMusicVol').oninput = e => { P.musicVol = +e.target.value; Sound.applyVol(); }; q('#sMusicVol').onchange = () => Sound.savePref();
    q('#sSfxVol').oninput = e => { P.sfxVol = +e.target.value; Sound.applyVol(); }; q('#sSfxVol').onchange = () => { Sound.savePref(); Sound.coin(true); };
    q('#sNext').onclick = () => Sound.nextTrack();
    body.querySelectorAll('#sStyle button').forEach(b => b.onclick = () => { Sound.setStyle(b.dataset.st); render(sheet); });
    q('#sTest').onclick = () => { Sound.dice(true); setTimeout(() => Sound.land(true), 700); setTimeout(() => Sound.buy(true), 1300); setTimeout(() => Sound.payday(true), 1900); };
  };
  return modal({icon:'🎵', title:L('Sound &amp; music'), body:'', buttons:[{label:L('Done'), value:'ok', kind:'primary'}], onRender:render});
}

/* ---------------- setup ---------------- */
const defaultName = k => L('Player {k}', {k:k+1});
let setupRows = [
  {id:newId(), name:'', kind:'local', shape:0, goal:1},
  {id:newId(), name:'Penny Bot', kind:'cpu',   shape:1, goal:0},
  {id:newId(), name:'Cash-E',    kind:'cpu',   shape:2, goal:2}
];
let setupRounds = 20, setupDiff = 'medium';
const goalAmt = g => Math.round(g.amount*setupRounds/20/10)*10;   // goals scale with game length
const isDefaultName = n => !n || /^(Player|Spieler) \d$/.test(n);
/* ---------------- options: ⚡ fast mode & 🧭 guide ---------------- */
const PREFS_KEY = 'moneymoves-prefs-v1';
const Prefs = (() => { try { const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null'); if (p && typeof p === 'object') return {fast:!!p.fast, buzz:p.buzz !== false}; } catch(e){} return {fast:false, buzz:true}; })();
function savePrefs(){ try { localStorage.setItem(PREFS_KEY, JSON.stringify(Prefs)); } catch(e){} }
function renderOptions(){
  const f = $('#optFast'), g = $('#optGuide'); if (!f || !g) return;
  f.classList.toggle('on', Prefs.fast); f.innerHTML = `⚡ ${L('Fast mode')} <b>${Prefs.fast ? L('On') : L('Off')}</b>`;
  const gOn = Guide.active(); g.classList.toggle('on', gOn); g.innerHTML = `🧭 ${L('First-game guide')} <b>${gOn ? L('On') : L('Off')}</b>`; }
function setFast(on){ Prefs.fast = !!on; savePrefs(); if (S.phase !== 'setup' && NET.role !== 'guest'){ S.fast = Prefs.fast; updateUI(); flushState(); save(); } renderOptions(); }
function renderSetup(){
  renderOptions();
  setupRows.forEach((r,k) => { if (isDefaultName(r.name) && r.kind === 'local') r.name = defaultName(k); });
  $('#srows').innerHTML = setupRows.map((r,k) => { const pr = NET.peers[r.id];
    const conn = r.kind !== 'remote' ? '' : `<div class="conn">${pr && pr.open
        ? `<span class="ok">${pr.name ? L('✓ Connected: {n}', {n:esc(pr.name)}) : L('✓ Connected')}</span><button class="btn ghost sm" data-act="disc">${L('Disconnect')}</button>`
        : `<button class="btn gold sm" data-act="connect">${L('📡 Connect their device')}</button><span class="muted">${pr ? L('Invite created — waiting for reply') : L('Not connected yet')}</span>`}</div>`;
    return `<div class="srow" data-k="${k}">
    <button class="shape-btn" style="background:${COLORS[k]}" data-act="shape" title="${L('Change token')}">${SHAPES[r.shape].icon}</button>
    <input value="${esc(r.name)}" maxlength="14" data-act="name" aria-label="${L('Player {k} name', {k:k+1})}">
    <select data-act="kind" aria-label="${L('Player type')}"><option value="local" ${r.kind==='local'?'selected':''}>${L('Human (here)')}</option><option value="cpu" ${r.kind==='cpu'?'selected':''}>CPU</option><option value="remote" ${r.kind==='remote'?'selected':''}>${L('📡 Other device')}</option></select>
    <select class="goal" data-act="goal" aria-label="${L('Savings goal')}">${GOALS.map((g,n) => `<option value="${n}" ${n===r.goal?'selected':''}>${g.emoji} ${goalName(g)} (${money(goalAmt(g))})</option>`).join('')}</select>
    <button class="icon-btn" data-act="del" ${setupRows.length<=2?'disabled':''} aria-label="${L('Remove player')}">✕</button>${conn}</div>`; }).join('');
  $('#bAddP').classList.toggle('hidden', setupRows.length >= 4);
  $('#srows').querySelectorAll('.srow').forEach(row => { const k = +row.dataset.k, r = setupRows[k];
    row.querySelector('[data-act=shape]').onclick = () => { r.shape = (r.shape + 1) % SHAPES.length; renderSetup(); };
    row.querySelector('[data-act=name]').oninput = e => { r.name = e.target.value; sendLobby(); };
    row.querySelector('[data-act=kind]').onchange = e => { const was = r.kind; r.kind = e.target.value; if (was === 'remote') closePeer(r.id);
      if (r.kind === 'remote' && (isDefaultName(r.name) || /Bot|Cash-E|Robo|Coin Kid|Buck/.test(r.name))) r.name = L('Friend'); renderSetup(); if (r.kind === 'remote') openConnect(r.id); };
    row.querySelector('[data-act=goal]').onchange = e => r.goal = +e.target.value;
    row.querySelector('[data-act=del]').onclick = () => { closePeer(r.id); setupRows.splice(k,1); renderSetup(); };
    const c = row.querySelector('[data-act=connect]'); if (c) c.onclick = () => openConnect(r.id).then(renderSetup);
    const dsc = row.querySelector('[data-act=disc]'); if (dsc) dsc.onclick = () => { closePeer(r.id); renderSetup(); }; });
  $('#diff').querySelectorAll('button').forEach(b => { const d = DIFFS[b.dataset.d]; b.innerHTML = `${d.emoji} ${tx(d,'name')}<small>${tx(d,'sub')}</small>`; b.classList.toggle('sel', b.dataset.d === setupDiff); });
  $('#len').querySelectorAll('button').forEach(b => { const r = +b.dataset.r; b.innerHTML = `${r === 12 ? L('Quick') : r === 20 ? L('Standard') : L('Long')}<small>${L('{r} rounds', {r})}</small>`; b.classList.toggle('sel', r === setupRounds); });
  const dd = DIFFS[setupDiff];
  $('#dsum').innerHTML = `${L('Starting cash: {m}', {m:money(dd.start)})} · <u>${L('What’s included')}</u>`;
  $('#dfeat').innerHTML = (LANG === 'de' ? dd.de.feats : dd.feats).map(f => `<li>${f}</li>`).join('');
  $('#langSeg').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.lang === LANG));
  $('#curSeg').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.cur === CUR));
  const sv = loadSave(); const bc = $('#bContinue');
  bc.classList.toggle('hidden', !sv); if (sv) bc.innerHTML = `${L('↻ Continue')}<small>${L('Round {r} · {d}', {r:Math.max(1, Math.floor(+sv.round) || 1), d:tx(DIFFS[sv.diff] || DIFFS.medium, 'name')})}</small>`;
  document.querySelectorAll('#setup .segs button, #setup .mini-segs button').forEach(b => b.setAttribute('aria-pressed', b.classList.contains('sel')));
  sendLobby();
}
function showSetup(){ GEN++; HURRY = false; Guide.hide(); dropDialog(); for (const [, pd] of NET.pending) pd.res(defaultAnswer(pd.opts)); NET.pending.clear(); NET.panelOpen = {};
  S.phase = 'setup'; S.over = false; $('#setup').classList.remove('hidden'); $('#ui').classList.add('hidden'); $('#info').classList.add('hidden'); renderSetup(); $('#setup .setup-card').scrollTop = 0; Awake.sync(); Layout.measure(); }
/** switch only the language while connected or playing (keeps the game's currency); guests tell the host */
function switchLanguage(lang){ lang = lang === 'de' ? 'de' : 'en'; if (lang === LANG) return;
  const sv = savedLocale() || {};
  applyLocale(lang, CUR, false);
  try { localStorage.setItem(LOCALE_KEY, JSON.stringify({lang, cur: NET.role === 'guest' ? (sv.cur === 'EUR' ? 'EUR' : sv.cur === 'USD' ? 'USD' : CUR) : CUR})); } catch(e){}
  if (NET.role === 'guest'){ netSend({t:'lang', lang}); if (!NET.inGame) showLobby(); }
  else if (S.phase !== 'setup') S.lang = lang; }
/** switch language/currency and redraw everything that shows text */
function applyLocale(lang, cur, persist=true){
  const wasDefault = setupRows.map(r => isDefaultName(r.name));
  setLocale(lang, cur, persist);
  setupRows.forEach((r,k) => { if (wasDefault[k] && r.kind === 'local') r.name = defaultName(k); });
  applyStatic(); refreshAllTiles(); if (S.phase === 'setup') renderSetup(); else updateUI();
  if (S.phase !== 'setup') rotateTip(); refreshNowPlaying();
}

async function startGame(){
  const missing = setupRows.filter(r => r.kind === 'remote' && !(NET.peers[r.id] && NET.peers[r.id].open));
  if (missing.length){
    const r = await modal({icon:'📡', title:L('Not everyone is connected'), body:`<p>${L('{names} haven’t connected yet.', {names:missing.map(m => `<b>${esc(m.name)}</b>`).join(', ')})}</p><p>${L('Start anyway with a CPU in their seat?')}</p>`,
      buttons:[{label:L('Start with CPU'), value:'go', kind:'primary'}, {label:L('Wait'), value:'wait'}]});
    if (r !== 'go') return;
    missing.forEach(m => { closePeer(m.id); m.kind = 'cpu'; });
  }
  S.diff = setupDiff;
  const names = new Set(), d = D();
  S.players = setupRows.map((r,k) => { let name = (r.name || '').trim() || defaultName(k); while (names.has(name)) name += '+'; names.add(name);
    return { name, ctrl:r.kind, rid:r.id, cpu:r.kind === 'cpu', color:COLORS[k], shape:SHAPES[r.shape].id, pos:0, cash:d.start, savings:0, funMoney:0, debt:0, credit:650,
      budget: r.kind === 'cpu' ? {save:[20,30,25][k % 3], fun:20} : {save:20, fun:30}, askBudget: r.kind !== 'cpu',
      skip:0, goal:{...GOALS[r.goal], amount:goalAmt(GOALS[r.goal])}, treats:0, impulse:0, planned:0, wants:0, skipped:0, quizRight:0, quizTotal:0,
      paycheck:PAYCHECK, out:false, intEarned:0, intPaid:0, borrowed:0, autoSaved:0, paidFun:0, missed:0, safety:0, given:0, trades:0, iou:null, toBootcamp:false, skipWhy:'',
      ins:false, insPaid:0, insSaved:0, claims:0, insDecided:false, courses:[], eduSpent:0, eduDisc:0, skips:0, goodBudgets:0, smart:0, hadDebt:false, badges:[],
      units:{idx:0, stk:0}, invIn:0, invOut:0, divs:0, holdRounds:0,
      wb:WB_START, club:false, clubPaid:0, wbAt:-1, parkAt:-1, paydays:0, burnouts:0, wbSpent:0, wbStreak:0, taxPaid:0, hustleSinceTax:0 }; });
  Object.assign(S, { turn:0, round:1, maxRounds:setupRounds, priceLevel:1, gameId:1 + rnd(1e9), lang:LANG, cur:CUR, owners:Array(24).fill(-1), levels:Array(24).fill(0),
    lifeDeck:[], quizDeck:[], log:[], over:false, phase:'busy', tradeCool:{}, hist:[], mkt:newMarket(), fast:Prefs.fast });
  snapHist(0);
  if (!Object.keys(NET.peers).length && NET.role === 'host') NET.role = null;
  GEN++; sendSeats();
  enterGame(); flushState();
  Sound.start();
  toast(() => (L('👋 Welcome to {d}! Everyone starts with {m}. At every Payday you split your paycheck into needs, wants and savings.', {d:`${d.emoji} <b>${tx(d,'name')}</b>`, m:`<b>${money(d.start)}</b>`})), 'gold');
  startTurn();
}
function enterGame(){ $('#setup').classList.add('hidden'); $('#lobby').classList.add('hidden'); $('#ui').classList.remove('hidden');
  W3.ready = false; spawnTokens(); refreshAllTiles(); rotateTip(); updateUI(); focusCam(cur()); worldIntro(); Awake.sync(); }
function resume(){ let d = loadSave(); if (!d) return;
  try { if (d.players.length < 2 || d.players.length > 4) throw new Error('players'); d.players.forEach(normPlayer); d = sanitizeState(d); }      // a damaged save must not break the start screen
  catch(e){ clearSave(); renderSetup(); toast(L('⚠️ The saved game couldn’t be read, so it was removed.'), 'warn', true); return; }
  GEN++; Object.assign(S, d); S.over = false; S.lang = LANG; S.cur = CUR;      // the language and currency chosen on the start screen count
  S.players.forEach(p => { if (p.ctrl === 'remote' && !(NET.peers[p.rid] && NET.peers[p.rid].open)){ p.ctrl = 'cpu'; p.cpu = true; } });
  sendSeats(); enterGame(); flushState();
  toast(() => (L('↻ Welcome back! Round {r}.', {r:S.round})), 'gold');
  if (S.phase === 'manage' && canControl(cur())){ updateUI(); focusCam(cur()); } else { S.phase = 'busy'; startTurn(); } }

/* ---------------- help / log ---------------- */
function showHelp(){ const d = DIFFS[S.phase === 'setup' ? setupDiff : S.diff] || DIFFS.medium;
  return modal({icon:'❓', title:L('How to play Money Moves'), wide:true, body:`
  <p>${L('<b>Goal:</b> finish with the highest <b>score</b> = net worth (cash + fun money + savings + ventures − debt) plus a <b>{m} bonus</b> if your savings reach your personal goal.', {m:money(GOAL_BONUS)})}</p>
  <p>${L('<b>Each turn:</b> roll two dice and move. Pass <b>💵 Payday</b> to get your {m} paycheck and <b>budget it</b>: needs &amp; bills go to your cash, wants to your fun money, and the rest to savings (try 50/30/20). Savings earn <b>5%</b> interest and ventures pay side-hustle income.', {m:money(PAYCHECK)})}</p>
  <p>${L('<b>Ventures</b> (colored tiles): buy them when you land on them. Other players pay you a customer fee when they land there. Own a full set of 3 to double fees — use <b>🤝 Trade</b> in 🏪 Ventures to swap ventures and cash with other players.')}</p>
  <p>${L('<b>Special tiles:</b> 🧠 Money Quiz · 🎲 Life Happens · 🛍️ Impulse Mall (treats from fun money are planned; anything beyond is an impulse buy) · 🏦 Savings Bank (+10%) · 📱 Phone Bill · 🧾 Tax (💝 Give Back on Easy) · 🚨 Overspent → Budget Bootcamp.')}</p>
  <p>${L('<b>😊 Wellbeing:</b> your mood drops a little at every Payday. Spend fun money on activities in 💰 Money (a park day with friends is free; concerts, massages, retreats and a sports club cost money). If it falls to 15 or less you burn out and skip a turn. At the end, every point above 50 adds 2 to your score.')}</p>
  <p>${L('<b>Taxes (Medium &amp; Hard):</b> income tax is taken out of every paycheck, so you budget your net pay. The 🧾 Tax Office taxes the side-hustle income from your ventures.')}</p>
  <p>${L('<b>📈 Stock Market:</b> invest in an index fund (and on Medium and Hard a single stock) under 💰 Money. Prices move every round; landing on the Market tile pays a dividend on your index fund.')}</p>
  <p>${L('<b>Protect &amp; grow:</b> in 💰 Money you can buy 🛡️ insurance (a small premium at every Payday, and big repair bills from Life Happens cost you only the deductible) and take 🎓 courses that raise your paycheck. Smart money moves earn 🏅 badges.')}</p>
  <p><b>${L('Difficulty — {e} {n}:', {e:d.emoji, n:tx(d,'name')})}</b></p><ul class="dfeat">${(LANG === 'de' ? d.de.feats : d.feats).map(f => `<li>${f}</li>`).join('')}</ul>
  <p>${L('<b>Play on several devices:</b> on the host device set a player to <b>📡 Other device</b> and tap Connect. Your friend opens this same page, taps <b>📡 Join a friend’s game</b> and pastes or scans the invite, then sends their reply code back. Same Wi-Fi works without internet; different networks need internet (some strict networks may block it). Each player can pick their own language in the ☰ menu.')}</p>
  <p>${L('<b>Controls:</b> drag to turn the board, pinch or scroll to zoom, tap a tile or a player for details. The camera button switches between following the player and showing the whole board. A question can be pushed down (👁) to look at the board first.')}</p>
  <p>${L('<b>Options:</b> ⚡ Fast mode speeds up moves and closes simple notices by itself. The 🧭 first-game guide points out what to tap the first time; turn it on again on the start screen to replay it.')}</p>
  ${lessonBox(L('Interest here is paid every Payday to keep the game fast. Real savings accounts and loans usually quote yearly rates.'))}
  <p class="credits"><b>${L('Credits.')}</b> ${MUSIC_CREDIT()}<br>${SFX_CREDIT()}<br>${L('3D: A-Frame (MIT). QR codes: qrcode-generator (MIT), jsQR (Apache-2.0).')}</p>`}); }
function showLog(){ return modal({icon:'📜', title:L('Game log'), body:`<div class="loglist">${S.log.slice().reverse().map(l => `<div>${esc(logText(l))}</div>`).join('') || L('Nothing yet.')}</div>`}); }

/* ---------------- 🏅 trophy case (badges earned on this device) ---------------- */
function showTrophies(){
  const t = trophies(), got = BADGES.filter(b => t[b.id] && t[b.id].n > 0).length;
  const lvlTag = b => b.only === 0 ? L('Easy only') : b.only === 2 ? L('Hard only') : b.lvl ? L('Medium & Hard') : '';
  return modal({icon:'🏅', title:L('Badges'), wide:true, body:`<p>${L('{k} of {t} badges collected on this device.', {k:`<b>${got}</b>`, t:BADGES.length})}</p>
    <div class="tgrid">${BADGES.map(b => { const e = t[b.id], has = e && e.n > 0;
      return `<div class="tb ${has ? '' : 'lock'}"><div class="te">${b.e}</div><div class="tn">${tx(b,'name')}${has && e.n > 1 ? ` ×${e.n}` : ''}</div>
        <div>${tx(b,'how')}</div>${lvlTag(b) ? `<div class="tl">${lvlTag(b)}</div>` : ''}${has ? `<div class="tw">${esc((e.who || []).join(', '))}</div>` : ''}</div>`; }).join('')}</div>`}); }

/* ---------------- installable app (web build only) ---------------- */
let installPrompt = null;
const isStandalone = () => window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function setupPWA(){
  if (!BUILD.pwa || !/^https?:/.test(location.protocol)) return;
  $('#offlineLink').classList.remove('hidden');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => {
    // after things settle, fetch the music once so the installed app has it offline too (not with data saver or on a slow connection)
    const net = navigator.connection || {}; if (net.saveData || /2g|3g/.test(net.effectiveType || '')) return;
    setTimeout(() => { if (navigator.onLine && BUILD.audioFiles) Object.values(BUILD.audioFiles).forEach(u => fetch(u).catch(() => {})); }, 15000);
  }).catch(() => {});
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('#bInstall').classList.remove('hidden'); });
  window.addEventListener('appinstalled', () => { installPrompt = null; $('#bInstall').classList.add('hidden'); toast(L('📲 Money Moves is installed!'), 'good', true); });
  if (isIOS() && !isStandalone()) $('#bInstall').classList.remove('hidden');
  $('#bInstall').onclick = async () => {
    if (installPrompt){ installPrompt.prompt(); try { await installPrompt.userChoice; } catch(e){} installPrompt = null; $('#bInstall').classList.add('hidden'); return; }
    modal({icon:'📲', title:L('Install Money Moves'), body:`<p>${L('On iPhone or iPad: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.')}</p><p>${L('On Android or a computer: open the browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.')}</p>${lessonBox(L('Once installed, Money Moves opens like an app and works without internet.'))}`});
  };
}

/* ---------------- boot ---------------- */
function boot(){
  applyStatic(); $('#dmore').open = !isPhone(); document.querySelectorAll('[data-icon]').forEach(b => { b.innerHTML = ICON[b.dataset.icon]; });
  buildBoard();
  $('#len').querySelectorAll('button').forEach(b => b.onclick = () => { setupRounds = +b.dataset.r; renderSetup(); });
  $('#diff').querySelectorAll('button').forEach(b => b.onclick = () => { setupDiff = b.dataset.d; renderSetup(); });
  $('#langSeg').querySelectorAll('button').forEach(b => b.onclick = () => applyLocale(b.dataset.lang, b.dataset.lang === 'de' && LANG !== 'de' ? 'EUR' : CUR));
  $('#curSeg').querySelectorAll('button').forEach(b => b.onclick = () => applyLocale(LANG, b.dataset.cur));
  renderSetup();
  $('#bAddP').onclick = () => { if (setupRows.length < 4){ const used = setupRows.map(r=>r.shape); setupRows.push({id:newId(), name:['Robo-Rae','Coin Kid','Buck'][setupRows.length-1] || 'CPU', kind:'cpu', shape:[0,1,2,3].find(s=>!used.includes(s)) ?? 3, goal:3}); renderSetup(); } };
  $('#bStart').onclick = () => { Sound.init(); startGame(); };
  $('#bContinue').onclick = () => { Sound.init(); resume(); };
  $('#bJoin').onclick = () => { Sound.init(); openJoin(); };
  $('#bLeave').onclick = () => leaveToMenu();
  $('#lobbyLang').querySelectorAll('button').forEach(b => b.onclick = () => switchLanguage(b.dataset.lang));
  $('#bBadges').onclick = showTrophies;
  $('#optFast').onclick = () => setFast(!Prefs.fast);
  $('#optGuide').onclick = () => { Guide.setOn(!Guide.active()); renderOptions(); };
  $('#bHow').onclick = showHelp; $('#bHelp').onclick = showHelp; $('#bLog').onclick = showLog;
  let ended = 0;      // the same spot rolls the dice and ends the turn: a double tap must not roll for the next player
  $('#bRoll').onclick = e => { if (!canControl(cur()) || (e.isTrusted && performance.now() - ended < 700)) return; e.currentTarget.disabled = true; act(S.turn, {k:'roll'}); };
  $('#bEnd').onclick = e => { if (!canControl(cur())) return; e.currentTarget.disabled = true; ended = performance.now(); act(S.turn, {k:'end'}); };
  $('#bSkip').onclick = e => { HURRY = true; e.currentTarget.disabled = true; };
  $('#bMoney').onclick = () => { if (canControl(cur())) openMoneyUI(S.turn); };
  $('#bVent').onclick = () => { if (canControl(cur())) openVenturesUI(S.turn, true); };
  $('#bRes').onclick = () => showReport(NET.role !== 'guest');
  $('#bAgain').onclick = () => showSetup();
  $('#mine').onclick = () => { const k = homeSeat(); if (k >= 0) openPlayer(k); };
  $('#tip').onclick = e => e.currentTarget.classList.toggle('open');
  $('#mktChip').onclick = () => { if (modalOpen() || S.phase === 'setup' || !S.players.length) return; const k = homeSeat(); openMoneyUI(k >= 0 ? k : S.turn, 'invest'); };      // one's own shares, not those of whoever is playing
  $('#bSound').onclick = () => { Sound.init(); openSoundSettings(); };
  $('#bSoundSetup').onclick = () => { Sound.init(); openSoundSettings(); };
  updateSoundIcon();
  $('#bCam').onclick = e => { autoCam = !autoCam; e.currentTarget.classList.toggle('on', autoCam); e.currentTarget.setAttribute('aria-pressed', autoCam); const c = CAM(); if (c) c.reset(); if (autoCam) focusCam(cur()); };
  $('#bMenu').onclick = openMenu;
  const sc = document.querySelector('a-scene'), ray = new THREE.Raycaster(); sc.canvas.setAttribute('aria-hidden', 'true');      // everything the board shows is in the cards, dialogs and log as text too
  sc.canvas.addEventListener('pointerup', e => {           // tap a tile -> info card (ignored after a drag)
    if (CAM().drag > 10 || !sc.camera || S.phase === 'setup') return;
    const r = sc.canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left)/r.width*2 - 1, -(e.clientY - r.top)/r.height*2 + 1), sc.camera);
    const hit = ray.intersectObjects(TILE_EL.map(t => t.object3D), true)[0]; let o = hit && hit.object;
    while (o && !(o.el && o.el.dataset && o.el.dataset.tile !== undefined)) o = o.parent;
    if (o) showTileInfo(+o.el.dataset.tile); else $('#info').classList.add('hidden'); });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape'){ if (!$('#scanner').classList.contains('hidden')) $('#scX').click(); else if (modalOpen()) dismissDialog(); else $('#info').classList.add('hidden'); return; }
    if (modalOpen() || S.phase === 'setup' || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest('button, a, input, textarea, select'))) return;      // a focused button does its own thing
    if ((e.key === ' ' || e.key === 'Enter') && S.phase === 'roll' && canControl(cur())){ e.preventDefault(); $('#bRoll').click(); }
    else if ((e.key === 'e' || e.key === 'E') && S.phase === 'manage' && canControl(cur())) $('#bEnd').click(); });
  setInterval(() => { if (S.phase !== 'setup' && !document.hidden) rotateTip(); }, 14000);
  const bye = () => { if (NET.role === 'guest') netSend({t:'bye'}); }; window.addEventListener('beforeunload', bye); window.addEventListener('pagehide', bye);      // phones often skip beforeunload
  window.addEventListener('beforeunload', e => { if (NET.role === 'host' && Object.keys(NET.peers).length && S.phase !== 'setup' && !S.over){ e.preventDefault(); e.returnValue = ''; } });      // friends are connected to this page
  Layout.init(); Awake.init(); Back.init();
  if (sc.renderStarted) Pace.start(sc); else sc.addEventListener('renderstart', () => Pace.start(sc), {once:true});
  setupPWA();
  const h = location.hash.match(/join=(MM1z?\.[A-Za-z0-9_-]+)/);
  if (h){ try { history.replaceState(null, '', location.pathname + location.search); } catch(e){} openJoin(h[1]); }
  window.MoneyMoves = { S, NET, startGame, act, Sound, L, applyLocale, refresh:() => { refreshAllTiles(); updateUI(); }, fx:playFx, W3, Town, Pace, Layout, Q, cam:CAM };   // handy for debugging & tests
  const splash = $('#splash'); if (splash){ splash.classList.add('gone'); setTimeout(() => splash.remove(), 500); }
}
/* ---------------- menu ---------------- */
const canFull = () => !!document.fullscreenEnabled && !isStandalone();
function toggleFull(){ try { const r = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({navigationUI:'hide'}); if (r && r.catch) r.catch(() => {}); } catch(e){} }
async function openMenu(){
  if (modalOpen()) return;
  const guest = NET.role === 'guest', seg = (id, items) => `<div class="mini-segs" id="${id}">${items.map(([v, name, on]) => `<button data-v="${v}" class="${on ? 'sel' : ''}" aria-pressed="${!!on}">${name}</button>`).join('')}</div>`;
  const onOff = (id, on) => seg(id, [['0', L('Off'), !on], ['1', L('On'), on]]);
  const r = await modal({icon:'☰', title:L('Menu'), dismiss:'no', body:`
    <div class="menu"><button class="btn" data-go="help">❓ ${L('Rules')}</button><button class="btn" data-go="log">📜 ${L('Game log')}</button>
      <button class="btn" data-go="sound">🎵 ${L('Sound')}</button><button class="btn" data-go="badges">🏅 ${L('Badges')}</button>${canFull() ? `<button class="btn full" data-go="full">⛶ ${document.fullscreenElement ? L('Leave full screen') : L('Full screen')}</button>` : ''}</div>
    <div class="optrow"><b>🌐 ${L('Language')}</b>${seg('mLang', [['en', 'English', LANG === 'en'], ['de', 'Deutsch', LANG === 'de']])}</div>
    ${guest ? '' : `<div class="optrow"><b>⚡ ${L('Fast mode')}</b>${onOff('mFast', S.fast)}</div>`}
    ${canBuzz() ? `<div class="optrow"><b>📳 ${L('Vibration')}</b>${onOff('mBuzz', Prefs.buzz)}</div>` : ''}
    <p class="muted tight">${guest ? L('You’re playing on the host’s game. Leaving hands your seat to a CPU.') : L('Your game auto-saves after every turn.') + (NET.role === 'host' ? ' ' + L('Connected devices go back to the lobby.') : '')}</p>`,
    buttons:[{label:guest ? L('🚪 Leave game') : L('🆕 New game'), value:'leave', kind:'danger'}, {label:L('Keep playing'), value:'no', kind:'primary'}],
    onRender:(sheet, done) => { const on = (id, fn) => sheet.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { fn(b.dataset.v); done('no'); });
      on('mLang', v => switchLanguage(v)); on('mFast', v => setFast(v === '1')); on('mBuzz', v => { Prefs.buzz = v === '1'; savePrefs(); buzz(40); });
      sheet.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.dataset.go === 'full') toggleFull(); done(b.dataset.go); }); }});
  if (r === 'help') showHelp(); else if (r === 'log') showLog(); else if (r === 'sound') openSoundSettings(); else if (r === 'badges') showTrophies();
  else if (r === 'leave'){ if (guest) return leaveToMenu(); if (!S.over) save(); showSetup(); }
}
document.addEventListener('DOMContentLoaded', () => { const sc = document.querySelector('a-scene'); if (sc.hasLoaded) boot(); else sc.addEventListener('loaded', boot); });
