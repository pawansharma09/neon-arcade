import React from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { ScoreBoard } from '../types/arcade';
import { sound } from '../lib/sound';

interface ScoreboardProps {
  p1Name: string;
  p2Name: string;
  scores: ScoreBoard;
  onReset: () => void;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({
  p1Name,
  p2Name,
  scores,
  onReset,
}) => {
  return (
    <div className="w-full max-w-xl mx-auto rounded-2xl bg-arcade-surface/80 border border-arcade-border px-4 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
        <Trophy className="w-4 h-4 text-amber-400" />
        <span className="hidden sm:inline">Session Score</span>
      </div>

      <div className="flex items-center gap-4 sm:gap-7">
        <div className="text-center">
          <div className="text-[11px] text-cyan-300 font-medium truncate max-w-[90px]">{p1Name}</div>
          <div className="text-xl font-bold font-mono text-white">{scores.p1}</div>
        </div>

        <div className="text-center px-2 border-x border-slate-800">
          <div className="text-[11px] text-slate-400 font-medium">Ties</div>
          <div className="text-lg font-bold font-mono text-slate-300">{scores.draws}</div>
        </div>

        <div className="text-center">
          <div className="text-[11px] text-pink-300 font-medium truncate max-w-[90px]">{p2Name}</div>
          <div className="text-xl font-bold font-mono text-white">{scores.p2}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          sound.playClick();
          onReset();
        }}
        title="Reset session scores"
        className="p-2 rounded-xl bg-[#080c1c] hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
