import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Link2,
  LogOut,
  RefreshCw,
  Repeat,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConnectionStatus, GameId } from '../types/arcade';
import { GAMES } from '../data/games';
import { sound } from '../lib/sound';

interface RoomPanelProps {
  roomCode: string;
  role: 'host' | 'guest' | null;
  status: ConnectionStatus;
  errorMessage: string | null;
  latencyMs: number | null;
  p1Name: string;
  p2Name: string;
  activeGame: GameId | null;
  onReconnect: () => void;
  onLeaveRoom: () => void;
  onOpenSwitchGame: () => void;
}

export const RoomPanel: React.FC<RoomPanelProps> = ({
  roomCode,
  role,
  status,
  errorMessage,
  latencyMs,
  p1Name,
  p2Name,
  activeGame,
  onReconnect,
  onLeaveRoom,
  onOpenSwitchGame,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`
      : `?room=${roomCode}`;

  const copyText = async (text: string, which: 'code' | 'link') => {
    sound.playClick();
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Clipboard API fallback ignored
    }
  };

  const activeGameMeta = activeGame ? GAMES.find((g) => g.id === activeGame) : null;

  const statusBadge = (() => {
    switch (status) {
      case 'connected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-lime-500/15 border border-lime-400/40 text-lime-300 text-xs font-medium">
            <Wifi className="w-3.5 h-3.5" />
            Connected {latencyMs !== null ? `• ${latencyMs}ms` : ''}
          </span>
        );
      case 'waiting':
      case 'creating':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            Waiting for opponent
          </span>
        );
      case 'connecting':
      case 'reconnecting':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-medium">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            {status === 'reconnecting' ? 'Reconnecting...' : 'Connecting P2P...'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-medium">
            <WifiOff className="w-3.5 h-3.5" />
            {status === 'error' ? 'Connection Error' : 'Disconnected'}
          </span>
        );
    }
  })();

  return (
    <div className="w-full rounded-2xl bg-arcade-surface/90 border border-arcade-border p-3.5 sm:p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Room Code + Status */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#080c1c] border border-cyan-500/30">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">Room</span>
            <span className="font-mono font-bold text-sm sm:text-base text-cyan-300 tracking-wider">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={() => copyText(roomCode, 'code')}
              title="Copy room code"
              className="text-slate-400 hover:text-cyan-300 transition"
            >
              {copiedCode ? <Check className="w-4 h-4 text-lime-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => copyText(inviteUrl, 'link')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-medium transition"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-lime-400" /> : <Link2 className="w-3.5 h-3.5" />}
            {copiedLink ? 'Invite Link Copied!' : 'Copy Invite Link'}
          </button>

          {statusBadge}
        </div>

        {/* Right: Switch Game & Leave */}
        <div className="flex flex-wrap items-center gap-2">
          {(status === 'disconnected' || status === 'error') && role === 'guest' && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onReconnect();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Rejoin Room
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenSwitchGame();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/40 text-pink-200 text-xs font-semibold transition"
          >
            <Repeat className="w-3.5 h-3.5" />
            {activeGameMeta ? `Switch Game (${activeGameMeta.title})` : 'Pick Game'}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onLeaveRoom();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 text-xs font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Leave
          </button>
        </div>
      </div>

      {/* Player Roster / Error Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1 border-t border-slate-800/70">
        <div className="flex items-center gap-3">
          <span>
            Host (P1): <strong className="text-cyan-300">{p1Name}</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>
            Guest (P2):{' '}
            <strong className={status === 'connected' ? 'text-pink-300' : 'text-slate-500'}>
              {p2Name}
            </strong>
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          Direct WebRTC DataChannel
        </span>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};
