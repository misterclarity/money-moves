/* Money Moves meeting point: a Cloudflare Worker with one Durable Object per game room.

   All devices of a game open a WebSocket to the same room. The room passes messages on and nothing else:
   it can't read them (they are encrypted with a key made from the game code, which never gets here) and it stores
   nothing but the key that proves who opened the room, for a day.

   Addresses
     GET /                                            a page that says whether everything works
     GET /status                                      the same as JSON
     WS  /room/<32 hex digits>?as=host&key=<secret>   the device that runs the game
     WS  /room/<32 hex digits>?as=guest               a friend

   Messages with game content are binary, everything the room itself says or is told is JSON text.
     guest → room   [content]              → host    [guest number, 2 bytes][content]
     host  → room   [guest number][content] → guest  [content]          (number 0 = all guests)
     room  → host   {"hi":1,"guests":[…]}  {"in":n}  {"out":n}
     room  → guest  {"hi":1,"me":n,"host":true|false,"room":true|false}  {"host":true|false}
     host  → room   {"drop":n}  {"end":1}
     room  → both   {"bye":code}  just before the room closes a connection
     "ping" is answered with "pong".
   Codes: 4000 bad request, 4001 room belongs to someone else, 4002 opened again elsewhere, 4003 full, 4004 ended, 4008 too much traffic */
import { DurableObject } from 'cloudflare:workers';

const VERSION = 1, MAX_GUESTS = 12, MAX_BYTES = 256*1024, KEEP = 24*3600*1000;
const BURST = 800, WINDOW = 10000;      // messages one device may send in ten seconds

const upgrade = req => (req.headers.get('Upgrade') || '').toLowerCase() === 'websocket';

/** web pages that may use the meeting point: the ones in ORIGINS (wrangler.jsonc), the offline file, and local test servers */
function welcome(req, env){
  const o = req.headers.get('Origin') || '';
  if (o === 'null' || /^(file|content):\/\//.test(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return true;
  return String(env.ORIGINS || '').split(',').map(s => s.trim().replace(/\/+$/, '')).includes(o); }

/** rooms run inside the EU; where that can't be chosen (local tests), anywhere */
function roomAt(env, name){
  let ns = env.ROOMS; try { ns = env.ROOMS.jurisdiction('eu'); } catch { /* not available here */ }
  return ns.get(ns.idFromName(name)); }

export default {
  async fetch(req, env){
    const url = new URL(req.url), m = url.pathname.match(/^\/room\/([0-9a-f]{32})$/);
    if (m){
      if (!upgrade(req)) return new Response('This address is for the game, not for a browser.', {status:426});
      if (!welcome(req, env)) return new Response('This page may not use the meeting point.', {status:403});
      return roomAt(env, m[1]).fetch(req); }
    if (url.pathname === '/status') return Response.json(await selfTest(env), {headers:{'Access-Control-Allow-Origin':'*', 'Cache-Control':'no-store'}});
    if (url.pathname === '/') return new Response(page(url.origin, await selfTest(env)), {headers:{'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'}});
    return new Response('Not found', {status:404}); }
};

export class Room extends DurableObject {
  constructor(ctx, env){ super(ctx, env); this.sent = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }      // answered without waking the room

  live(tag){ return this.ctx.getWebSockets(tag).filter(ws => ws.readyState === 1); }
  tell(ws, o){ try { ws.send(typeof o === 'string' || o instanceof Uint8Array ? o : JSON.stringify(o)); } catch { /* just closed */ } }
  drop(ws, code, why){ this.tell(ws, {bye:code}); try { ws.close(code, why); } catch { /* already closed */ } }
  number(ws){ return +(this.ctx.getTags(ws).find(t => /^g\d+$/.test(t)) || 'g0').slice(1); }

  async fetch(req){
    const q = new URL(req.url).searchParams, host = q.get('as') === 'host', known = await this.ctx.storage.get('key');
    const { 0:client, 1:ws } = new WebSocketPair(), answer = () => new Response(null, {status:101, webSocket:client});
    const refuse = (code, why) => { ws.accept(); this.drop(ws, code, why); return answer(); };
    if (host){
      const key = q.get('key') || '';
      if (!/^[\w-]{16,64}$/.test(key)) return refuse(4000, 'bad request');
      if (known && known !== key) return refuse(4001, 'taken');
      if (!known) await this.ctx.storage.put('key', key);
      await this.ctx.storage.setAlarm(Date.now() + KEEP);
      for (const old of this.live('host')) this.drop(old, 4002, 'opened again');
      this.ctx.acceptWebSocket(ws, ['host']);
      this.tell(ws, {hi:VERSION, guests:this.live('guest').map(g => this.number(g))});
      for (const g of this.live('guest')) this.tell(g, {host:true});
      return answer(); }
    if (q.get('as') !== 'guest') return refuse(4000, 'bad request');
    const guests = this.live('guest'); if (guests.length >= MAX_GUESTS) return refuse(4003, 'full');
    const used = new Set(guests.map(g => this.number(g))); let n; do n = 1 + crypto.getRandomValues(new Uint16Array(1))[0] % 65535; while (used.has(n));
    this.ctx.acceptWebSocket(ws, ['guest', 'g' + n]);
    const h = this.live('host')[0];
    this.tell(ws, {hi:VERSION, me:n, host:!!h, room:!!known});
    if (h) this.tell(h, {in:n});
    return answer(); }

  async webSocketMessage(ws, msg){
    const size = typeof msg === 'string' ? msg.length : msg.byteLength, n = this.number(ws);
    if (size > MAX_BYTES || this.tooFast(ws)) return this.drop(ws, 4008, 'too much');
    if (n){                                                  // a guest: everything goes to the host
      const h = this.live('host')[0]; if (typeof msg === 'string' || !h) return;
      const out = new Uint8Array(size + 2); out[0] = n >> 8; out[1] = n & 255; out.set(new Uint8Array(msg), 2); return this.tell(h, out); }
    if (typeof msg !== 'string'){ if (size < 3) return;      // the host: to one guest or to all
      const b = new Uint8Array(msg), to = b[0] << 8 | b[1], body = b.slice(2);
      for (const g of this.live(to ? 'g' + to : 'guest')) this.tell(g, body);
      return; }
    let o; try { o = JSON.parse(msg); } catch { return; } if (!o || typeof o !== 'object') return;
    if (Number.isInteger(o.drop) && o.drop > 0) for (const g of this.live('g' + o.drop)) this.drop(g, 4002, 'opened again');
    if (o.end) await this.end(); }

  webSocketClose(ws){ try { ws.close(1000); } catch { /* answered automatically */ } this.gone(ws); }
  webSocketError(ws){ this.gone(ws); }
  gone(ws){ this.sent.delete(ws); const n = this.number(ws), h = this.live('host').filter(x => x !== ws)[0];
    if (n){ if (h) this.tell(h, {out:n}); }
    else if (!h) for (const g of this.live('guest')) this.tell(g, {host:false}); }

  tooFast(ws){ const now = Date.now(), c = this.sent.get(ws); if (!c || now - c.t > WINDOW){ this.sent.set(ws, {t:now, k:1}); return false; } return ++c.k > BURST; }
  async end(){ for (const ws of this.live()) this.drop(ws, 4004, 'ended'); await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async alarm(){ if (this.live('host').length) await this.ctx.storage.setAlarm(Date.now() + KEEP); else await this.end(); }      // nobody has run a game here for a day
}

/* ---------------- does everything work? ---------------- */
/** opens a room as host and guest and sends a message each way */
async function selfTest(env){
  const t0 = Date.now(), open = [];
  try {
    const name = 'test-' + crypto.randomUUID(), stub = roomAt(env, name), key = crypto.randomUUID();
    const join = async q => { const r = await stub.fetch('https://room/?' + q, {headers:{Upgrade:'websocket'}}), ws = r.webSocket, got = []; let wake = () => {};
      ws.binaryType = 'arraybuffer'; ws.accept(); open.push(ws); ws.addEventListener('message', e => { got.push(e.data); wake(); });
      return {ws, next:async () => { while (!got.length) await new Promise((res, rej) => { wake = res; setTimeout(() => rej(new Error('no answer')), 5000); }); return got.shift(); }}; };
    const host = await join('as=host&key=' + key); await host.next();
    const guest = await join('as=guest'), hi = JSON.parse(await guest.next()); await host.next();
    guest.ws.send(new Uint8Array([7])); const a = new Uint8Array(await host.next()); if ((a[0] << 8 | a[1]) !== hi.me || a[2] !== 7) throw new Error('wrong message at the host');
    host.ws.send(new Uint8Array([0, 0, 9])); const b = new Uint8Array(await guest.next()); if (b[0] !== 9) throw new Error('wrong message at the guest');
    host.ws.send('{"end":1}');
    let eu = true; try { env.ROOMS.jurisdiction('eu'); } catch { eu = false; }
    return {ok:true, version:VERSION, eu, ms:Date.now() - t0};
  } catch (e){ open.forEach(ws => { try { ws.close(); } catch { /* closed */ } }); return {ok:false, version:VERSION, error:String(e && e.message || e)}; } }

const page = (origin, t) => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Money Moves meeting point</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1626;color:#eef3fb;font:17px/1.5 system-ui,sans-serif}main{max-width:30rem;padding:24px;text-align:center}h1{font-size:1.5rem;margin:.4em 0}
code{display:block;margin:14px 0;padding:14px;border-radius:12px;background:#16233a;overflow-wrap:anywhere;font-size:1.05rem}button{font:inherit;font-weight:700;padding:12px 22px;border:0;border-radius:12px;background:#2ec4b6;color:#06201d}p{color:#a9b8d0}</style>
<main><div style="font-size:3rem">${t.ok ? '✅' : '⚠️'}</div>${t.ok
  ? `<h1>The meeting point is running</h1><p>This is its address. Copy it into the chat with Claude:</p><code id="a">${origin}</code><button onclick="navigator.clipboard.writeText(document.getElementById('a').textContent).then(()=>{this.textContent='✓ Copied'})">Copy address</button>`
  : `<h1>Something isn’t working yet</h1><p>${String(t.error).replace(/[<&]/g, '')}</p>`}</main></html>`;
