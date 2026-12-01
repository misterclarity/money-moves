# 💸 Money Moves

A 3D property-trading board game that teaches teens how to manage money: budgeting, saving, investing and avoiding debt. Play in **English or German**, with **dollars or euros**.

**▶ Play it:** https://misterclarity.github.io/money-moves/

## Install it or take it offline

- **Install as an app:** on the setup screen tap **📲 Install app** (Chrome, Edge, Android). On iPhone or iPad, tap Share in Safari, then **Add to Home Screen**. The installed app opens full screen and works without internet.
- **Single-file version:** the setup screen links to [`money-moves-offline.html`](https://misterclarity.github.io/money-moves/money-moves-offline.html). It is the whole game, music included, in one HTML file. Open it from any folder or USB stick, no internet needed.

The web version loads the music separately so the first load is smaller, and caches it for offline play.

## Features

- **3D board** built with [A-Frame](https://aframe.io) 1.8.0. Drag to rotate, pinch or scroll to zoom, and tap a tile or building to see what it does.
- **A town that grows with the game:** every tile has its own little 3D landmark (a bank with a piggy bank, a stock-market chart that follows the real prices, a campfire at Budget Bootcamp, a siren at Overspent, a spinning coin at Payday, …). Each venture is built as its own business when someone buys it (lemonade stand, dog house, schoolhouse, bakery with a giant cupcake, bike garage, video studio, a startup tower with a rocket that launches, …) and grows taller with every ⭐ upgrade, with a flag and border in the owner's colour.
- **Money you can see:** coins fly between players, buildings, the bank and the piggy bank in the middle whenever money moves; amounts float up over the tokens; coin towers in the middle show everyone's net worth. Tokens wear what their players have achieved: a 🎓 graduation cap for a course, a 🛡️ shield when insured, a crown for the leader, a golden ring at the savings goal, and an iron ball and chain that grows with debt.
- **Animation:** the town rises when a game starts, tokens squash and stretch as they hop, the current player's token breathes, markets crash and boom with big arrows, badges pop up as medals, and the winner gets confetti. Slow devices automatically switch to fewer pixels and no shadows.
- **2–4 players**: people on one device, CPU players, or friends on their own devices.
- **Payday budget:** at every Payday you split your paycheck with sliders into needs & bills (cash), wants (fun money) and savings. Presets: ⚖️ 50/30/20, 🐷 Super saver and 🎉 Fun first. You can let the game reuse your split automatically and change it any time under 💰 Money.
- **Fun money vs. impulse buys:** treats at the Impulse Mall paid from fun money count as planned. Anything beyond that comes out of your cash and counts as an impulse buy on the report card.
- **😊 Wellbeing:** every player has a wellbeing meter (0–100, starts at 60) that drops at every Payday. Fun money is what keeps it up: in 💰 Money you can spend it on a park day with friends (free, once per Payday), a concert, theatre or museum visit, a massage, a weekend retreat, or a sports club membership that costs a little every Payday and lifts wellbeing every Payday. Donating and planned treats help a little; being sent to Budget Bootcamp and missed loan payments hurt. At 15 or less you burn out: you skip a turn (and on Medium/Hard spend some cash on stress buys). At the end, every point above 50 adds 2 to your score. A 😟 tip and a little rain cloud over the token warn you when it gets low.
- **Taxes like real life (Medium & Hard):** income tax is taken out of every paycheck, so the Payday budget splits your take-home (net) pay. The 🧾 Tax Office tile taxes the side-hustle income your ventures earned since your last visit. Money you keep isn't taxed again.
- **Trading:** under 🏪 Ventures → **🤝 Trade with another player**, offer ventures and/or cash to any player and ask for theirs in return. The other player can accept, decline or send a **🔁 counter-offer** (up to two rounds of back-and-forth). CPU players accept fair deals, ask for more cash when an offer is too low, and sometimes make offers themselves to complete a set. Ventures keep their ⭐ upgrades when they change hands.
- **Insurance:** in 💰 Money, buy 🛡️ insurance for a small premium at sign-up and every Payday. When a Life Happens card breaks your phone, laptop or bike, or you have an accident, you pay only the deductible. The report card shows premiums paid vs. what insurance covered.
- **Courses:** also in 💰 Money, take a 🎓 course to raise your paycheck for the rest of the game. The panel shows how many Paydays it takes to pay for itself and how many are left, so starting early pays off.
- **Stock market:** under 💰 Money → **📈 Investments**, buy and sell an index fund (all levels) and, on Medium and Hard, the riskier TrendTech stock. Prices move every round with small ups and downs, the occasional crash or boom, and a long-term upward trend for the index. Landing on the 📈 Stock Market tile pays a 3% dividend on your index fund. Investments count toward net worth and are sold automatically before you'd have to borrow or sell a venture. The 📈 chip in the top bar shows how the index moved last round.
- **Badges:** 21 🏅 badges for smart money moves (reach your goal, save 30%+ at 3 Paydays, skip impulse buys, pay off a loan, …). Tap **🏅 Badges** on the start screen to see the collection on this device.
- **Net-worth chart:** the game-over report shows every player's net worth round by round. Hover or tap the chart to see the exact values.
- **Money lessons built into the rules**: compound interest, side-hustle ventures that earn income, a quiz, surprise "Life Happens" cards, taxes and savings goals. Every game ends with a report card.
- **English and German:** switch with **EN / DE** on the setup screen (German defaults to euros, and you can pick **$ / €** separately). In multiplayer, every player picks their own language (in the lobby or the ☰ menu) and sees popups, messages and the game log in it; amounts use the host's currency.
- **⚡ Fast mode:** switch it on at the start screen or in the ☰ menu. Moves and CPU turns run about twice as fast, and simple notices (bills, taxes, quiz answers, Life Happens results) close by themselves after a few seconds — tap one to keep it open. In multiplayer the host's setting applies to everyone.
- **🧭 First-game guide:** on a device's first game, short tips point at what to tap: rolling, buying a venture, budgeting at Payday, your savings goal, the stock market and trading. Each tip shows once; **Skip guide** turns them off, and the start-screen switch turns them back on to replay.
- **Auto-save**: the host's device saves the game after every turn.
- **Sound and music**: real recorded dice, chip, card and coin sounds, fanfares for big moments, and background music in three styles: 🎉 Upbeat, ☕ Calm lo-fi, or 🔀 Mix (the default). Tap 🎵 to pick a style, skip tracks, turn music or sound effects on or off, and change their volume.

## Difficulty levels

| | 🌱 Easy | ⚖️ Medium | 🔥 Hard |
|---|:-:|:-:|:-:|
| Paychecks with a budget, savings interest | ✅ | ✅ | ✅ |
| 📈 Investing | Index fund | + TrendTech stock | + TrendTech stock |
| 🛡️ Insurance deductible | $10 | $25 | $25 |
| 🎓 Courses | Online certificate | + Job training program | + Job training program |
| Buy ventures, customer fees, full-set bonus, trading | ✅ | ✅ | ✅ |
| Money Quiz | 3 choices | 4 choices | 4 choices + credit questions |
| ⭐ Venture upgrades (⭐ on any venture; a full set unlocks ⭐⭐ and ⭐⭐⭐) | – | ✅ | ✅ |
| 🧾 Income tax from every paycheck + Tax Office for side-hustle income (Easy: optional "Give Back" donation instead) | – | ✅ | ✅ |
| 😊 Wellbeing drop per Payday | 10 | 12 | 14 |
| Bigger surprise costs | – | ✅ | ✅ |
| When you can't pay | Safety net covers it, but you go to Budget Bootcamp and skip a turn | Ventures sold at half price, then bankruptcy | Loan up to your credit limit, then sales, then bankruptcy |
| 💳 Borrowing and loans | – | – | ✅ |
| 📊 Credit score (sets your interest rate and limit) | – | – | ✅ |
| 📅 Minimum payments (due before the paycheck) and late fees | – | – | ✅ |
| 📈 Inflation every 5 rounds | – | – | ✅ |
| Credit-card, buy-now-pay-later and payday-loan cards | – | – | ✅ |
| Starting cash | $400 | $300 | $250 |

## Playing on several devices

Multiplayer runs peer-to-peer over WebRTC, so no game server is involved.

1. **Host:** in setup, set a player to **📡 Other device**. An invite appears as a QR code and as a copyable code.
2. **Friend:** open this page and tap **📡 Join a friend's game**. Scan the QR code or paste the invite. If the page is served over https (as it is on GitHub Pages), the friend can also scan the invite QR with their phone's camera app, which opens the game with the invite already filled in.
3. **Friend:** send the reply code back to the host by QR or by pasting it.
4. **Host:** paste or scan the reply code, then start the game.

The host's device runs the game. Guests see the same board and make their own moves, including budgets and trades. If a guest disconnects, a CPU takes over their seat.

- Devices on the **same Wi-Fi** can connect even without internet.
- Devices on **different networks** need internet. The game uses a public STUN server only to find a route between the devices. Some strict networks (school, corporate, some mobile carriers) may block direct connections.

## Files

| File | What it is |
|---|---|
| `index.html` | The game (sound effects embedded, music loaded from `audio/`) |
| `money-moves-offline.html` | The same game as one self-contained file, music included |
| `sw.js`, `manifest.webmanifest`, `icons/` | Make the site installable and playable offline |
| `audio/` | Background music |

## Credits: music and sound

- **Music:** “Sergio’s Magic Dustbin” and “Club Seamus” by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). The tracks were re-encoded to a smaller file size; the music itself is unchanged.
- **Lo-fi music:** “Fire Place” (from *Winter Lofi*) and “Sense Of Purpose” (from *Spring at Last (LOFI TAPE)*) by [HoliznaCC0](https://freemusicarchive.org/music/holiznacc0), public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). Loudness-matched and re-encoded to a smaller file size.
- **Sound effects:** [Kenney](https://kenney.nl) Casino, UI, Digital and RPG audio packs, public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)).
- **Fanfares:** Beatscribe, [Homebrew Free Jingle and Fanfare Music Assets](https://github.com/Beatscribe/homebrew_vgm), public domain (CC0).

## Third-party code (bundled in the HTML files)

- [A-Frame](https://github.com/aframevr/aframe) 1.8.0, MIT License
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), MIT License, © Kazuhiko Arase
- [jsQR](https://github.com/cozmo/jsQR), Apache License 2.0, © Cosmo Wolfe
