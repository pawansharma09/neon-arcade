import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Crown,
  Flame,
  Gem,
  Ghost,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { OnlineMatchProps, PlayerId } from '../types/arcade';
import { sound } from '../lib/sound';

interface CardItem {
  id: number;
  pairId: number;
  matchedBy: PlayerId | null;
}

interface MemorySnapshot {
  cards: CardItem[];
  flippedIndices: number[];
  turn: PlayerId;
  pairScores: { p1: number; p2: number };
  winner: PlayerId | 'draw' | null;
}

const SYMBOLS = [
  { name: 'Zap', Icon: Zap, color: 'text-cyan-300', glow: 'border-cyan-400/70 bg-cyan-500/15' },
  { name: 'Flame', Icon: Flame, color: 'text-orange-400', glow: 'border-orange-400/70 bg-orange-500/15' },
  { name: 'Crown', Icon: Crown, color: 'text-amber-300', glow: 'border-amber-400/70 bg-amber-500/15' },
  { name: 'Rocket', Icon: Rocket, color: 'text-pink-400', glow: 'border-pink-400/70 bg-pink-500/15' },
  { name: 'Gem', Icon: Gem, color: 'text-emerald-300', glow: 'border-emerald-400/70 bg-emerald-500/15' },
  { name: 'Ghost', Icon: Ghost, color: 'text-violet-300', glow: 'border-violet-400/70 bg-violet-500/15' },
  { name: 'Cpu', Icon: Cpu, color: 'text-sky-300', glow: 'border-sky-400/70 bg-sky-500/15' },
  { name: 'Target', Icon: Target, color: 'text-lime-300', glow: 'border-lime-400/70 bg-lime-500/15' },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createShuffledDeck(seed: number): CardItem[] {
  const rng = mulberry32(seed * 2654435761 + 1013904223);
  const pairIds = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7];
  for (let i = pairIds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pairIds[i], pairIds[j]] = [pairIds[j], pairIds[i]];
  }
  return pairIds.map((pairId, id) => ({
    id,
    pairId,
    matchedBy: null,
  }));
}

export const MemoryMatchGame: React.FC<OnlineMatchProps> = ({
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
  const [cards, setCards] = useState<CardItem[]>(() => createShuffledDeck(matchSeed));
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [turn, setTurn] = useState<PlayerId>(startingPlayer);
  const [pairScores, setPairScores] = useState<{ p1: number; p2: number }>({ p1: 0, p2: 0 });
  const [winner, setWinner] = useState<PlayerId | 'draw' | null>(null);
  const [bannerNote, setBannerNote] = useState<string | null>(null);

  const reportedRef = useRef(false);
  const processedSeqRef = useRef(0);
  const aiMemoryRef = useRef<Map<number, number>>(new Map());

  // Reset on matchSeed
  useEffect(() => {
    if (
      restoredSnapshot &&
      restoredSnapshot.game === 'memory' &&
      restoredSnapshot.matchSeed === matchSeed
    ) {
      const snap = restoredSnapshot.data as MemorySnapshot;
      setCards(snap.cards);
      setFlippedIndices(snap.flippedIndices);
      setTurn(snap.turn);
      setPairScores(snap.pairScores);
      setWinner(snap.winner);
      setBannerNote(null);
      reportedRef.current = snap.winner !== null;
      return;
    }

    aiMemoryRef.current.clear();
    setCards(createShuffledDeck(matchSeed));
    setFlippedIndices([]);
    setTurn(startingPlayer);
    setPairScores({ p1: 0, p2: 0 });
    setWinner(null);
    setBannerNote(null);
    reportedRef.current = false;
  }, [matchSeed, startingPlayer, restoredSnapshot]);

  // Host snapshot publishing
  useEffect(() => {
    if (mode === 'online' && isHost) {
      onSnapshotChange({
        game: 'memory',
        matchSeed,
        data: { cards, flippedIndices, turn, pairScores, winner } satisfies MemorySnapshot,
      });
    }
  }, [cards, flippedIndices, turn, pairScores, winner, mode, isHost, matchSeed, onSnapshotChange]);

  const flipCard = useCallback(
    (index: number, actor: PlayerId) => {
      if (winner) return false;
      if (turn !== actor) return false;
      if (flippedIndices.length >= 2) return false;
      if (flippedIndices.includes(index)) return false;
      const target = cards[index];
      if (!target || target.matchedBy !== null) return false;

      sound.playFlip();
      // AI learns flipped card (88% recall on human flips, 100% on AI flips)
      if (actor === 'p2' || Math.random() < 0.88) {
        aiMemoryRef.current.set(index, target.pairId);
      }

      setFlippedIndices((prev) => [...prev, index]);
      return true;
    },
    [cards, flippedIndices, turn, winner]
  );

  // Resolve pair when 2 cards are flipped
  useEffect(() => {
    if (flippedIndices.length !== 2 || winner) return;

    const [a, b] = flippedIndices;
    const cardA = cards[a];
    const cardB = cards[b];
    if (!cardA || !cardB) return;

    const isMatch = cardA.pairId === cardB.pairId;
    const delay = isMatch ? 460 : 880;

    const timer = window.setTimeout(() => {
      if (isMatch) {
        sound.playMatch();
        const nextCards = cards.map((c, idx) =>
          idx === a || idx === b ? { ...c, matchedBy: turn } : c
        );
        const nextScores = {
          p1: pairScores.p1 + (turn === 'p1' ? 1 : 0),
          p2: pairScores.p2 + (turn === 'p2' ? 1 : 0),
        };
        setCards(nextCards);
        setPairScores(nextScores);
        setFlippedIndices([]);
        aiMemoryRef.current.delete(a);
        aiMemoryRef.current.delete(b);

        const allMatched = nextCards.every((c) => c.matchedBy !== null);
        if (allMatched) {
          const finalWinner: PlayerId | 'draw' =
            nextScores.p1 > nextScores.p2
              ? 'p1'
              : nextScores.p2 > nextScores.p1
                ? 'p2'
                : 'draw';
          setWinner(finalWinner);
          setBannerNote(null);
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
          setBannerNote('Match! +1 & Bonus Turn');
        }
      } else {
        sound.playMismatch();
        setFlippedIndices([]);
        setBannerNote(null);
        setTurn(turn === 'p1' ? 'p2' : 'p1');
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [flippedIndices, cards, turn, pairScores, winner, mode, localPlayer, onGameComplete]);

  // Receive online flips
  useEffect(() => {
    if (mode !== 'online' || !lastPacket) return;
    if (lastPacket.seq === processedSeqRef.current) return;
    if (lastPacket.game !== 'memory' || lastPacket.matchSeed !== matchSeed) return;
    processedSeqRef.current = lastPacket.seq;

    const payload = lastPacket.payload as { type?: string; index?: number };
    if (payload.type === 'FLIP' && typeof payload.index === 'number') {
      const opponent: PlayerId = localPlayer === 'p1' ? 'p2' : 'p1';
      flipCard(payload.index, opponent);
    }
  }, [lastPacket, mode, matchSeed, localPlayer, flipCard]);

  // Solo AI turn
  useEffect(() => {
    if (mode !== 'solo' || winner || turn !== 'p2' || flippedIndices.length >= 2) return;

    const timer = window.setTimeout(() => {
      const unmatched = cards
        .map((c, idx) => ({ c, idx }))
        .filter(({ c, idx }) => c.matchedBy === null && !flippedIndices.includes(idx))
        .map(({ idx }) => idx);

      if (unmatched.length === 0) return;

      let chosen = -1;

      if (flippedIndices.length === 0) {
        // Check if AI already knows a complete pair
        const byPair = new Map<number, number[]>();
        for (const idx of unmatched) {
          const rememberedPair = aiMemoryRef.current.get(idx);
          if (rememberedPair !== undefined) {
            const list = byPair.get(rememberedPair) ?? [];
            list.push(idx);
            byPair.set(rememberedPair, list);
          }
        }
        for (const [, indices] of byPair) {
          if (indices.length >= 2) {
            chosen = indices[0];
            break;
          }
        }
        if (chosen === -1) {
          const unknown = unmatched.filter((idx) => !aiMemoryRef.current.has(idx));
          const pool = unknown.length > 0 ? unknown : unmatched;
          chosen = pool[Math.floor(Math.random() * pool.length)];
        }
      } else {
        // Second card: check if AI remembers the match for the first card
        const firstIdx = flippedIndices[0];
        const targetPair = cards[firstIdx].pairId;
        for (const idx of unmatched) {
          if (aiMemoryRef.current.get(idx) === targetPair) {
            chosen = idx;
            break;
          }
        }
        if (chosen === -1) {
          const unknown = unmatched.filter((idx) => !aiMemoryRef.current.has(idx));
          const pool = unknown.length > 0 ? unknown : unmatched;
          chosen = pool[Math.floor(Math.random() * pool.length)];
        }
      }

      if (chosen !== -1) {
        flipCard(chosen, 'p2');
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [mode, winner, turn, flippedIndices, cards, flipCard]);

  const handleCardClick = (index: number) => {
    if (winner || flippedIndices.length >= 2) return;
    if (mode === 'solo' && turn !== 'p1') return;
    if (mode === 'online') {
      if (!isOpponentConnected || turn !== localPlayer) return;
      if (flipCard(index, localPlayer)) {
        sendPacket('memory', matchSeed, { type: 'FLIP', index });
      }
      return;
    }
    flipCard(index, turn);
  };

  const canInteract =
    !winner &&
    flippedIndices.length < 2 &&
    (mode === 'local' ||
      (mode === 'solo' && turn === 'p1') ||
      (mode === 'online' && isOpponentConnected && turn === localPlayer));

  const activeName = turn === 'p1' ? p1Name : p2Name;
  const winnerName = winner === 'p1' ? p1Name : winner === 'p2' ? p2Name : null;

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Status & Live Pair Counters */}
      <div className="w-full max-w-lg flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-arcade-surface/90 border border-arcade-border">
        <div className="flex items-center gap-2.5">
          {winner ? (
            <>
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
                {winner === 'draw' ? '4–4 Tie Game!' : `${winnerName} Wins!`}
              </span>
            </>
          ) : (
            <>
              <span
                className={`w-3.5 h-3.5 rounded-full ${
                  turn === 'p1' ? 'bg-cyan-400 shadow-neon-cyan' : 'bg-pink-500 shadow-neon-magenta'
                }`}
              />
              <div className="flex flex-col">
                <span className="text-sm sm:text-base font-medium">
                  {mode === 'solo' && turn === 'p2' ? (
                    <span className="text-pink-300 inline-flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 animate-pulse" /> AI is flipping...
                    </span>
                  ) : (
                    <>
                      <span className={turn === 'p1' ? 'text-cyan-300 font-semibold' : 'text-pink-300 font-semibold'}>
                        {activeName}
                      </span>
                      <span className="text-slate-400">'s Turn</span>
                    </>
                  )}
                </span>
                {bannerNote && <span className="text-xs text-lime-300 font-medium">{bannerNote}</span>}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-mono bg-[#080c1c] px-3 py-1.5 rounded-xl border border-slate-800">
            <span className="text-cyan-300 font-bold">{pairScores.p1}</span>
            <span className="text-slate-600">:</span>
            <span className="text-pink-300 font-bold">{pairScores.p2}</span>
          </div>
          {winner && (
            <button
              onClick={() => {
                sound.playClick();
                onRequestRematch();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-lime-500/20 hover:bg-lime-500/30 text-lime-200 border border-lime-400/40 text-sm font-semibold transition"
            >
              <RotateCcw className="w-4 h-4" /> Rematch
            </button>
          )}
        </div>
      </div>

      {/* 4x4 Card Grid */}
      <div className="w-full max-w-[420px] grid grid-cols-4 gap-2.5 sm:gap-3 p-3.5 sm:p-4 rounded-3xl bg-gradient-to-b from-[#131b3a] to-[#0a0f24] border border-lime-500/25 shadow-2xl">
        {cards.map((card, index) => {
          const isRevealed = flippedIndices.includes(index) || card.matchedBy !== null;
          const symbol = SYMBOLS[card.pairId];
          const IconComponent = symbol.Icon;
          const clickable = canInteract && !isRevealed;

          return (
            <button
              key={card.id}
              type="button"
              disabled={!clickable}
              onClick={() => handleCardClick(index)}
              aria-label={isRevealed ? symbol.name : `Hidden card ${index + 1}`}
              className={`perspective-1000 aspect-square w-full ${
                clickable ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <div
                className={`relative w-full h-full transition-transform duration-300 transform-style-3d ${
                  isRevealed ? 'rotate-y-180' : ''
                }`}
              >
                {/* Card Back */}
                <div
                  className={`absolute inset-0 backface-hidden rounded-2xl border flex items-center justify-center transition-colors ${
                    clickable
                      ? 'bg-[#0c1228] border-slate-700/90 hover:border-lime-400/60 hover:bg-[#131d3d]'
                      : 'bg-[#090e20] border-slate-800/80'
                  }`}
                >
                  <div className="w-6 h-6 rounded-lg border border-slate-700/70 bg-slate-900/70 flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-slate-600" />
                  </div>
                </div>

                {/* Card Front */}
                <div
                  className={`absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 ${
                    symbol.glow
                  } ${
                    card.matchedBy === 'p1'
                      ? 'ring-2 ring-cyan-400/80'
                      : card.matchedBy === 'p2'
                        ? 'ring-2 ring-pink-500/80'
                        : ''
                  }`}
                >
                  <IconComponent className={`w-7 h-7 sm:w-8 sm:h-8 ${symbol.color}`} />
                  {card.matchedBy && (
                    <span
                      className={`text-[9px] font-mono uppercase px-1.5 rounded ${
                        card.matchedBy === 'p1'
                          ? 'bg-cyan-500/25 text-cyan-200'
                          : 'bg-pink-500/25 text-pink-200'
                      }`}
                    >
                      {card.matchedBy === 'p1' ? 'P1' : 'P2'}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Player Pair Legend */}
      <div className="flex items-center justify-center gap-6 text-xs sm:text-sm text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-cyan-400/80" />
          {p1Name}: <strong className="text-cyan-300 font-mono">{pairScores.p1}</strong> pairs
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-pink-500/80" />
          {p2Name}: <strong className="text-pink-300 font-mono">{pairScores.p2}</strong> pairs
        </span>
      </div>
    </div>
  );
};
