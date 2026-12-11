import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Grid2X2,
  Hash,
  Layers,
  Repeat,
  Sparkles,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { GameId, OnlineMatchProps, PlayMode, PlayerId, ScoreBoard } from './types/arcade';
import { GAMES } from './data/games';
import { getRoomCodeFromUrl, useMultiplayer } from './hooks/useMultiplayer';
import { sound } from './lib/sound';
import { Navbar } from './components/Navbar';
import { RoomPanel } from './components/RoomPanel';
import { Scoreboard } from './components/Scoreboard';
import { SwitchGameModal } from './components/SwitchGameModal';
import { JoinRoomModal } from './components/JoinRoomModal';
import { Connect4Game } from './games/Connect4Game';
import { InfiniteTicTacToeGame } from './games/InfiniteTicTacToeGame';
import { MemoryMatchGame } from './games/MemoryMatchGame';
import { QuickDrawGame } from './games/QuickDrawGame';

function getStoredName(): string {
  try {
    return localStorage.getItem('neon-arcade-name') || 'Player 1';
  } catch {
    return 'Player 1';
  }
}

const GAME_ICONS: Record<GameId, React.ReactNode> = {
  connect4: <Grid2X2 className="w-6 h-6 text-cyan-300" />,
  tictactoe: <Hash className="w-6 h-6 text-pink-400" />,
  memory: <Layers className="w-6 h-6 text-lime-300" />,
  quickdraw: <Zap className="w-6 h-6 text-amber-300" />,
};

const ACCENT_STYLES: Record<'cyan' | 'magenta' | 'lime' | 'amber', string> = {
  cyan: 'border-cyan-500/30 hover:border-cyan-400/70 from-cyan-500/10 to-transparent',
  magenta: 'border-pink-500/30 hover:border-pink-400/70 from-pink-500/10 to-transparent',
  lime: 'border-lime-500/30 hover:border-lime-400/70 from-lime-500/10 to-transparent',
  amber: 'border-amber-500/30 hover:border-amber-400/70 from-amber-500/10 to-transparent',
};

export function App() {
  const [playerName, setPlayerName] = useState<string>(getStoredName);
  const [offlineGame, setOfflineGame] = useState<GameId | null>(null);
  const [offlineMode, setOfflineMode] = useState<'solo' | 'local'>('solo');
  const [offlineSeed, setOfflineSeed] = useState(1);
  const [offlineStarter, setOfflineStarter] = useState<PlayerId>('p1');
  const [offlineScores, setOfflineScores] = useState<ScoreBoard>({ p1: 0, p2: 0, draws: 0 });

  const [quickJoinCode, setQuickJoinCode] = useState('');
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineModalGame, setOnlineModalGame] = useState<GameId | null>(null);

  const mp = useMultiplayer(playerName);

  // Auto-join if ?room=CODE is present in URL (StrictMode-safe)
  useEffect(() => {
    const urlCode = getRoomCodeFromUrl();
    if (!urlCode) return;
    const guestDefault = playerName === 'Player 1' ? 'Player 2' : playerName;
    const timer = window.setTimeout(() => {
      mp.joinRoom(urlCode, guestDefault);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNameChange = (next: string) => {
    setPlayerName(next);
    try {
      localStorage.setItem('neon-arcade-name', next);
    } catch {
      // Ignore storage error
    }
    mp.updateLocalName(next);
  };

  const isInOnlineRoom = mp.state.status !== 'idle';
  const activeMode: PlayMode = isInOnlineRoom ? 'online' : offlineMode;
  const activeGame: GameId | null = isInOnlineRoom ? mp.state.activeGame : offlineGame;

  const startOfflineGame = (game: GameId, mode: 'solo' | 'local') => {
    sound.playClick();
    setOfflineGame(game);
    setOfflineMode(mode);
    setOfflineSeed((s) => s + 1);
    setOfflineStarter('p1');
    setOfflineScores({ p1: 0, p2: 0, draws: 0 });
  };

  const switchOfflineGame = (game: GameId) => {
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

  const handleOfflineComplete = useCallback((winner: PlayerId | 'draw') => {
    setOfflineScores((prev) => ({
      p1: prev.p1 + (winner === 'p1' ? 1 : 0),
      p2: prev.p2 + (winner === 'p2' ? 1 : 0),
      draws: prev.draws + (winner === 'draw' ? 1 : 0),
    }));
  }, []);

  const handleOnlineComplete = useCallback(
    (winner: PlayerId | 'draw') => {
      if (mp.state.role === 'host') {
        mp.updateScores(winner);
      }
    },
    [mp]
  );

  const handleRematch = useCallback(() => {
    if (isInOnlineRoom) {
      mp.requestRematch();
    } else {
      setOfflineSeed((s) => s + 1);
      setOfflineStarter((prev) => (prev === 'p1' ? 'p2' : 'p1'));
    }
  }, [isInOnlineRoom, mp]);

  const p1Display = isInOnlineRoom ? mp.state.p1Name : playerName;
  const p2Display = isInOnlineRoom
    ? mp.state.p2Name
    : offlineMode === 'solo'
      ? 'Smart AI'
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
  };

  const renderGame = () => {
    switch (activeGame) {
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

  return (
    <div className="min-h-screen arcade-grid-bg flex flex-col">
      <Navbar
        playerName={playerName}
        onChangeName={handleNameChange}
        roomCode={mp.state.roomCode}
        connectionStatus={mp.state.status}
        onReturnLobby={handleReturnLobby}
        onOpenOnlineModal={() => {
          setOnlineModalGame(null);
          setOnlineModalOpen(true);
        }}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {/* Online Room Bar */}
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
            {/* Offline Top Bar */}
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
                  <ArrowLeft className="w-4 h-4" /> Arcade Lobby
                </button>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-arcade-surface border border-arcade-border text-xs text-slate-300">
                    {offlineMode === 'solo' ? (
                      <>
                        <Cpu className="w-3.5 h-3.5 text-cyan-400" /> Solo vs Smart AI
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

            <Scoreboard
              p1Name={p1Display}
              p2Name={p2Display}
              scores={isInOnlineRoom ? mp.state.scores : offlineScores}
              onReset={() => {
                if (isInOnlineRoom) mp.resetScores();
                else setOfflineScores({ p1: 0, p2: 0, draws: 0 });
              }}
            />

            {renderGame()}
          </div>
        ) : (
          /* Lobby / Room Game Selection */
          <div className="flex flex-col gap-8">
            {!isInOnlineRoom ? (
              <section className="rounded-3xl bg-gradient-to-br from-arcade-surface via-[#101733] to-[#0b1024] border border-arcade-border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-2xl">
                <div className="space-y-3 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-xs font-mono">
                    <Sparkles className="w-3.5 h-3.5" /> NO SERVERS • NO LOGINS • 100% BROWSER P2P
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                    Play Classic Duels{' '}
                    <span className="bg-gradient-to-r from-cyan-300 to-pink-400 bg-clip-text text-transparent">
                      Solo or Peer-to-Peer
                    </span>
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    Challenge our Minimax AI, pass-and-play on one device, or spin up a WebRTC room code
                    and invite a friend with a single link. Switch games anytime without leaving your room.
                  </p>
                </div>

                {/* Quick P2P Room Card */}
                <div className="w-full lg:w-[360px] shrink-0 rounded-2xl bg-[#070913]/85 border border-cyan-500/25 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white inline-flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-cyan-400" /> Quick Online Room
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">WebRTC</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      mp.createRoom(playerName, null);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:opacity-95 text-slate-950 font-bold text-sm transition"
                  >
                    Create New Room
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!quickJoinCode.trim()) return;
                      sound.playClick();
                      mp.joinRoom(quickJoinCode, playerName);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={quickJoinCode}
                      onChange={(e) => setQuickJoinCode(e.target.value.toUpperCase())}
                      placeholder="Room code (PLAY-7X4K)"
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
            ) : (
              <section className="text-center space-y-2 py-2">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  Choose a Game for Your Room
                </h2>
                <p className="text-sm text-slate-400">
                  {mp.state.status === 'connected'
                    ? `Both players are connected! Pick any game below to begin.`
                    : `Share code ${mp.state.roomCode} or copy the invite link — you can pick a game right now while waiting.`}
                </p>
              </section>
            )}

            {/* 4-Game Grid */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {GAMES.map((game) => (
                <div
                  key={game.id}
                  className={`rounded-3xl bg-gradient-to-br ${ACCENT_STYLES[game.accent]} bg-arcade-surface/90 border p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all shadow-xl`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#080c1c] border border-slate-800 flex items-center justify-center">
                        {GAME_ICONS[game.id]}
                      </div>
                      <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#080c1c] border border-slate-800 text-slate-300">
                        {game.playersLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xl font-bold text-white">{game.title}</h3>
                      <p className="text-xs font-mono text-cyan-300/90 mt-0.5">{game.tagline}</p>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed">{game.description}</p>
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
                      Launch {game.title} in Room
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => startOfflineGame(game.id, 'solo')}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs sm:text-sm font-semibold transition"
                      >
                        <Cpu className="w-3.5 h-3.5 shrink-0" />
                        <span>Solo AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startOfflineGame(game.id, 'local')}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/40 text-pink-200 text-xs sm:text-sm font-semibold transition"
                      >
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span>Local 2P</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setOnlineModalGame(game.id);
                          setOnlineModalOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-lime-500/15 hover:bg-lime-500/25 border border-lime-400/40 text-lime-200 text-xs sm:text-sm font-semibold transition"
                      >
                        <Wifi className="w-3.5 h-3.5 shrink-0" />
                        <span>Online</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-arcade-border/60 py-4 text-center text-xs text-slate-500">
        NEON ARCADE • Built with Vite, React, TypeScript, Tailwind CSS, PeerJS WebRTC & Web Audio API
      </footer>

      <SwitchGameModal
        open={switchModalOpen}
        currentGame={activeGame}
        onSelect={(game) => {
          if (isInOnlineRoom) mp.switchGame(game);
          else switchOfflineGame(game);
        }}
        onClose={() => setSwitchModalOpen(false)}
      />

      <JoinRoomModal
        open={onlineModalOpen}
        initialGame={onlineModalGame}
        playerName={playerName}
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
    </div>
  );
}

export default App;
