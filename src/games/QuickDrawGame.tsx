import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Play, RotateCcw, Sparkles, Timer, Zap } from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import { sound } from '../lib/sound';

const MAX_ROUNDS = 5;
const WIN_TARGET = 3;

type Phase = 'ready' | 'countdown' | 'waiting' | 'signal' | 'round_over' | 'match_over';

interface Submission {
  falseStart: boolean;
  ms: number | null;
}

interface RoundRecord {
  round: number;
  winner: PlayerId | 'draw';
  p1Ms: number | null;
  p2Ms: number | null;
  falseStarter: PlayerId | null;
}

interface QuickDrawSnapshot {
  round: number;
  phase: Phase;
  roundWins: { p1: number; p2: number };
  history: RoundRecord[];
  matchWinner: PlayerId | 'draw' | null;
}

export const QuickDrawGame: React.FC<OnlineMatchProps> = ({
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
}) => {
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<Phase>('ready');
  const [countdownNum, setCountdownNum] = useState(3);
  const [roundWins, setRoundWins] = useState<{ p1: number; p2: number }>({ p1: 0, p2: 0 });
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const [p1Sub, setP1Sub] = useState<Submission | null>(null);
  const [p2Sub, setP2Sub] = useState<Submission | null>(null);
  const [matchWinner, setMatchWinner] = useState<PlayerId | 'draw' | null>(null);

  const signalShownAtRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const roundRef = useRef(round);
  roundRef.current = round;
  const p1SubRef = useRef(p1Sub);
  p1SubRef.current = p1Sub;
  const p2SubRef = useRef(p2Sub);
  p2SubRef.current = p2Sub;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Reset on new matchSeed
  useEffect(() => {
    clearTimers();
    if (
      restoredSnapshot &&
      restoredSnapshot.game === 'quickdraw' &&
      restoredSnapshot.matchSeed === matchSeed
    ) {
      const snap = restoredSnapshot.data as QuickDrawSnapshot;
      setRound(snap.round);
      setPhase(snap.phase === 'countdown' || snap.phase === 'waiting' || snap.phase === 'signal' ? 'ready' : snap.phase);
      setRoundWins(snap.roundWins);
      setHistory(snap.history);
      setMatchWinner(snap.matchWinner);
      setP1Sub(null);
      setP2Sub(null);
      reportedRef.current = snap.matchWinner !== null;
      return;
    }

    setRound(1);
    setPhase('ready');
    setCountdownNum(3);
    setRoundWins({ p1: 0, p2: 0 });
    setHistory([]);
    setP1Sub(null);
    setP2Sub(null);
    setMatchWinner(null);
    reportedRef.current = false;
  }, [matchSeed, clearTimers, restoredSnapshot]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Publish host snapshot
  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'quickdraw',
        matchSeed,
        data: { round, phase, roundWins, history, matchWinner } satisfies QuickDrawSnapshot,
      });
    }
  }, [round, phase, roundWins, history, matchWinner, mode, isHost, matchSeed, onSnapshotChange]);

  const concludeRound = useCallback(
    (
      winner: PlayerId | 'draw',
      p1Ms: number | null,
      p2Ms: number | null,
      falseStarter: PlayerId | null
    ) => {
      if (phaseRef.current === 'round_over' || phaseRef.current === 'match_over') return;
      clearTimers();

      const currentRound = roundRef.current;
      const nextWins = {
        p1: roundWins.p1 + (winner === 'p1' ? 1 : 0),
        p2: roundWins.p2 + (winner === 'p2' ? 1 : 0),
      };

      const record: RoundRecord = {
        round: currentRound,
        winner,
        p1Ms,
        p2Ms,
        falseStarter,
      };

      setRoundWins(nextWins);
      setHistory((prev) => [...prev, record]);

      const myMs = mode === 'online' && localPlayer === 'p2' ? p2Ms : p1Ms;
      if (myMs !== null && myMs > 0 && myMs < 4000 && mode !== 'local') {
        onRecordPersonalBest?.('quickdraw', myMs, `${myMs}ms`, false);
      }

      const someoneReachedTarget = nextWins.p1 >= WIN_TARGET || nextWins.p2 >= WIN_TARGET;
      const reachedMaxRounds = currentRound >= MAX_ROUNDS;

      if (someoneReachedTarget || reachedMaxRounds) {
        const finalWinner: PlayerId | 'draw' =
          nextWins.p1 > nextWins.p2 ? 'p1' : nextWins.p2 > nextWins.p1 ? 'p2' : 'draw';
        setMatchWinner(finalWinner);
        setPhase('match_over');
        if (!reportedRef.current) {
          reportedRef.current = true;
          onGameComplete(finalWinner);
          if (finalWinner === 'draw') {
            sound.playDraw();
          } else if (mode === 'solo') {
            finalWinner === 'p1' ? sound.playWin() : sound.playLose();
          } else if (mode === 'online') {
            finalWinner === localPlayer ? sound.playWin() : sound.playLose();
          } else {
            sound.playWin();
          }
        }
      } else {
        setPhase('round_over');
        if (!falseStarter) {
          if (mode === 'online') {
            winner === localPlayer ? sound.playMatch() : sound.playMismatch();
          } else {
            sound.playMatch();
          }
        }
      }
    },
    [clearTimers, roundWins, mode, localPlayer, onGameComplete, onRecordPersonalBest]
  );

  // Check if both submissions are ready to resolve
  useEffect(() => {
    if (phase === 'round_over' || phase === 'match_over' || phase === 'ready') return;
    if (p1Sub?.falseStart) {
      concludeRound('p2', null, null, 'p1');
      return;
    }
    if (p2Sub?.falseStart) {
      concludeRound('p1', null, null, 'p2');
      return;
    }
    if (p1Sub && p2Sub && p1Sub.ms !== null && p2Sub.ms !== null) {
      const winner: PlayerId | 'draw' =
        p1Sub.ms < p2Sub.ms ? 'p1' : p2Sub.ms < p1Sub.ms ? 'p2' : 'draw';
      concludeRound(winner, p1Sub.ms, p2Sub.ms, null);
    }
  }, [p1Sub, p2Sub, phase, concludeRound]);

  const runRoundSequence = useCallback(
    (targetRound: number, delayMs: number) => {
      clearTimers();
      setRound(targetRound);
      setP1Sub(null);
      setP2Sub(null);
      setCountdownNum(3);
      setPhase('countdown');
      sound.playCountdown(3);

      const t1 = window.setTimeout(() => {
        setCountdownNum(2);
        sound.playCountdown(2);
      }, 520);

      const t2 = window.setTimeout(() => {
        setCountdownNum(1);
        sound.playCountdown(1);
      }, 1040);

      const t3 = window.setTimeout(() => {
        setPhase('waiting');

        // Solo AI occasional nervous false start (6%)
        if (mode === 'solo' && Math.random() < 0.06) {
          const aiFalseTimer = window.setTimeout(() => {
            if (phaseRef.current === 'waiting') {
              sound.playFalseStart();
              setP2Sub({ falseStart: true, ms: null });
            }
          }, Math.max(350, delayMs * 0.55));
          timersRef.current.push(aiFalseTimer);
        }
      }, 1560);

      const t4 = window.setTimeout(() => {
        signalShownAtRef.current = performance.now();
        setPhase('signal');
        sound.playDrawSignal();

        if (mode === 'solo') {
          const aiReaction = Math.round(185 + Math.random() * 145);
          const aiTimer = window.setTimeout(() => {
            if (phaseRef.current === 'signal' && !p2SubRef.current) {
              setP2Sub({ falseStart: false, ms: aiReaction });
            }
          }, aiReaction);
          timersRef.current.push(aiTimer);
        }

        // Timeout safety after 4.5s
        const timeoutTimer = window.setTimeout(() => {
          if (phaseRef.current !== 'signal') return;
          if (!p1SubRef.current) {
            setP1Sub({ falseStart: false, ms: 4500 });
          }
          if (!p2SubRef.current) {
            setP2Sub({ falseStart: false, ms: 4500 });
          }
        }, 4500);
        timersRef.current.push(timeoutTimer);
      }, 1560 + delayMs);

      timersRef.current.push(t1, t2, t3, t4);
    },
    [clearTimers, mode]
  );

  const handleStartRound = () => {
    if (matchWinner) return;
    if (mode === 'online' && !isOpponentConnected) return;

    const nextRound = phase === 'round_over' ? round + 1 : round;
    const delayMs = 1500 + Math.floor(Math.random() * 2700);
    sound.playClick();
    runRoundSequence(nextRound, delayMs);

    if (mode === 'online') {
      sendPacket('quickdraw', matchSeed, {
        type: 'QD_START',
        round: nextRound,
        delayMs,
      });
    }
  };

  const triggerReaction = useCallback(
    (actor: PlayerId) => {
      const curPhase = phaseRef.current;
      if (curPhase !== 'countdown' && curPhase !== 'waiting' && curPhase !== 'signal') return;

      if (actor === 'p1' && p1SubRef.current) return;
      if (actor === 'p2' && p2SubRef.current) return;

      let sub: Submission;
      if (curPhase === 'countdown' || curPhase === 'waiting') {
        sound.playFalseStart();
        sub = { falseStart: true, ms: null };
      } else {
        const ms = Math.max(1, Math.round(performance.now() - signalShownAtRef.current));
        sound.playPlace(actor === 'p1');
        sub = { falseStart: false, ms };
      }

      if (actor === 'p1') {
        setP1Sub(sub);
      } else {
        setP2Sub(sub);
      }

      if (mode === 'online' && actor === localPlayer) {
        sendPacket('quickdraw', matchSeed, {
          type: 'QD_SUBMIT',
          round: roundRef.current,
          falseStart: sub.falseStart,
          ms: sub.ms,
        });
      }

      // In local 2P mode, if one player reacted cleanly during 'signal', give the other player 1200ms to finish or mark 1200ms+
      if (mode === 'local' && !sub.falseStart && curPhase === 'signal') {
        const otherTimer = window.setTimeout(() => {
          if (phaseRef.current !== 'signal') return;
          if (!p1SubRef.current) setP1Sub({ falseStart: false, ms: (sub.ms ?? 300) + 999 });
          if (!p2SubRef.current) setP2Sub({ falseStart: false, ms: (sub.ms ?? 300) + 999 });
        }, 1200);
        timersRef.current.push(otherTimer);
      }
    },
    [mode, localPlayer, matchSeed, sendPacket]
  );

  // Receive online Quick-Draw packets
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'quickdraw' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as {
      type?: string;
      round?: number;
      delayMs?: number;
      falseStart?: boolean;
      ms?: number | null;
    };

    if (
      payload.type === 'QD_START' &&
      typeof payload.round === 'number' &&
      typeof payload.delayMs === 'number'
    ) {
      runRoundSequence(payload.round, payload.delayMs);
    } else if (payload.type === 'QD_SUBMIT' && payload.round === roundRef.current) {
      const opponent: PlayerId = localPlayer === 'p1' ? 'p2' : 'p1';
      const sub: Submission = {
        falseStart: Boolean(payload.falseStart),
        ms: payload.ms ?? null,
      };
      if (sub.falseStart) {
        sound.playFalseStart();
      }
      if (opponent === 'p1') setP1Sub(sub);
      else setP2Sub(sub);
    }
  }, [lastPacket, mode, matchSeed, localPlayer, runRoundSequence]);

  // Keyboard shortcuts: Space for Solo/Online, A & L for Local 2P
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key.toLowerCase();
      if (mode === 'local') {
        if (key === 'a') {
          e.preventDefault();
          triggerReaction('p1');
        } else if (key === 'l') {
          e.preventDefault();
          triggerReaction('p2');
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerReaction(mode === 'online' ? localPlayer : 'p1');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, localPlayer, triggerReaction]);

  const latestRound = history[history.length - 1] ?? null;
  const isWaitingForOpponentTap =
    mode === 'online' &&
    phase === 'signal' &&
    ((localPlayer === 'p1' && p1Sub !== null && p2Sub === null) ||
      (localPlayer === 'p2' && p2Sub !== null && p1Sub === null));

  const avgMs = (player: PlayerId): string => {
    const valid = history
      .map((r) => (player === 'p1' ? r.p1Ms : r.p2Ms))
      .filter((v): v is number => v !== null && v < 4000);
    if (valid.length === 0) return '—';
    return `${Math.round(valid.reduce((a, b) => a + b, 0) / valid.length)}ms`;
  };

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Top Best-of-5 Score Bar */}
      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
        <div className="flex items-center gap-3">
          <Timer className="w-5 h-5 text-amber-400" />
          <div>
            <div className="text-sm font-semibold">
              Round {round} of {MAX_ROUNDS} <span className="text-slate-400 font-normal">(First to {WIN_TARGET})</span>
            </div>
            <div className="text-xs text-slate-400 font-mono">
              {p1Name}: {roundWins.p1} • {p2Name}: {roundWins.p2}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {Array.from({ length: WIN_TARGET }).map((_, i) => (
            <span
              key={`p1-${i}`}
              className={`w-2.5 h-2.5 rounded-full ${
                i < roundWins.p1 ? 'bg-cyan-400 shadow-neon-cyan' : 'bg-slate-800'
              }`}
            />
          ))}
          <span className="text-xs text-slate-500 mx-1">vs</span>
          {Array.from({ length: WIN_TARGET }).map((_, i) => (
            <span
              key={`p2-${i}`}
              className={`w-2.5 h-2.5 rounded-full ${
                i < roundWins.p2 ? 'bg-pink-500 shadow-neon-magenta' : 'bg-slate-800'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Interactive Reflex Arena */}
      {mode === 'local' ? (
        <div className="w-full max-w-xl flex flex-col gap-3">
          {/* Shared Signal Banner */}
          <div
            className={`w-full py-6 px-4 rounded-3xl border text-center transition-all ${
              phase === 'signal'
                ? 'bg-lime-500/20 border-lime-400 shadow-neon-lime'
                : phase === 'waiting'
                  ? 'bg-rose-500/15 border-rose-500/50'
                  : 'bg-arcade-surface border-arcade-border'
            }`}
          >
            {phase === 'ready' && (
              <div className="flex flex-col items-center gap-3">
                <p className="text-slate-300 text-sm sm:text-base">
                  P1 presses <kbd className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono">A</kbd> • P2 presses{' '}
                  <kbd className="px-2 py-0.5 rounded bg-slate-800 text-pink-300 font-mono">L</kbd> (or tap your pad below)
                </p>
                <button
                  onClick={handleStartRound}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition"
                >
                  <Play className="w-4 h-4 fill-current" /> Start Round {round}
                </button>
              </div>
            )}
            {phase === 'countdown' && (
              <div className="text-5xl font-bold font-mono text-amber-300 animate-pulse">{countdownNum}</div>
            )}
            {phase === 'waiting' && (
              <div className="text-2xl sm:text-3xl font-bold tracking-wider text-rose-300 uppercase">
                Hold Steady...
              </div>
            )}
            {phase === 'signal' && (
              <div className="text-4xl sm:text-5xl font-extrabold tracking-widest text-lime-300 uppercase">
                DRAW NOW!
              </div>
            )}
            {(phase === 'round_over' || phase === 'match_over') && latestRound && (
              <div className="flex flex-col items-center gap-3">
                <div className="text-xl font-bold">
                  {latestRound.falseStarter ? (
                    <span className="text-rose-400 inline-flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5" />
                      {latestRound.falseStarter === 'p1' ? p1Name : p2Name} False Started!
                    </span>
                  ) : latestRound.winner === 'draw' ? (
                    <span className="text-amber-300">Dead Heat Tie!</span>
                  ) : (
                    <span className={latestRound.winner === 'p1' ? 'text-cyan-300' : 'text-pink-300'}>
                      {latestRound.winner === 'p1' ? p1Name : p2Name} takes Round {latestRound.round}!
                    </span>
                  )}
                </div>
                {phase === 'round_over' ? (
                  <button
                    onClick={handleStartRound}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition"
                  >
                    <Play className="w-4 h-4 fill-current" /> Next Round ({round + 1}/{MAX_ROUNDS})
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      sound.playClick();
                      onRequestRematch();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold transition"
                  >
                    <RotateCcw className="w-4 h-4" /> Rematch (Best of 5)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Dual Tap Pads */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onPointerDown={() => triggerReaction('p1')}
              className="h-36 sm:h-44 rounded-3xl bg-cyan-500/10 hover:bg-cyan-500/20 active:scale-[0.98] border-2 border-cyan-400/50 flex flex-col items-center justify-center gap-2 transition select-none"
            >
              <span className="text-lg font-bold text-cyan-300">{p1Name}</span>
              <span className="text-xs font-mono text-slate-400">TAP or [A]</span>
              {p1Sub?.ms !== null && p1Sub?.ms !== undefined && p1Sub.ms < 4000 && (
                <span className="text-sm font-mono font-bold text-cyan-200">{p1Sub.ms}ms</span>
              )}
            </button>
            <button
              type="button"
              onPointerDown={() => triggerReaction('p2')}
              className="h-36 sm:h-44 rounded-3xl bg-pink-500/10 hover:bg-pink-500/20 active:scale-[0.98] border-2 border-pink-400/50 flex flex-col items-center justify-center gap-2 transition select-none"
            >
              <span className="text-lg font-bold text-pink-300">{p2Name}</span>
              <span className="text-xs font-mono text-slate-400">TAP or [L]</span>
              {p2Sub?.ms !== null && p2Sub?.ms !== undefined && p2Sub.ms < 4000 && (
                <span className="text-sm font-mono font-bold text-pink-200">{p2Sub.ms}ms</span>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Solo or Online Single-Trigger Arena */
        <div className="w-full max-w-xl">
          <div
            role="button"
            tabIndex={0}
            onPointerDown={() => {
              if (phase === 'countdown' || phase === 'waiting' || phase === 'signal') {
                triggerReaction(mode === 'online' ? localPlayer : 'p1');
              }
            }}
            className={`w-full min-h-[270px] sm:min-h-[300px] rounded-3xl border-2 p-6 flex flex-col items-center justify-center text-center gap-4 transition-all select-none ${
              phase === 'signal'
                ? 'bg-lime-500/20 border-lime-400 shadow-neon-lime cursor-pointer'
                : phase === 'waiting'
                  ? 'bg-rose-500/15 border-rose-500/60 cursor-pointer'
                  : phase === 'countdown'
                    ? 'bg-amber-500/10 border-amber-400/50 cursor-pointer'
                    : 'bg-arcade-surface/90 border-arcade-border'
            }`}
          >
            {phase === 'ready' && (
              <>
                <Zap className="w-12 h-12 text-amber-400" />
                <div className="space-y-1">
                  <h3 className="text-xl font-bold">Ready for Round {round}?</h3>
                  <p className="text-sm text-slate-400 max-w-sm">
                    Wait for the <span className="text-lime-300 font-semibold">DRAW!</span> signal, then tap anywhere inside
                    this box or hit <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Space</kbd>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={mode === 'online' && !isOpponentConnected}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStartRound();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-base transition"
                >
                  <Play className="w-4 h-4 fill-current" /> Launch Round {round}
                </button>
              </>
            )}

            {phase === 'countdown' && (
              <>
                <div className="text-6xl sm:text-7xl font-extrabold font-mono text-amber-300 animate-pulse">
                  {countdownNum}
                </div>
                <p className="text-xs uppercase tracking-widest text-amber-200/70">Don't flinch...</p>
              </>
            )}

            {phase === 'waiting' && (
              <>
                <div className="text-3xl sm:text-4xl font-extrabold tracking-widest text-rose-300 uppercase">
                  WAIT FOR GREEN...
                </div>
                <p className="text-xs text-rose-200/70">Tapping early forfeits the round!</p>
              </>
            )}

            {phase === 'signal' && (
              <>
                <div className="text-5xl sm:text-6xl font-black tracking-widest text-lime-300 uppercase">
                  {isWaitingForOpponentTap ? 'LOCKED IN!' : 'DRAW!'}
                </div>
                <p className="text-sm font-mono text-lime-200">
                  {isWaitingForOpponentTap
                    ? `Your time: ${
                        (localPlayer === 'p1' ? p1Sub?.ms : p2Sub?.ms) ?? '—'
                      }ms — Waiting for opponent...`
                    : 'TAP OR PRESS SPACE NOW!'}
                </p>
              </>
            )}

            {(phase === 'round_over' || phase === 'match_over') && latestRound && (
              <>
                {phase === 'match_over' ? (
                  <Sparkles className="w-10 h-10 text-amber-300" />
                ) : latestRound.falseStarter ? (
                  <AlertTriangle className="w-10 h-10 text-rose-400" />
                ) : (
                  <Zap className="w-10 h-10 text-lime-400" />
                )}

                <div className="space-y-1.5">
                  <div className="text-2xl font-bold">
                    {phase === 'match_over'
                      ? matchWinner === 'draw'
                        ? 'Match Tied!'
                        : `${matchWinner === 'p1' ? p1Name : p2Name} Wins the Duel!`
                      : latestRound.falseStarter
                        ? `${latestRound.falseStarter === 'p1' ? p1Name : p2Name} False Started!`
                        : latestRound.winner === 'draw'
                          ? 'Exact Millisecond Tie!'
                          : `${latestRound.winner === 'p1' ? p1Name : p2Name} Wins Round ${latestRound.round}!`}
                  </div>

                  {!latestRound.falseStarter && (
                    <div className="flex items-center justify-center gap-6 font-mono text-sm">
                      <span className="text-cyan-300">
                        {p1Name}: {latestRound.p1Ms !== null && latestRound.p1Ms < 4000 ? `${latestRound.p1Ms}ms` : 'Timeout'}
                      </span>
                      <span className="text-pink-300">
                        {p2Name}: {latestRound.p2Ms !== null && latestRound.p2Ms < 4000 ? `${latestRound.p2Ms}ms` : 'Timeout'}
                      </span>
                    </div>
                  )}
                </div>

                {phase === 'round_over' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartRound();
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition"
                  >
                    <Play className="w-4 h-4 fill-current" /> Start Round {round + 1}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playClick();
                      onRequestRematch();
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold transition"
                  >
                    <RotateCcw className="w-4 h-4" /> Rematch (Best of 5)
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Round History & Average Reaction Times */}
      <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-2xl bg-arcade-surface/70 border border-arcade-border flex items-center justify-between">
          <span className="text-slate-400">Avg Reaction</span>
          <div className="font-mono flex items-center gap-3">
            <span className="text-cyan-300">{p1Name}: {avgMs('p1')}</span>
            <span className="text-pink-300">{p2Name}: {avgMs('p2')}</span>
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-arcade-surface/70 border border-arcade-border flex items-center gap-2 overflow-x-auto">
          <span className="text-slate-400 shrink-0">Rounds:</span>
          {history.length === 0 ? (
            <span className="text-slate-500">None played yet</span>
          ) : (
            history.map((r) => (
              <span
                key={r.round}
                className={`px-2 py-0.5 rounded font-mono shrink-0 ${
                  r.winner === 'p1'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : r.winner === 'p2'
                      ? 'bg-pink-500/20 text-pink-300'
                      : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                R{r.round}: {r.falseStarter ? 'FS' : r.winner === 'p1' ? `${r.p1Ms}ms` : `${r.p2Ms}ms`}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
