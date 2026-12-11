import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Eraser,
  Lightbulb,
  Pencil,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import { generateSudoku, SudokuDifficulty } from '../lib/sudokuEngine';
import { sound } from '../lib/sound';

interface HistoryEntry {
  board: number[];
  notes: number[][];
}

interface SudokuSnapshot {
  difficulty: SudokuDifficulty;
  elapsedSec: number;
  winner: PlayerId | null;
  p1Pct: number;
  p2Pct: number;
}

const DIFFICULTIES: { id: SudokuDifficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
  { id: 'expert', label: 'Expert' },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SudokuGame: React.FC<OnlineMatchProps> = ({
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
  const [difficulty, setDifficulty] = useState<SudokuDifficulty>('easy');
  const [localSeedOffset, setLocalSeedOffset] = useState(0);

  const effectiveSeed = mode === 'online' ? matchSeed : matchSeed + localSeedOffset;
  const generated = useMemo(
    () => generateSudoku(effectiveSeed, difficulty),
    [effectiveSeed, difficulty]
  );

  const [board, setBoard] = useState<number[]>(() => [...generated.puzzle]);
  const [notes, setNotes] = useState<number[][]>(() =>
    Array.from({ length: 81 }, () => [])
  );
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [winner, setWinner] = useState<PlayerId | null>(null);
  const [opponentPct, setOpponentPct] = useState(0);
  const [opponentMistakes, setOpponentMistakes] = useState(0);

  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);

  // Reset puzzle when seed or difficulty changes
  useEffect(() => {
    setBoard([...generated.puzzle]);
    setNotes(Array.from({ length: 81 }, () => []));
    setHistory([]);
    setSelected(null);
    setMistakes(0);
    setHintsLeft(3);
    setElapsedSec(0);
    setWinner(null);
    setOpponentPct(0);
    setOpponentMistakes(0);
    reportedRef.current = false;
  }, [generated]);

  // Restore snapshot if rejoining
  useEffect(() => {
    if (
      restoredSnapshot &&
      restoredSnapshot.game === 'sudoku' &&
      restoredSnapshot.matchSeed === matchSeed
    ) {
      const snap = restoredSnapshot.data as SudokuSnapshot;
      setDifficulty(snap.difficulty);
      setElapsedSec(snap.elapsedSec);
      setWinner(snap.winner);
      setOpponentPct(localPlayer === 'p1' ? snap.p2Pct : snap.p1Pct);
      reportedRef.current = snap.winner !== null;
    }
  }, [restoredSnapshot, matchSeed, localPlayer]);

  // Timer tick
  useEffect(() => {
    if (winner) return;
    if (mode === 'online' && !isOpponentConnected) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [winner, mode, isOpponentConnected]);

  const totalBlanks = useMemo(
    () => generated.puzzle.filter((v) => v === 0).length,
    [generated.puzzle]
  );

  const solvedBlanks = useMemo(() => {
    let count = 0;
    for (let i = 0; i < 81; i++) {
      if (generated.puzzle[i] === 0 && board[i] === generated.solution[i]) {
        count++;
      }
    }
    return count;
  }, [board, generated]);

  const myPct = totalBlanks > 0 ? Math.round((solvedBlanks / totalBlanks) * 100) : 100;

  // Publish host snapshot
  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'sudoku',
        matchSeed,
        data: {
          difficulty,
          elapsedSec,
          winner,
          p1Pct: localPlayer === 'p1' ? myPct : opponentPct,
          p2Pct: localPlayer === 'p2' ? myPct : opponentPct,
        } satisfies SudokuSnapshot,
      });
    }
  }, [
    difficulty,
    elapsedSec,
    winner,
    myPct,
    opponentPct,
    mode,
    isHost,
    matchSeed,
    localPlayer,
    onSnapshotChange,
  ]);

  // Receive online packets
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'sudoku' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as {
      type?: string;
      difficulty?: SudokuDifficulty;
      pct?: number;
      mistakes?: number;
      finished?: boolean;
    };

    if (payload.type === 'SUDOKU_DIFF' && payload.difficulty) {
      setDifficulty(payload.difficulty);
    } else if (payload.type === 'SUDOKU_PROGRESS') {
      if (typeof payload.pct === 'number') setOpponentPct(payload.pct);
      if (typeof payload.mistakes === 'number') setOpponentMistakes(payload.mistakes);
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

  const pushHistory = useCallback(() => {
    setHistory((prev) => [
      ...prev.slice(-29),
      { board: [...board], notes: notes.map((n) => [...n]) },
    ]);
  }, [board, notes]);

  const handlePlaceDigit = useCallback(
    (digit: number) => {
      if (winner || selected === null) return;
      if (generated.puzzle[selected] !== 0) return;

      pushHistory();

      if (notesMode) {
        sound.playClick();
        setNotes((prev) => {
          const next = prev.map((arr) => [...arr]);
          const cellNotes = next[selected];
          if (cellNotes.includes(digit)) {
            next[selected] = cellNotes.filter((n) => n !== digit);
          } else {
            next[selected] = [...cellNotes, digit].sort((a, b) => a - b);
          }
          return next;
        });
        return;
      }

      const nextBoard = [...board];
      nextBoard[selected] = digit;
      setBoard(nextBoard);

      const nextNotes = notes.map((arr) => [...arr]);
      nextNotes[selected] = [];

      const isCorrect = digit === generated.solution[selected];
      let nextMistakes = mistakes;

      if (isCorrect) {
        sound.playPlace(true);
        // Clear matching candidate note in row, col, and 3x3 box
        const row = Math.floor(selected / 9);
        const col = selected % 9;
        const boxR = Math.floor(row / 3) * 3;
        const boxC = Math.floor(col / 3) * 3;
        for (let i = 0; i < 9; i++) {
          nextNotes[row * 9 + i] = nextNotes[row * 9 + i].filter((n) => n !== digit);
          nextNotes[i * 9 + col] = nextNotes[i * 9 + col].filter((n) => n !== digit);
        }
        for (let r = boxR; r < boxR + 3; r++) {
          for (let c = boxC; c < boxC + 3; c++) {
            nextNotes[r * 9 + c] = nextNotes[r * 9 + c].filter((n) => n !== digit);
          }
        }
      } else {
        sound.playMismatch();
        nextMistakes = mistakes + 1;
        setMistakes(nextMistakes);
      }

      setNotes(nextNotes);

      // Compute completion
      let correctCount = 0;
      for (let i = 0; i < 81; i++) {
        if (generated.puzzle[i] === 0 && nextBoard[i] === generated.solution[i]) {
          correctCount++;
        }
      }
      const nextPct = totalBlanks > 0 ? Math.round((correctCount / totalBlanks) * 100) : 100;
      const isFinished = correctCount === totalBlanks;

      if (mode === 'online') {
        sendPacket('sudoku', matchSeed, {
          type: 'SUDOKU_PROGRESS',
          pct: nextPct,
          mistakes: nextMistakes,
          finished: isFinished,
        });
      }

      if (isFinished && !reportedRef.current) {
        reportedRef.current = true;
        setWinner(localPlayer);
        sound.playWin();
        onRecordPersonalBest?.(
          'sudoku',
          elapsedSec,
          `${formatTime(elapsedSec)} (${difficulty})`,
          false
        );
        if (mode === 'solo') {
          onRecordProgressOnly?.();
        }
        onGameComplete(localPlayer);
      }
    },
    [
      winner,
      selected,
      generated,
      pushHistory,
      notesMode,
      board,
      notes,
      mistakes,
      totalBlanks,
      mode,
      sendPacket,
      matchSeed,
      localPlayer,
      onRecordPersonalBest,
      elapsedSec,
      difficulty,
      onRecordProgressOnly,
      onGameComplete,
    ]
  );

  const handleErase = useCallback(() => {
    if (winner || selected === null) return;
    if (generated.puzzle[selected] !== 0) return;
    if (board[selected] === 0 && notes[selected].length === 0) return;
    pushHistory();
    sound.playClick();
    setBoard((prev) => {
      const next = [...prev];
      next[selected] = 0;
      return next;
    });
    setNotes((prev) => {
      const next = prev.map((a) => [...a]);
      next[selected] = [];
      return next;
    });
  }, [winner, selected, generated.puzzle, board, notes, pushHistory]);

  const handleUndo = useCallback(() => {
    if (winner || history.length === 0) return;
    sound.playClick();
    const last = history[history.length - 1];
    setBoard(last.board);
    setNotes(last.notes);
    setHistory((prev) => prev.slice(0, -1));
  }, [winner, history]);

  const handleHint = useCallback(() => {
    if (winner || hintsLeft <= 0) return;
    const targetIdx =
      selected !== null && board[selected] !== generated.solution[selected]
        ? selected
        : board.findIndex((v, idx) => v !== generated.solution[idx]);
    if (targetIdx === -1) return;

    pushHistory();
    sound.playMatch();
    const nextBoard = [...board];
    nextBoard[targetIdx] = generated.solution[targetIdx];
    setBoard(nextBoard);
    setNotes((prev) => {
      const next = prev.map((a) => [...a]);
      next[targetIdx] = [];
      return next;
    });
    setSelected(targetIdx);
    setHintsLeft((h) => h - 1);

    const solvedCount = nextBoard.filter((v, i) => generated.puzzle[i] === 0 && v === generated.solution[i]).length;
    const nextPct = totalBlanks > 0 ? Math.round((solvedCount / totalBlanks) * 100) : 100;
    const isFinished = solvedCount === totalBlanks;

    if (mode === 'online') {
      sendPacket('sudoku', matchSeed, {
        type: 'SUDOKU_PROGRESS',
        pct: nextPct,
        mistakes,
        finished: isFinished,
      });
    }

    if (isFinished && !reportedRef.current) {
      reportedRef.current = true;
      setWinner(localPlayer);
      sound.playWin();
      onGameComplete(localPlayer);
    }
  }, [
    winner,
    hintsLeft,
    selected,
    board,
    generated,
    pushHistory,
    totalBlanks,
    mode,
    sendPacket,
    matchSeed,
    mistakes,
    localPlayer,
    onGameComplete,
  ]);

  // Desktop keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '1' && e.key <= '9') {
        handlePlaceDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        handleErase();
      } else if (e.key.toLowerCase() === 'n') {
        setNotesMode((v) => !v);
      } else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
        handleUndo();
      } else if (selected !== null) {
        const r = Math.floor(selected / 9);
        const c = selected % 9;
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelected(((r + 8) % 9) * 9 + c);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelected(((r + 1) % 9) * 9 + c);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setSelected(r * 9 + ((c + 8) % 9));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setSelected(r * 9 + ((c + 1) % 9));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePlaceDigit, handleErase, handleUndo, selected]);

  const handleDifficultyChange = (nextDiff: SudokuDifficulty) => {
    sound.playClick();
    setDifficulty(nextDiff);
    if (mode === 'online') {
      sendPacket('sudoku', matchSeed, { type: 'SUDOKU_DIFF', difficulty: nextDiff });
    }
  };

  const selectedVal = selected !== null ? board[selected] : 0;
  const selRow = selected !== null ? Math.floor(selected / 9) : -1;
  const selCol = selected !== null ? selected % 9 : -1;
  const selBox = selected !== null ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;

  // Remaining count per digit 1..9
  const digitCounts = useMemo(() => {
    const counts = new Array<number>(10).fill(0);
    board.forEach((v, idx) => {
      if (v > 0 && v === generated.solution[idx]) counts[v]++;
    });
    return counts;
  }, [board, generated.solution]);

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Difficulty + Timer + Mistakes Header */}
      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
        <div className="flex items-center gap-1.5 flex-wrap">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => handleDifficultyChange(d.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                difficulty === d.id
                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                  : 'bg-[#080c1c] text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-mono">
          <span className="text-rose-300">Mistakes: {mistakes}</span>
          <span className="inline-flex items-center gap-1.5 text-sky-200">
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            {formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {/* Live 1v1 Race Progress Bar */}
      {mode === 'online' && (
        <div className="w-full max-w-xl px-4 py-3 rounded-2xl bg-arcade-surface/80 border border-sky-500/25 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-cyan-300 font-semibold">
              {localPlayer === 'p1' ? p1Name : p2Name} (You): {myPct}%
            </span>
            <span className="text-pink-300 font-semibold">
              {localPlayer === 'p1' ? p2Name : p1Name}: {opponentPct}% ({opponentMistakes} err)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-sky-500 transition-all duration-300"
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
        <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-sky-500/15 border border-sky-400/40">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-300" />
            <span className="font-bold text-sm sm:text-base">
              {winner === localPlayer
                ? `Puzzle Solved in ${formatTime(elapsedSec)}!`
                : `${localPlayer === 'p1' ? p2Name : p1Name} finished the grid first!`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (mode === 'online') onRequestRematch();
              else setLocalSeedOffset((s) => s + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs sm:text-sm transition"
          >
            <RotateCcw className="w-4 h-4" /> New Puzzle
          </button>
        </div>
      )}

      {/* 9x9 Sudoku Grid */}
      <div className="w-full max-w-[420px] aspect-square p-2 sm:p-3 rounded-2xl bg-[#0b1024] border-2 border-slate-700/80 shadow-2xl">
        <div className="w-full h-full grid grid-cols-9 grid-rows-9 bg-slate-700/60 gap-[1px] border-2 border-slate-500/70 rounded-lg overflow-hidden">
          {board.map((val, idx) => {
            const r = Math.floor(idx / 9);
            const c = idx % 9;
            const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
            const isGiven = generated.puzzle[idx] !== 0;
            const isSelected = selected === idx;
            const isPeer = !isSelected && (r === selRow || c === selCol || b === selBox);
            const isSameNum = selectedVal !== 0 && val === selectedVal && !isSelected;
            const isWrong = val !== 0 && val !== generated.solution[idx];
            const cellNotes = notes[idx];

            const thickRight = c === 2 || c === 5 ? 'border-r-2 border-r-slate-500/80' : '';
            const thickBottom = r === 2 || r === 5 ? 'border-b-2 border-b-slate-500/80' : '';

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelected(idx)}
                className={`relative flex items-center justify-center select-none transition-colors ${thickRight} ${thickBottom} ${
                  isSelected
                    ? 'bg-sky-500/35 ring-2 ring-inset ring-sky-300'
                    : isWrong
                      ? 'bg-rose-500/25'
                      : isSameNum
                        ? 'bg-sky-500/20'
                        : isPeer
                          ? 'bg-[#121a38]'
                          : 'bg-[#080c1c] hover:bg-[#0e1530]'
                }`}
              >
                {val !== 0 ? (
                  <span
                    className={`text-base sm:text-xl font-mono ${
                      isWrong
                        ? 'text-rose-300 font-bold'
                        : isGiven
                          ? 'text-slate-100 font-bold'
                          : 'text-sky-300 font-semibold'
                    }`}
                  >
                    {val}
                  </span>
                ) : cellNotes.length > 0 ? (
                  <div className="grid grid-cols-3 w-full h-full p-[1px] text-[8px] sm:text-[9px] leading-none text-slate-400 font-mono">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <span key={n} className="flex items-center justify-center">
                        {cellNotes.includes(n) ? n : ''}
                      </span>
                    ))}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls Row */}
      <div className="w-full max-w-[420px] grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0 || !!winner}
          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl bg-arcade-surface border border-arcade-border hover:border-slate-600 disabled:opacity-40 text-xs text-slate-300 transition"
        >
          <Undo2 className="w-4 h-4" /> Undo
        </button>

        <button
          type="button"
          onClick={handleErase}
          disabled={selected === null || !!winner}
          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl bg-arcade-surface border border-arcade-border hover:border-slate-600 disabled:opacity-40 text-xs text-slate-300 transition"
        >
          <Eraser className="w-4 h-4" /> Erase
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            setNotesMode((v) => !v);
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl border text-xs transition ${
            notesMode
              ? 'bg-sky-500/25 border-sky-400 text-sky-200 font-semibold'
              : 'bg-arcade-surface border-arcade-border text-slate-300 hover:border-slate-600'
          }`}
        >
          <Pencil className="w-4 h-4" /> Notes {notesMode ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          onClick={handleHint}
          disabled={hintsLeft <= 0 || !!winner}
          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl bg-arcade-surface border border-arcade-border hover:border-amber-400/50 disabled:opacity-40 text-xs text-amber-200 transition"
        >
          <Lightbulb className="w-4 h-4" /> Hint ({hintsLeft})
        </button>
      </div>

      {/* On-screen Number Pad 1-9 */}
      <div className="w-full max-w-[420px] grid grid-cols-9 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
          const completed = digitCounts[num] >= 9;
          return (
            <button
              key={num}
              type="button"
              disabled={!!winner}
              onClick={() => handlePlaceDigit(num)}
              className={`py-2.5 sm:py-3 rounded-xl border font-mono font-bold text-base sm:text-lg transition ${
                completed
                  ? 'bg-[#080c1c] border-slate-800/60 text-slate-600'
                  : 'bg-arcade-surface hover:bg-sky-500/20 border-arcade-border hover:border-sky-400/60 text-white active:scale-95'
              }`}
            >
              {num}
            </button>
          );
        })}
      </div>
    </div>
  );
};
