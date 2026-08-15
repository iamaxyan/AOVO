# Aovo — Random Video Chat (MVP)

Pairs two random strangers for a live 1-on-1 **audio + video** call, with a
**Next** button to jump to a new person. Omegle-style, built as a single
Node.js app you can run locally and deploy in minutes.

## How it works

```
Browser A ──WebSocket──┐                    ┌──WebSocket── Browser B
 (camera + mic)        │   Node server      │   (camera + mic)
                       ├─ serves web client │
                       ├─ matchmaking queue │
                       └─ signaling relay ──┘
        └──────── WebRTC media (peer-to-peer, direct A ↔ B) ────────┘
```

The server only **introduces** two strangers and forwards the WebRTC handshake
(SDP + ICE). The actual audio/video flows **directly browser-to-browser** — it
never passes through the server.

## Run locally

Requires **Node.js 18+**.

```bash
npm install
npm start
```

Open **http://localhost:3000** in **two** browser windows.

1. Accept the 18+ gate and allow camera/mic in both windows.
2. Click **Start** in both → they get matched → you see and hear each other.
3. Click **Next** to skip, **Stop** to leave, **Report** to flag + skip.

> **Testing on one machine:** use **headphones** in at least one window or the
> two tabs will echo/screech. For a real audio test, open the site on **two
> different devices**. Both tabs can share the same webcam — that's fine.

Health check: `GET /healthz` → `200 ok`.

## Deploy

HTTPS is required for camera/mic access — both hosts below provide it, plus
WebSocket support, automatically. The server reads `process.env.PORT`.

### Railway ([railway.app](https://railway.app))

1. Push this folder to a GitHub repo.
2. Railway → **New Project → Deploy from GitHub repo** → pick the repo.
3. It auto-detects Node and runs `npm install` + `npm start`. Done — open the
   generated URL.

### Render ([render.com](https://render.com))

1. Push to GitHub.
2. Render → **New → Web Service** → connect the repo.
3. **Build command:** `npm install` · **Start command:** `npm start`.
4. Deploy and open the `*.onrender.com` URL.
   > Render's free tier sleeps after inactivity, so the first visit may be slow.

## Adding TURN (for full connectivity)

Free STUN connects roughly 80% of users. The rest (strict firewalls, corporate
/ university / carrier-grade NAT) need a **TURN relay**. Add your TURN server to
`iceServers` in `public/app.js`:

```js
{ urls: 'turn:YOUR_TURN_HOST:3478', username: 'user', credential: 'pass' },
```

- Quick start: a hosted free tier such as **metered.ca** (Open Relay).
- Full control: self-host **coturn** on a small VM.

## Limitations (honest scope)

This is an MVP. Deliberately **not** included yet:

- **AI/content moderation** — no automated video screening. Only manual
  **Report** + an 18+ gate. Add real moderation before any public launch.
- **IP privacy** — WebRTC P2P exposes each peer's IP to the other. Routing
  media through an SFU (e.g. mediasoup/LiveKit) would hide it.
- **Bans / persistence** — no accounts, database, or ban enforcement; state is
  in-memory and resets on restart.
- **Interest/region matching** — matchmaking is purely first-come, first-served.

See `omegle_architecture_guide.pdf` for the production architecture these map to.
