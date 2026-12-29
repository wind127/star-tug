# Star Tug · A 90-second star hunt at sea

**English** · [简体中文](README.zh-CN.md) · **[Play now](https://wind127.github.io/star-tug/)** · [Portrait mode](https://wind127.github.io/star-tug/portrait.html) · [Quick start](#quick-start) · [Invite friends](#give-the-captain-a-hand-or-send-a-shark) · [v1.1.0](https://github.com/wind127/star-tug/releases/tag/v1.1.0)

**Eight stars on the towline. Fifteen seconds left. Can you make it back to the lighthouse?** Steer a cat’s tugboat in this 90-second 3D browser game. Play solo or let friends on the same Wi-Fi use their phones to send a shield or a shark.

[![The boat, pink route rings and harbor map in a live run of Star Tug](实机画面.png)](https://wind127.github.io/star-tug/)

## Quick start

**One-line setup prompt** for a local AI assistant

```text
Extract the offline v1.1.0 ZIP from https://github.com/wind127/star-tug into a new folder, open index.html in a WebGL 2 browser, collect at least one star and dock at the lighthouse, then report the score before and after docking and the local file path.
```

[Open the game in English](https://wind127.github.io/star-tug/?lang=en) in Chrome or Edge with WebGL 2 and press **Set sail**. Sail down with WASD or the arrow keys, collect a few stars and turn back into the glowing circle. Watch the score rise as you dock. Drag on a touchscreen or hold the mouse button to steer. Press Space to dash and Esc to pause.

The captain and phone screens each use the browser’s language. Append `?lang=en` or `?lang=zh` to either URL to override it. **Shark** attacks the chain. **Shield** protects it for six seconds. Some effects, badges and artwork remain in Chinese. Use the current source for English phone controls. The v1.1.0 download is in Chinese.

**Offline** · [Download the v1.1.0 ZIP](https://github.com/wind127/star-tug/releases/download/v1.1.0/star-tug-v1.1.0.zip), extract it into a new folder and open `index.html` or `竖屏模式.html` for a 9:16 view. In this Chinese edition, click **出发捞星** (Set sail). Hold ↓ until a star trails the boat, then steer back with ↑ into the lighthouse circle. **Check that the score rises at the dock.**

Solo play needs no server. The online share code opens separate games. For live spectator moves, use the local network setup below.

## Try the first offshore route

| [Play in your browser](https://wind127.github.io/star-tug/) | [Fixed 9:16 view](https://wind127.github.io/star-tug/portrait.html) |
| :---: | :---: |
| <img src="docs/qr-game.png" width="164" alt="Open the regular game on a phone"> | <img src="docs/qr-portrait.png" width="164" alt="Open portrait mode on a phone"> |

You get a bonus star for every four you bring home. Deliveries in the last 15 seconds score double, so a chain of eight earns 20 points. Undelivered stars score nothing.

1. Find your white arrow on the map. Yellow marks the harbor, red marks sharks and pink rings mark routes. Head down from the lighthouse through the first ring.
2. Follow the arrows down, then turn toward the lower right. Pass the next two rings in eight seconds. Each ring recharges your dash. If time runs out, try again or head home.
3. Completing a route adds eight stars and draws in nearby stars for six seconds. Each of the four routes pays once per round. Dash into a shark to knock out three stars.

## Give the captain a hand or send a shark

| Key | Move | Effect |
| --- | --- | --- |
| 1 | Star shower | Drop seven stars near the boat |
| 2 | Shark | Chase the towline and scatter stars the captain can recover |
| 3 | Shield | Block bites and whirlpools for six seconds |
| 4 | Whirlpool | Pull the boat off course. Dash into the center to break it and release five stars |

Test the moves with number keys in solo mode. To let friends play, connect the computer and phones to the same trusted network and install Node.js 20+ on the computer.

1. In the extracted folder, run `node party.cjs` or double-click `联机试玩.cmd` on Windows.
2. Open the captain URL in the terminal and click **邀请观众** (Invite spectators). Friends scan the QR code on their phones.
3. Close the invitation and start the run. Spectators can trigger a move every three seconds. Press Ctrl+C in the terminal to stop the server.

Use nicknames because names appear on the captain’s screen. Keep the room QR code and local address private. There is no Douyin chat, account or gift integration.

## Build from source

The repository includes a playable `index.html`. To rebuild after editing the source, use Node.js 22.

```sh
npm ci
npm run build
npm test
```

Run `npm run check:browser` to check offline play, route rings, QR codes, touch controls and local multiplayer. The test needs Chromium headless shell. Set `HEADLESS_SHELL` to its executable path.

The game generates models, water, icons and music in code. The Three.js and qrcode-generator notices are in `index.html`. [Chinese guide](玩法说明.md) · [Game cover](游戏封面.png) · [Original release](https://github.com/wind127/star-tug/releases/tag/v1.0.0)
