import { GameMeta } from '../types/arcade';

export const GAMES: GameMeta[] = [
  {
    id: 'connect4',
    title: 'Connect 4',
    tagline: '4-in-a-Row Gravity Duel',
    description:
      'Drop neon discs into the 7×6 grid. Features smooth drop physics, winning line highlight, and an alpha-beta Minimax AI.',
    accent: 'cyan',
    playersLabel: '1v1 / Solo AI',
  },
  {
    id: 'tictactoe',
    title: 'Infinite Tic-Tac-Toe',
    tagline: 'Zero Draws • 3-Mark Limit',
    description:
      'Classic 3×3 with a tactical twist: each player holds at most 3 marks. Placing a 4th vanishes your oldest blinking mark!',
    accent: 'magenta',
    playersLabel: '1v1 / Solo AI',
  },
  {
    id: 'memory',
    title: 'Memory Match Duel',
    tagline: 'Synchronized Card Grid',
    description:
      'Flip cards on a shared synchronized 4×4 board. Matching pairs score +1 and grant a bonus turn. Highest pair count wins.',
    accent: 'lime',
    playersLabel: '1v1 / Solo AI',
  },
  {
    id: 'quickdraw',
    title: 'Quick-Draw Reaction',
    tagline: 'Best-of-5 Reflex Showdown',
    description:
      'Wait for the neon signal, then strike in milliseconds. False starts forfeit the round. Local mode uses A vs L keys or split touch!',
    accent: 'amber',
    playersLabel: '1v1 / Solo AI',
  },
];
