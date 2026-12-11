import React from 'react';
import { Crown, Flame, Gem, Ghost, Rocket, Sparkles, Target, Zap } from 'lucide-react';
import { AvatarId } from '../lib/playerStats';

export const AVATARS: { id: AvatarId; label: string; color: string; bg: string }[] = [
  { id: 'crown', label: 'Crown', color: 'text-amber-300', bg: 'bg-amber-500/20 border-amber-400/40' },
  { id: 'zap', label: 'Bolt', color: 'text-cyan-300', bg: 'bg-cyan-500/20 border-cyan-400/40' },
  { id: 'flame', label: 'Flame', color: 'text-orange-300', bg: 'bg-orange-500/20 border-orange-400/40' },
  { id: 'gem', label: 'Gem', color: 'text-emerald-300', bg: 'bg-emerald-500/20 border-emerald-400/40' },
  { id: 'rocket', label: 'Rocket', color: 'text-pink-300', bg: 'bg-pink-500/20 border-pink-400/40' },
  { id: 'ghost', label: 'Phantom', color: 'text-violet-300', bg: 'bg-violet-500/20 border-violet-400/40' },
  { id: 'target', label: 'Bullseye', color: 'text-lime-300', bg: 'bg-lime-500/20 border-lime-400/40' },
  { id: 'sparkles', label: 'Star', color: 'text-sky-300', bg: 'bg-sky-500/20 border-sky-400/40' },
];

export const AvatarIcon: React.FC<{ avatar: AvatarId; className?: string }> = ({
  avatar,
  className = 'w-4 h-4',
}) => {
  const meta = AVATARS.find((a) => a.id === avatar) ?? AVATARS[0];
  const colorClass = `${className} ${meta.color}`;
  switch (avatar) {
    case 'crown':
      return <Crown className={colorClass} />;
    case 'zap':
      return <Zap className={colorClass} />;
    case 'flame':
      return <Flame className={colorClass} />;
    case 'gem':
      return <Gem className={colorClass} />;
    case 'rocket':
      return <Rocket className={colorClass} />;
    case 'ghost':
      return <Ghost className={colorClass} />;
    case 'target':
      return <Target className={colorClass} />;
    case 'sparkles':
      return <Sparkles className={colorClass} />;
  }
};
