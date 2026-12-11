import React, { useState } from 'react';
import { Flame, Gamepad2, RotateCcw, Trophy, X } from 'lucide-react';
import { AvatarId, PlayerProfile } from '../lib/playerStats';
import { GAMES } from '../data/games';
import { AvatarIcon, AVATARS } from './AvatarIcon';
import { sound } from '../lib/sound';

interface StatsDrawerProps {
  open: boolean;
  profile: PlayerProfile;
  onUpdateName: (name: string) => void;
  onUpdateAvatar: (avatar: AvatarId) => void;
  onResetStats: () => void;
  onClose: () => void;
}

export const StatsDrawer: React.FC<StatsDrawerProps> = ({
  open,
  profile,
  onUpdateName,
  onUpdateAvatar,
  onResetStats,
  onClose,
}) => {
  const [draftName, setDraftName] = useState(profile.name);

  if (!open) return null;

  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md h-full bg-[#090d1e] border-l border-arcade-border p-5 sm:p-6 overflow-y-auto flex flex-col gap-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">Player Profile &amp; Stats</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Display Name & Avatar Picker */}
        <div className="rounded-2xl bg-arcade-surface border border-arcade-border p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Display Name
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateName(draftName.trim() || 'Player 1');
                sound.playClick();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={16}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => onUpdateName(draftName.trim() || 'Player 1')}
                className="flex-1 px-3 py-2 rounded-xl bg-[#080c1c] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </form>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Avatar Badge
            </label>
            <div className="grid grid-cols-4 gap-2">
              {AVATARS.map((a) => {
                const active = profile.avatar === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onUpdateAvatar(a.id);
                    }}
                    className={`py-2.5 rounded-xl border flex flex-col items-center gap-1 transition ${
                      active
                        ? `${a.bg} ring-2 ring-cyan-400/60`
                        : 'bg-[#080c1c] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <AvatarIcon avatar={a.id} className="w-5 h-5" />
                    <span className="text-[10px] text-slate-300">{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Lifetime Summary */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-arcade-surface border border-arcade-border p-3.5 text-center">
            <div className="inline-flex items-center gap-1 text-xs text-amber-300 font-medium">
              <Flame className="w-3.5 h-3.5" /> Streak
            </div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {profile.dailyStreak}d
            </div>
          </div>

          <div className="rounded-2xl bg-arcade-surface border border-arcade-border p-3.5 text-center">
            <div className="inline-flex items-center gap-1 text-xs text-cyan-300 font-medium">
              <Gamepad2 className="w-3.5 h-3.5" /> Played
            </div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {profile.gamesPlayed}
            </div>
          </div>

          <div className="rounded-2xl bg-arcade-surface border border-arcade-border p-3.5 text-center">
            <div className="text-xs text-emerald-300 font-medium">Win Rate</div>
            <div className="text-2xl font-bold font-mono text-white mt-1">
              {winRate}%
            </div>
          </div>
        </div>

        {/* Personal Bests */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Personal Bests
            </h3>
            <span className="text-[11px] text-slate-500 font-mono">
              {profile.wins}W • {profile.losses}L • {profile.draws}D
            </span>
          </div>

          <div className="space-y-2">
            {GAMES.map((g) => {
              const best = profile.bests[g.id];
              return (
                <div
                  key={g.id}
                  className="px-3.5 py-2.5 rounded-xl bg-arcade-surface/80 border border-arcade-border flex items-center justify-between text-xs sm:text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-200">{g.title}</div>
                    <div className="text-[11px] text-slate-500">{g.categoryTag}</div>
                  </div>
                  <span
                    className={`font-mono text-xs px-2.5 py-1 rounded-lg ${
                      best
                        ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 font-semibold'
                        : 'text-slate-500'
                    }`}
                  >
                    {best ? best.label : 'No record yet'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onResetStats();
          }}
          className="mt-auto inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/40 text-xs text-slate-400 hover:text-rose-200 transition"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Saved Stats
        </button>
      </div>
    </div>
  );
};
