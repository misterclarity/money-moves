/* ---------------- trading ----------------
   Offer: {from, to, give:{v:[tiles], c:cash}, get:{v:[tiles], c:cash}} — "give" goes from → to, "get" goes to → from.
   A venture keeps its ⭐ upgrades when it changes hands. */
function tradeable(pi){ return owned(pi); }
function cleanOffer(o){ const side = x => ({v:[...new Set((x && Array.isArray(x.v) ? x.v : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 24))], c:Math.max(0, Math.floor(+(x && x.c) || 0))});
  return {from:Math.floor(+o.from), to:Math.floor(+o.to), give:side(o.give), get:side(o.get)}; }
function offerProblem(o){
  const A = S.players[o.from], Bp = S.players[o.to];
  if (!A || !Bp || o.from === o.to || A.out || Bp.out) return L('That player can’t trade right now.');
  if (!o.give.v.length && !o.get.v.length && !o.give.c && !o.get.c) return L('The offer is empty.');
  if (o.give.v.some(i => S.owners[i] !== o.from || !tradeable(o.from).includes(i))) return L('Some ventures in the offer can’t be traded any more.');
  if (o.get.v.some(i => S.owners[i] !== o.to || !tradeable(o.to).includes(i))) return L('Some ventures in the offer can’t be traded any more.');
  if (o.give.c > A.cash) return L('{n} doesn’t have enough cash for this offer.', {n:esc(A.name)});
  if (o.get.c > Bp.cash) return L('{n} doesn’t have enough cash for this offer.', {n:esc(Bp.name)});
  return ''; }
/** how much a CPU values a venture when gaining or giving it away (set progress matters) */
function ventureWorth(pi, i, gaining){ const mine = setTiles(TILES[i].g).filter(j => S.owners[j] === pi).length; let w = assetValue(i);
  if (gaining){ if (mine === 2) w *= 1.8; else if (mine === 1) w *= 1.25; }
  else { if (mine === 3) w *= 2.2; else if (mine === 2) w *= 1.5; }
  return w; }
function cpuAccepts(o){ const me = o.to;
  const gainV = o.give.v.reduce((s,i) => s + ventureWorth(me, i, true), 0) + o.give.c;
  const lossV = o.get.v.reduce((s,i) => s + ventureWorth(me, i, false), 0) + o.get.c;
  const completes = o.get.v.some(i => setTiles(TILES[i].g).every(j => S.owners[j] === o.from || o.get.v.includes(j)));
  return gainV >= lossV*(completes ? 1.5 : 1.1) + 5 && S.players[me].cash - o.get.c >= 30; }
function offerSide(side){ const items = side.v.map(i => `${TILES[i].emoji} ${tname(i)}${'⭐'.repeat(S.levels[i])} <span class="muted">${money(assetValue(i))}</span>`); if (side.c) items.push(`💵 ${money(side.c)}`);
  return items.length ? items.join('<br>') : `<span class="muted">${L('nothing')}</span>`; }
function offerHtml(o, viewer){
  const A = S.players[o.from], Bp = S.players[o.to];
  const left = viewer === o.to ? L('You get') : L('{n} gives', {n:esc(A.name)}), right = viewer === o.to ? L('You give') : L('{n} gives', {n:esc(Bp.name)});
  return `<div class="offer"><div><h3>${left}</h3>${offerSide(o.give)}</div><div class="arrow">⇄</div><div><h3>${right}</h3>${offerSide(o.get)}</div></div>`; }
function executeTrade(o){
  if (o.give.c > 0 || o.give.v.length) fx('coins', {from:{pi:o.from}, to:{pi:o.to}, n:3});
  if (o.get.c > 0 || o.get.v.length) setTimeout(() => fx('coins', {from:{pi:o.to}, to:{pi:o.from}, n:3}), 350);
  const A = S.players[o.from], Bp = S.players[o.to];
  o.give.v.forEach(i => S.owners[i] = o.to); o.get.v.forEach(i => S.owners[i] = o.from);
  A.cash += o.get.c - o.give.c; Bp.cash += o.give.c - o.get.c; A.trades++; Bp.trades++;
  const groups = new Set([...o.give.v, ...o.get.v].map(i => TILES[i].g)); groups.forEach(g => { refreshSet(g); });
  groups.forEach(g => { [o.from, o.to].forEach(pi => { if (ownsSet(pi, g)) announceSet(S.players[pi], g); }); });
  log(() => (L('{a} and {b} traded: {x} ⇄ {y}.', {a:A.name, b:Bp.name, x:offerSide(o.give).replace(/<[^>]+>/g,' ').replace(/\s+/g,' '), y:offerSide(o.get).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')}))); }
let tradeBusy = -1;          // the game generation a trade is running in (a new game frees it)
const MAX_COUNTERS = 2;
/** the same deal seen from the other side, for a counter-offer */
const flipOffer = o => ({from:o.to, to:o.from, give:{v:[...o.get.v], c:o.get.c}, get:{v:[...o.give.v], c:o.give.c}});
/** a CPU that would say no asks for more cash instead (if the other player has it) */
function cpuCounter(o){ const me = o.to;
  const gainV = o.give.v.reduce((s,i) => s + ventureWorth(me, i, true), 0) + o.give.c;
  const lossV = o.get.v.reduce((s,i) => s + ventureWorth(me, i, false), 0) + o.get.c;
  const completes = o.get.v.some(i => setTiles(TILES[i].g).every(j => S.owners[j] === o.from || o.get.v.includes(j)));
  const need = Math.ceil((lossV*(completes ? 1.5 : 1.1) + 5 - gainV)/10)*10;
  if (need <= 0 || need > 400 || o.give.c + need > S.players[o.from].cash || S.players[me].cash - o.get.c < 30) return null;
  const c = flipOffer(o); c.get.c += need; return c; }
/** Run a trade: the receiver accepts, declines or makes a counter-offer (up to MAX_COUNTERS times). */
async function runTrade(raw){
  if (tradeBusy === GEN) return false;
  let o = cleanOffer(raw);
  if (offerProblem(o)){ toast(() => '🤝 ' + offerProblem(o), 'warn'); return false; }
  tradeBusy = GEN;
  const prev = S.phase;
  S.phase = 'busy'; updateUI(); flushState();
  toast(() => L('🤝 {a} offers {b} a trade…', {a:B(S.players[o.from].name), b:B(S.players[o.to].name)}));
  let yes = false;
  try {
    for (let round = 0; ; round++){
      const A = S.players[o.from], Bp = S.players[o.to], canCounter = round < MAX_COUNTERS;
      let r;
      if (Bp.cpu){ await sleep(1000); r = cpuAccepts(o) ? 'yes' : 'no';
        if (r === 'no' && canCounter){ const c = cpuCounter(o); if (c){ r = 'counter'; o.next = c; } } }
      else {
        const sameDevice = Bp.ctrl === 'local' && A.ctrl === 'local' && NET.role !== 'guest';
        r = await ask(Bp, () => ({icon:'🤝', title: round ? L('Counter-offer from {n}', {n:esc(A.name)}) : L('Trade offer from {n}', {n:esc(A.name)}),
          body:`${sameDevice ? `<div class="warnbox">${L('📱 Pass the device to {n}.', {n:`<b>${esc(Bp.name)}</b>`})}</div>` : ''}${offerHtml(o, o.to)}
            <div class="kv"><span>${L('Your cash')}</span><b>${money(Bp.cash)}</b></div>${lessonBox(pick(LESSON.trade))}`,
          buttons:[{label:L('✅ Accept'), value:'yes', kind:'primary'}, ...(canCounter ? [{label:L('🔁 Counter-offer'), value:'counter', kind:'gold'}] : []), {label:L('❌ Decline'), value:'no'}], dflt:'no'}));
        if (r === 'counter'){ const v = await ask(Bp, {panel:'counter', offer:flipOffer(o)});
          const c = v && typeof v === 'object' ? cleanOffer({...v, from:o.to, to:o.from}) : null;
          if (c && !offerProblem(c)) o.next = c; else { round--; continue; } }      // cancelled: back to the offer
      }
      if (r === 'counter' && o.next){ const c = o.next; delete o.next; o = c;
        toast(() => L('🔁 {a} made a counter-offer to {b}.', {a:B(S.players[o.from].name), b:B(S.players[o.to].name)})); continue; }
      yes = r === 'yes' && !offerProblem(o);
      if (yes){ executeTrade(o); Sound.buy(); toast(() => L('🤝 {b} accepted {a}’s trade!', {a:esc(A.name), b:B(Bp.name)}), 'good'); }
      else toast(() => L('🤝 {b} declined the trade.', {b:B(Bp.name)}));
      break;
    }
  } finally { tradeBusy = -1; }
  if (S.phase === 'busy' && prev !== 'busy') S.phase = prev;
  updateUI(); save(); flushState();
  return yes;
}
/** CPU tries to buy the last venture it needs for a set (at most once per turn, not the same target too often) */
async function cpuMaybeTrade(p){
  if (Math.random() > .45) return; const pi = pidx(p);
  for (const g of Object.keys(GROUPS)){
    const st = setTiles(g), mine = st.filter(j => S.owners[j] === pi); if (mine.length !== 2) continue;
    const j = st.find(x => S.owners[x] !== pi), o = S.owners[j];
    if (o < 0 || S.players[o].out || !tradeable(o).includes(j)) continue;
    const key = pi + '-' + j; if ((S.tradeCool[key] || 0) > S.round) continue;
    const offer = Math.round(assetValue(j)*(1.55 + Math.random()*.35)/10)*10;
    if (p.debt > 0 || p.cash + p.savings - offer < 80) continue;
    if (p.cash < offer){ const w = offer - p.cash; p.savings -= w; p.cash += w; }
    S.tradeCool[key] = S.round + 3;
    await runTrade({from:pi, to:o, give:{v:[], c:offer}, get:{v:[j], c:0}});
    return;
  }
}
/** Trade editor. counter = an offer (from = this player) to edit and return as a counter-offer. */
function openTradeUI(pi, counter=null){
  const me = S.players[pi]; const others = counter ? [counter.to] : S.players.map((x,k) => k).filter(k => k !== pi && !S.players[k].out);
  if (!others.length || !S.players[others[0]]) return Promise.resolve();
  let to = others[0]; const give = new Set(counter ? counter.give.v : []), get = new Set(counter ? counter.get.v : []);
  let giveC = counter ? counter.give.c : 0, getC = counter ? counter.get.c : 0;
  const render = (sheet, done) => {
    const body = sheet.querySelector('.sheet-body'), other = S.players[to];
    const list = (pidx2, set, key) => { const tv = tradeable(pidx2); return tv.length ? tv.map(i => `<label><input type="checkbox" data-${key}="${i}" ${set.has(i)?'checked':''}>${TILES[i].emoji} ${tname(i)}${'⭐'.repeat(S.levels[i])} <span class="muted">${money(assetValue(i))}</span></label>`).join('') : `<div class="none">${L('No ventures')}</div>`; };
    body.innerHTML = `<div class="partners">${others.map(k => `<button data-to="${k}" class="${k===to?'sel':''}"><span class="dot" style="background:${S.players[k].color}"></span>${esc(S.players[k].name)}</button>`).join('')}</div>
      <div class="tcols">
        <div class="tcol"><h3>${L('You give')}</h3>${list(pi, give, 'g')}<label class="muted" style="display:block;margin-top:6px">💵 ${L('Cash (you have {m})', {m:money(me.cash)})}<input type="number" min="0" step="10" max="${me.cash}" value="${giveC}" id="tGiveC"></label></div>
        <div class="tcol"><h3>${L('{n} gives', {n:esc(other.name)})}</h3>${list(to, get, 'r')}<label class="muted" style="display:block;margin-top:6px">💵 ${L('Cash ({n} has {m})', {n:esc(other.name), m:money(other.cash)})}<input type="number" min="0" step="10" max="${other.cash}" value="${getC}" id="tGetC"></label></div>
      </div>
      <div id="tSum" class="muted" style="font-size:13px"></div>
      <div class="rowb"><button class="btn primary" id="tSend">${counter ? '🔁 ' + L('Send counter-offer') : '📨 ' + L('Send offer')}</button></div>
      ${lessonBox(pick(LESSON.trade))}`;
    const sum = () => { const gv = [...give].reduce((s,i) => s + assetValue(i), 0) + giveC, rv = [...get].reduce((s,i) => s + assetValue(i), 0) + getC;
      body.querySelector('#tSum').innerHTML = L('List value — you give {a}, you get {b}.', {a:money(gv), b:money(rv)});
      body.querySelector('#tSend').disabled = !(give.size || get.size || giveC || getC) || giveC > me.cash || getC > other.cash; };
    body.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { if (counter) return; to = +b.dataset.to; get.clear(); getC = 0; render(sheet, done); });
    body.querySelectorAll('[data-g]').forEach(c => c.onchange = () => { c.checked ? give.add(+c.dataset.g) : give.delete(+c.dataset.g); sum(); });
    body.querySelectorAll('[data-r]').forEach(c => c.onchange = () => { c.checked ? get.add(+c.dataset.r) : get.delete(+c.dataset.r); sum(); });
    body.querySelector('#tGiveC').oninput = e => { giveC = clamp(Math.floor(+e.target.value || 0), 0, 1e6); sum(); };
    body.querySelector('#tGetC').oninput = e => { getC = clamp(Math.floor(+e.target.value || 0), 0, 1e6); sum(); };
    body.querySelector('#tSend').onclick = () => { const offer = {from:pi, to, give:{v:[...give], c:giveC}, get:{v:[...get], c:getC}};
      if (counter) done(offer); else { act(pi, {k:'trade', ...offer}); done('sent'); } };
    sum();
  };
  return modal({icon:'🤝', title: counter ? L('Your counter-offer') : L('Propose a trade'), wide:true, body:'', buttons:[{label:L('Cancel'), value:'cancel'}], onRender:render});
}

/* ---------------- payday budget ---------------- */
const PRESETS = [{k:'50/30/20', save:20, fun:30}, {k:'saver', save:50, fun:10}, {k:'fun', save:10, fun:60}];
function budgetSummary(gross, st){
  const n = 100 - st.save - st.fun, sp = splitPay(gross, st);
  return `<div class="bbar"><i class="n" style="width:${n}%"></i><i class="w" style="width:${st.fun}%"></i><i class="s" style="width:${st.save}%"></i></div>
    <div class="blegend">
      <span class="sw" style="background:#5b8fd6"></span><span>${L('Needs &amp; bills → cash')} <small class="muted">${pct(n/100)}</small></span><b>${money(sp.needs)}</b>
      <span class="sw" style="background:#ff7aa8"></span><span>${L('Wants → fun money')} <small class="muted">${pct(st.fun/100)}</small></span><b>${money(sp.fun)}</b>
      <span class="sw" style="background:var(--good)"></span><span>${L('Savings')} <small class="muted">${pct(st.save/100)}</small></span><b>${money(sp.save)}</b></div>
    ${n < 30 ? `<div class="warnbox">${L('Careful: only {m} left for bills, taxes and surprises.', {m:money(sp.needs)})}</div>` : ''}`;
}
function budgetBlock(gross, st){
  return `<div class="presets">${PRESETS.map(pr => `<button data-pre="${pr.k}">${pr.k === '50/30/20' ? L('⚖️ 50/30/20') : pr.k === 'saver' ? L('🐷 Super saver') : L('🎉 Fun first')}</button>`).join('')}</div>
    <div class="bsum">${budgetSummary(gross, st)}</div>
    <div class="bslider"><label><span>🏦 ${L('Savings')}</span><span class="bv" data-for="save">${pct(st.save/100)}</span></label><input type="range" min="0" max="80" step="5" value="${st.save}" data-b="save" aria-label="${L('Savings')}"></div>
    <div class="bslider"><label><span>🎉 ${L('Wants (fun money)')}</span><span class="bv" data-for="fun">${pct(st.fun/100)}</span></label><input type="range" min="0" max="70" step="5" value="${st.fun}" data-b="fun" aria-label="${L('Wants (fun money)')}"></div>`;
}
/** wire presets and sliders; while dragging only the summary is redrawn, so the slider keeps working */
function bindBudget(root, st, gross, onCommit){
  const sync = () => { root.querySelector('.bsum').innerHTML = budgetSummary(gross, st);
    root.querySelectorAll('input[data-b]').forEach(r => { if (+r.value !== st[r.dataset.b]) r.value = st[r.dataset.b]; });
    root.querySelectorAll('.bv').forEach(x => x.textContent = pct(st[x.dataset.for]/100)); };
  root.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => { const pr = PRESETS.find(x => x.k === b.dataset.pre); st.save = pr.save; st.fun = pr.fun; sync(); if (onCommit) onCommit(); });
  root.querySelectorAll('input[data-b]').forEach(r => {
    r.oninput = e => { const v = +e.target.value; if (r.dataset.b === 'save'){ st.save = v; if (st.save + st.fun > 100) st.fun = 100 - st.save; } else { st.fun = v; if (st.save + st.fun > 100) st.save = 100 - st.fun; } sync(); };
    r.onchange = () => { if (onCommit) onCommit(); }; });
}
function openBudgetUI(pi, gross, tax=0){
  const p = S.players[pi]; const st = {...budgetOf(p)}; let askAgain = p.askBudget !== false;
  gross = +gross || p.paycheck;
  const render = sheet => {
    const body = sheet.querySelector('.sheet-body');
    body.innerHTML = `<p>${tax > 0 ? L('Your paycheck: {g} − {t} income tax = {m} take-home pay. Split it before you spend it!', {g:money(gross + tax), t:money(tax), m:`<b>${money(gross)}</b>`}) : L('Your paycheck: {m}. Split it before you spend it!', {m:`<b>${money(gross)}</b>`})}</p>
      ${budgetBlock(gross, st)}
      <label class="chk"><input type="checkbox" id="bAsk" ${askAgain?'checked':''}> ${L('Ask me every Payday (otherwise this split is used automatically — you can change it any time in 💰 Money)')}</label>
      ${lessonBox(pick(LESSON.budget))}`;
    bindBudget(body, st, gross, null);
    body.querySelector('#bAsk').onchange = e => { askAgain = e.target.checked; };
  };
  return modal({icon:'💵', title:L('Payday budget'), body:'', buttons:[{label:L('✅ Use this budget'), value:'ok', kind:'primary'}], onRender:render, guide:'budget', decision:true})
    .then(() => ({save:st.save, fun:st.fun, ask:askAgain}));
}

/* ---------------- player actions (local, or sent by a guest device) ---------------- */
const ALL = 1e9;
function act(pi, a){ if (!mayAct(pi, a)){ if (NET.role === 'guest' && NET.st !== 'on') toast(L('📡 No connection right now. Try again in a moment.'), 'warn', true); return; } if (NET.role === 'guest'){ netSend({t:'act', a}); return; } applyAct(pi, a); if (PANEL) PANEL.rerender(); }
function applyAct(pi, a){
  const p = S.players[pi]; if (!p || p.out || S.over) return;
  const v = Math.max(0, Math.floor(+a.v || 0)), d = D();
  switch (a.k){
    case 'roll': if (S.turn === pi && S.phase === 'roll') doRoll(); return;
    case 'end': if (S.turn === pi && S.phase === 'manage'){ S.phase = 'busy'; updateUI(); endTurn(); } return;
    case 'trade': if (S.turn === pi && (S.phase === 'roll' || S.phase === 'manage')) runTrade({...a, from:pi}); return;
    case 'budget': { const save = clamp(Math.floor(+a.save || 0), 0, 100); p.budget = {save, fun:clamp(Math.floor(+a.fun || 0), 0, 100 - save)}; if (a.ask !== undefined) p.askBudget = !!a.ask; break; }
    case 'funToCash': { const x = p.funMoney; if (x > 0){ p.funMoney = 0; p.cash += x; log(() => (L('{n} moved {m} of fun money to cash.', {n:p.name, m:money(x)}))); } break; }
    case 'dep': { const x = Math.min(p.cash, v); if (x > 0){ p.cash -= x; p.savings += x; fx('coins', {from:{pi}, to:{piggy:1}, n:clamp(Math.round(x/25), 2, 6), color:'blue'}); Sound.coin(); log(() => (L('{n} deposited {m}.', {n:p.name, m:money(x)}))); } break; }
    case 'wd':  { const x = Math.min(p.savings, v); if (x > 0){ p.savings -= x; p.cash += x; fx('coins', {from:{piggy:1}, to:{pi}, n:clamp(Math.round(x/25), 2, 6)}); log(() => (L('{n} withdrew {m}.', {n:p.name, m:money(x)}))); } break; }
    case 'rep': { const x = Math.min(p.cash, p.debt, v); if (x > 0){ p.cash -= x; p.debt -= x; fx('coins', {from:{pi}, to:{tile:TILES.findIndex(t => t.t === 'bank')}, n:3}); if (p.debt === 0) bumpCredit(p, 10); Sound.good(); log(() => (L('{n} repaid {m}.', {n:p.name, m:money(x)}))); } break; }
    case 'borrow': { if (!d.credit) return; const x = Math.min(v, Math.max(0, creditLimit(p) - p.debt)); if (x > 0){ fx('coins', {from:{tile:TILES.findIndex(t => t.t === 'bank')}, to:{pi}, n:3}); p.debt += x; p.cash += x; p.borrowed += x; bumpCredit(p, -5);
        log(() => (L('{n} borrowed {m}.', {n:p.name, m:money(x)}))); toast(() => (L('💳 {n} borrowed {m} at {r} per Payday.', {n:B(p.name), m:money(x), r:pct(loanRate(p))})), 'warn'); } break; }
    case 'up': upgrade(p, +a.i); break;
    case 'ins': setInsurance(p, !!a.on); break;
    case 'course': takeCourse(p, String(a.id)); break;
    case 'wb': doWellbeing(p, String(a.id)); break;
    case 'club': setClub(p, !!a.on); break;
    case 'inv': { const id = a.id === 'stk' ? 'stk' : 'idx', asset = MARKET.find(x => x.id === id);
      if (a.side === 'sell'){ const x = sellInvest(p, id, v); if (x > 0){ Sound.coin(); fx('coins', {from:{tile:TILES.findIndex(t => t.t === 'market')}, to:{pi}, n:3}); log(() => L('{n} sold {m} of {a}.', {n:p.name, m:money(x), a:tx(asset,'name')})); } }
      else { const x = buyInvest(p, id, v); if (x > 0){ Sound.buy(); fx('coins', {from:{pi}, to:{tile:TILES.findIndex(t => t.t === 'market')}, n:3}); log(() => L('{n} invested {m} in {a}.', {n:p.name, m:money(x), a:tx(asset,'name')})); } }
      break; }
    case 'sell': if (S.owners[+a.i] === pi) sellVenture(p, +a.i); break;
  }
  updateUI(); save();
}
/** may this device do action a for player pi right now? (for guests the host checks again) */
function mayAct(pi, a){ const p = S.players[pi]; return !!p && !p.out && (NET.role === 'guest' ? pi === NET.mySeat && NET.st === 'on' : p.ctrl === 'local') && actAllowed(pi, a); }
function actAllowed(pi, a){ if (S.over) return false;
  if (a.k === 'budget') return true;                 // a player may change their own budget any time
  if (S.turn !== pi) return false;
  if (a.k === 'roll') return S.phase === 'roll'; if (a.k === 'end') return S.phase === 'manage';
  if (a.k === 'trade') return S.phase === 'roll' || S.phase === 'manage';
  return S.phase === 'roll' || S.phase === 'manage' || !!NET.panelOpen[pi]; }

/* ---------------- panels: money & ventures ---------------- */
function openPanel(head, render){ return new Promise(res => {
  modal({...head, body:'', buttons:[{label:L('Done'), value:'ok', kind:'primary'}],
    onRender: (sheet, done) => { PANEL = {rerender: () => sheet.isConnected && render(sheet, done)}; render(sheet, done); } }).then(v => { PANEL = null; res(v); }); }); }

const MONEY_TABS = [['money', '💵', 'Overview'], ['budget', '⚖️', 'Budget'], ['mood', '😊', 'Wellbeing'], ['grow', '🎓', 'Future'], ['invest', '📈', 'Invest']];
const amtButtons = amt => `<div class="amts">${[10, 50, 100, 'All'].map(a => `<button data-a="${a}" class="${a === amt ? 'sel' : ''}" aria-pressed="${a === amt}">${a === 'All' ? L('All') : money(a)}</button>`).join('')}</div>`;
/** 💰 one panel, five tabs. Someone else's money, or one's own between turns, can be looked at but not moved. */
function openMoneyUI(pi, view='money'){
  let amt = 50, st = null, shown = '';
  const render = (sheet, done) => {
    const p = S.players[pi]; if (!p) return; normPlayer(p); const body = sheet.querySelector('.sheet-body');
    let tabs = sheet.querySelector('.tabs');
    if (!tabs){ tabs = document.createElement('div'); tabs.className = 'tabs'; tabs.setAttribute('role', 'tablist'); sheet.classList.add('tabbed'); sheet.querySelector('.sheet-head').after(tabs);
      tabs.innerHTML = MONEY_TABS.map(([id, e, name]) => `<button role="tab" data-tab="${id}"><span aria-hidden="true">${e}</span>${L(name)}</button>`).join('');
      tabs.querySelectorAll('button').forEach(b => b.onclick = () => { view = b.dataset.tab; panelNote(sheet, ''); render(sheet, done); }); }
    tabs.querySelectorAll('button').forEach(b => { const on = b.dataset.tab === view; b.classList.toggle('sel', on); b.setAttribute('aria-selected', on); });
    const ok = mayAct(pi, {k:'dep'}), T2 = {p, d:D(), pi, ok, amt, A:() => amt === 'All' ? ALL : amt, off:x => ok && !x ? '' : 'disabled',
      say:t => panelNote(sheet, t), setAmt:a => { amt = a; render(sheet, done); }, lock:ok ? '' : `<p class="lock">🔒 ${pi === homeSeat() ? L('You can do this on your turn.') : L('This is {n}’s money — you can only look.', {n:esc(p.name)})}</p>`};
    if (view === 'budget' && !st) st = {...budgetOf(p)};
    ({money:tabMoney, budget:(b, t) => tabBudget(b, t, st), mood:tabMood, grow:tabGrow, invest:tabInvest}[view] || tabMoney)(body, T2);
    if (shown !== view){ shown = view; body.scrollTop = 0; }
  };
  return openPanel({icon:'💰', title:L('{p} Money', {p:esc(poss(S.players[pi].name)), n:esc(S.players[pi].name)})}, render);
}
function tabMoney(body, {p, d, pi, ok, amt, A, off, say, setAmt, lock}){
  const tier = creditTier(p.credit), room = d.credit ? Math.max(0, creditLimit(p) - p.debt) : 0;
  body.innerHTML = `
    <div class="kv"><span>💵 ${L('Cash')}</span><b>${money(p.cash)}</b><span>🎉 ${L('Fun money')}</span><b>${money(p.funMoney)}</b>
      <span>🏦 ${L('Savings')} <small>${L('(5% / Payday)')}</small></span><b class="good-t">${money(p.savings)}</b><span>📈 ${L('Invested')}</span><b>${money(investValue(p))}</b>
      ${d.credit ? `<span>💳 ${L('Debt')} <small>(${L('{r} / Payday', {r:pct(tier.rate)})})</small></span><b class="${p.debt ? 'bad-t' : ''}">${money(p.debt)}</b>
      <span>📊 ${L('Credit score')}</span><b>${p.credit} · ${tier.label}</b><span>${L('Can still borrow')}</span><b>${L('{m} of {t}', {m:money(room), t:money(tier.limit)})}</b>
      ${p.debt ? `<span>${L('Next minimum payment')}</span><b>${money(minPayment(p))}</b>` : ''}` : ''}
      <span>${p.goal.emoji} ${L('Goal: {g}', {g:goalName(p.goal)})}</span><b>${money(p.savings)} / ${money(p.goal.amount)}</b></div>
    <div class="gbar tall"><i style="width:${Math.min(100, p.savings/p.goal.amount*100)}%"></i></div>
    <div class="msect">${L('Move money')}</div>${lock}${amtButtons(amt)}
    <div class="mbtns">
      <button class="btn primary" id="mDep" ${off(p.cash <= 0)}>${L('Deposit ➜ 🏦')}</button>
      <button class="btn" id="mWd" ${off(p.savings <= 0)}>${L('🏦 ➜ Withdraw')}</button>
      ${d.credit ? `<button class="btn danger" id="mRep" ${off(p.debt <= 0 || p.cash <= 0)}>${L('Repay debt')}</button>
      <button class="btn" id="mBor" ${off(room <= 0)}>${L('💳 Borrow')}</button>` : ''}
      <button class="btn full" id="mFun" ${off(p.funMoney <= 0)}>${L('🎉 Fun money ➜ cash')}</button></div>
    ${lessonBox(d.credit ? (p.debt > 0 ? L('Debt grows {r} every Payday — paying it off is like earning a guaranteed {r}. Only borrow when what you buy will earn more than the interest.', {r:pct(tier.rate)}) : L('Borrowing builds credit only if you repay on time. Better credit = lower interest and a higher limit.')) : L('Savings are for goals and emergencies. Saving first, then spending what’s left, is how budgets win.'))}`;
  const q = s => body.querySelector(s); body.querySelectorAll('.amts button').forEach(b => b.onclick = () => setAmt(b.dataset.a === 'All' ? 'All' : +b.dataset.a));
  q('#mDep').onclick = () => { say(L('Deposited {m}. 🌱', {m:money(Math.min(p.cash, A()))})); act(pi, {k:'dep', v:A()}); };
  q('#mWd').onclick = () => { say(L('Withdrew {m}. Use it wisely!', {m:money(Math.min(p.savings, A()))})); act(pi, {k:'wd', v:A()}); };
  q('#mFun').onclick = () => { say(L('Moved {m} of fun money to cash.', {m:money(p.funMoney)})); act(pi, {k:'funToCash'}); };
  if (d.credit){ q('#mRep').onclick = () => { say(L('Repaid {m}. 💪', {m:money(Math.min(p.cash, p.debt, A()))})); act(pi, {k:'rep', v:A()}); };
    q('#mBor').onclick = () => { const x = Math.min(A(), room); say(L('Borrowed {m} at {r} per Payday.', {m:money(x), r:pct(tier.rate)})); act(pi, {k:'borrow', v:x}); }; } }
function tabBudget(body, {p, d, pi, say}, st){
  const mine = mayAct(pi, {k:'budget'});      // one's own budget can be changed at any time
  body.innerHTML = `<p class="tight">${d.tax ? L('How your {m} take-home pay is split at the next Payday:', {m:`<b>${money(netPay(p))}</b>`}) : L('How your {m} paycheck is split at the next Payday:', {m:`<b>${money(p.paycheck)}</b>`})}</p>
    <fieldset id="mBudget" ${mine ? '' : 'disabled'}>${budgetBlock(netPay(p), st)}
    <label class="chk"><input type="checkbox" id="mAsk" ${p.askBudget !== false ? 'checked' : ''}> ${L('Ask me at every Payday')}</label></fieldset>${lessonBox(pick(LESSON.budget))}`;
  bindBudget(body.querySelector('#mBudget'), st, netPay(p), () => { say(L('Budget saved: {s}% savings, {f}% fun money.', {s:st.save, f:st.fun})); act(pi, {k:'budget', save:st.save, fun:st.fun}); });
  body.querySelector('#mAsk').onchange = e => act(pi, {k:'budget', save:st.save, fun:st.fun, ask:e.target.checked}); }
function tabMood(body, {p, pi, off, say, lock}){
  body.innerHTML = `<div class="bignum"><span>${wbFace(p.wb)}</span><b>${p.wb}</b><small>/ 100</small></div>
    <div class="wbbar big"><i style="width:${p.wb}%;background:${wbColor(p.wb)}"></i></div>
    <p class="tight muted">${L('Drops by {k} at every Payday. At {b} or less you burn out. Paid from fun money first ({m} left).', {k:WB_DECAY[LVL()], b:WB_BURNOUT, m:money(p.funMoney)})}</p>${lock}
    ${WELLBEING.map(a => { const why = wbBlock(p, a), cost = wbCost(a), over = cost > p.funMoney && cost <= p.funMoney + p.cash;
      return `<div class="vrow"><div class="em">${a.e}</div><div class="grow"><div class="nm">${tx(a,'name')}</div><div class="sub">${cost ? money(cost) : L('Free')} · +${a.gain} 😊${over ? ' · ' + L('over your fun budget') : ''}</div></div>
        <div class="acts"><button class="btn ${cost > p.funMoney && cost ? '' : 'primary'} sm" data-wb="${a.id}" ${off(why)} title="${why === 'turn' ? esc(L('One activity per turn')) : why === 'payday' ? esc(L('Once per Payday')) : ''}">${why === 'turn' ? L('Next turn') : why === 'payday' ? L('After Payday') : L('Do it')}</button></div></div>`; }).join('')}
    <div class="vrow"><div class="em">${CLUB.e}</div><div class="grow"><div class="nm">${tx(CLUB,'name')} ${p.club ? '✓' : ''}</div><div class="sub">${L('{m} at every Payday · +{g} 😊 at every Payday', {m:money(clubFee()), g:CLUB.gain})}</div></div>
      <div class="acts">${p.club ? `<button class="btn ghost sm" id="mClubOff" ${off(false)}>${L('Leave')}</button>` : `<button class="btn primary sm" id="mClubOn" ${off(p.funMoney + p.cash < clubFee())}>${L('Join ({m} now)', {m:money(clubFee())})}</button>`}</div></div>
    ${lessonBox(pick(LESSON.wellbeing))}`;
  body.querySelectorAll('[data-wb]').forEach(b => b.onclick = () => { const a = WELLBEING.find(x => x.id === b.dataset.wb); say(L('{e} Enjoy! Wellbeing +{g}.', {e:a.e, g:a.gain})); act(pi, {k:'wb', id:a.id}); });
  const on = body.querySelector('#mClubOn'), no = body.querySelector('#mClubOff');
  if (on) on.onclick = () => { say(L('⚽ Welcome to the club! +{g} 😊 at every Payday.', {g:CLUB.gain})); act(pi, {k:'club', on:true}); };
  if (no) no.onclick = () => { say(L('You left the sports club.')); act(pi, {k:'club', on:false}); }; }
function tabGrow(body, {p, pi, off, say, lock}){
  body.innerHTML = `${lock}<div class="msect">🛡️ ${L('Insurance')}</div>
    <div class="vrow"><div class="grow"><div class="nm">${p.ins ? L('Insured ✓') : L('Not insured')}</div>
      <div class="sub">${L('{m} per Payday · you pay the first {d} of each repair or accident (deductible)', {m:money(premium()), d:money(deductible())})}</div>
      ${p.insPaid ? `<div class="sub">${L('Premiums paid {a} · insurance paid {b}', {a:money(p.insPaid), b:money(p.insSaved)})}</div>` : ''}</div>
      <div class="acts">${p.ins ? `<button class="btn ghost sm" id="mInsOff" ${off(false)}>${L('Cancel')}</button>` : `<button class="btn primary sm" id="mInsOn" ${off(p.cash < premium())}>${L('Get it ({m} now)', {m:money(premium())})}</button>`}</div></div>
    <div class="msect">🎓 ${L('Invest in yourself')}</div>
    ${COURSES.filter(c => LVL() >= c.lvl).map(c => { const cs = courseState(p, c), cost = courseCost(p, c);
      const btn = cs === 'done' ? `<span class="good-t strong">✓ ${L('Done')}</span>`
        : cs === 'needs' ? `<span class="sub">${L('First: {c}', {c:tx(COURSES.find(x => x.id === c.needs), 'name')})}</span>`
        : `<button class="btn gold sm" data-course="${c.id}" ${off(p.cash < cost)}>${L('Take it · {m}', {m:money(cost)})}</button>`;
      return `<div class="vrow"><div class="em">${c.e}</div><div class="grow"><div class="nm">${tx(c,'name')}</div>
        <div class="sub">${L('+{r} paycheck · pays for itself after {k} Paydays', {r:money(c.raise), k:Math.ceil(cost/c.raise)})}</div></div><div class="acts">${btn}</div></div>`; }).join('')}
    <p class="tight muted">${L('About {k} Paydays left in this game.', {k:paydaysLeft()})}${p.eduDisc ? ' · ' + L('🎟️ {m} off your next course', {m:money(p.eduDisc)}) : ''}</p>
    ${lessonBox(pick(p.ins ? LESSON.education : LESSON.insurance))}`;
  const on = body.querySelector('#mInsOn'), no = body.querySelector('#mInsOff');
  if (on) on.onclick = () => { say(L('🛡️ Insured! Covered Life Happens costs now cost you at most {d}.', {d:money(deductible())})); act(pi, {k:'ins', on:true}); };
  if (no) no.onclick = () => { say(L('Insurance cancelled.')); act(pi, {k:'ins', on:false}); };
  body.querySelectorAll('[data-course]').forEach(b => b.onclick = () => { const c = COURSES.find(x => x.id === b.dataset.course); say(L('🎓 Course done! Your paycheck rises by {r}.', {r:money(c.raise)})); act(pi, {k:'course', id:c.id}); }); }

function openVenturesUI(pi, allowTrade=false){
  const render = (sheet, done) => {
    const p = S.players[pi]; if (!p) return; const body = sheet.querySelector('.sheet-body'); const mine = owned(pi);
    const groups = [...new Set(mine.map(i => TILES[i].g))];
    const ok = mayAct(pi, {k:'up'}), canTrade = allowTrade && mayAct(pi, {k:'trade'}) && alive().length > 1;
    body.innerHTML = `${canTrade ? `<div class="rowb" style="margin-top:0"><button class="btn gold" id="vTrade">🤝 ${L('Trade with another player')}</button></div>` : ''}
      <p class="muted" style="font-size:13.5px;margin-top:6px">${D().upgrades ? L('Upgrade any venture to ⭐. Own all 3 ventures in a set to double fees and unlock ⭐⭐ and ⭐⭐⭐ (without the full set, upgraded ventures earn half).') : L('Own all 3 ventures in a set to double fees (⭐ upgrades unlock on Medium).')} ${L('Every venture pays side-hustle income each Payday.')} ${L('Cash: {m}', {m:`<b style="color:var(--ink)">${money(p.cash)}</b>`})}</p>
      ${mine.length ? mine.map(i => { const t = TILES[i], up = canUpgrade(pi,i), c = upgradeCost(i);
        const why = !D().upgrades ? L('Medium+ only') : S.levels[i] >= 3 ? L('Max level') : !up ? L('Full set needed for ⭐⭐') : '';
        return `<div class="vrow"><div class="em">${t.emoji}</div><div class="grow"><div class="nm">${tname(i)} ${'⭐'.repeat(S.levels[i])}</div>
          <div class="sub"><span class="chip" style="background:${GROUPS[t.g].color}">${groupName(t.g)}</span> ${L('Fee {f} · Income {m}/Payday', {f:money(fee(i)), m:money(hustle(i))})}</div></div>
          <div class="acts"><button class="btn gold sm" data-up="${i}" ${(!ok || !up || p.cash < c) ? 'disabled' : ''}>${why || L('Upgrade {m}', {m:money(c)})}</button>
          <button class="btn ghost sm" data-sell="${i}" ${ok ? '' : 'disabled'}>${L('Sell {m}', {m:money(Math.round(assetValue(i)/2))})}</button></div></div>`; }).join('')
        : `<p>${L('You don’t own any ventures yet. Land on one that’s for sale to buy it!')}</p>`}
      ${groups.length ? `<div class="muted" style="font-size:12.5px;margin-top:6px">${L('Set progress:')} ${groups.map(g => `${groupName(g)} ${setTiles(g).filter(j => S.owners[j] === pi).length}/3`).join(' · ')}</div>` : ''}
      ${lessonBox(L('Upgrading is investing: spend now to earn more later. Selling gives quick cash, but only at half price — that’s the cost of needing money in a hurry.'))}`;
    body.querySelectorAll('[data-up]').forEach(b => b.onclick = () => act(pi, {k:'up', i:+b.dataset.up}));
    body.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => act(pi, {k:'sell', i:+b.dataset.sell}));
    const tb = body.querySelector('#vTrade'); if (tb) tb.onclick = () => { done('trade'); setTimeout(() => openTradeUI(pi), 0); };
  };
  return openPanel({icon:'🏪', title:L('{p} Ventures', {p:esc(poss(S.players[pi].name)), n:esc(S.players[pi].name)})}, render);
}

/* ---------------- tile info popover ---------------- */
function showTileInfo(i){
  if ((modalOpen() && !peeking()) || S.phase === 'setup') return;
  const t = T(i), box = $('#info');
  let html = `<button class="icon-btn x" aria-label="${L('Close')}">✕</button><h3><span style="font-size:26px">${t.emoji}</span>${t.name}</h3>`;
  if (t.t === 'venture'){
    const o = S.owners[i], g = GROUPS[t.g], b = baseFee(i);
    html += `<span class="chip" style="background:${g.color}">${groupName(t.g)}</span>
      <table><tr><td>${L('Price')}</td><td>${money(t.price)}</td></tr>
      <tr><td>${L('Owner')}</td><td>${o >= 0 ? `<span style="color:${S.players[o].color}">${esc(S.players[o].name)}</span> ${'⭐'.repeat(S.levels[i])}` : L('For sale')}</td></tr>
      ${o >= 0 ? `<tr><td>${L('Fee right now')}</td><td>${money(fee(i))}</td></tr><tr><td>${L('Owner income / Payday')}</td><td>${money(hustle(i))}</td></tr>` : ''}
      <tr><td>${L('Fee: basic / full set')}</td><td>${money(b)} / ${money(b*2)}</td></tr>
      ${D().upgrades ? `<tr><td>${L('Fee with full set: ⭐ / ⭐⭐ / ⭐⭐⭐')}</td><td>${money(b*MULT[1])} / ${money(b*MULT[2])} / ${money(b*MULT[3])}</td></tr>
      <tr><td>${L('Fee with ⭐, no full set')}</td><td>${money(Math.round(b*MULT[1]/2))}</td></tr>
      <tr><td>${L('Upgrade cost')}</td><td>${money(upgradeCost(i))}</td></tr>` : ''}</table>${lessonBox(pick(LESSON.venture))}`;
  } else {
    let desc = t.t === 'bill' ? `${pick(DESC.bill)} ${L('Right now: {m}.', {m:money(t.amount)})}` : pick(DESC[t.t]).replace('{fee}', money(infl(BOOTCAMP_FEE)));
    if (t.t === 'payday' && D().credit) desc += pick(DESC.paydayHard);
    html += `<p style="margin:6px 0">${desc}</p>${lessonBox(pick(LESSON[t.t]))}`;
  }
  box.innerHTML = html; box.classList.remove('hidden');
  box.querySelector('.x').onclick = () => box.classList.add('hidden');
}

/* ---------------- UI render ---------------- */
let tipIdx = 0;
function seatTag(p, k){
  if (p.ctrl === 'cpu') return 'CPU'; if (p.ctrl === 'remote' && p.away) return p.cpu ? 'CPU' : L('💤 Away');
  if (NET.role === 'guest') return k === NET.mySeat ? L('You') : L('Player');
  return p.ctrl === 'remote' ? '📡 Online' : S.players.filter(x => x.ctrl === 'local').length > 1 ? L('Here') : L('You'); }
const setText = (el, t) => { t = String(t); if (el && el.textContent !== t) el.textContent = t; };
const setHtml = (el, h) => { if (el && el._h !== h){ el._h = h; el.innerHTML = h; } };
/** the seat whose money the bottom panel shows on phones: the person playing now, else the first one on this device */
const homeSeat = () => { const me = guideMe(); return me ? pidx(me) : -1; };
/** the player with the highest net worth, once the game has got going (-1 = a tie, or too early to say) */
function leader(){ if (S.round < 2) return -1; const nw = S.players.map(p => p.out ? -Infinity : netWorth(p)), best = Math.max(...nw); return nw.filter(v => v === best).length === 1 && alive().length > 1 ? nw.indexOf(best) : -1; }
function cardHtml(p, k){ const row = (id, name) => `<span data-k="${id}">${name}</span><b data-v="${id}"></b>`;
  return `<button class="pcard" data-p="${k}" style="--pc:${p.color}" title="${esc(L('Show details'))}"><span class="badge"></span>
    <span class="pname"><i class="dot"></i><span class="pn">${esc(p.name)}</span><span class="tag"></span><span class="lead" title="${esc(L('Highest net worth'))}">👑</span></span>
    <span class="pmini"><b data-v="cash1"></b><span class="face"></span></span>
    <span class="pstats">${row('cash', L('Cash'))}${row('fun', L('Fun money'))}${row('save', L('Savings'))}${row('inv', L('Invested'))}${D().credit ? row('debt', L('Debt')) + row('score', L('Credit')) : ''}${row('net', L('Net worth'))}</span>
    <span class="wbrow"><span class="wbl"></span><b data-v="mood"></b><span class="wbbar"><i></i></span></span>
    <span class="goal"><span>${p.goal.emoji}<span class="gt"> ${goalName(p.goal)} ·</span> <span data-v="goal"></span></span><span class="pico"></span><span class="gbar"><i></i></span></span></button>`; }
/** the player cards; only what changed is touched, so the bars can glide */
function renderCards(){ const box = $('#players'), key = [S.gameId, LANG, S.diff, ...S.players.map(p => p.name + p.color)].join('|'), lead = leader();
  if (box.dataset.key !== key){ box.dataset.key = key; box.innerHTML = S.players.map(cardHtml).join(''); box.querySelectorAll('.pcard').forEach(b => b.onclick = () => openPlayer(+b.dataset.p)); }
  S.players.forEach((p, k) => { const el = box.children[k], v = (id, t) => setText(el.querySelector(`[data-v=${id}]`), t), mood = p.wb ?? WB_START, part = Math.min(100, p.savings/p.goal.amount*100), inv = investValue(p);
    el.classList.toggle('active', k === S.turn && !S.over); el.classList.toggle('out', p.out);
    setText(el.querySelector('.badge'), p.out ? '💥 ' + L('Bankrupt') : p.skip > 0 ? (p.skipWhy === 'burnout' ? '😵 Burnout' : '🏕️ Bootcamp') : '');
    setText(el.querySelector('.tag'), seatTag(p, k)); el.querySelector('.lead').hidden = k !== lead;
    v('cash1', money(p.cash)); v('cash', money(p.cash)); v('fun', money(p.funMoney)); v('save', money(p.savings)); v('inv', money(inv)); v('net', money(netWorth(p))); v('mood', mood); v('goal', pct(part/100));
    el.querySelectorAll('[data-k=inv], [data-v=inv]').forEach(e => { e.hidden = !inv; });
    if (D().credit){ v('debt', money(p.debt)); v('score', p.credit); el.querySelector('[data-v=debt]').classList.toggle('debt', p.debt > 0); }
    setText(el.querySelector('.face'), p.debt > 0 ? '💳' : wbFace(mood)); el.querySelector('.wbrow').classList.toggle('low', mood < 30); setText(el.querySelector('.wbl'), wbFace(mood) + ' ' + L('Wellbeing'));
    const wb = el.querySelector('.wbbar i'); wb.style.width = mood + '%'; wb.style.background = wbColor(mood); el.querySelector('.gbar i').style.width = part + '%';
    setText(el.querySelector('.pico'), (p.club ? '⚽' : '') + (p.ins ? '🛡️' : '') + ((p.courses || []).length ? '🎓' : '') + ((p.badges || []).length ? '🏅' + p.badges.length : '')); }); }
/** phones: the own purse above the buttons; numbers that change light up */
function renderMine(){ const el = $('#mine'), k = homeSeat(), p = S.players[k]; el.classList.toggle('none', !p); if (!p) return;
  const cells = [['cash', '💵', L('Cash'), p.cash], ['fun', '🎉', L('Fun money'), p.funMoney], ['save', '🏦', L('Savings'), p.savings], ['inv', '📈', L('Invested'), investValue(p)], ...(D().credit ? [['debt', '💳', L('Debt'), p.debt]] : []), ['mood', wbFace(p.wb ?? WB_START), L('Wellbeing'), p.wb ?? WB_START]];
  const key = [S.gameId, k, LANG, CUR, S.diff].join('|'), fresh = el.dataset.key !== key;
  if (fresh){ el.dataset.key = key; el.style.setProperty('--pc', p.color); el.innerHTML = cells.map(([id, , name]) => `<span data-v="${id}" title="${esc(name)}"><i aria-hidden="true"></i><b></b></span>`).join(''); el.title = L('Show details'); }
  cells.forEach(([id, e, name, val]) => { const c = el.querySelector(`[data-v=${id}]`), was = +c.dataset.n; setText(c.querySelector('i'), e); if (!fresh && was === val) return; c.dataset.n = val;
    c.querySelector('b').textContent = id === 'mood' ? val : money(val); c.setAttribute('aria-label', name + ': ' + (id === 'mood' ? val : money(val)));
    if (!fresh){ c.classList.remove('up', 'down'); void c.offsetWidth; c.classList.add((val > was) === (id !== 'debt') ? 'up' : 'down'); } });
  el.querySelector('[data-v=mood]').classList.toggle('low', (p.wb ?? WB_START) < 30); const db = el.querySelector('[data-v=debt]'); if (db) db.classList.toggle('low', p.debt > 0); }
let cued = '';
function updateUI(){
  if (S.phase === 'setup') return;
  checkBadges();
  const d = D();
  setHtml($('#round'), `<span><span class="bt">${L('Round')} </span><b>${Math.min(S.round, S.maxRounds)}</b>/${S.maxRounds}</span>`);
  setHtml($('#diffChip'), `${d.emoji}<span class="bt"> ${tx(d,'name')}</span>${d.inflation && S.priceLevel > 1 ? ` <b>×${S.priceLevel.toFixed(2)}</b>` : ''}${S.fast ? ' ⚡' : ''}`);
  const mc = $('#mktChip'), lr = S.mkt ? Math.round(S.mkt.last.idx*100)/100 : 0;
  setHtml(mc, `${lr < 0 ? '📉' : '📈'}<b class="${lr < 0 ? 'bad-t' : 'good-t'}"> ${signedPct(lr)}</b>`); mc.title = L('Stock market: the index moved {p} last round', {p:signedPct(lr)});
  const nc = $('#netChip');
  nc.classList.toggle('hidden', !NET.role); nc.classList.toggle('off', NET.role === 'host' ? Room.on && !Room.up : NET.st !== 'on');
  if (NET.role === 'host'){ const n = openPeers().length; setHtml(nc, `📡 <b>${n}</b>`); nc.title = L('Friends: {k} connected', {k:n}); }
  else if (NET.role === 'guest'){ setHtml(nc, `📡<b class="bt"> ${L('Online')}</b>`); nc.title = L('Playing with friends'); }
  renderCards(); renderMine();
  const p = cur(); if (!p) return;
  $('#status .dot').style.background = p.color;
  const me = canControl(p), phase = S.over ? 'over' : me && S.phase === 'roll' ? 'roll' : me && S.phase === 'manage' ? 'manage' : 'wait';
  let text;
  if (S.over) text = L('Game over!');
  else if (phase === 'roll') text = L('{n}, roll the dice!', {n:p.name});
  else if (phase === 'manage') text = L('{n}, what’s your next move?', {n:p.name});
  else if (p.cpu) text = L('{n} (CPU) is thinking…', {n:p.name});
  else if (!me) text = p.away ? L('{n} is away. One moment…', {n:p.name}) : L('Waiting for {n}…', {n:p.name});
  else text = L('{n}’s turn…', {n:p.name});
  setText($('#statusText'), text);
  // one main button for what comes next: roll, end the turn, hurry the computer players, or the results
  const skip = phase === 'wait' && p.cpu && homeSeat() >= 0 && (!NET.role || (NET.role === 'host' && !openPeers().length)), step = phase === 'wait' && !skip && mayStepIn(); $('#action').dataset.phase = skip ? 'skip' : step ? 'step' : phase;
  if (step) setText($('#bStep'), L('🤖 Play for {n}', {n:waitingFor().p.name}));
  $('#bRoll').disabled = phase !== 'roll'; $('#bEnd').disabled = phase !== 'manage'; $('#bSkip').disabled = !skip || HURRY;
  $('#bMoney').disabled = $('#bVent').disabled = !(phase === 'roll' || phase === 'manage'); $('#bAgain').classList.toggle('hidden', NET.role === 'guest');
  const turn = [S.gameId, S.round, S.turn].join('|'); if (phase === 'roll' && cued !== turn){ cued = turn; if (S.players.length > 1){ buzz([25, 60, 25]); Sound.play('toggle'); } }      // your turn!
  syncSoon(); guideTick(); syncWorld();
}
/** 👤 everything about one player (tap on a card) */
function openPlayer(k){ const p = S.players[k]; if (!p || modalOpen()) return; normPlayer(p); const d = D(), mine = owned(k), tier = creditTier(p.credit), own = k === homeSeat() && canControl(p) && S.turn === k && (S.phase === 'roll' || S.phase === 'manage');
  return modal({icon:`<span class="dot xl" style="--pc:${p.color}"></span>`, title:`${esc(p.name)} <span class="tag">${seatTag(p, k)}</span>`, body:`
    <div class="kv"><span>💵 ${L('Cash')}</span><b>${money(p.cash)}</b><span>🎉 ${L('Fun money')}</span><b>${money(p.funMoney)}</b><span>🏦 ${L('Savings')}</span><b>${money(p.savings)}</b>
      <span>📈 ${L('Invested')}</span><b>${money(investValue(p))}</b><span>🏪 ${L('Ventures')}</span><b>${money(mine.reduce((s, i) => s + assetValue(i), 0))}</b>
      ${d.credit ? `<span>💳 ${L('Debt')}</span><b class="${p.debt ? 'bad-t' : ''}">${p.debt ? '−' : ''}${money(p.debt)}</b>` : ''}<span class="sumup">${L('Net worth')}</span><b class="sumup">${money(netWorth(p))}</b></div>
    <div class="msect">${p.goal.emoji} ${goalName(p.goal)} <span class="wbnum">${money(p.savings)} / ${money(p.goal.amount)}</span></div><div class="gbar tall"><i style="width:${Math.min(100, p.savings/p.goal.amount*100)}%"></i></div>
    <div class="msect">${wbFace(p.wb)} ${L('Wellbeing')} <span class="wbnum">${p.wb} / 100</span></div><div class="wbbar big"><i style="width:${p.wb}%;background:${wbColor(p.wb)}"></i></div>
    <div class="facts">${[`💼 ${L('Paycheck {m}', {m:money(p.paycheck)})}`, d.credit ? `📊 ${L('Credit score')} ${p.credit} · ${tier.label}` : '', p.ins ? `🛡️ ${L('Insured')}` : '', p.club ? `⚽ ${tx(CLUB,'name')}` : '', ...p.courses.map(id => { const c = COURSES.find(x => x.id === id); return c ? `${c.e} ${tx(c,'name')}` : ''; }), p.skip > 0 ? (p.skipWhy === 'burnout' ? '😵 Burnout' : '🏕️ Bootcamp') : ''].filter(Boolean).map(t => `<span>${t}</span>`).join('')}</div>
    ${mine.length ? `<div class="msect">🏪 ${L('Ventures')}</div><div class="facts">${mine.map(i => `<span style="--gc:${GROUPS[TILES[i].g].color}" class="v">${TILES[i].emoji} ${tname(i)} ${'⭐'.repeat(S.levels[i])}</span>`).join('')}</div>` : ''}
    ${p.badges.length ? `<div class="msect">🏅 ${L('Badges')}</div><div class="facts">${p.badges.map(id => { const b = BADGES.find(x => x.id === id); return b ? `<span>${b.e} ${tx(b,'name')}</span>` : ''; }).join('')}</div>` : ''}`,
    buttons: own ? [{label:L('💰 Money'), value:'money', kind:'gold'}, {label:L('Close'), value:'ok'}] : [{label:L('Close'), value:'ok', kind:'primary'}], dismiss:'ok'}).then(v => { if (v === 'money' && canControl(p)) openMoneyUI(k); }); }
function rotateTip(){ const pool = TIPS.filter(t => (t.lvl || 0) <= LVL()); const t = pool[tipIdx++ % pool.length]; $('#tip').innerHTML = '💡 ' + pick({en:t.t, de:t.de}); }

/* ---------------- save / load (host or single device only) ---------------- */
function save(force){ if (S.over || NET.role === 'guest' || S.phase === 'setup' || (S.phase === 'busy' && !force)) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch(e){} }
function loadSave(){ try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return d && d.players && d.players.length ? d : null; } catch(e){ return null; } }
function clearSave(){ try { localStorage.removeItem(SAVE_KEY); } catch(e){} }

/* ---------------- game over ---------------- */
function grade(p){ const nw = netWorth(p); const met = p.savings >= p.goal.amount, wbB = wbBonus(p);
  return { nw, goalMet: met, wbB, score: nw + (met ? GOAL_BONUS : 0) + wbB - (p.out ? 100000 : 0) }; }
function gameOver(){
  S.phase = 'over'; snapHist(Math.min(S.round, S.maxRounds));
  const ranked = S.players.map(p => ({p, g:grade(p)})).filter(x => !x.p.out).sort((a,b) => b.g.score - a.g.score);
  if (ranked.length) ranked.filter(x => x.g.score === ranked[0].g.score).forEach(x => award(x.p, 'winner'));
  S.over = true; HURRY = false; clearSave(); updateUI(); Awake.sync(); flushState(); bcast({t:'over'}); Sound.win(); fx('confetti');
  showReport(true);
}
async function showReport(isHost){
  const d = D();
  const ranked = S.players.map(p => ({p, g:grade(p)})).sort((a,b) => b.g.score - a.g.score);
  const medals = ['🥇','🥈','🥉','🏅'];
  const cards = ranked.map(({p,g},k) => {
    const treats = p.impulse === 0 ? (p.treats ? L('All planned 👍') : L('None')) : p.impulse <= 2 ? L('Mostly planned') : L('Spendy 😬');
    return `<div class="repc" style="border-color:${p.color}"><h3><span class="medal">${p.out ? '💥' : medals[k]}</span><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</h3>
      <div class="row"><span>${L('Score')}</span><b style="color:var(--gold)">${p.out ? L('Bankrupt') : money(g.score)}</b></div>
      <div class="row"><span>${L('Net worth')}</span><b>${money(g.nw)}</b></div>
      <div class="row"><span>${p.goal.emoji} ${L('Goal ({m})', {m:money(p.goal.amount)})}</span><b class="${g.goalMet?'good-t':'bad-t'}">${g.goalMet ? L('Met! +{m}', {m:money(GOAL_BONUS)}) : Math.round(p.savings/p.goal.amount*100)+'%'}</b></div>
      <div class="row"><span>${L('Budget (savings / fun)')}</span><b>${budgetOf(p).save}% / ${budgetOf(p).fun}%</b></div>
      <div class="row"><span>${L('Interest earned')}</span><b class="good-t">${money(p.intEarned)}</b></div>
      ${d.credit ? `<div class="row"><span>${L('Interest paid on debt')}</span><b class="${p.intPaid?'bad-t':''}">${money(p.intPaid)}</b></div>
      <div class="row"><span>${L('Debt left')}</span><b class="${p.debt?'bad-t':'good-t'}">${p.debt ? money(p.debt) : L('Debt-free 🏆')}</b></div>
      <div class="row"><span>${L('Credit score')}</span><b>${p.credit} (${creditTier(p.credit).label})</b></div>
      <div class="row"><span>${L('Missed payments')}</span><b class="${p.missed?'bad-t':'good-t'}">${p.missed}</b></div>` : ''}
      ${p.safety ? `<div class="row"><span>${L('Safety net used')}</span><b class="bad-t">${money(p.safety)}</b></div>` : ''}
      ${p.given ? `<div class="row"><span>${L('Given to causes')}</span><b class="good-t">${money(p.given)}</b></div>` : ''}
      <div class="row"><span>${L('Quiz')}</span><b>${p.quizRight}/${p.quizTotal}</b></div>
      <div class="row"><span>${L('Treats (over budget)')}</span><b>${p.treats} (${p.impulse}) · ${treats}</b></div>
      <div class="row"><span>${L('Impulse buys skipped')}</span><b>${money(p.skipped)}</b></div>
      <div class="row"><span>${L('Ventures · trades')}</span><b>${owned(pidx(p)).length} · ${p.trades}</b></div>
      ${p.insPaid ? `<div class="row"><span>🛡️ ${L('Insurance: paid / covered')}</span><b>${money(p.insPaid)} / ${money(p.insSaved || 0)}</b></div>` : ''}
      ${p.invIn ? `<div class="row"><span>📈 ${L('Investments · gain')}</span><b>${money(investValue(p))} · <span class="${investValue(p) + p.invOut - p.invIn + (p.divs || 0) < 0 ? 'bad-t' : 'good-t'}">${investValue(p) + p.invOut - p.invIn + (p.divs || 0) < 0 ? '−' : '+'}${money(Math.abs(investValue(p) + p.invOut - p.invIn + (p.divs || 0)))}</span></b></div>` : ''}
      <div class="row"><span>😊 ${L('Wellbeing · bonus')}</span><b>${p.wb ?? WB_START} ${wbFace(p.wb ?? WB_START)} · +${money(g.wbB)}</b></div>
      ${p.burnouts ? `<div class="row"><span>😵 ${L('Burnouts')}</span><b class="bad-t">${p.burnouts}</b></div>` : ''}
      ${p.taxPaid ? `<div class="row"><span>🧾 ${L('Income tax paid')}</span><b>${money(p.taxPaid)}</b></div>` : ''}
      ${(p.courses || []).length ? `<div class="row"><span>🎓 ${L('Courses · paycheck')}</span><b>${p.courses.length} · ${money(p.paycheck)}</b></div>` : ''}
      <div class="row"><span>🏅 ${L('Badges')}</span><b class="bdgs">${(p.badges || []).map(id => { const b = BADGES.find(x => x.id === id); return b ? `<span title="${esc(tx(b,'name'))}">${b.e}</span>` : ''; }).join('') || '–'}</b></div></div>`; }).join('');
  const top = ranked[0].g.score, winners = ranked.filter(x => !x.p.out && x.g.score === top).map(x => esc(x.p.name));
  const r = await modal({icon:'🏆', title: winners.length > 1 ? L('It’s a tie: {w}!', {w:winners.join(' & ')}) : L('{w} wins!', {w:winners[0] || esc(ranked[0].p.name)}), wide:true,
    body:`<p>${d.emoji} ${tx(d,'name')} · ${L('Score = net worth (cash + fun money + savings + investments + ventures − debt) + {m} if you reached your savings goal + a wellbeing bonus (2 for every point above 50).', {m:money(GOAL_BONUS)})}</p>
      ${(S.hist || []).length > 1 ? `<div class="nwwrap"><div class="nwhead">📈 ${L('Net worth, round by round')}</div><div class="nwleg">${S.players.map(p => `<span><i style="background:${p.color}"></i>${esc(p.name)}</span>`).join('')}</div><div class="nwchart" id="nwChart"></div></div>` : ''}
      <div class="rep">${cards}</div>
      ${lessonBox(L('Real-life takeaways: budget every paycheck, save first, keep an emergency fund, avoid high-interest debt, invest in things that earn, and plan your treats.'))}
      ${isHost ? '' : `<p class="muted">${L('The host can start a new game — you’ll stay connected.')}</p>`}`,
    buttons: isHost ? [{label:L('🔁 Play again'), value:'again', kind:'primary'}, {label:L('👀 View board'), value:'board'}] : [{label:L('👀 View board'), value:'board', kind:'primary'}], dismiss:'board',
    onRender: sheet => { const el = sheet.querySelector('#nwChart'); if (el) requestAnimationFrame(() => drawNetWorthChart(el)); }});
  if (r === 'again') showSetup();
}

/* ---------------- 📈 net-worth chart (game-over report) ---------------- */
function niceStep(raw){ const e = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw/e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10)*e; }
function drawNetWorthChart(el){
  const H = (S.hist || []).filter(h => h && Array.isArray(h.v) && Number.isFinite(h.r)); if (H.length < 2) return;
  const W = Math.max(280, Math.round(el.clientWidth || 600)), narrow = W < 460, Ht = narrow ? 220 : 260;
  const m = {l:56, r:narrow ? 88 : 118, t:12, b:38};
  const x0 = H[0].r, x1 = H[H.length - 1].r;
  const vals = H.flatMap(h => h.v.filter(v => v != null && Number.isFinite(v)));
  let lo = Math.min(0, ...vals), hi = Math.max(10, ...vals);
  const step = niceStep((hi - lo)/4); lo = Math.floor(lo/step)*step; hi = Math.ceil(hi/step)*step;
  const X = r => m.l + (r - x0)/((x1 - x0) || 1)*(W - m.l - m.r), Y = v => m.t + (hi - v)/((hi - lo) || 1)*(Ht - m.t - m.b);
  const short = n => n.length > (narrow ? 9 : 12) ? n.slice(0, narrow ? 8 : 11) + '…' : n;
  let g = '';
  for (let v = lo; v <= hi + step*1e-6; v += step)
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" class="${Math.abs(v) < 1e-9 ? 'z' : 'gl'}"/><text x="${m.l - 7}" y="${Y(v) + 4}" class="yl">${money(v)}</text>`;
  const xstep = Math.max(1, Math.ceil((x1 - x0)/(narrow ? 5 : 8)));
  for (let r = Math.ceil(x0); r <= x1 + 1e-9; r += xstep) g += `<text x="${X(r)}" y="${Ht - m.b + 16}" class="xl">${r}</text>`;
  g += `<text x="${(m.l + W - m.r)/2}" y="${Ht - 4}" class="xl">${L('Round')}</text>`;
  const ends = [];
  S.players.forEach((p, k) => { let d = '', pen = false, last = null;
    H.forEach(h => { const v = h.v[k]; if (v == null || !Number.isFinite(v)){ pen = false; return; }
      d += `${pen ? 'L' : 'M'}${X(h.r).toFixed(1)},${Y(v).toFixed(1)} `; pen = true; last = {x:X(h.r), y:Y(v), v}; });
    if (d) g += `<path d="${d}" stroke="${p.color}" class="ln"/>`;
    if (last) ends.push({p, ...last}); });
  // direct labels at the line ends; pushed apart when lines finish close together (leader line shows which is which)
  ends.sort((a,b) => a.y - b.y); let prev = -1e9;
  ends.forEach(e => { e.ly = Math.max(e.y, prev + 15); prev = e.ly; });
  const over = ends.length ? ends[ends.length - 1].ly - (Ht - m.b) : 0; if (over > 0) ends.forEach(e => e.ly -= over);
  ends.forEach(e => { const lx = W - m.r + 12;
    g += `<line x1="${e.x}" y1="${e.y}" x2="${lx - 3}" y2="${e.ly}" class="ld"/><circle cx="${e.x}" cy="${e.y}" r="4.5" fill="${e.p.color}" class="mk"/>
      <text x="${lx}" y="${e.ly + 4}" class="el">${esc(short(e.p.name))}${narrow ? '' : ` <tspan class="ev">${money(e.v)}</tspan>`}</text>`; });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" width="${W}" height="${Ht}" role="img" aria-label="${esc(L('Net worth, round by round'))}">${g}
    <line class="xh" x1="0" x2="0" y1="${m.t}" y2="${Ht - m.b}" style="display:none"/><rect class="hit" x="${m.l - 10}" y="0" width="${W - m.l - m.r + 20}" height="${Ht}"/></svg><div class="nwtip hidden"></div>`;
  // crosshair + one tooltip with every player at that round
  const svg = el.querySelector('svg'), xh = svg.querySelector('.xh'), tip = el.querySelector('.nwtip');
  const show = ev => { const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left)*W/r.width; let best = 0;
    H.forEach((h, j) => { if (Math.abs(X(h.r) - px) < Math.abs(X(H[best].r) - px)) best = j; });
    const h = H[best], x = X(h.r); xh.setAttribute('x1', x); xh.setAttribute('x2', x); xh.style.display = '';
    const rows = S.players.map((p, k) => ({p, v:h.v[k]})).filter(o => o.v != null).sort((a,b) => b.v - a.v);
    tip.innerHTML = `<div class="th">${h.r === 0 ? L('Start') : L('After round {r}', {r:h.r})}</div>${rows.map(o => `<div><i style="background:${o.p.color}"></i>${esc(o.p.name)}<b>${money(o.v)}</b></div>`).join('')}`;
    tip.classList.remove('hidden'); const sx = x*r.width/W, tw = tip.offsetWidth; tip.style.left = Math.max(0, sx + 14 + tw > r.width ? sx - tw - 14 : sx + 14) + 'px'; };
  const hit = svg.querySelector('.hit'); hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', () => { xh.style.display = 'none'; tip.classList.add('hidden'); });
}

/* ---------------- 📈 investments view (inside the money panel) ---------------- */
function sparkline(id, color){ const h = (S.mkt && S.mkt.h || []).map(x => x[id]).filter(Number.isFinite); if (h.length < 2) return '';
  const W = 300, H = 56, lo = Math.min(MKT_START, ...h), hi = Math.max(MKT_START, ...h), Y = v => 4 + (hi - v)/((hi - lo) || 1)*(H - 8), X = k => k/(h.length - 1)*W;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(L('Price history'))}">
    <line x1="0" x2="${W}" y1="${Y(MKT_START)}" y2="${Y(MKT_START)}" class="base"/>
    <polyline points="${h.map((v,k) => `${X(k).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" stroke="${color}" class="ln"/></svg>`; }
function tabInvest(body, {p, pi, ok, amt, A, setAmt, lock, say}){
  const val = investValue(p), gainV = val + p.invOut - p.invIn;
  body.innerHTML = `<div class="kv"><span>💵 ${L('Cash')}</span><b>${money(p.cash)}</b><span>📈 ${L('Invested now')}</span><b>${money(val)}</b>
      <span>${L('Gain or loss so far')}</span><b class="${gainV < 0 ? 'bad-t' : gainV > 0 ? 'good-t' : ''}">${gainV < 0 ? '−' : '+'}${money(Math.abs(gainV))}</b></div>
    ${lock}${amtButtons(amt)}
    ${MARKET.map(a => { const on = mktOn(a), pr = mktPrice(a.id), last = S.mkt ? S.mkt.last[a.id] : 0, tot = (pr - MKT_START)/MKT_START, own = holdValue(p, a.id);
      return `<div class="mkt ${on ? '' : 'off'}"><div class="mh"><span class="em">${a.e}</span><div class="grow"><b>${tx(a,'name')}</b><div class="sub">${tx(a,'sub')}</div></div>
        <div class="mp"><b>${money(pr)}</b><small class="${last < 0 ? 'bad-t' : 'good-t'}">${signedPct(last)} ${L('last round')}</small></div></div>
        ${on ? `${sparkline(a.id, a.color)}<div class="sub">${L('Since the start: {p} · you own {m}', {p:signedPct(tot), m:`<b>${money(own)}</b>`})}</div>
        <div class="mbtns"><button class="btn primary sm" data-buy="${a.id}" ${!ok || p.cash <= 0 ? 'disabled' : ''}>${L('Buy')} ${amt === 'All' ? L('All') : money(amt)}</button>
          <button class="btn sm" data-sell="${a.id}" ${!ok || own <= 0 ? 'disabled' : ''}>${L('Sell')} ${amt === 'All' ? L('All') : money(amt)}</button></div>`
        : `<div class="sub">${L('Unlocks on Medium and Hard.')}</div>`}</div>`; }).join('')}
    ${lessonBox(pick(LESSON.market))}`;
  body.querySelectorAll('.amts button').forEach(b => b.onclick = () => setAmt(b.dataset.a === 'All' ? 'All' : +b.dataset.a));
  const nameOf = id => tx(MARKET.find(x => x.id === id), 'name');
  body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { say(L('Bought {a} for {m}.', {a:nameOf(b.dataset.buy), m:money(Math.min(p.cash, A()))})); act(pi, {k:'inv', id:b.dataset.buy, side:'buy', v:A()}); });
  body.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { say(L('Sold {a} for {m}.', {a:nameOf(b.dataset.sell), m:money(Math.min(holdValue(p, b.dataset.sell), A()))})); act(pi, {k:'inv', id:b.dataset.sell, side:'sell', v:A()}); });
}

const wbColor = v => v >= 60 ? '#2ec4b6' : v >= 30 ? '#ffb703' : '#ef476f';
const netPay = p => p.paycheck - (D().tax ? Math.round(p.paycheck*TAX_RATE) : 0);
