# NEON ARCADE — Zero-Backend Browser P2P Mini-Game Hub

A production-ready, browser-only multiplayer and solo mini-game arcade built with **Vite + React + TypeScript + Tailwind CSS**, **PeerJS (WebRTC)**, and the **Web Audio API**.

No backend server, no database, no login, and no API keys required. Ready for one-click deployment on **Vercel**.

---

## Features

### Zero-Backend P2P Multiplayer (PeerJS / WebRTC)
- **Short Room Codes**: Host creates a room (e.g., `PLAY-7X4K`) and shares either the code or a one-click invite URL (`?room=PLAY-7X4K`).
- **Direct Browser-to-Browser DataChannels**: Uses PeerJS WebRTC data channels (no Socket.io or Node WebSocket server).
- **Resilient Connection Lifecycle**: Live latency & connection status indicator, 3-second heartbeat detection, mid-game snapshot state recovery, disconnect banner, and one-click **Rejoin Room**.
- **Switch Game Anytime**: Switch between any of the 4 games inside an active multiplayer room while keeping the room and live session scoreboard intact.
- **Rematch Support**: Instant rematch with alternating first-turn priority.

### 4 Built-in Games (Solo AI • Online P2P • Local 2-Player)
1. **Connect 4** — Smooth gravity drop animations, winning 4-in-a-row line highlight, and an alpha-beta Minimax AI.
2. **Infinite Tic-Tac-Toe** — 3×3 grid where each player can hold at most 3 marks; placing a 4th removes the blinking oldest mark (zero draws possible), powered by Minimax AI.
3. **Memory Match Duel** — Deterministic synchronized 4×4 card grid with bonus turns on matches and memory-tracking Solo AI.
4. **Quick-Draw Reaction Duel** — Best-of-5 millisecond reflex showdown with false-start detection, local relative `performance.now()` timing (fair across network latency), and split-screen `A` vs `L` keys / touch pads for Local 2-Player mode.

### Synthesized Arcade Audio
- Pure **Web Audio API** sound effects (clicks, disc drops, card flips, match chimes, countdown beeps, false-start buzz, victory fanfare) with persistent mute toggle.

---

## Project Structure

```text
neon-arcade/
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.ts
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vercel.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── components/
    │   ├── JoinRoomModal.tsx
    │   ├── Navbar.tsx
    │   ├── RoomPanel.tsx
    │   ├── Scoreboard.tsx
    │   └── SwitchGameModal.tsx
    ├── data/
    │   └── games.ts
    ├── games/
    │   ├── Connect4Game.tsx
    │   ├── InfiniteTicTacToeGame.tsx
    │   ├── MemoryMatchGame.tsx
    │   └── QuickDrawGame.tsx
    ├── hooks/
    │   └── useMultiplayer.ts
    ├── lib/
    │   └── sound.ts
    └── types/
        └── arcade.ts
```

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

---

## Push to GitHub & Deploy on Vercel

### 1. Push to GitHub
From inside the `neon-arcade/` directory:

```bash
git init
git add .
git commit -m "Initial commit: Neon Arcade zero-backend P2P mini-game hub"
git branch -M main
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/neon-arcade.git
git push -u origin main
```

### 2. Deploy on Vercel (One Click)
1. Go to [vercel.com/new](https://vercel.com/new) and import your `neon-arcade` GitHub repository.
2. Vercel auto-detects **Vite**:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. No environment variables are needed. Click **Deploy**.
4. `vercel.json` is already configured with SPA rewrites (`/(.*) -> /index.html`) so invite links like `https://your-app.vercel.app/?room=PLAY-7X4K` resolve cleanly.
