import React, { useState } from 'react';
import { Gamepad2, User, Volume2, VolumeX, Wifi } from 'lucide-react';
import { ConnectionStatus } from '../types/arcade';
import { sound } from '../lib/sound';

interface NavbarProps {
  playerName: string;
  onChangeName: (name: string) => void;
  roomCode: string;
  connectionStatus: ConnectionStatus;
  onReturnLobby: () => void;
  onOpenOnlineModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  playerName,
  onChangeName,
  roomCode,
  connectionStatus,
  onReturnLobby,
  onOpenOnlineModal,
}) => {
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(playerName);

  const handleToggleMute = () => {
    const next = sound.toggleMute();
    setMuted(next);
  };

  const commitName = () => {
    const clean = draftName.trim() || 'Player 1';
    setDraftName(clean);
    onChangeName(clean);
    setEditingName(false);
  };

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
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-pink-500 p-[1px] shadow-neon-cyan">
            <div className="w-full h-full rounded-[11px] bg-[#070913] flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-cyan-300 group-hover:scale-110 transition-transform" />
            </div>
          </div>
          <div>
            <div className="font-bold tracking-wider text-sm sm:text-base bg-gradient-to-r from-cyan-300 via-white to-pink-400 bg-clip-text text-transparent">
              NEON ARCADE
            </div>
            <div className="text-[10px] font-mono text-slate-400 hidden sm:block">
              ZERO-BACKEND P2P • WEBRTC
            </div>
          </div>
        </button>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Nickname Editor */}
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitName();
              }}
              className="flex items-center"
            >
              <input
                type="text"
                maxLength={16}
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitName}
                className="w-28 sm:w-36 px-2.5 py-1 rounded-lg bg-arcade-surface border border-cyan-400/60 text-xs sm:text-sm text-white focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftName(playerName);
                setEditingName(true);
              }}
              title="Click to edit your nickname"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-arcade-surface hover:bg-arcade-card border border-arcade-border text-xs sm:text-sm text-slate-200 transition"
            >
              <User className="w-3.5 h-3.5 text-cyan-400" />
              <span className="max-w-[90px] sm:max-w-[130px] truncate">{playerName}</span>
            </button>
          )}

          {/* Online Room Pill when idle */}
          {connectionStatus === 'idle' && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onOpenOnlineModal();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs sm:text-sm font-medium transition"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Online Room</span>
              <span className="xs:hidden">P2P</span>
            </button>
          )}

          {roomCode && connectionStatus !== 'idle' && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-arcade-surface border border-arcade-border font-mono text-xs text-cyan-300">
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

          {/* Mute Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute arcade sounds' : 'Mute arcade sounds'}
            title={muted ? 'Unmute SFX' : 'Mute SFX'}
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
