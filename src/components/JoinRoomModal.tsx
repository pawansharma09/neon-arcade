import React, { useEffect, useState } from 'react';
import { ArrowRight, PlusCircle, Users, X } from 'lucide-react';
import { GameId } from '../types/arcade';
import { GAMES } from '../data/games';
import { sound } from '../lib/sound';

interface JoinRoomModalProps {
  open: boolean;
  initialGame: GameId | null;
  initialCode?: string;
  playerName: string;
  onCreateRoom: (name: string, game: GameId | null) => void;
  onJoinRoom: (code: string, name: string) => void;
  onClose: () => void;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({
  open,
  initialGame,
  initialCode = '',
  playerName,
  onCreateRoom,
  onJoinRoom,
  onClose,
}) => {
  const [name, setName] = useState(playerName);
  const [roomInput, setRoomInput] = useState(initialCode);
  const [selectedGame, setSelectedGame] = useState<GameId | null>(initialGame);

  useEffect(() => {
    if (open) {
      setName(playerName);
      setSelectedGame(initialGame);
      if (initialCode) setRoomInput(initialCode);
    }
  }, [open, playerName, initialGame, initialCode]);

  if (!open) return null;

  const onlineGames = GAMES.filter((g) => g.supportsOnline);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-arcade-surface border border-cyan-500/30 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold">Play with Friends</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Your Display Name
            </label>
            <input
              type="text"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Player 1"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#080c1c] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Create Private Room */}
          <div className="p-4 rounded-2xl bg-[#080c1c] border border-slate-800 space-y-3">
            <div className="text-sm font-semibold text-white">Create Private Room</div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Starting Game</label>
              <select
                value={selectedGame ?? ''}
                onChange={(e) => setSelectedGame((e.target.value || null) as GameId | null)}
                className="w-full px-3 py-2 rounded-xl bg-arcade-surface border border-slate-700 text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-cyan-400"
              >
                <option value="">Choose in Room Lobby</option>
                {onlineGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onCreateRoom(name, selectedGame);
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:opacity-95 text-slate-950 font-bold text-sm transition"
            >
              <PlusCircle className="w-4 h-4" /> Create Room &amp; Get Invite Code
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <div className="h-px flex-1 bg-slate-800" />
            <span>OR JOIN A FRIEND</span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>

          {/* Join Private Room */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sound.playClick();
              onJoinRoom(roomInput, name);
              onClose();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="PLAY-7X4K"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#080c1c] border border-slate-700 font-mono uppercase text-sm text-cyan-200 placeholder:text-slate-600 focus:outline-none focus:border-pink-400"
            />
            <button
              type="submit"
              disabled={!roomInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-40 text-white font-bold text-sm transition"
            >
              Join <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
