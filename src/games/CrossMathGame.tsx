import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, RotateCcw, Sparkles } from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import {
  CrossMathDifficulty,
  evaluateCrossMathEquation,
  generateCrossMath,
} from '../lib/crossMathEngine';
import { sound } from '../lib/sound';

const DIFFICULTIES: { id: CrossMathDifficulty; label: string }[] = [
  { id: 'easy', label: 'Compact' },
  { id: 'medium', label: 'Standard' },
  { id: 'hard', label: 'Master' },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CrossMathGame: React.FC<OnlineMatchProps> = ({
  mode,
  localPlayer,
  isHost,
  p1Name,
  p2Name,
  matchSeed,
  isOpponentConnected,
  restoredSnapshot,
  lastPacket,
  sendPacket,
  onGameComplete,
  onSnapshotChange,
  onRequestRematch,
  onRecordPersonalBest,
  onRecordProgressOnly,
}) => {
  const [difficulty, setDifficulty] = useState<CrossMathDifficulty>('easy');
  const [localSeedOffset, setLocalSeedOffset] = useState(0);

  const effectiveSeed = mode === 'online' ? matchSeed : matchSeed + localSeedOffset;
  const puzzle = useMemo(
    () => generateCrossMath(effectiveSeed, difficulty),
    [effectiveSeed, difficulty]
  );

  // Maps blank numId -> tileIndex in puzzle.tileBank (or null if empty)
  const [placedTileByNumId, setPlacedTileByNumId] = useState<Record<number, number | null>>({});
  const [selectedNumId, setSelectedNumId] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [winner, setWinner] = useState<PlayerId | null>(null);
  const [opponentPct, setOpponentPct] = useState(0);

  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);

  useEffect(() => {
    const init: Record<number, number | null> = {};
    puzzle.blankNumIds.forEach((id) => {
      init[id] = null;
    });
    setPlacedTileByNumId(init);
    setSelectedNumId(puzzle.blankNumIds[0] ?? null);
    setElapsedSec(0);
    setWinner(null);
    setOpponentPct(0);
    reportedRef.current = false;
  }, [puzzle]);

  useEffect(() => {
    if (
      restoredSnapshot &&
      restoredSnapshot.game === 'crossmath' &&
      restoredSnapshot.matchSeed === matchSeed
    ) {
      const snap = restoredSnapshot.data as {
        difficulty?: CrossMathDifficulty;
        elapsedSec?: number;
        winner?: PlayerId | null;
      };
      if (snap.difficulty) setDifficulty(snap.difficulty);
      if (typeof snap.elapsedSec === 'number') setElapsedSec(snap.elapsedSec);
      if (snap.winner) {
        setWinner(snap.winner);
        reportedRef.current = true;
      }
    }
  }, [restoredSnapshot, matchSeed]);

  useEffect(() => {
    if (winner) return;
    if (mode === 'online' && !isOpponentConnected) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [winner, mode, isOpponentConnected]);

  // Build current values map for equation evaluation
  const valuesByNumId = useMemo(() => {
    const map: Record<number, number | null> = {};
    for (const row of puzzle.cells) {
      for (const cell of row) {
        if (cell.kind === 'num') {
          if (cell.given) {
            map[cell.numId] = cell.value;
          } else {
            const tileIdx = placedTileByNumId[cell.numId];
            map[cell.numId] =
              tileIdx !== null && tileIdx !== undefined ? puzzle.tileBank[tileIdx] : null;
          }
        }
      }
    }
    return map;
  }, [puzzle, placedTileByNumId]);

  const equationStatuses = useMemo(
    () => puzzle.equations.map((eq) => evaluateCrossMathEquation(eq, valuesByNumId)),
    [puzzle.equations, valuesByNumId]
  );

  // Per-cell status based on equations touching it
  const numIdStatus = useMemo(() => {
    const statusMap: Record<number, 'neutral' | 'correct' | 'wrong'> = {};
    puzzle.equations.forEach((eq, idx) => {
      const st = equationStatuses[idx];
      const touched = [...eq.numIds, eq.resultId];
      for (const id of touched) {
        if (st === 'wrong') statusMap[id] = 'wrong';
        else if (st === 'correct' && statusMap[id] !== 'wrong') statusMap[id] = 'correct';
      }
    });
    return statusMap;
  }, [puzzle.equations, equationStatuses]);

  const filledCount = puzzle.blankNumIds.filter(
    (id) => placedTileByNumId[id] !== null && placedTileByNumId[id] !== undefined
  ).length;
  const allEquationsCorrect =
    filledCount === puzzle.blankNumIds.length &&
    equationStatuses.every((st) => st === 'correct');

  const myPct =
    puzzle.blankNumIds.length > 0
      ? Math.round((filledCount / puzzle.blankNumIds.length) * 100)
      : 100;

  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'crossmath',
        matchSeed,
        data: { difficulty, elapsedSec, winner },
      });
    }
  }, [difficulty, elapsedSec, winner, mode, isHost, matchSeed, onSnapshotChange]);

  // Check completion
  useEffect(() => {
    if (allEquationsCorrect && !winner && !reportedRef.current) {
      reportedRef.current = true;
      setWinner(localPlayer);
      sound.playWin();
      if (mode === 'online') {
        sendPacket('crossmath', matchSeed, {
          type: 'CM_PROGRESS',
          pct: 100,
          finished: true,
        });
      }
      onRecordPersonalBest?.(
        'crossmath',
        elapsedSec,
        `${formatTime(elapsedSec)} (${difficulty})`,
        false
      );
      if (mode === 'solo') onRecordProgressOnly?.();
      onGameComplete(localPlayer);
    }
  }, [
    allEquationsCorrect,
    winner,
    localPlayer,
    mode,
    sendPacket,
    matchSeed,
    onRecordPersonalBest,
    elapsedSec,
    difficulty,
    onRecordProgressOnly,
    onGameComplete,
  ]);

  // Receive online packets
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'crossmath' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as {
      type?: string;
      difficulty?: CrossMathDifficulty;
      pct?: number;
      finished?: boolean;
    };

    if (payload.type === 'CM_DIFF' && payload.difficulty) {
      setDifficulty(payload.difficulty);
    } else if (payload.type === 'CM_PROGRESS') {
      if (typeof payload.pct === 'number') setOpponentPct(payload.pct);
      if (payload.finished && !winner) {
        const opp: PlayerId = localPlayer === 'p1' ? 'p2' : 'p1';
        setWinner(opp);
        if (!reportedRef.current) {
          reportedRef.current = true;
          sound.playLose();
          onGameComplete(opp);
        }
      }
    }
  }, [lastPacket, mode, matchSeed, winner, localPlayer, onGameComplete]);

  const usedTileIndices = useMemo(() => {
    const set = new Set<number>();
    Object.values(placedTileByNumId).forEach((t) => {
      if (t !== null && t !== undefined) set.add(t);
    });
    return set;
  }, [placedTileByNumId]);

  const broadcastProgress = (nextMap: Record<number, number | null>) => {
    if (mode !== 'online') return;
    const count = puzzle.blankNumIds.filter(
      (id) => nextMap[id] !== null && nextMap[id] !== undefined
    ).length;
    const pct =
      puzzle.blankNumIds.length > 0
        ? Math.round((count / puzzle.blankNumIds.length) * 100)
        : 100;
    sendPacket('crossmath', matchSeed, {
      type: 'CM_PROGRESS',
      pct,
      finished: false,
    });
  };

  const handleCellClick = (numId: number, given: boolean) => {
    if (winner || given) return;
    sound.playClick();
    if (placedTileByNumId[numId] !== null && placedTileByNumId[numId] !== undefined) {
      // Return tile back to bank and keep cell selected
      const nextMap = { ...placedTileByNumId, [numId]: null };
      setPlacedTileByNumId(nextMap);
      setSelectedNumId(numId);
      broadcastProgress(nextMap);
    } else {
      setSelectedNumId(numId);
    }
  };

  const handleTileClick = (tileIdx: number) => {
    if (winner || usedTileIndices.has(tileIdx)) return;
    let targetId = selectedNumId;
    if (
      targetId === null ||
      (placedTileByNumId[targetId] !== null && placedTileByNumId[targetId] !== undefined)
    ) {
      targetId =
        puzzle.blankNumIds.find(
          (id) => placedTileByNumId[id] === null || placedTileByNumId[id] === undefined
        ) ?? null;
    }
    if (targetId === null) return;

    sound.playPlace(true);
    const nextMap = { ...placedTileByNumId, [targetId]: tileIdx };
    setPlacedTileByNumId(nextMap);
    broadcastProgress(nextMap);

    // Auto-advance selection to next empty cell
    const nextEmpty = puzzle.blankNumIds.find(
      (id) => id !== targetId && (nextMap[id] === null || nextMap[id] === undefined)
    );
    setSelectedNumId(nextEmpty ?? null);
  };

  const handleDifficultyChange = (nextDiff: CrossMathDifficulty) => {
    sound.playClick();
    setDifficulty(nextDiff);
    if (mode === 'online') {
      sendPacket('crossmath', matchSeed, { type: 'CM_DIFF', difficulty: nextDiff });
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Header Controls */}
      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
        <div className="flex items-center gap-1.5">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => handleDifficultyChange(d.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                difficulty === d.id
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                  : 'bg-[#080c1c] text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs sm:text-sm font-mono">
          <span className="text-slate-400">
            Tiles: {filledCount}/{puzzle.blankNumIds.length}
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <Clock className="w-3.5 h-3.5" /> {formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {/* Live Race Bar */}
      {mode === 'online' && (
        <div className="w-full max-w-xl px-4 py-3 rounded-2xl bg-arcade-surface/80 border border-emerald-500/25 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-cyan-300 font-semibold">
              {localPlayer === 'p1' ? p1Name : p2Name} (You): {myPct}%
            </span>
            <span className="text-pink-300 font-semibold">
              {localPlayer === 'p1' ? p2Name : p1Name}: {opponentPct}%
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                style={{ width: `${myPct}%` }}
              />
            </div>
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-pink-500 to-rose-400 transition-all duration-300"
                style={{ width: `${opponentPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Win Banner */}
      {winner && (
        <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/40">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-300" />
            <span className="font-bold text-sm sm:text-base">
              {winner === localPlayer
                ? `Crossword Cleared in ${formatTime(elapsedSec)}!`
                : `${localPlayer === 'p1' ? p2Name : p1Name} solved the grid first!`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (mode === 'online') onRequestRematch();
              else setLocalSeedOffset((s) => s + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs sm:text-sm transition"
          >
            <RotateCcw className="w-4 h-4" /> Next Board
          </button>
        </div>
      )}

      {/* Cross Math Grid */}
      <div
        className={`w-full ${
          puzzle.gridSize === 7 ? 'max-w-[430px]' : 'max-w-[360px]'
        } p-3 sm:p-4 rounded-3xl bg-gradient-to-b from-[#131b3a] to-[#0a0f24] border border-emerald-500/25 shadow-2xl`}
      >
        <div
          className="grid gap-1.5 sm:gap-2"
          style={{ gridTemplateColumns: `repeat(${puzzle.gridSize}, minmax(0, 1fr))` }}
        >
          {puzzle.cells.map((rowArr, r) =>
            rowArr.map((cell, c) => {
              if (cell.kind === 'empty') {
                return <div key={`${r}-${c}`} className="aspect-square" />;
              }
              if (cell.kind === 'op') {
                return (
                  <div
                    key={`${r}-${c}`}
                    className="aspect-square flex items-center justify-center font-mono font-bold text-base sm:text-lg text-emerald-300/90"
                  >
                    {cell.op}
                  </div>
                );
              }
              if (cell.kind === 'eq') {
                return (
                  <div
                    key={`${r}-${c}`}
                    className="aspect-square flex items-center justify-center font-mono font-bold text-base sm:text-lg text-slate-400"
                  >
                    =
                  </div>
                );
              }

              const val = valuesByNumId[cell.numId];
              const isSelected = selectedNumId === cell.numId;
              const status = numIdStatus[cell.numId] ?? 'neutral';

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  disabled={cell.given || !!winner}
                  onClick={() => handleCellClick(cell.numId, cell.given)}
                  className={`aspect-square rounded-xl border-2 font-mono font-bold flex items-center justify-center transition ${
                    puzzle.gridSize === 7 ? 'text-sm sm:text-base' : 'text-base sm:text-xl'
                  } ${
                    cell.given
                      ? 'bg-[#0b1024] border-slate-700/80 text-slate-200 cursor-default'
                      : status === 'correct'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : status === 'wrong'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : isSelected
                            ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-neon-cyan'
                            : 'bg-[#070a18] border-slate-700 hover:border-emerald-400/60 text-emerald-200 cursor-pointer'
                  }`}
                >
                  {val ?? ''}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Number Tile Bank */}
      <div className="w-full max-w-xl p-3.5 rounded-2xl bg-arcade-surface/90 border border-arcade-border space-y-2">
        <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold text-center">
          Tap a cell, then tap a tile to place (tap a placed cell to remove)
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {puzzle.tileBank.map((num, idx) => {
            const isUsed = usedTileIndices.has(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={isUsed || !!winner}
                onClick={() => handleTileClick(idx)}
                className={`min-w-[46px] h-11 px-3 rounded-xl font-mono font-bold text-base border transition ${
                  isUsed
                    ? 'bg-[#070a17] border-slate-800/60 text-slate-700 cursor-default'
                    : 'bg-[#0c132b] hover:bg-emerald-500/20 border-emerald-400/40 hover:border-emerald-300 text-emerald-200 active:scale-95 cursor-pointer'
                }`}
              >
                {num}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
