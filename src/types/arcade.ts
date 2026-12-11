export type GameId =
  | 'connect4'
  | 'tictactoe'
  | 'memory'
  | 'quickdraw'
  | 'sudoku'
  | 'mathduel'
  | 'crossmath'
  | 'snac';

export type GameCategory = 'all' | 'brain' | 'duels' | 'chill';
export type PlayMode = 'solo' | 'local' | 'online';
export type PlayerId = 'p1' | 'p2';

export type ConnectionStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface ScoreBoard {
  p1: number;
  p2: number;
  draws: number;
}

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  description: string;
  category: Exclude<GameCategory, 'all'>;
  categoryTag: string;
  accent: 'cyan' | 'magenta' | 'lime' | 'amber' | 'violet' | 'emerald' | 'sky' | 'teal';
  playersLabel: string;
  supportsSolo: boolean;
  supportsLocal: boolean;
  supportsOnline: boolean;
}

export interface GameSnapshot {
  game: GameId;
  matchSeed: number;
  data: unknown;
}

export type PeerMessage =
  | { type: 'HELLO'; name: string; clientId: string }
  | {
      type: 'WELCOME';
      p1Name: string;
      p2Name: string;
      activeGame: GameId | null;
      scores: ScoreBoard;
      matchSeed: number;
      startingPlayer: PlayerId;
      snapshot: GameSnapshot | null;
    }
  | { type: 'SWITCH_GAME'; game: GameId | null; matchSeed: number; startingPlayer: PlayerId }
  | { type: 'REMATCH'; game: GameId; matchSeed: number; startingPlayer: PlayerId }
  | { type: 'GAME_PACKET'; game: GameId; matchSeed: number; payload: unknown }
  | { type: 'SCORE_SYNC'; scores: ScoreBoard }
  | { type: 'NAME_UPDATE'; player: PlayerId; name: string }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number };

export interface OnlineMatchProps {
  mode: PlayMode;
  localPlayer: PlayerId;
  isHost: boolean;
  p1Name: string;
  p2Name: string;
  matchSeed: number;
  startingPlayer: PlayerId;
  isOpponentConnected: boolean;
  restoredSnapshot: GameSnapshot | null;
  lastPacket: { game: GameId; matchSeed: number; payload: unknown; seq: number } | null;
  sendPacket: (game: GameId, matchSeed: number, payload: unknown) => void;
  onGameComplete: (winner: PlayerId | 'draw') => void;
  onSnapshotChange: (snapshot: GameSnapshot) => void;
  onRequestRematch: () => void;
  onRecordPersonalBest?: (
    game: GameId,
    value: number,
    label: string,
    higherIsBetter: boolean
  ) => void;
  onRecordProgressOnly?: () => void;
}
