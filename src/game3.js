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
const goalAmt = (g, rounds = setupRounds) => Math.round(g.amount*rounds/20/10)*10;   // goals scale with game length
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
  const at = document.activeElement, typing = at && at.matches('#srows [data-act=name]') ? {id:(setupRows[+at.closest('.srow').dataset.k] || {}).id, a:at.selectionStart, b:at.selectionEnd} : null;      // a friend may join while a name is being typed
  $('#srows').innerHTML = setupRows.map((r,k) => { const friend = r.kind === 'remote' && (peerAt(r.id) || NET.seats[r.id]);
    const conn = r.kind !== 'remote' ? '' : `<div class="conn">${peerAt(r.id) ? `<span class="ok">${L('✓ Connected')}</span>` : friend ? `<span class="warn-t">${L('💤 Not answering right now')}</span>`
        : `<button class="btn gold sm" data-act="connect">${L('📡 Invite')}</button><span class="muted">${L('Waiting for a friend')}</span>`}</div>`;
    return `<div class="srow" data-k="${k}">
    <button class="shape-btn" style="background:${COLORS[k]}" data-act="shape" title="${L('Change token')}">${SHAPES[r.shape].icon}</button>
    <input value="${esc(r.name)}" maxlength="14" data-act="name" ${friend ? 'readonly' : ''} aria-label="${L('Player {k} name', {k:k+1})}">
    <select data-act="kind" aria-label="${L('Player type')}"><option value="local" ${r.kind==='local'?'selected':''}>${L('Human (here)')}</option><option value="cpu" ${r.kind==='cpu'?'selected':''}>CPU</option><option value="remote" ${r.kind==='remote'?'selected':''}>${L('📡 Other device')}</option></select>
    <select class="goal" data-act="goal" aria-label="${L('Savings goal')}">${GOALS.map((g,n) => `<option value="${n}" ${n===r.goal?'selected':''}>${g.emoji} ${goalName(g)} (${money(goalAmt(g))})</option>`).join('')}</select>
    <button class="icon-btn" data-act="del" ${setupRows.length<=2?'disabled':''} aria-label="${L('Remove player')}">✕</button>${conn}</div>`; }).join('');
  $('#bAddP').classList.toggle('hidden', setupRows.length >= 4);
  $('#srows').querySelectorAll('.srow').forEach(row => { const k = +row.dataset.k, r = setupRows[k];
    row.querySelector('[data-act=shape]').onclick = () => { r.shape = (r.shape + 1) % SHAPES.length; renderSetup(); };
    row.querySelector('[data-act=name]').oninput = e => { r.name = e.target.value; sendLobby(); };
    row.querySelector('[data-act=kind]').onchange = e => { const was = r.kind; r.kind = e.target.value;
      if (was === 'remote'){ dropFriend(r.id); r.id = newId(); r.name = r.kind === 'cpu' ? (r.was && r.was.name) || 'Penny Bot' : defaultName(k); }
      if (r.kind === 'remote'){ if (was === 'cpu') r.was = {name:r.name}; r.name = L('Friend'); } renderSetup(); if (r.kind === 'remote') openFriends(); };
    row.querySelector('[data-act=goal]').onchange = e => { r.goal = +e.target.value; sendLobby(); };
    row.querySelector('[data-act=del]').onclick = () => { if (r.kind === 'remote') dropFriend(r.id); setupRows.splice(k,1); renderSetup(); };
    const c = row.querySelector('[data-act=connect]'); if (c) c.onclick = () => openFriends(); });
  if (typing){ const k = setupRows.findIndex(r => r.id === typing.id), i = k >= 0 && $('#srows').children[k].querySelector('[data-act=name]'); if (i){ i.focus({preventScroll:true}); try { i.setSelectionRange(typing.a, typing.b); } catch(e){} } }
  $('#diff').querySelectorAll('button').forEach(b => { const d = DIFFS[b.dataset.d]; b.innerHTML = `${d.emoji} ${tx(d,'name')}<small>${tx(d,'sub')}</small>`; b.classList.toggle('sel', b.dataset.d === setupDiff); });
  $('#len').querySelectorAll('button').forEach(b => { const r = +b.dataset.r; b.innerHTML = `${r === 12 ? L('Quick') : r === 20 ? L('Standard') : L('Long')}<small>${L('{r} rounds', {r})}</small>`; b.classList.toggle('sel', r === setupRounds); });
  const dd = DIFFS[setupDiff];
  $('#dsum').innerHTML = `${L('Starting cash: {m}', {m:money(dd.start)})} · <u>${L('What’s included')}</u>`;
  $('#dfeat').innerHTML = (LANG === 'de' ? dd.de.feats : dd.feats).map(f => `<li>${f}</li>`).join('');
  $('#langSeg').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.lang === LANG));
  $('#curSeg').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.cur === CUR));
  const sv = loadSave(); const bc = $('#bContinue');
  bc.classList.toggle('hidden', !sv); if (sv){ const w = sv.players.filter(p => p && p.ctrl === 'remote').map(p => esc(String(p.name))); bc.innerHTML = `${L('↻ Continue')}<small>${L('Round {r} · {d}', {r:Math.max(1, Math.floor(+sv.round) || 1), d:tx(DIFFS[sv.diff] || DIFFS.medium, 'name')})}${w.length ? ' · ' + L('with {names}', {names:w.join(', ')}) : ''}</small>`; }
  const lg = NET.role ? null : lastGame(), bb = $('#bBack'); bb.classList.toggle('hidden', !lg); if (lg) setHtml(bb, L('📡 Back to {n}’s game', {n:esc(cleanName(lg.host))}));
  document.querySelectorAll('#setup .segs button, #setup .mini-segs button').forEach(b => b.setAttribute('aria-pressed', b.classList.contains('sel')));
  sendLobby();
}
function showSetup(){ GEN++; HURRY = false; Guide.hide(); dropDialog(); $('#toasts').textContent = ''; for (const [, pd] of NET.pending) pd.res(defaultAnswer(pd.opts)); NET.pending.clear(); NET.panelOpen = {}; NET.sub = '';
  S.phase = 'setup'; S.over = false; if (NET.role === 'host') backToRows(); $('#setup').classList.remove('hidden'); $('#ui').classList.add('hidden'); $('#info').classList.add('hidden'); renderSetup(); $('#setup .setup-card').scrollTop = 0; Awake.sync(); Layout.measure(); }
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
  const missing = setupRows.filter(r => r.kind === 'remote' && !peerAt(r.id));
  if (missing.length){
    const r = await modal({icon:'📡', title:L('Not everyone is here'), body:`<p>${L('Still missing: {names}.', {names:missing.map(m => `<b>${esc(m.name)}</b>`).join(', ')})}</p><p>${Room.on ? L('You can start anyway. They can still join with the same code; until then a CPU plays for them.') : L('You can start anyway, with a CPU in their seat. Tap 📡 during the game to connect them later.')}</p>`,
      buttons:[{label:L('Wait'), value:'wait'}, {label:L('Start anyway'), value:'go', kind:'primary'}]});
    if (r !== 'go') return;
  }
  const host = setupRows.find(r => r.kind === 'local'); if (host) keepName(host.name.trim());
  S.diff = setupDiff;
  const names = new Set(), d = D();
  S.players = setupRows.map((r,k) => { let name = (r.name || '').trim() || defaultName(k); while (names.has(name)) name += '+'; names.add(name);
    const off = missing.includes(r);
    return { name, ctrl:r.kind, rid:r.id, cpu:r.kind === 'cpu' || off, away:off, color:COLORS[k], shape:SHAPES[r.shape].id, pos:0, cash:d.start, savings:0, funMoney:0, debt:0, credit:650,
      budget: r.kind === 'cpu' ? {save:[20,30,25][k % 3], fun:20} : {save:20, fun:30}, askBudget: r.kind !== 'cpu',
      skip:0, goal:{...GOALS[r.goal], amount:goalAmt(GOALS[r.goal])}, treats:0, impulse:0, planned:0, wants:0, skipped:0, quizRight:0, quizTotal:0,
      paycheck:PAYCHECK, out:false, intEarned:0, intPaid:0, borrowed:0, autoSaved:0, paidFun:0, missed:0, safety:0, given:0, trades:0, iou:null, toBootcamp:false, skipWhy:'',
      ins:false, insPaid:0, insSaved:0, claims:0, insDecided:false, courses:[], eduSpent:0, eduDisc:0, skips:0, goodBudgets:0, smart:0, hadDebt:false, badges:[],
      units:{idx:0, stk:0}, invIn:0, invOut:0, divs:0, holdRounds:0,
      wb:WB_START, club:false, clubPaid:0, wbAt:-1, parkAt:-1, paydays:0, burnouts:0, wbSpent:0, wbStreak:0, taxPaid:0, hustleSinceTax:0 }; });
  Object.assign(S, { turn:0, round:1, maxRounds:setupRounds, priceLevel:1, gameId:1 + rnd(1e9), lang:LANG, cur:CUR, owners:Array(24).fill(-1), levels:Array(24).fill(0),
    lifeDeck:[], quizDeck:[], log:[], over:false, phase:'busy', tradeCool:{}, hist:[], mkt:newMarket(), fast:Prefs.fast });
  snapHist(0);
  if (NET.role === 'host' && !Room.on && !openPeers().length && !missing.length) NET.role = null;
  NET.away = {}; missing.forEach(r => { NET.away[r.id] = {t:performance.now(), told:true, room:Room.on}; }); NET.sub = ''; NET.turn = ''; NET.acted = 0;
  Object.keys(NET.seats).forEach(rid => { if (!setupRows.some(r => r.id === rid && r.kind === 'remote')) delete NET.seats[rid]; }); keepRoom();
  GEN++; openPeers().forEach(hello);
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
  const friends = reseat(); enterGame(); flushState(); offerRest();
  toast(() => (L('↻ Welcome back! Round {r}.', {r:S.round})), 'gold');
  const gone = friends.filter(p => p.away); if (gone.length && Room.on) toast(L('📡 Waiting for {names}. The game code is {c}.', {names:gone.map(p => B(p.name)).join(', '), c:`<b>${showCode(Room.code)}</b>`}), '', true);
  const p = cur(); if (S.phase === 'manage' && p && !p.out){ updateUI(); focusCam(p); if (p.cpu) playFor(S.turn); } else { S.phase = 'busy'; startTurn(); } }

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
  <p>${canRoom() ? L('<b>Play on several devices:</b> tap <b>📡 Invite friends</b>. They scan the QR code or type the game code, enter a name and they’re in, also while the game is running. Whoever loses the connection gets the seat back. Without internet, devices on the same Wi-Fi can connect directly by scanning each other’s QR code. Everyone picks their own language in the ☰ menu.')
    : L('<b>Play on several devices:</b> tap <b>📡 Invite friends</b>. Your friend opens this same page, taps <b>Join a game</b> and scans your QR code; then you scan theirs. Same Wi-Fi works without internet; different networks need internet (some strict networks may block it). Everyone picks their own language in the ☰ menu.')}</p>
  ${canRoom() ? `<p class="muted">${L('Online games connect the devices through a small meeting point at Cloudflare in the EU. The messages are encrypted and nothing about the game is stored there.')}</p>` : ''}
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
  $('#bInvite').onclick = () => { Sound.init(); openFriends(); };
  $('#bJoin').onclick = () => { Sound.init(); openJoin(); };
  $('#bBack').onclick = () => { Sound.init(); const r = lastGame(); if (r) rejoin(r); };
  $('#netChip').onclick = () => { if (!modalOpen()) openFriends(); };
  $('#bStep').onclick = e => { e.currentTarget.blur(); stepIn(); };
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
  window.addEventListener('beforeunload', e => { if (NET.role === 'host' && openPeers().length && S.phase !== 'setup' && !S.over){ e.preventDefault(); e.returnValue = ''; } });      // friends are connected to this page
  Layout.init(); Awake.init(); Back.init();
  if (sc.renderStarted) Pace.start(sc); else sc.addEventListener('renderstart', () => Pace.start(sc), {once:true});
  setupPWA();
  window.MoneyMoves = { S, NET, Room, TM, startGame, act, Sound, L, applyLocale, refresh:() => { refreshAllTiles(); updateUI(); }, fx:playFx, W3, Town, Pace, Layout, Q, cam:CAM };   // handy for debugging & tests
  netInit();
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
      <button class="btn" data-go="sound">🎵 ${L('Sound')}</button><button class="btn" data-go="badges">🏅 ${L('Badges')}</button>
      <button class="btn ${canFull() ? '' : 'full'}" data-go="friends">📡 ${L('Friends')}</button>${canFull() ? `<button class="btn" data-go="full">⛶ ${document.fullscreenElement ? L('Leave full screen') : L('Full screen')}</button>` : ''}</div>
    <div class="optrow"><b>🌐 ${L('Language')}</b>${seg('mLang', [['en', 'English', LANG === 'en'], ['de', 'Deutsch', LANG === 'de']])}</div>
    ${guest ? '' : `<div class="optrow"><b>⚡ ${L('Fast mode')}</b>${onOff('mFast', S.fast)}</div>`}
    ${canBuzz() ? `<div class="optrow"><b>📳 ${L('Vibration')}</b>${onOff('mBuzz', Prefs.buzz)}</div>` : ''}
    <p class="muted tight">${guest ? L('This is {n}’s game. If you leave, a CPU plays for you until you come back.', {n:esc(NET.me && NET.me.host || L('Host'))}) : L('Your game auto-saves after every turn.') + (NET.role === 'host' ? ' ' + L('Connected devices go back to the lobby.') : '')}</p>`,
    buttons:[{label:guest ? L('🚪 Leave game') : L('🆕 New game'), value:'leave', kind:'danger'}, {label:L('Keep playing'), value:'no', kind:'primary'}],
    onRender:(sheet, done) => { const on = (id, fn) => sheet.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { fn(b.dataset.v); done('no'); });
      on('mLang', v => switchLanguage(v)); on('mFast', v => setFast(v === '1')); on('mBuzz', v => { Prefs.buzz = v === '1'; savePrefs(); buzz(40); });
      sheet.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.dataset.go === 'full') toggleFull(); done(b.dataset.go); }); }});
  if (r === 'help') showHelp(); else if (r === 'log') showLog(); else if (r === 'sound') openSoundSettings(); else if (r === 'badges') showTrophies(); else if (r === 'friends') openFriends();
  else if (r === 'leave'){ if (guest) return leaveToMenu(); if (!S.over) save(); showSetup(); }
}
document.addEventListener('DOMContentLoaded', () => { const sc = document.querySelector('a-scene'); if (sc.hasLoaded) boot(); else sc.addEventListener('loaded', boot); });
