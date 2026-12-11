# Pawan Arcade

A polished, commercial-grade brain games, mental math, and 1v1 duel platform — built with Vite, React, TypeScript, Tailwind CSS, PeerJS, and Web Audio.

## 8 Games Included

### Brain & Math
1. **Sudoku** — Procedural 9×9 puzzles with Easy, Medium, Hard, and Expert tiers, Pencil Notes, smart row/column/box/digit highlighting, Undo, Mistake counter, Hints, and live 1v1 progress races.
2. **Math Duel** — Mental arithmetic covering `+`, `−`, `×`, `÷`, squares, and percentages across Easy, Medium, Hard, and Adaptive tiers. Supports 60s Time Attack, Endless Streak (3 lives), Local 2-Player, and synchronized 1v1 live duels.
3. **Cross Math** — Interlocking number crossword grids across Compact (5×5), Standard (5×5 mixed ops), and Master (7×7) difficulties, playable Solo or as a 1v1 race.
4. **SNAC Mode** — Zero-timer, zero-pressure endless puzzle stream rotating through Mini Sudoku (4×4 & 6×6), Mini Cross Math, Missing Operator equations, and Number Pattern Sequences.

### Classic 1v1 & Chill Duels
5. **Connect 4** — 7×6 grid with smooth drop animations, win-line highlights, and alpha-beta Minimax AI.
6. **Infinite Tic-Tac-Toe** — 3×3 board with a 3-mark limit per player (placing a 4th vanishes your oldest mark — zero draws).
7. **Memory Match Duel** — Synchronized 4×4 card grid with bonus turns on matches and memory-tracking Solo AI.
8. **Quick-Draw Reaction** — Best-of-5 millisecond reflex showdown with false-start detection and split-screen `A` vs `L` local duels.

## Player Progression & Private Rooms
- **Sticky Player Profile (`localStorage`)**: Customizable display name, 8 avatar badges, Daily Streak, Games Played, Win Rate, and Personal Bests per game.
- **Play with Friends**: Private room codes (`PLAY-XXXX`), one-click invite links (`?room=CODE`), disconnect/rejoin recovery, and seamless game switching without leaving the room.

## Local Development & Deployment

```bash
npm install
npm run dev
npm run build
```

Deploy on **Vercel** by pushing `neon-arcade/` to GitHub and importing the repository with the default Vite preset (`npm run build` / `dist`). `vercel.json` is preconfigured for SPA routing.
