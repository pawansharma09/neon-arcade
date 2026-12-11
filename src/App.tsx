import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Coffee,
  Cpu,
  Flame,
  Grid2X2,
  Grid3X3,
  Hash,
  Layers,
  Repeat,
  Sigma,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  GameCategory,
  GameId,
  GameMeta,
  OnlineMatchProps,
  PlayMode,
  PlayerId,
  ScoreBoard,
} from './types/arcade';
import { GAMES } from './data/games';
import { getRoomCodeFromUrl, useMultiplayer } from './hooks/useMultiplayer';
import {
  AvatarId,
  loadPlayerProfile,
  PlayerProfile,
  recordMatchOutcome,
  savePlayerProfile,
  touchDailyStreak,
  updatePersonalBest,
} from './lib/playerStats';
import { sound } from './lib/sound';
import { Navbar } from './components/Navbar';
import { RoomPanel } from './components/RoomPanel';
import { Scoreboard } from './components/Scoreboard';
import { SwitchGameModal } from './components/SwitchGameModal';
import { JoinRoomModal } from './components/JoinRoomModal';
import { StatsDrawer } from './components/StatsDrawer';
import { Connect4Game } from './games/Connect4Game';
import { InfiniteTicTacToeGame } from './games/InfiniteTicTacToeGame';
import { MemoryMatchGame } from './games/MemoryMatchGame';
import { QuickDrawGame } from './games/QuickDrawGame';
import { SudokuGame } from './games/SudokuGame';
import { MathDuelGame } from './games/MathDuelGame';
import { CrossMathGame } from './games/CrossMathGame';
import { SnacModeGame } from './games/SnacModeGame';

const GAME_ICONS: Record<GameId, React.ReactNode> = {
  sudoku: <Grid3X3 className="w-6 h-6 text-sky-300" />,
  mathduel: <Calculator className="w-6 h-6 text-violet-300" />,
  crossmath: <Sigma className="w-6 h-6 text-emerald-300" />,
  snac: <Coffee className="w-6 h-6 text-teal-300" />,
  connect4: <Grid2X2 className="w-6 h-6 text-cyan-300" />,
  tictactoe: <Hash className="w-6 h-6 text-pink-400" />,
  memory: <Layers className="w-6 h-6 text-lime-300" />,
  quickdraw: <Zap className="w-6 h-6 text-amber-300" />,
};

const ACCENT_STYLES: Record<GameMeta['accent'], string> = {
  sky: 'border-sky-500/30 hover:border-sky-400/70 from-sky-500/10 to-transparent',
  violet: 'border-violet-500/30 hover:border-violet-400/70 from-violet-500/10 to-transparent',
  emerald: 'border-emerald-500/30 hover:border-emerald-400/70 from-emerald-500/10 to-transparent',
  teal: 'border-teal-500/30 hover:border-teal-400/70 from-teal-500/10 to-transparent',
  cyan: 'border-cyan-500/30 hover:border-cyan-400/70 from-cyan-500/10 to-transparent',
  magenta: 'border-pink-500/30 hover:border-pink-400/70 from-pink-500/10 to-transparent',
  lime: 'border-lime-500/30 hover:border-lime-400/70 from-lime-500/10 to-transparent',
  amber: 'border-amber-500/30 hover:border-amber-400/70 from-amber-500/10 to-transparent',
};

const TAG_BADGE_STYLES: Record<string, string> = {
  Brain: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  Math: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
  Strategy: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
  Chill: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
  Reflex: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
};

const FILTERS: { id: GameCategory; label: string }[] = [
  { id: 'all', label: 'All Games' },
  { id: 'brain', label: 'Brain & Math' },
  { id: 'duels', label: '1v1 Duels' },
  { id: 'chill', label: 'Chill / SNAC' },
];

export function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [activeFilter, setActiveFilter] = useState<GameCategory>('all');
  const [offlineGame, setOfflineGame] = useState<GameId | null>(null);
  const [offlineMode, setOfflineMode] = useState<'solo' | 'local'>('solo');
  const [offlineSeed, setOfflineSeed] = useState(1);
  const [offlineStarter, setOfflineStarter] = useState<PlayerId>('p1');
  const [offlineScores, setOfflineScores] = useState<ScoreBoard>({ p1: 0, p2: 0, draws: 0 });

  const [quickJoinCode, setQuickJoinCode] = useState('');
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineModalGame, setOnlineModalGame] = useState<GameId | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);

  const mp = useMultiplayer(profile.name);

  useEffect(() => {
    savePlayerProfile(profile);
  }, [profile]);

  // Auto-join if ?room=CODE is present in URL (StrictMode-safe)
  useEffect(() => {
    const urlCode = getRoomCodeFromUrl();
    if (!urlCode) return;
    const guestDefault = profile.name === 'Player 1' ? 'Player 2' : profile.name;
    const timer = window.setTimeout(() => {
      mp.joinRoom(urlCode, guestDefault);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNameChange = (nextName: string) => {
    const clean = nextName.trim() || 'Player 1';
    setProfile((prev) => ({ ...prev, name: clean }));
    mp.updateLocalName(clean);
  };

  const handleAvatarChange = (avatar: AvatarId) => {
    setProfile((prev) => ({ ...prev, avatar }));
  };

  const handleResetStats = () => {
    setProfile((prev) => ({
      ...prev,
      dailyStreak: 0,
      lastPlayedDate: null,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      bests: {},
    }));
  };

  const isInOnlineRoom = mp.state.status !== 'idle';
  const activeMode: PlayMode = isInOnlineRoom ? 'online' : offlineMode;
  const activeGame: GameId | null = isInOnlineRoom ? mp.state.activeGame : offlineGame;

  const filteredGames = useMemo(() => {
    if (activeFilter === 'all') return GAMES;
    return GAMES.filter((g) => g.category === activeFilter);
  }, [activeFilter]);

  const startOfflineGame = (game: GameId, mode: 'solo' | 'local') => {
    sound.playClick();
    setOfflineGame(game);
    setOfflineMode(mode);
    setOfflineSeed((s) => s + 1);
    setOfflineStarter('p1');
    setOfflineScores({ p1: 0, p2: 0, draws: 0 });
  };

  const switchOfflineGame = (game: GameId) => {
    if (game !== 'snac' && offlineMode === 'local') {
      const meta = GAMES.find((g) => g.id === game);
      if (meta && !meta.supportsLocal) {
        setOfflineMode('solo');
      }
    } else if (game === 'snac') {
      setOfflineMode('solo');
    }
    setOfflineGame(game);
    setOfflineSeed((s) => s + 1);
    setOfflineStarter('p1');
  };

  const handleReturnLobby = () => {
    if (isInOnlineRoom) {
      mp.switchGame(null);
    } else {
      setOfflineGame(null);
    }
  };

  const handleOfflineComplete = useCallback(
    (winner: PlayerId | 'draw') => {
      setOfflineScores((prev) => ({
        p1: prev.p1 + (winner === 'p1' ? 1 : 0),
        p2: prev.p2 + (winner === 'p2' ? 1 : 0),
        draws: prev.draws + (winner === 'draw' ? 1 : 0),
      }));

      if (offlineMode === 'solo') {
        const outcome = winner === 'p1' ? 'win' : winner === 'p2' ? 'loss' : 'draw';
        setProfile((prev) => recordMatchOutcome(prev, outcome));
      } else {
        setProfile((prev) => touchDailyStreak(prev));
      }
    },
    [offlineMode]
  );

  const handleOnlineComplete = useCallback(
    (winner: PlayerId | 'draw') => {
      if (mp.state.role === 'host') {
        mp.updateScores(winner);
      }
      const outcome =
        winner === 'draw'
          ? 'draw'
          : winner === mp.state.localPlayer
            ? 'win'
            : 'loss';
      setProfile((prev) => recordMatchOutcome(prev, outcome));
    },
    [mp]
  );

  const handleRecordPersonalBest = useCallback(
    (game: GameId, value: number, label: string, higherIsBetter: boolean) => {
      setProfile((prev) => updatePersonalBest(prev, game, value, label, higherIsBetter));
    },
    []
  );

  const handleRecordProgressOnly = useCallback(() => {
    setProfile((prev) => touchDailyStreak(prev));
  }, []);

  const handleRematch = useCallback(() => {
    if (isInOnlineRoom) {
      mp.requestRematch();
    } else {
      setOfflineSeed((s) => s + 1);
      setOfflineStarter((prev) => (prev === 'p1' ? 'p2' : 'p1'));
    }
  }, [isInOnlineRoom, mp]);

  const p1Display = isInOnlineRoom ? mp.state.p1Name : profile.name;
  const p2Display = isInOnlineRoom
    ? mp.state.p2Name
    : offlineMode === 'solo'
      ? 'Smart Rival'
      : 'Player 2';

  const matchProps: OnlineMatchProps = {
    mode: activeMode,
    localPlayer: isInOnlineRoom ? mp.state.localPlayer : 'p1',
    isHost: isInOnlineRoom ? mp.state.role === 'host' : true,
    p1Name: p1Display,
    p2Name: p2Display,
    matchSeed: isInOnlineRoom ? mp.state.matchSeed : offlineSeed,
    startingPlayer: isInOnlineRoom ? mp.state.startingPlayer : offlineStarter,
    isOpponentConnected: isInOnlineRoom ? mp.state.status === 'connected' : true,
    restoredSnapshot: isInOnlineRoom ? mp.state.restoredSnapshot : null,
    lastPacket: isInOnlineRoom ? mp.state.lastPacket : null,
    sendPacket: mp.sendPacket,
    onGameComplete: isInOnlineRoom ? handleOnlineComplete : handleOfflineComplete,
    onSnapshotChange: mp.setSnapshot,
    onRequestRematch: handleRematch,
    onRecordPersonalBest: handleRecordPersonalBest,
    onRecordProgressOnly: handleRecordProgressOnly,
  };

  const renderGame = () => {
    switch (activeGame) {
      case 'sudoku':
        return <SudokuGame {...matchProps} />;
      case 'mathduel':
        return <MathDuelGame {...matchProps} />;
      case 'crossmath':
        return <CrossMathGame {...matchProps} />;
      case 'snac':
        return <SnacModeGame {...matchProps} />;
      case 'connect4':
        return <Connect4Game {...matchProps} />;
      case 'tictactoe':
        return <InfiniteTicTacToeGame {...matchProps} />;
      case 'memory':
        return <MemoryMatchGame {...matchProps} />;
      case 'quickdraw':
        return <QuickDrawGame {...matchProps} />;
      default:
        return null;
    }
  };

  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;

  return (
    <div className="min-h-screen arcade-grid-bg flex flex-col">
      <Navbar
        playerName={profile.name}
        avatar={profile.avatar}
        dailyStreak={profile.dailyStreak}
        roomCode={mp.state.roomCode}
        connectionStatus={mp.state.status}
        onReturnLobby={handleReturnLobby}
        onOpenOnlineModal={() => {
          setOnlineModalGame(null);
          setOnlineModalOpen(true);
        }}
        onOpenStats={() => setStatsOpen(true)}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {/* Private Room Bar */}
        {isInOnlineRoom && (
          <RoomPanel
            roomCode={mp.state.roomCode}
            role={mp.state.role}
            status={mp.state.status}
            errorMessage={mp.state.errorMessage}
            latencyMs={mp.state.latencyMs}
            p1Name={mp.state.p1Name}
            p2Name={mp.state.p2Name}
            activeGame={mp.state.activeGame}
            onReconnect={mp.reconnectRoom}
            onLeaveRoom={mp.leaveRoom}
            onOpenSwitchGame={() => setSwitchModalOpen(true)}
          />
        )}

        {/* Active Game View */}
        {activeGame ? (
          <div className="flex flex-col gap-5">
            {!isInOnlineRoom && (
              <div className="w-full max-w-xl mx-auto flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setOfflineGame(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-arcade-surface hover:bg-arcade-card border border-arcade-border text-xs sm:text-sm text-slate-300 transition"
                >
                  <ArrowLeft className="w-4 h-4" /> All Games
                </button>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-arcade-surface border border-arcade-border text-xs text-slate-300">
                    {activeGame === 'snac' ? (
                      <>
                        <Coffee className="w-3.5 h-3.5 text-teal-300" /> Chill Flow
                      </>
                    ) : offlineMode === 'solo' ? (
                      <>
                        <Cpu className="w-3.5 h-3.5 text-cyan-400" /> Solo Mode
                      </>
                    ) : (
                      <>
                        <Users className="w-3.5 h-3.5 text-pink-400" /> Local 2-Player
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setSwitchModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/40 text-pink-200 text-xs sm:text-sm font-medium transition"
                  >
                    <Repeat className="w-3.5 h-3.5" /> Switch Game
                  </button>
                </div>
              </div>
            )}

            {activeGame !== 'snac' && (
              <Scoreboard
                p1Name={p1Display}
                p2Name={p2Display}
                scores={isInOnlineRoom ? mp.state.scores : offlineScores}
                onReset={() => {
                  if (isInOnlineRoom) mp.resetScores();
                  else setOfflineScores({ p1: 0, p2: 0, draws: 0 });
                }}
              />
            )}

            {renderGame()}
          </div>
        ) : (
          /* Lobby */
          <div className="flex flex-col gap-6">
            {!isInOnlineRoom ? (
              <>
                {/* Hero + Private Room Card */}
                <section className="rounded-3xl bg-gradient-to-br from-arcade-surface via-[#101733] to-[#0b1024] border border-arcade-border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-2xl">
                  <div className="space-y-3.5 max-w-2xl">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-xs font-medium">
                      <Sparkles className="w-3.5 h-3.5" /> Daily Brain Training &amp; Live 1v1 Arena
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                      Sharpen Your Mind.{' '}
                      <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-pink-400 bg-clip-text text-transparent">
                        Challenge Friends Live.
                      </span>
                    </h1>
                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                      Eight handcrafted games spanning daily-style Sudoku, live Math Duels, Cross Math
                      puzzles, relaxing SNAC streams, and classic head-to-head duels.
                    </p>

                    {/* Player Progression Strip */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setStatsOpen(true);
                        }}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#070913]/80 hover:bg-[#0d1226] border border-amber-400/30 text-xs text-amber-200 transition"
                      >
                        <Flame className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          <strong>{profile.dailyStreak}</strong> Day Streak
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setStatsOpen(true);
                        }}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#070913]/80 hover:bg-[#0d1226] border border-slate-800 text-xs text-slate-300 transition"
                      >
                        <Trophy className="w-3.5 h-3.5 text-cyan-400" />
                        <span>
                          <strong>{profile.gamesPlayed}</strong> Played • <strong>{winRate}%</strong> Win Rate
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Play with Friends Box */}
                  <div className="w-full lg:w-[350px] shrink-0 rounded-2xl bg-[#070913]/85 border border-cyan-500/25 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white inline-flex items-center gap-2">
                        <Users className="w-4 h-4 text-cyan-400" /> Play with Friends
                      </span>
                      <span className="text-[11px] text-cyan-300/80 font-medium">Private Rooms</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        mp.createRoom(profile.name, null);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:opacity-95 text-slate-950 font-bold text-sm transition"
                    >
                      Create Private Room
                    </button>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!quickJoinCode.trim()) return;
                        sound.playClick();
                        mp.joinRoom(quickJoinCode, profile.name);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={quickJoinCode}
                        onChange={(e) => setQuickJoinCode(e.target.value.toUpperCase())}
                        placeholder="Enter room code"
                        className="flex-1 px-3 py-2 rounded-xl bg-arcade-surface border border-slate-700 font-mono text-xs sm:text-sm text-cyan-200 placeholder:text-slate-500 focus:outline-none focus:border-pink-400"
                      />
                      <button
                        type="submit"
                        disabled={!quickJoinCode.trim()}
                        className="px-4 py-2 rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-40 text-white font-bold text-xs sm:text-sm transition"
                      >
                        Join
                      </button>
                    </form>
                  </div>
                </section>

                {/* Category Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {FILTERS.map((f) => {
                      const active = activeFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setActiveFilter(f.id);
                          }}
                          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 shadow-neon-cyan'
                              : 'bg-arcade-surface/80 border-arcade-border text-slate-400 hover:text-white hover:border-slate-600'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs text-slate-500">
                    Showing {filteredGames.length} of {GAMES.length} games
                  </span>
                </div>
              </>
            ) : (
              <section className="text-center space-y-2 py-2">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  Pick a Game for Your Private Room
                </h2>
                <p className="text-sm text-slate-400">
                  {mp.state.status === 'connected'
                    ? 'Both players are ready! Choose any game below to start.'
                    : `Share code ${mp.state.roomCode} or copy your invite link — you can select a game while your friend joins.`}
                </p>
              </section>
            )}

            {/* Games Grid */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(isInOnlineRoom ? GAMES.filter((g) => g.supportsOnline) : filteredGames).map(
                (game) => {
                  const best = profile.bests[game.id];
                  return (
                    <div
                      key={game.id}
                      className={`rounded-3xl bg-gradient-to-br ${ACCENT_STYLES[game.accent]} bg-arcade-surface/90 border p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all hover:-translate-y-0.5 shadow-xl`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-[#080c1c] border border-slate-800 flex items-center justify-center">
                              {GAME_ICONS[game.id]}
                            </div>
                            <span
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                                TAG_BADGE_STYLES[game.categoryTag] ??
                                'bg-slate-800 text-slate-300 border-slate-700'
                              }`}
                            >
                              {game.categoryTag}
                            </span>
                          </div>

                          <div className="flex flex-col items-end gap-1">
                            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#080c1c] border border-slate-800 text-slate-300">
                              {game.playersLabel}
                            </span>
                            {best && (
                              <span className="text-[11px] font-mono text-amber-300">
                                Best: {best.label}
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <h3 className="text-xl font-bold text-white">{game.title}</h3>
                          <p className="text-xs text-cyan-300/90 mt-0.5 font-medium">
                            {game.tagline}
                          </p>
                        </div>

                        <p className="text-sm text-slate-300 leading-relaxed">
                          {game.description}
                        </p>
                      </div>

                      {isInOnlineRoom ? (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            mp.switchGame(game.id);
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-100 font-semibold text-sm transition"
                        >
                          Launch {game.title}
                        </button>
                      ) : (
                        <div
                          className={`grid gap-2 ${
                            game.supportsLocal && game.supportsOnline
                              ? 'grid-cols-3'
                              : game.supportsOnline
                                ? 'grid-cols-2'
                                : 'grid-cols-1'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => startOfflineGame(game.id, 'solo')}
                            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs sm:text-sm font-semibold transition"
                          >
                            {game.id === 'snac' ? (
                              <>
                                <Coffee className="w-3.5 h-3.5 shrink-0" />
                                <span>Start Chill Stream</span>
                              </>
                            ) : (
                              <>
                                <Cpu className="w-3.5 h-3.5 shrink-0" />
                                <span>Play Solo</span>
                              </>
                            )}
                          </button>

                          {game.supportsLocal && (
                            <button
                              type="button"
                              onClick={() => startOfflineGame(game.id, 'local')}
                              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/40 text-pink-200 text-xs sm:text-sm font-semibold transition"
                            >
                              <Users className="w-3.5 h-3.5 shrink-0" />
                              <span>Local 2P</span>
                            </button>
                          )}

                          {game.supportsOnline && (
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                setOnlineModalGame(game.id);
                                setOnlineModalOpen(true);
                              }}
                              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-lime-500/15 hover:bg-lime-500/25 border border-lime-400/40 text-lime-200 text-xs sm:text-sm font-semibold transition"
                            >
                              <Users className="w-3.5 h-3.5 shrink-0" />
                              <span>Friends</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-arcade-border/60 py-4 text-center text-xs text-slate-500">
        Pawan Arcade • Play Solo, Pass-and-Play, or with Friends
      </footer>

      <SwitchGameModal
        open={switchModalOpen}
        currentGame={activeGame}
        onlineOnly={isInOnlineRoom}
        onSelect={(game) => {
          if (isInOnlineRoom) mp.switchGame(game);
          else switchOfflineGame(game);
        }}
        onClose={() => setSwitchModalOpen(false)}
      />

      <JoinRoomModal
        open={onlineModalOpen}
        initialGame={onlineModalGame}
        playerName={profile.name}
        onCreateRoom={(name, game) => {
          handleNameChange(name);
          mp.createRoom(name, game);
        }}
        onJoinRoom={(code, name) => {
          handleNameChange(name);
          mp.joinRoom(code, name);
        }}
        onClose={() => setOnlineModalOpen(false)}
      />

      <StatsDrawer
        open={statsOpen}
        profile={profile}
        onUpdateName={handleNameChange}
        onUpdateAvatar={handleAvatarChange}
        onResetStats={handleResetStats}
        onClose={() => setStatsOpen(false)}
      />
    </div>
  );
}

export default App;
