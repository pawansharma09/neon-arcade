import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Heart, Play, RotateCcw, Sparkles, Timer, Zap } from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import { generateMathQuestion, MathDifficulty } from '../lib/mathEngine';
import { sound } from '../lib/sound';

type SoloSubMode = 'time_attack' | 'endless';
type DuelPhase = 'lobby' | 'playing' | 'handoff' | 'finished';

const DIFFICULTIES: { id: MathDifficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
  { id: 'adaptive', label: 'Adaptive' },
];

const DUEL_DURATION = 60;

export const MathDuelGame: React.FC<OnlineMatchProps> = ({
  mode,
  localPlayer,
  isHost,
  p1Name,
  p2Name,
  matchSeed,
  isOpponentConnected,
  lastPacket,
  sendPacket,
  onGameComplete,
  onSnapshotChange,
  onRequestRematch,
  onRecordPersonalBest,
  onRecordProgressOnly,
}) => {
  const [difficulty, setDifficulty] = useState<MathDifficulty>('medium');
  const [soloSubMode, setSoloSubMode] = useState<SoloSubMode>('time_attack');
  const [phase, setPhase] = useState<DuelPhase>('lobby');
  const [localSeedOffset, setLocalSeedOffset] = useState(0);

  const [questionIdx, setQuestionIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(DUEL_DURATION);
  const [flashFeedback, setFlashFeedback] = useState<'correct' | 'wrong' | null>(null);

  // Local 2P sequential duel tracking
  const [localTurn, setLocalTurn] = useState<PlayerId>('p1');
  const [p1FinalScore, setP1FinalScore] = useState(0);
  const [p2FinalScore, setP2FinalScore] = useState(0);

  // Online opponent live telemetry
  const [oppScore, setOppScore] = useState(0);
  const [oppCombo, setOppCombo] = useState(0);
  const [oppFinished, setOppFinished] = useState(false);

  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);

  const effectiveSeed = mode === 'online' ? matchSeed : matchSeed + localSeedOffset;
  const currentQuestion = useMemo(
    () =>
      generateMathQuestion(
        effectiveSeed,
        questionIdx,
        difficulty,
        mode === 'online' ? questionIdx : combo + correctCount
      ),
    [effectiveSeed, questionIdx, difficulty, mode, combo, correctCount]
  );

  const resetRoundState = useCallback((duration: number) => {
    setQuestionIdx(0);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setAnsweredCount(0);
    setCorrectCount(0);
    setLives(3);
    setTimeLeft(duration);
    setFlashFeedback(null);
  }, []);

  // Reset on new matchSeed
  useEffect(() => {
    setPhase('lobby');
    resetRoundState(mode === 'local' ? 30 : DUEL_DURATION);
    setLocalTurn('p1');
    setP1FinalScore(0);
    setP2FinalScore(0);
    setOppScore(0);
    setOppCombo(0);
    setOppFinished(false);
    reportedRef.current = false;
  }, [matchSeed, mode, resetRoundState]);

  // Publish host snapshot
  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'mathduel',
        matchSeed,
        data: { difficulty, phase },
      });
    }
  }, [difficulty, phase, mode, isHost, matchSeed, onSnapshotChange]);

  const finishMatch = useCallback(
    (finalMyScore: number, finalBestCombo: number) => {
      setPhase('finished');
      if (mode === 'solo') {
        sound.playWin();
        onRecordPersonalBest?.('mathduel', finalMyScore, `${finalMyScore} pts (${finalBestCombo}x)`, true);
        onRecordProgressOnly?.();
        if (!reportedRef.current) {
          reportedRef.current = true;
          onGameComplete('p1');
        }
      } else if (mode === 'online') {
        sendPacket('mathduel', matchSeed, {
          type: 'MATH_DONE',
          score: finalMyScore,
        });
      }
    },
    [mode, onRecordPersonalBest, onRecordProgressOnly, onGameComplete, sendPacket, matchSeed]
  );

  // Timer countdown
  useEffect(() => {
    if (phase !== 'playing') return;
    if (mode === 'solo' && soloSubMode === 'endless') return;

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, mode, soloSubMode]);

  // Handle timer reaching 0
  useEffect(() => {
    if (phase !== 'playing' || timeLeft > 0) return;
    if (mode === 'solo' && soloSubMode === 'endless') return;

    if (mode === 'local') {
      if (localTurn === 'p1') {
        setP1FinalScore(score);
        setPhase('handoff');
        sound.playCountdown(1);
      } else {
        setP2FinalScore(score);
        setPhase('finished');
        sound.playWin();
        if (!reportedRef.current) {
          reportedRef.current = true;
          const win: PlayerId | 'draw' =
            p1FinalScore > score ? 'p1' : score > p1FinalScore ? 'p2' : 'draw';
          onGameComplete(win);
        }
      }
    } else {
      finishMatch(score, bestCombo);
    }
  }, [
    phase,
    timeLeft,
    mode,
    soloSubMode,
    localTurn,
    score,
    p1FinalScore,
    bestCombo,
    finishMatch,
    onGameComplete,
  ]);

  // Resolve Online Duel once both finished
  useEffect(() => {
    if (mode !== 'online' || phase !== 'finished' || !oppFinished || reportedRef.current) return;
    reportedRef.current = true;
    const win: PlayerId | 'draw' =
      score > oppScore
        ? localPlayer
        : oppScore > score
          ? localPlayer === 'p1'
            ? 'p2'
            : 'p1'
          : 'draw';

    if (win === 'draw') sound.playDraw();
    else if (win === localPlayer) sound.playWin();
    else sound.playLose();

    onRecordPersonalBest?.('mathduel', score, `${score} pts (${bestCombo}x)`, true);
    onGameComplete(win);
  }, [
    mode,
    phase,
    oppFinished,
    score,
    oppScore,
    localPlayer,
    bestCombo,
    onRecordPersonalBest,
    onGameComplete,
  ]);

  const startOnlineDuelLocally = useCallback(
    (chosenDiff: MathDifficulty) => {
      setDifficulty(chosenDiff);
      resetRoundState(DUEL_DURATION);
      setOppScore(0);
      setOppCombo(0);
      setOppFinished(false);
      reportedRef.current = false;
      setPhase('playing');
      sound.playDrawSignal();
    },
    [resetRoundState]
  );

  // Receive Online Packets
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'mathduel' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as {
      type?: string;
      difficulty?: MathDifficulty;
      score?: number;
      combo?: number;
    };

    if (payload.type === 'MATH_START' && payload.difficulty) {
      startOnlineDuelLocally(payload.difficulty);
    } else if (payload.type === 'MATH_SCORE') {
      if (typeof payload.score === 'number') setOppScore(payload.score);
      if (typeof payload.combo === 'number') setOppCombo(payload.combo);
    } else if (payload.type === 'MATH_DONE') {
      if (typeof payload.score === 'number') setOppScore(payload.score);
      setOppFinished(true);
    } else if (payload.type === 'MATH_DIFF' && payload.difficulty) {
      setDifficulty(payload.difficulty);
    }
  }, [lastPacket, mode, matchSeed, startOnlineDuelLocally]);

  const handleAnswer = useCallback(
    (chosen: number) => {
      if (phase !== 'playing') return;
      const isRight = chosen === currentQuestion.answer;
      setAnsweredCount((c) => c + 1);

      if (isRight) {
        sound.playMatch();
        const nextCombo = combo + 1;
        const mult = Math.min(4, 1 + Math.floor(nextCombo / 3));
        const points = 10 * mult;
        const nextScore = score + points;
        const nextBest = Math.max(bestCombo, nextCombo);

        setScore(nextScore);
        setCombo(nextCombo);
        setBestCombo(nextBest);
        setCorrectCount((c) => c + 1);
        setFlashFeedback('correct');
        setQuestionIdx((i) => i + 1);

        if (mode === 'online') {
          sendPacket('mathduel', matchSeed, {
            type: 'MATH_SCORE',
            score: nextScore,
            combo: nextCombo,
          });
        }
      } else {
        sound.playMismatch();
        setCombo(0);
        setFlashFeedback('wrong');

        if (mode === 'solo' && soloSubMode === 'endless') {
          const nextLives = lives - 1;
          setLives(nextLives);
          if (nextLives <= 0) {
            finishMatch(score, bestCombo);
            return;
          }
        }
        setQuestionIdx((i) => i + 1);

        if (mode === 'online') {
          sendPacket('mathduel', matchSeed, {
            type: 'MATH_SCORE',
            score,
            combo: 0,
          });
        }
      }

      window.setTimeout(() => setFlashFeedback(null), 220);
    },
    [
      phase,
      currentQuestion.answer,
      combo,
      score,
      bestCombo,
      mode,
      soloSubMode,
      lives,
      sendPacket,
      matchSeed,
      finishMatch,
    ]
  );

  // Desktop 1-4 keyboard shortcuts
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const opt = currentQuestion.options[Number(e.key) - 1];
        if (opt !== undefined) handleAnswer(opt);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentQuestion.options, handleAnswer]);

  const handleStart = () => {
    if (mode === 'online') {
      if (!isOpponentConnected) return;
      startOnlineDuelLocally(difficulty);
      sendPacket('mathduel', matchSeed, { type: 'MATH_START', difficulty });
    } else if (mode === 'local') {
      setLocalTurn('p1');
      resetRoundState(30);
      setPhase('playing');
      sound.playDrawSignal();
    } else {
      resetRoundState(DUEL_DURATION);
      setPhase('playing');
      sound.playDrawSignal();
    }
  };

  const accuracy =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 100;
  const multiplier = Math.min(4, 1 + Math.floor(combo / 3));

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      {/* Setup / Lobby Card */}
      {phase === 'lobby' && (
        <div className="w-full max-w-lg rounded-3xl bg-arcade-surface/95 border border-violet-500/30 p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-white">Math Duel Setup</h3>
              <p className="text-xs text-slate-400">
                {mode === 'online'
                  ? 'Both players receive the exact same question sequence.'
                  : mode === 'local'
                    ? 'Each player takes a 30-second sprint on the same sequence.'
                    : 'Choose your difficulty and mode below.'}
              </p>
            </div>
            <Zap className="w-7 h-7 text-violet-400" />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Difficulty
            </label>
            <div className="grid grid-cols-4 gap-2">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setDifficulty(d.id);
                    if (mode === 'online') {
                      sendPacket('mathduel', matchSeed, {
                        type: 'MATH_DIFF',
                        difficulty: d.id,
                      });
                    }
                  }}
                  className={`py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                    difficulty === d.id
                      ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                      : 'bg-[#080c1c] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {mode === 'solo' && (
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Solo Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setSoloSubMode('time_attack');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                    soloSubMode === 'time_attack'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#080c1c] border-slate-800 text-slate-400'
                  }`}
                >
                  60s Time Attack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setSoloSubMode('endless');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                    soloSubMode === 'endless'
                      ? 'bg-pink-500/20 border-pink-400 text-pink-200'
                      : 'bg-[#080c1c] border-slate-800 text-slate-400'
                  }`}
                >
                  Endless Streak (3 Lives)
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={mode === 'online' && !isOpponentConnected}
            onClick={handleStart}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-cyan-400 hover:opacity-95 disabled:opacity-40 text-slate-950 font-bold text-base inline-flex items-center justify-center gap-2 transition"
          >
            <Play className="w-4 h-4 fill-current" />
            {mode === 'online' ? 'Start 60s Live Duel' : 'Start Math Duel'}
          </button>
        </div>
      )}

      {/* Handoff Card for Local 2P */}
      {phase === 'handoff' && (
        <div className="w-full max-w-lg rounded-3xl bg-arcade-surface border border-pink-500/40 p-7 text-center space-y-4">
          <div className="text-sm font-mono text-cyan-300">
            {p1Name} scored {p1FinalScore} pts!
          </div>
          <h3 className="text-2xl font-bold text-white">Pass Device to {p2Name}</h3>
          <p className="text-sm text-slate-400">
            {p2Name} gets 30 seconds on the exact same question sequence.
          </p>
          <button
            type="button"
            onClick={() => {
              setLocalTurn('p2');
              resetRoundState(30);
              setPhase('playing');
              sound.playDrawSignal();
            }}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-pink-500 hover:bg-pink-400 text-white font-bold transition"
          >
            <Play className="w-4 h-4 fill-current" /> Start {p2Name}'s Turn
          </button>
        </div>
      )}

      {/* Playing View */}
      {phase === 'playing' && (
        <div className="w-full max-w-lg space-y-4">
          {/* HUD */}
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
            <div className="flex items-center gap-4">
              <div>
                <div className="text-[10px] uppercase text-slate-400">Score</div>
                <div className="text-xl font-bold font-mono text-cyan-300">{score}</div>
              </div>
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/30">
                <Flame className="w-4 h-4 text-amber-400" />
                <span className="font-mono font-bold text-xs text-amber-200">
                  {combo} ({multiplier}x)
                </span>
              </div>
            </div>

            {mode === 'solo' && soloSubMode === 'endless' ? (
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`w-5 h-5 ${
                      i < lives ? 'text-rose-400 fill-rose-400' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            ) : (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono font-bold text-base border ${
                  timeLeft <= 10
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-300 animate-pulse'
                    : 'bg-[#080c1c] border-slate-800 text-white'
                }`}
              >
                <Timer className="w-4 h-4 text-violet-400" /> {timeLeft}s
              </div>
            )}
          </div>

          {/* Live Opponent Score Bar in Online Mode */}
          {mode === 'online' && (
            <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-[#0a0f24] border border-pink-500/25 text-xs">
              <span className="text-slate-300">
                {localPlayer === 'p1' ? p2Name : p1Name}:{' '}
                <strong className="text-pink-300 font-mono">{oppScore} pts</strong>
              </span>
              <span className="text-slate-400 font-mono">Combo: {oppCombo}</span>
            </div>
          )}

          {/* Question Box */}
          <div
            className={`rounded-3xl border-2 p-8 text-center transition-colors ${
              flashFeedback === 'correct'
                ? 'bg-emerald-500/20 border-emerald-400'
                : flashFeedback === 'wrong'
                  ? 'bg-rose-500/20 border-rose-400'
                  : 'bg-gradient-to-b from-[#131b3a] to-[#0a0f24] border-violet-500/30'
            }`}
          >
            <div className="text-xs font-mono uppercase tracking-widest text-slate-400 mb-2">
              {mode === 'local'
                ? `${localTurn === 'p1' ? p1Name : p2Name} • Question #${questionIdx + 1}`
                : `Question #${questionIdx + 1}`}
            </div>
            <div className="text-4xl sm:text-5xl font-extrabold font-mono text-white tracking-tight">
              {currentQuestion.prompt}
            </div>
          </div>

          {/* 4 Answer Tiles */}
          <div className="grid grid-cols-2 gap-3">
            {currentQuestion.options.map((opt, idx) => (
              <button
                key={`${questionIdx}-${idx}`}
                type="button"
                onClick={() => handleAnswer(opt)}
                className="relative py-5 rounded-2xl bg-arcade-surface hover:bg-violet-500/20 border border-arcade-border hover:border-violet-400 text-2xl font-bold font-mono text-white active:scale-95 transition"
              >
                <span className="absolute top-2 left-3 text-[10px] font-mono text-slate-500">
                  {idx + 1}
                </span>
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Finished Summary */}
      {phase === 'finished' && (
        <div className="w-full max-w-lg rounded-3xl bg-arcade-surface border border-violet-500/35 p-6 text-center space-y-5 shadow-2xl">
          <Sparkles className="w-10 h-10 text-violet-300 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-2xl font-bold text-white">
              {mode === 'solo'
                ? `Final Score: ${score} pts`
                : mode === 'local'
                  ? p1FinalScore > p2FinalScore
                    ? `${p1Name} Wins!`
                    : p2FinalScore > p1FinalScore
                      ? `${p2Name} Wins!`
                      : 'Draw!'
                  : !oppFinished
                    ? `You Scored ${score} pts!`
                    : score > oppScore
                      ? 'Victory!'
                      : oppScore > score
                        ? `${localPlayer === 'p1' ? p2Name : p1Name} Wins!`
                        : 'Dead Heat Tie!'}
            </h3>
            {mode === 'online' && !oppFinished && (
              <p className="text-xs text-amber-300">Waiting for opponent to finish the 60s clock...</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            <div className="p-3 rounded-2xl bg-[#080c1c] border border-slate-800">
              <div className="text-slate-400">Best Streak</div>
              <div className="text-lg font-bold text-amber-300">{bestCombo}x</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#080c1c] border border-slate-800">
              <div className="text-slate-400">Accuracy</div>
              <div className="text-lg font-bold text-cyan-300">{accuracy}%</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#080c1c] border border-slate-800">
              <div className="text-slate-400">
                {mode === 'solo' ? 'Solved' : 'Opponent'}
              </div>
              <div className="text-lg font-bold text-pink-300">
                {mode === 'solo'
                  ? correctCount
                  : mode === 'local'
                    ? `${p1FinalScore}–${p2FinalScore}`
                    : `${oppScore} pts`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (mode === 'online') onRequestRematch();
              else {
                setLocalSeedOffset((s) => s + 1);
                setPhase('lobby');
              }
            }}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-violet-400 hover:bg-violet-300 text-slate-950 font-bold transition"
          >
            <RotateCcw className="w-4 h-4" /> Play Again
          </button>
        </div>
      )}
    </div>
  );
};
