import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles, Cpu, Users } from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import { sound } from '../lib/sound';

const ROWS = 6;
const COLS = 7;
const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

type Cell = PlayerId | null;

interface WinResult {
  winner: PlayerId;
  cells: [number, number][];
}

interface Connect4Snapshot {
  board: Cell[][];
  turn: PlayerId;
  winner: PlayerId | 'draw' | null;
  winCells: [number, number][];
  lastMove: [number, number] | null;
}

function createEmptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}

function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map((row) => [...row]);
}

function getDropRow(board: Cell[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === null) return r;
  }
  return -1;
}

function checkWin(board: Cell[][]): WinResult | null {
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [-1, 1],
  ];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const player = board[r][c];
      if (!player) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== player) {
            break;
          }
          line.push([nr, nc]);
        }
        if (line.length === 4) {
          return { winner: player, cells: line };
        }
      }
    }
  }
  return null;
}

function isBoardFull(board: Cell[][]): boolean {
  for (let c = 0; c < COLS; c++) {
    if (board[0][c] === null) return false;
  }
  return true;
}

function scoreWindow(windowCells: Cell[], aiPlayer: PlayerId): number {
  const opp: PlayerId = aiPlayer === 'p1' ? 'p2' : 'p1';
  let aiCount = 0;
  let oppCount = 0;
  let emptyCount = 0;

  for (const cell of windowCells) {
    if (cell === aiPlayer) aiCount++;
    else if (cell === opp) oppCount++;
    else emptyCount++;
  }

  if (aiCount === 4) return 10000;
  if (oppCount === 4) return -10000;
  if (aiCount === 3 && emptyCount === 1) return 14;
  if (aiCount === 2 && emptyCount === 2) return 3;
  if (oppCount === 3 && emptyCount === 1) return -16;
  if (oppCount === 2 && emptyCount === 2) return -3;
  return 0;
}

function evaluateBoard(board: Cell[][], aiPlayer: PlayerId): number {
  let score = 0;
  // Center column control bonus
  const centerCol = Math.floor(COLS / 2);
  for (let r = 0; r < ROWS; r++) {
    if (board[r][centerCol] === aiPlayer) score += 4;
  }

  // Horizontal
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]],
        aiPlayer
      );
    }
  }
  // Vertical
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]],
        aiPlayer
      );
    }
  }
  // Diagonals
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]],
        aiPlayer
      );
      score += scoreWindow(
        [board[r + 3][c], board[r + 2][c + 1], board[r + 1][c + 2], board[r][c + 3]],
        aiPlayer
      );
    }
  }

  return score;
}

function minimax(
  board: Cell[][],
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiPlayer: PlayerId
): { col: number; score: number } {
  const opp: PlayerId = aiPlayer === 'p1' ? 'p2' : 'p1';
  const win = checkWin(board);
  if (win) {
    return {
      col: -1,
      score: win.winner === aiPlayer ? 100000 + depth * 50 : -100000 - depth * 50,
    };
  }
  if (isBoardFull(board)) return { col: -1, score: 0 };
  if (depth === 0) return { col: -1, score: evaluateBoard(board, aiPlayer) };

  const validCols = COL_ORDER.filter((c) => getDropRow(board, c) !== -1);

  if (maximizing) {
    let bestScore = -Infinity;
    let bestCol = validCols[0];
    for (const col of validCols) {
      const row = getDropRow(board, col);
      board[row][col] = aiPlayer;
      const result = minimax(board, depth - 1, alpha, beta, false, aiPlayer).score;
      board[row][col] = null;
      if (result > bestScore) {
        bestScore = result;
        bestCol = col;
      }
      alpha = Math.max(alpha, bestScore);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  } else {
    let bestScore = Infinity;
    let bestCol = validCols[0];
    for (const col of validCols) {
      const row = getDropRow(board, col);
      board[row][col] = opp;
      const result = minimax(board, depth - 1, alpha, beta, true, aiPlayer).score;
      board[row][col] = null;
      if (result < bestScore) {
        bestScore = result;
        bestCol = col;
      }
      beta = Math.min(beta, bestScore);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  }
}

export const Connect4Game: React.FC<OnlineMatchProps> = ({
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
  const [board, setBoard] = useState<Cell[][]>(() => createEmptyBoard());
  const [turn, setTurn] = useState<PlayerId>(startingPlayer);
  const [winner, setWinner] = useState<PlayerId | 'draw' | null>(null);
  const [winCells, setWinCells] = useState<[number, number][]>([]);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [hoverCol, setHoverCol] = useState<number | null>(null);

  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);

  // Reset on new matchSeed
  useEffect(() => {
    if (
      restoredSnapshot &&
      restoredSnapshot.game === 'connect4' &&
      restoredSnapshot.matchSeed === matchSeed
    ) {
      const snap = restoredSnapshot.data as Connect4Snapshot;
      setBoard(snap.board);
      setTurn(snap.turn);
      setWinner(snap.winner);
      setWinCells(snap.winCells);
      setLastMove(snap.lastMove);
      reportedRef.current = snap.winner !== null;
      return;
    }
    setBoard(createEmptyBoard());
    setTurn(startingPlayer);
    setWinner(null);
    setWinCells([]);
    setLastMove(null);
    reportedRef.current = false;
  }, [matchSeed, startingPlayer, restoredSnapshot]);

  // Publish snapshot for host rejoin recovery
  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'connect4',
        matchSeed,
        data: { board, turn, winner, winCells, lastMove } satisfies Connect4Snapshot,
      });
    }
  }, [board, turn, winner, winCells, lastMove, mode, isHost, matchSeed, onSnapshotChange]);

  const applyDrop = useCallback(
    (col: number, actor: PlayerId) => {
      if (winner) return false;
      if (turn !== actor) return false;
      const row = getDropRow(board, col);
      if (row === -1) return false;

      const next = cloneBoard(board);
      next[row][col] = actor;
      sound.playDrop(row);

      const win = checkWin(next);
      setBoard(next);
      setLastMove([row, col]);

      if (win) {
        setWinner(win.winner);
        setWinCells(win.cells);
        if (!reportedRef.current) {
          reportedRef.current = true;
          onGameComplete(win.winner);
          if (mode === 'solo') {
            win.winner === 'p1' ? sound.playWin() : sound.playLose();
          } else if (mode === 'online') {
            win.winner === localPlayer ? sound.playWin() : sound.playLose();
          } else {
            sound.playWin();
          }
        }
      } else if (isBoardFull(next)) {
        setWinner('draw');
        if (!reportedRef.current) {
          reportedRef.current = true;
          onGameComplete('draw');
          sound.playDraw();
        }
      } else {
        setTurn(actor === 'p1' ? 'p2' : 'p1');
      }
      return true;
    },
    [board, turn, winner, mode, localPlayer, onGameComplete]
  );

  // Receive online moves
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'connect4' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as { type?: string; col?: number };
    if (payload.type === 'DROP' && typeof payload.col === 'number') {
      const opponent: PlayerId = localPlayer === 'p1' ? 'p2' : 'p1';
      applyDrop(payload.col, opponent);
    }
  }, [lastPacket, mode, matchSeed, localPlayer, applyDrop]);

  // Solo AI turn
  useEffect(() => {
    if (mode !== 'solo' || winner || turn !== 'p2') return;
    const timer = window.setTimeout(() => {
      const copy = cloneBoard(board);
      const { col } = minimax(copy, 5, -Infinity, Infinity, true, 'p2');
      if (col !== -1) {
        applyDrop(col, 'p2');
      }
    }, 360);
    return () => window.clearTimeout(timer);
  }, [mode, winner, turn, board, applyDrop]);

  const handleColumnClick = (col: number) => {
    if (winner) return;
    if (mode === 'solo' && turn !== 'p1') return;
    if (mode === 'online') {
      if (!isOpponentConnected || turn !== localPlayer) return;
      if (applyDrop(col, localPlayer)) {
        sendPacket('connect4', matchSeed, { type: 'DROP', col });
      }
      return;
    }
    applyDrop(col, turn);
  };

  const isWinningCell = (r: number, c: number) =>
    winCells.some(([wr, wc]) => wr === r && wc === c);

  const canInteract =
    !winner &&
    (mode === 'local' ||
      (mode === 'solo' && turn === 'p1') ||
      (mode === 'online' && isOpponentConnected && turn === localPlayer));

  const activeName = turn === 'p1' ? p1Name : p2Name;
  const winnerName = winner === 'p1' ? p1Name : winner === 'p2' ? p2Name : null;

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Turn / Outcome Banner */}
      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
        <div className="flex items-center gap-3">
          {winner ? (
            <div className="flex items-center gap-2.5">
              <Sparkles
                className={`w-5 h-5 ${
                  winner === 'p1'
                    ? 'text-cyan-400'
                    : winner === 'p2'
                      ? 'text-pink-400'
                      : 'text-amber-300'
                }`}
              />
              <span className="font-semibold text-base sm:text-lg">
                {winner === 'draw' ? "It's a Draw!" : `${winnerName} Wins!`}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <span
                className={`w-3.5 h-3.5 rounded-full ${
                  turn === 'p1'
                    ? 'bg-cyan-400 shadow-neon-cyan'
                    : 'bg-pink-500 shadow-neon-magenta'
                }`}
              />
              <span className="text-sm sm:text-base font-medium text-slate-200">
                {mode === 'solo' && turn === 'p2' ? (
                  <span className="inline-flex items-center gap-1.5 text-pink-300">
                    <Cpu className="w-4 h-4 animate-pulse" /> AI is thinking...
                  </span>
                ) : (
                  <>
                    <span className={turn === 'p1' ? 'text-cyan-300 font-semibold' : 'text-pink-300 font-semibold'}>
                      {activeName}
                    </span>
                    <span className="text-slate-400">'s Turn</span>
                    {mode === 'online' && turn === localPlayer && (
                      <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        Your Move
                      </span>
                    )}
                  </>
                )}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 hidden sm:inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5" /> 7×6 Grid
          </span>
          {winner && (
            <button
              onClick={() => {
                sound.playClick();
                onRequestRematch();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 text-sm font-semibold transition"
            >
              <RotateCcw className="w-4 h-4" /> Rematch
            </button>
          )}
        </div>
      </div>

      {/* Board */}
      <div className="w-full max-w-xl p-3 sm:p-4 rounded-3xl bg-gradient-to-b from-[#131b3a] to-[#0a0f24] border border-cyan-500/25 shadow-2xl">
        {/* Column hover indicators */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5 mb-2 h-6">
          {Array.from({ length: COLS }).map((_, col) => {
            const available = getDropRow(board, col) !== -1;
            const showPreview = canInteract && available && hoverCol === col;
            return (
              <div key={col} className="flex items-center justify-center">
                {showPreview && (
                  <div
                    className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full transition-transform scale-110 ${
                      turn === 'p1'
                        ? 'bg-cyan-400 shadow-neon-cyan'
                        : 'bg-pink-500 shadow-neon-magenta'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* 7x6 Cells */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {board.map((rowArr, r) =>
            rowArr.map((cell, c) => {
              const isWin = isWinningCell(r, c);
              const isLast = lastMove?.[0] === r && lastMove?.[1] === c;
              const colPlayable = canInteract && getDropRow(board, c) !== -1;

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={!colPlayable}
                  onMouseEnter={() => setHoverCol(c)}
                  onMouseLeave={() => setHoverCol(null)}
                  onClick={() => handleColumnClick(c)}
                  aria-label={`Column ${c + 1}, Row ${r + 1}`}
                  className={`relative aspect-square rounded-full bg-[#060812] border transition-colors flex items-center justify-center overflow-visible ${
                    hoverCol === c && colPlayable
                      ? 'border-cyan-400/50 bg-[#0b1024]'
                      : 'border-slate-800/90'
                  } ${colPlayable ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {cell && (
                    <div
                      style={
                        {
                          '--drop-start': `-${(r + 1) * 115}%`,
                        } as React.CSSProperties
                      }
                      className={`w-[84%] h-[84%] rounded-full animate-drop-in transition-all ${
                        cell === 'p1'
                          ? 'bg-gradient-to-br from-cyan-300 via-cyan-400 to-blue-600 shadow-neon-cyan'
                          : 'bg-gradient-to-br from-pink-300 via-pink-500 to-rose-700 shadow-neon-magenta'
                      } ${
                        isWin
                          ? 'ring-4 ring-lime-300 scale-105 shadow-[0_0_24px_rgba(163,230,53,0.85)]'
                          : isLast
                            ? 'ring-2 ring-white/60'
                            : ''
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-6 text-xs sm:text-sm text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-cyan-400 shadow-neon-cyan" />
          {p1Name}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-pink-500 shadow-neon-magenta" />
          {p2Name}
        </span>
      </div>
    </div>
  );
};
