# Money Moves meeting point

A tiny [Cloudflare Worker](https://developers.cloudflare.com/workers/) that lets several devices play the same
[Money Moves](https://misterclarity.github.io/money-moves/) game: everyone who opens the same room gets the messages of that room.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/misterclarity/money-moves/tree/main/relay)

## Set it up

1. Tap the button, sign in to Cloudflare (a free account is enough) and connect GitHub when it asks.
2. Leave all fields as they are and deploy.
3. Open the address you get, for example `https://money-moves-relay.your-name.workers.dev`. The page says whether everything works.
4. Put that address into `RELAY` at the top of `src/net.js` of the game and build it (`python3 tools/build.py`).

## What it does, and what it doesn't

- It passes messages between the devices in a room. It can't read them: the game encrypts them with a key made from the
  game code, and the code itself is never sent here.
- It stores one thing per room, for a day: a random key that proves who opened the room, so nobody else can take over as host.
- Rooms run inside the EU. Cloudflare sees the IP addresses of the devices, like every web server does.
- Only the pages listed in `ORIGINS` in `wrangler.jsonc` can use it (plus the offline file and local tests).
- Limits: 12 guests per room, 256 kB per message, 800 messages in ten seconds per device.
- It needs only the free plan. If the free amount for a day is ever used up, online games pause until midnight UTC; nothing is charged.

## Try it on your computer

```
npm install
npx wrangler dev
```

The game uses that copy when `window.MM_RELAY = 'http://127.0.0.1:8787'` is set before it loads.
To delete the meeting point, remove the Worker `money-moves-relay` in the Cloudflare dashboard.
