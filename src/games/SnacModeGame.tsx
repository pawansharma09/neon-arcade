import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Coffee, Lightbulb, SkipForward, Sparkles } from 'lucide-react';
import { OnlineMatchProps } from '../types/arcade';
import { generateMiniSudoku } from '../lib/sudokuEngine';
import { evaluateCrossMathEquation, generateCrossMath, MathOp } from '../lib/crossMathEngine';
import { generateMissingOpPuzzle, generatePatternPuzzle } from '../lib/mathEngine';
import { sound } from '../lib/sound';

type SnacKind = 'mini-sudoku' | 'mini-crossmath' | 'missing-op' | 'pattern';

const KIND_LABELS: Record<SnacKind, string> = {
  'mini-sudoku': 'Mini Sudoku',
  'mini-crossmath': 'Mini Cross Math',
  'missing-op': 'Missing Operator',
  pattern: 'Number Sequence',
};

export const SnacModeGame: React.FC<OnlineMatchProps> = ({
  matchSeed,
  onRecordPersonalBest,
  onRecordProgressOnly,
}) => {
  const [puzzleNumber, setPuzzleNumber] = useState(0);
  const [solvedStreak, setSolvedStreak] = useState(0);
  const [solvedCurrent, setSolvedCurrent] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const seed = matchSeed * 313 + puzzleNumber * 97 + 19;
  const kind: SnacKind = (
    ['mini-sudoku', 'mini-crossmath', 'missing-op', 'pattern'] as SnacKind[]
  )[puzzleNumber % 4];

  // 1. Mini Sudoku state
  const miniSudoku = useMemo(
    () =>
      kind === 'mini-sudoku'
        ? generateMiniSudoku(seed, puzzleNumber % 8 === 0 ? 6 : 4)
        : null,
    [kind, seed, puzzleNumber]
  );
  const [sudokuBoard, setSudokuBoard] = useState<number[]>([]);
  const [sudokuSelected, setSudokuSelected] = useState<number | null>(null);

  // 2. Mini Cross Math state
  const miniCross = useMemo(
    () => (kind === 'mini-crossmath' ? generateCrossMath(seed, 'easy') : null),
    [kind, seed]
  );
  const [crossPlaced, setCrossPlaced] = useState<Record<number, number | null>>({});
  const [crossSelected, setCrossSelected] = useState<number | null>(null);

  // 3. Missing Op & 4. Pattern
  const missingOp = useMemo(
    () => (kind === 'missing-op' ? generateMissingOpPuzzle(seed) : null),
    [kind, seed]
  );
  const patternPuzzle = useMemo(
    () => (kind === 'pattern' ? generatePatternPuzzle(seed) : null),
    [kind, seed]
  );
  const [wrongChoice, setWrongChoice] = useState<string | number | null>(null);

  const resetForPuzzle = (nextNum: number) => {
    setPuzzleNumber(nextNum);
    setSolvedCurrent(false);
    setShowHint(false);
    setWrongChoice(null);
    setSudokuBoard([]);
    setSudokuSelected(null);
    setCrossPlaced({});
    setCrossSelected(null);
  };

  const markSolved = () => {
    if (solvedCurrent) return;
    setSolvedCurrent(true);
    const nextStreak = solvedStreak + 1;
    setSolvedStreak(nextStreak);
    sound.playWin();
    onRecordPersonalBest?.('snac', nextStreak, `${nextStreak} puzzles`, true);
    onRecordProgressOnly?.();
  };

  const activeSudokuBoard = useMemo(() => {
    if (!miniSudoku) return [];
    return sudokuBoard.length === miniSudoku.puzzle.length
      ? sudokuBoard
      : [...miniSudoku.puzzle];
  }, [miniSudoku, sudokuBoard]);

  // Mini Sudoku digit tap
  const handleMiniSudokuDigit = (digit: number) => {
    if (!miniSudoku || solvedCurrent || sudokuSelected === null) return;
    if (miniSudoku.puzzle[sudokuSelected] !== 0) return;

    const next = [...activeSudokuBoard];
    next[sudokuSelected] = digit;
    setSudokuBoard(next);

    if (digit === miniSudoku.solution[sudokuSelected]) {
      sound.playPlace(true);
      if (next.every((v, idx) => v === miniSudoku.solution[idx])) {
        markSolved();
      }
    } else {
      sound.playMismatch();
    }
  };

  // Mini Cross Math helpers
  const crossValues = useMemo(() => {
    if (!miniCross) return {};
    const map: Record<number, number | null> = {};
    for (const row of miniCross.cells) {
      for (const cell of row) {
        if (cell.kind === 'num') {
          if (cell.given) map[cell.numId] = cell.value;
          else {
            const tileIdx = crossPlaced[cell.numId];
            map[cell.numId] =
              tileIdx !== null && tileIdx !== undefined ? miniCross.tileBank[tileIdx] : null;
          }
        }
      }
    }
    return map;
  }, [miniCross, crossPlaced]);

  const usedCrossTiles = useMemo(() => {
    const set = new Set<number>();
    Object.values(crossPlaced).forEach((t) => {
      if (t !== null && t !== undefined) set.add(t);
    });
    return set;
  }, [crossPlaced]);

  const handleCrossTileTap = (tileIdx: number) => {
    if (!miniCross || solvedCurrent || usedCrossTiles.has(tileIdx)) return;
    let target = crossSelected;
    if (
      target === null ||
      (crossPlaced[target] !== null && crossPlaced[target] !== undefined)
    ) {
      target =
        miniCross.blankNumIds.find(
          (id) => crossPlaced[id] === null || crossPlaced[id] === undefined
        ) ?? null;
    }
    if (target === null) return;

    sound.playPlace(true);
    const next = { ...crossPlaced, [target]: tileIdx };
    setCrossPlaced(next);

    // Check solved
    const nextValues = { ...crossValues, [target]: miniCross.tileBank[tileIdx] };
    const allFilled = miniCross.blankNumIds.every(
      (id) => next[id] !== null && next[id] !== undefined
    );
    if (
      allFilled &&
      miniCross.equations.every(
        (eq) => evaluateCrossMathEquation(eq, nextValues) === 'correct'
      )
    ) {
      markSolved();
    }
  };

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Calm SNAC Header */}
      <div className="w-full max-w-lg flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-teal-950/60 to-arcade-surface border border-teal-500/30">
        <div className="flex items-center gap-2.5">
          <Coffee className="w-5 h-5 text-teal-300" />
          <div>
            <div className="text-sm font-bold text-teal-100">
              SNAC Stream • {KIND_LABELS[kind]}
            </div>
            <div className="text-xs text-teal-300/70">No timers. Pure flow.</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-xl bg-teal-500/15 border border-teal-400/35 font-mono text-xs sm:text-sm font-bold text-teal-200">
            Solved: {solvedStreak}
          </span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              resetForPuzzle(puzzleNumber + 1);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#080c1c] hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 transition"
          >
            <SkipForward className="w-3.5 h-3.5" /> Skip
          </button>
        </div>
      </div>

      {/* Puzzle Body */}
      <div className="w-full max-w-lg rounded-3xl bg-arcade-surface/90 border border-teal-500/25 p-5 sm:p-6 flex flex-col items-center gap-5 shadow-2xl">
        {/* 1. MINI SUDOKU */}
        {kind === 'mini-sudoku' && miniSudoku && (
          <>
            <div className="text-xs text-slate-400">
              Fill every row, column, and {miniSudoku.boxRows}×{miniSudoku.boxCols} box with digits 1–
              {miniSudoku.size}.
            </div>
            <div
              className="grid gap-1 bg-slate-700/60 p-1.5 rounded-xl border border-slate-600"
              style={{
                gridTemplateColumns: `repeat(${miniSudoku.size}, minmax(0, 1fr))`,
                width: miniSudoku.size === 4 ? '240px' : '300px',
              }}
            >
              {activeSudokuBoard.map((val, idx) => {
                const isGiven = miniSudoku.puzzle[idx] !== 0;
                const isSel = sudokuSelected === idx;
                const isWrong = val !== 0 && val !== miniSudoku.solution[idx];
                const r = Math.floor(idx / miniSudoku.size);
                const c = idx % miniSudoku.size;
                const br = c % miniSudoku.boxCols === miniSudoku.boxCols - 1 && c < miniSudoku.size - 1
                  ? 'border-r-2 border-r-teal-400/50'
                  : '';
                const bb = r % miniSudoku.boxRows === miniSudoku.boxRows - 1 && r < miniSudoku.size - 1
                  ? 'border-b-2 border-b-teal-400/50'
                  : '';

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isGiven || solvedCurrent}
                    onClick={() => setSudokuSelected(idx)}
                    className={`aspect-square rounded-lg font-mono font-bold text-lg sm:text-xl flex items-center justify-center transition ${br} ${bb} ${
                      isSel
                        ? 'bg-teal-500/35 ring-2 ring-teal-300 text-white'
                        : isWrong
                          ? 'bg-rose-500/25 text-rose-200'
                          : isGiven
                            ? 'bg-[#0b1024] text-slate-200'
                            : 'bg-[#070a18] hover:bg-[#0f1733] text-teal-200'
                    }`}
                  >
                    {val !== 0 ? val : ''}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {Array.from({ length: miniSudoku.size }, (_, i) => i + 1).map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={solvedCurrent}
                  onClick={() => handleMiniSudokuDigit(d)}
                  className="w-11 h-11 rounded-xl bg-[#080c1c] hover:bg-teal-500/20 border border-teal-500/30 font-mono font-bold text-lg text-white transition"
                >
                  {d}
                </button>
              ))}
            </div>
          </>
        )}

        {/* 2. MINI CROSS MATH */}
        {kind === 'mini-crossmath' && miniCross && (
          <>
            <div className="text-xs text-slate-400">
              Place the tiles below so all rows and columns balance.
            </div>
            <div className="grid grid-cols-5 gap-1.5 w-[280px] sm:w-[310px]">
              {miniCross.cells.map((rowArr, r) =>
                rowArr.map((cell, c) => {
                  if (cell.kind === 'empty') return <div key={`${r}-${c}`} className="aspect-square" />;
                  if (cell.kind === 'op')
                    return (
                      <div
                        key={`${r}-${c}`}
                        className="aspect-square flex items-center justify-center font-mono font-bold text-teal-300"
                      >
                        {cell.op}
                      </div>
                    );
                  if (cell.kind === 'eq')
                    return (
                      <div
                        key={`${r}-${c}`}
                        className="aspect-square flex items-center justify-center font-mono font-bold text-slate-400"
                      >
                        =
                      </div>
                    );

                  const val = crossValues[cell.numId];
                  const isSel = crossSelected === cell.numId;
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={cell.given || solvedCurrent}
                      onClick={() => {
                        if (crossPlaced[cell.numId] !== null && crossPlaced[cell.numId] !== undefined) {
                          setCrossPlaced((prev) => ({ ...prev, [cell.numId]: null }));
                        }
                        setCrossSelected(cell.numId);
                      }}
                      className={`aspect-square rounded-xl border-2 font-mono font-bold text-base sm:text-lg flex items-center justify-center transition ${
                        cell.given
                          ? 'bg-[#0b1024] border-slate-700 text-slate-200'
                          : isSel
                            ? 'bg-teal-500/25 border-teal-300 text-white'
                            : 'bg-[#070a18] border-slate-700 hover:border-teal-400/50 text-teal-200'
                      }`}
                    >
                      {val ?? ''}
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {miniCross.tileBank.map((num, idx) => {
                const used = usedCrossTiles.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={used || solvedCurrent}
                    onClick={() => handleCrossTileTap(idx)}
                    className={`min-w-[44px] h-10 px-3 rounded-xl font-mono font-bold border transition ${
                      used
                        ? 'bg-[#070a17] border-slate-800 text-slate-700'
                        : 'bg-[#080c1c] hover:bg-teal-500/20 border-teal-400/40 text-teal-200'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* 3. MISSING OPERATOR */}
        {kind === 'missing-op' && missingOp && (
          <>
            <div className="text-xs text-slate-400">Choose the operator that makes the equation true.</div>
            <div className="flex items-center justify-center gap-3 sm:gap-4 py-4 font-mono font-extrabold text-3xl sm:text-4xl">
              <span className="text-white">{missingOp.a}</span>
              <span className="w-12 h-12 rounded-2xl bg-teal-500/20 border-2 border-teal-400 flex items-center justify-center text-teal-200">
                {solvedCurrent ? missingOp.answerOp : '?'}
              </span>
              <span className="text-white">{missingOp.b}</span>
              <span className="text-slate-500">=</span>
              <span className="text-cyan-300">{missingOp.target}</span>
            </div>

            <div className="grid grid-cols-4 gap-3 w-full max-w-xs">
              {(['+', '-', '×', '÷'] as MathOp[]).map((op) => (
                <button
                  key={op}
                  type="button"
                  disabled={solvedCurrent}
                  onClick={() => {
                    if (op === missingOp.answerOp) {
                      markSolved();
                    } else {
                      sound.playMismatch();
                      setWrongChoice(op);
                    }
                  }}
                  className={`py-4 rounded-2xl border font-mono text-2xl font-bold transition ${
                    solvedCurrent && op === missingOp.answerOp
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : wrongChoice === op
                        ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                        : 'bg-[#080c1c] hover:bg-teal-500/20 border-slate-700 hover:border-teal-400 text-white'
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>

            {!solvedCurrent && (
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-teal-300/80 hover:text-teal-200"
              >
                <Lightbulb className="w-3.5 h-3.5" /> {showHint ? missingOp.hint : 'Need a gentle hint?'}
              </button>
            )}
          </>
        )}

        {/* 4. NUMBER PATTERN */}
        {kind === 'pattern' && patternPuzzle && (
          <>
            <div className="text-xs text-slate-400">Spot the pattern and pick the next number.</div>
            <div className="flex flex-wrap items-center justify-center gap-2 py-3 font-mono font-bold text-xl sm:text-2xl">
              {patternPuzzle.sequence.map((n, i) => (
                <span
                  key={i}
                  className="px-3 py-2 rounded-xl bg-[#080c1c] border border-slate-800 text-slate-100"
                >
                  {n}
                </span>
              ))}
              <span className="px-3.5 py-2 rounded-xl bg-teal-500/20 border-2 border-teal-400 text-teal-200">
                {solvedCurrent ? patternPuzzle.answer : '?'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full max-w-xs">
              {patternPuzzle.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={solvedCurrent}
                  onClick={() => {
                    if (opt === patternPuzzle.answer) {
                      markSolved();
                    } else {
                      sound.playMismatch();
                      setWrongChoice(opt);
                    }
                  }}
                  className={`py-3.5 rounded-2xl border font-mono text-xl font-bold transition ${
                    solvedCurrent && opt === patternPuzzle.answer
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : wrongChoice === opt
                        ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                        : 'bg-[#080c1c] hover:bg-teal-500/20 border-slate-700 hover:border-teal-400 text-white'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            {!solvedCurrent && (
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-teal-300/80 hover:text-teal-200"
              >
                <Lightbulb className="w-3.5 h-3.5" /> {showHint ? patternPuzzle.hint : 'Need a gentle hint?'}
              </button>
            )}
          </>
        )}

        {/* Next Puzzle Transition Banner */}
        {solvedCurrent && (
          <div className="w-full pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              Nicely solved! Ready when you are.
            </span>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                resetForPuzzle(puzzleNumber + 1);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold text-sm transition"
            >
              <Sparkles className="w-4 h-4" /> Next Puzzle <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
