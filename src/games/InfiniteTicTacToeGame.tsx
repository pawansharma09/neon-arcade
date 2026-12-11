import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Flame, RotateCcw, Sparkles } from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import { sound } from '../lib/sound';

const WIN_LINES: [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

interface TicSnapshot {
  p1Marks: number[];
  p2Marks: number[];
  turn: PlayerId;
  winner: PlayerId | null;
  winLine: number[] | null;
}

function getWinnerFromMarks(marks: number[]): number[] | null {
  if (marks.length < 3) return null;
  for (const line of WIN_LINES) {
    if (line.every((idx) => marks.includes(idx))) {
      return line;
    }
  }
  return null;
}

function applyMoveToQueues(
  p1Marks: number[],
  p2Marks: number[],
  actor: PlayerId,
  idx: number
): { nextP1: number[]; nextP2: number[]; vanished: number | null } {
  if (actor === 'p1') {
    const next = [...p1Marks];
    let vanished: number | null = null;
    if (next.length >= 3) {
      vanished = next.shift() ?? null;
    }
    next.push(idx);
    return { nextP1: next, nextP2: [...p2Marks], vanished };
  }
  const next = [...p2Marks];
  let vanished: number | null = null;
  if (next.length >= 3) {
    vanished = next.shift() ?? null;
  }
  next.push(idx);
  return { nextP1: [...p1Marks], nextP2: next, vanished };
}

function getAvailableMoves(p1Marks: number[], p2Marks: number[]): number[] {
  const occupied = new Set([...p1Marks, ...p2Marks]);
  const moves: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (!occupied.has(i)) moves.push(i);
  }
  return moves;
}

function evaluateInfiniteTic(p1Marks: number[], p2Marks: number[], aiPlayer: PlayerId): number {
  const aiMarks = aiPlayer === 'p1' ? p1Marks : p2Marks;
  const oppMarks = aiPlayer === 'p1' ? p2Marks : p1Marks;
  let score = 0;

  if (aiMarks.includes(4)) score += 3;
  if (oppMarks.includes(4)) score -= 3;

  for (const line of WIN_LINES) {
    const aiCount = line.filter((c) => aiMarks.includes(c)).length;
    const oppCount = line.filter((c) => oppMarks.includes(c)).length;
    if (aiCount === 2 && oppCount === 0) score += 8;
    if (oppCount === 2 && aiCount === 0) score -= 9;
  }
  return score;
}

function minimaxTic(
  p1Marks: number[],
  p2Marks: number[],
  turn: PlayerId,
  depth: number,
  alpha: number,
  beta: number,
  aiPlayer: PlayerId
): { move: number; score: number } {
  const p1Win = getWinnerFromMarks(p1Marks);
  if (p1Win) {
    return { move: -1, score: aiPlayer === 'p1' ? 100 + depth : -100 - depth };
  }
  const p2Win = getWinnerFromMarks(p2Marks);
  if (p2Win) {
    return { move: -1, score: aiPlayer === 'p2' ? 100 + depth : -100 - depth };
  }
  if (depth === 0) {
    return { move: -1, score: evaluateInfiniteTic(p1Marks, p2Marks, aiPlayer) };
  }

  const moves = getAvailableMoves(p1Marks, p2Marks);
  // Center first for better pruning
  moves.sort((a, b) => (a === 4 ? -1 : b === 4 ? 1 : 0));

  const isMax = turn === aiPlayer;
  const nextTurn: PlayerId = turn === 'p1' ? 'p2' : 'p1';

  if (isMax) {
    let bestScore = -Infinity;
    let bestMove = moves[0];
    for (const m of moves) {
      const { nextP1, nextP2 } = applyMoveToQueues(p1Marks, p2Marks, turn, m);
      const score = minimaxTic(nextP1, nextP2, nextTurn, depth - 1, alpha, beta, aiPlayer).score;
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
      alpha = Math.max(alpha, bestScore);
      if (alpha >= beta) break;
    }
    return { move: bestMove, score: bestScore };
  } else {
    let bestScore = Infinity;
    let bestMove = moves[0];
    for (const m of moves) {
      const { nextP1, nextP2 } = applyMoveToQueues(p1Marks, p2Marks, turn, m);
      const score = minimaxTic(nextP1, nextP2, nextTurn, depth - 1, alpha, beta, aiPlayer).score;
      if (score < bestScore) {
        bestScore = score;
        bestMove = m;
      }
      beta = Math.min(beta, bestScore);
      if (alpha >= beta) break;
    }
    return { move: bestMove, score: bestScore };
  }
}

export const InfiniteTicTacToeGame: React.FC<OnlineMatchProps> = ({
  mode,
  localPlayer,
  isHost,
  p1Name,
  p2Name,
  matchSeed,
  startingPlayer,
  isOpponentConnected,
  restoredSnapshot,
  lastPacket,
  sendPacket,
  onGameComplete,
  onSnapshotChange,
  onRequestRematch,
}) => {
  const [p1Marks, setP1Marks] = useState<number[]>([]);
  const [p2Marks, setP2Marks] = useState<number[]>([]);
  const [turn, setTurn] = useState<PlayerId>(startingPlayer);
  const [winner, setWinner] = useState<PlayerId | null>(null);
  const [winLine, setWinLine] = useState<number[] | null>(null);

  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);

  useEffect(() => {
    if (
      restoredSnapshot &&
      restoredSnapshot.game === 'tictactoe' &&
      restoredSnapshot.matchSeed === matchSeed
    ) {
      const snap = restoredSnapshot.data as TicSnapshot;
      setP1Marks(snap.p1Marks);
      setP2Marks(snap.p2Marks);
      setTurn(snap.turn);
      setWinner(snap.winner);
      setWinLine(snap.winLine);
      reportedRef.current = snap.winner !== null;
      return;
    }
    setP1Marks([]);
    setP2Marks([]);
    setTurn(startingPlayer);
    setWinner(null);
    setWinLine(null);
    reportedRef.current = false;
  }, [matchSeed, startingPlayer, restoredSnapshot]);

  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'tictactoe',
        matchSeed,
        data: { p1Marks, p2Marks, turn, winner, winLine } satisfies TicSnapshot,
      });
    }
  }, [p1Marks, p2Marks, turn, winner, winLine, mode, isHost, matchSeed, onSnapshotChange]);

  const placeMark = useCallback(
    (idx: number, actor: PlayerId) => {
      if (winner) return false;
      if (turn !== actor) return false;
      if (p1Marks.includes(idx) || p2Marks.includes(idx)) return false;

      const { nextP1, nextP2, vanished } = applyMoveToQueues(p1Marks, p2Marks, actor, idx);
      setP1Marks(nextP1);
      setP2Marks(nextP2);

      if (vanished !== null) {
        sound.playVanish();
      } else {
        sound.playPlace(actor === 'p1');
      }

      const actorMarks = actor === 'p1' ? nextP1 : nextP2;
      const line = getWinnerFromMarks(actorMarks);
      if (line) {
        setWinner(actor);
        setWinLine(line);
        if (!reportedRef.current) {
          reportedRef.current = true;
          onGameComplete(actor);
          if (mode === 'solo') {
            actor === 'p1' ? sound.playWin() : sound.playLose();
          } else if (mode === 'online') {
            actor === localPlayer ? sound.playWin() : sound.playLose();
          } else {
            sound.playWin();
          }
        }
      } else {
        setTurn(actor === 'p1' ? 'p2' : 'p1');
      }
      return true;
    },
    [p1Marks, p2Marks, turn, winner, mode, localPlayer, onGameComplete]
  );

  // Online sync
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'tictactoe' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as { type?: string; idx?: number };
    if (payload.type === 'PLACE' && typeof payload.idx === 'number') {
      const opponent: PlayerId = localPlayer === 'p1' ? 'p2' : 'p1';
      placeMark(payload.idx, opponent);
    }
  }, [lastPacket, mode, matchSeed, localPlayer, placeMark]);

  // Solo AI
  useEffect(() => {
    if (mode !== 'solo' || winner || turn !== 'p2') return;
    const timer = window.setTimeout(() => {
      const { move } = minimaxTic(p1Marks, p2Marks, 'p2', 6, -Infinity, Infinity, 'p2');
      if (move !== -1) {
        placeMark(move, 'p2');
      }
    }, 360);
    return () => window.clearTimeout(timer);
  }, [mode, winner, turn, p1Marks, p2Marks, placeMark]);

  const handleCellClick = (idx: number) => {
    if (winner) return;
    if (mode === 'solo' && turn !== 'p1') return;
    if (mode === 'online') {
      if (!isOpponentConnected || turn !== localPlayer) return;
      if (placeMark(idx, localPlayer)) {
        sendPacket('tictactoe', matchSeed, { type: 'PLACE', idx });
      }
      return;
    }
    placeMark(idx, turn);
  };

  const p1Fading = !winner && turn === 'p1' && p1Marks.length === 3 ? p1Marks[0] : -1;
  const p2Fading = !winner && turn === 'p2' && p2Marks.length === 3 ? p2Marks[0] : -1;

  const canClick =
    !winner &&
    (mode === 'local' ||
      (mode === 'solo' && turn === 'p1') ||
      (mode === 'online' && isOpponentConnected && turn === localPlayer));

  const activeName = turn === 'p1' ? p1Name : p2Name;
  const winnerName = winner === 'p1' ? p1Name : winner === 'p2' ? p2Name : null;

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Status */}
      <div className="w-full max-w-md flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
        <div className="flex items-center gap-2.5">
          {winner ? (
            <>
              <Sparkles className={`w-5 h-5 ${winner === 'p1' ? 'text-cyan-400' : 'text-pink-400'}`} />
              <span className="font-semibold text-base sm:text-lg">{winnerName} Wins!</span>
            </>
          ) : (
            <>
              <span
                className={`w-3.5 h-3.5 rounded-full ${
                  turn === 'p1' ? 'bg-cyan-400 shadow-neon-cyan' : 'bg-pink-500 shadow-neon-magenta'
                }`}
              />
              {mode === 'solo' && turn === 'p2' ? (
                <span className="inline-flex items-center gap-1.5 text-pink-300 text-sm sm:text-base font-medium">
                  <Cpu className="w-4 h-4 animate-pulse" /> AI is calculating...
                </span>
              ) : (
                <span className="text-sm sm:text-base font-medium">
                  <span className={turn === 'p1' ? 'text-cyan-300 font-semibold' : 'text-pink-300 font-semibold'}>
                    {activeName}
                  </span>
                  <span className="text-slate-400">'s Turn</span>
                </span>
              )}
            </>
          )}
        </div>

        {winner && (
          <button
            onClick={() => {
              sound.playClick();
              onRequestRematch();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 text-pink-200 border border-pink-400/40 text-sm font-semibold transition"
          >
            <RotateCcw className="w-4 h-4" /> Rematch
          </button>
        )}
      </div>

      {/* 3x3 Board */}
      <div className="w-full max-w-[340px] sm:max-w-[380px] aspect-square grid grid-cols-3 gap-3 p-4 rounded-3xl bg-gradient-to-b from-[#131b3a] to-[#0a0f24] border border-pink-500/25 shadow-2xl">
        {Array.from({ length: 9 }).map((_, idx) => {
          const isP1 = p1Marks.includes(idx);
          const isP2 = p2Marks.includes(idx);
          const occupied = isP1 || isP2;
          const isFading = idx === p1Fading || idx === p2Fading;
          const isWinCell = winLine?.includes(idx) ?? false;

          return (
            <button
              key={idx}
              type="button"
              disabled={!canClick || occupied}
              onClick={() => handleCellClick(idx)}
              aria-label={`Square ${idx + 1}`}
              className={`relative rounded-2xl border flex items-center justify-center transition-all ${
                isWinCell
                  ? 'bg-lime-500/15 border-lime-400 shadow-[0_0_24px_rgba(57,255,20,0.4)] scale-[1.03]'
                  : occupied
                    ? 'bg-[#0b1024] border-slate-700/80'
                    : canClick
                      ? 'bg-[#080c1c] border-slate-800 hover:border-pink-400/60 hover:bg-[#101733] cursor-pointer'
                      : 'bg-[#080c1c] border-slate-800/70 cursor-default'
              }`}
            >
              {isP1 && (
                <div className={`flex flex-col items-center ${isFading ? 'animate-pulse-glow opacity-65' : ''}`}>
                  <span className="text-4xl sm:text-5xl font-bold text-cyan-400 drop-shadow-[0_0_12px_rgba(0,240,255,0.8)]">
                    X
                  </span>
                </div>
              )}
              {isP2 && (
                <div className={`flex flex-col items-center ${isFading ? 'animate-pulse-glow opacity-65' : ''}`}>
                  <span className="text-4xl sm:text-5xl font-bold text-pink-500 drop-shadow-[0_0_12px_rgba(255,46,151,0.8)]">
                    O
                  </span>
                </div>
              )}
              {isFading && (
                <span className="absolute bottom-1.5 text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                  Fading
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Rule Reminder + Active Mark Counters */}
      <div className="w-full max-w-md flex flex-col items-center gap-2 text-center">
        <div className="flex items-center gap-6 text-xs sm:text-sm">
          <span className="text-cyan-300 font-mono">
            X ({p1Name}): {p1Marks.length}/3 marks
          </span>
          <span className="text-pink-300 font-mono">
            O ({p2Name}): {p2Marks.length}/3 marks
          </span>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Flame className="w-3.5 h-3.5 text-amber-400" />
          Placing a 4th mark vanishes your blinking oldest mark — draws are impossible!
        </p>
      </div>
    </div>
  );
};
