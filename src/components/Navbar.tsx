import React, { useState } from 'react';
import { BarChart3, Flame, Gamepad2, Users, Volume2, VolumeX } from 'lucide-react';
import { ConnectionStatus } from '../types/arcade';
import { AvatarId } from '../lib/playerStats';
import { AvatarIcon, AVATARS } from './AvatarIcon';
import { sound } from '../lib/sound';

interface NavbarProps {
  playerName: string;
  avatar: AvatarId;
  dailyStreak: number;
  roomCode: string;
  connectionStatus: ConnectionStatus;
  onReturnLobby: () => void;
  onOpenOnlineModal: () => void;
  onOpenStats: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  playerName,
  avatar,
  dailyStreak,
  roomCode,
  connectionStatus,
  onReturnLobby,
  onOpenOnlineModal,
  onOpenStats,
}) => {
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());

  const handleToggleMute = () => {
    const next = sound.toggleMute();
    setMuted(next);
  };

  const avatarMeta = AVATARS.find((a) => a.id === avatar) ?? AVATARS[0];

  return (
    <header className="sticky top-0 z-30 border-b border-arcade-border/80 bg-[#070913]/85 backdrop-blur-xl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onReturnLobby();
          }}
          className="flex items-center gap-2.5 group text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-400 to-pink-500 p-[1px] shadow-neon-cyan">
            <div className="w-full h-full rounded-[11px] bg-[#070913] flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-cyan-300 group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div>
            <div className="font-bold tracking-tight text-base sm:text-lg bg-gradient-to-r from-white via-cyan-200 to-pink-300 bg-clip-text text-transparent">
              Pawan Arcade
            </div>
            <div className="text-[10px] tracking-wider uppercase text-slate-400 hidden sm:block">
              Brain Games &amp; Live Duels
            </div>
          </div>
        </button>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Daily Streak Pill */}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenStats();
            }}
            title="Daily streak & player stats"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-amber-200 text-xs font-mono font-bold transition"
          >
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            {dailyStreak}d
          </button>

          {/* Player Profile & Stats Button */}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenStats();
            }}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-arcade-surface hover:bg-arcade-card border border-arcade-border text-xs sm:text-sm text-slate-200 transition"
          >
            <span className={`w-6 h-6 rounded-lg border flex items-center justify-center ${avatarMeta.bg}`}>
              <AvatarIcon avatar={avatar} className="w-3.5 h-3.5" />
            </span>
            <span className="max-w-[85px] sm:max-w-[120px] truncate font-medium">{playerName}</span>
            <BarChart3 className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          </button>

          {/* Play with Friends Pill when idle */}
          {connectionStatus === 'idle' && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onOpenOnlineModal();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs sm:text-sm font-semibold transition"
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Play with Friends</span>
              <span className="xs:hidden">Friends</span>
            </button>
          )}

          {roomCode && connectionStatus !== 'idle' && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-arcade-surface border border-arcade-border font-mono text-xs text-cyan-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-lime-400'
                    : connectionStatus === 'disconnected' || connectionStatus === 'error'
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-pulse'
                }`}
              />
              {roomCode}
            </span>
          )}

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            className={`p-2 rounded-xl border transition ${
              muted
                ? 'bg-arcade-surface border-arcade-border text-slate-500 hover:text-slate-300'
                : 'bg-arcade-surface border-cyan-500/30 text-cyan-300 hover:border-cyan-400/60'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
