import React from 'react';
import { X, Zap } from 'lucide-react';
import { GameId } from '../types/arcade';
import { GAMES } from '../data/games';
import { sound } from '../lib/sound';

interface SwitchGameModalProps {
  open: boolean;
  currentGame: GameId | null;
  onlineOnly?: boolean;
  onSelect: (game: GameId) => void;
  onClose: () => void;
}

export const SwitchGameModal: React.FC<SwitchGameModalProps> = ({
  open,
  currentGame,
  onlineOnly = false,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  const list = onlineOnly ? GAMES.filter((g) => g.supportsOnline) : GAMES;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-3xl bg-arcade-surface border border-arcade-border p-5 sm:p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold">Switch Game</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-400 mb-4">
          Jump straight into another title without leaving your session or resetting your score.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {list.map((g) => {
            const isActive = currentGame === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSelect(g.id);
                  onClose();
                }}
                className={`text-left p-4 rounded-2xl border transition ${
                  isActive
                    ? 'bg-cyan-500/15 border-cyan-400 shadow-neon-cyan'
                    : 'bg-[#090d1e] border-slate-800 hover:border-cyan-400/50 hover:bg-[#0f1630]'
                }`}
              >
                <div className="font-bold text-white flex items-center justify-between gap-2">
                  <span>{g.title}</span>
                  {isActive ? (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/25 text-cyan-200">
                      Playing
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                      {g.categoryTag}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400 mt-1">{g.tagline}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
