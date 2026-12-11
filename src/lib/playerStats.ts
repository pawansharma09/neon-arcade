import { GameId } from '../types/arcade';

export type AvatarId = 'crown' | 'zap' | 'flame' | 'gem' | 'rocket' | 'ghost' | 'target' | 'sparkles';

export interface PersonalBest {
  value: number;
  label: string;
  higherIsBetter: boolean;
}

export interface PlayerProfile {
  name: string;
  avatar: AvatarId;
  dailyStreak: number;
  lastPlayedDate: string | null;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  bests: Partial<Record<GameId, PersonalBest>>;
}

const STORAGE_KEY = 'pawan-arcade-profile-v1';

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateString(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadPlayerProfile(): PlayerProfile {
  const fallbackName = (() => {
    try {
      return localStorage.getItem('neon-arcade-name') || 'Player 1';
    } catch {
      return 'Player 1';
    }
  })();

  const defaultProfile: PlayerProfile = {
    name: fallbackName,
    avatar: 'crown',
    dailyStreak: 0,
    lastPlayedDate: null,
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    bests: {},
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProfile;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...defaultProfile,
      ...parsed,
      bests: parsed.bests ?? {},
    };
  } catch {
    return defaultProfile;
  }
}

export function savePlayerProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    localStorage.setItem('neon-arcade-name', profile.name);
  } catch {
    // Ignore storage quota errors
  }
}

export function touchDailyStreak(profile: PlayerProfile): PlayerProfile {
  const today = getTodayDateString();
  if (profile.lastPlayedDate === today) {
    return profile;
  }
  const yesterday = getYesterdayDateString();
  const nextStreak =
    profile.lastPlayedDate === yesterday ? profile.dailyStreak + 1 : 1;
  return {
    ...profile,
    dailyStreak: nextStreak,
    lastPlayedDate: today,
  };
}

export function recordMatchOutcome(
  profile: PlayerProfile,
  outcome: 'win' | 'loss' | 'draw'
): PlayerProfile {
  const withStreak = touchDailyStreak(profile);
  return {
    ...withStreak,
    gamesPlayed: withStreak.gamesPlayed + 1,
    wins: withStreak.wins + (outcome === 'win' ? 1 : 0),
    losses: withStreak.losses + (outcome === 'loss' ? 1 : 0),
    draws: withStreak.draws + (outcome === 'draw' ? 1 : 0),
  };
}

export function updatePersonalBest(
  profile: PlayerProfile,
  game: GameId,
  value: number,
  label: string,
  higherIsBetter: boolean
): PlayerProfile {
  const withStreak = touchDailyStreak(profile);
  const existing = withStreak.bests[game];
  const isBetter =
    !existing ||
    (higherIsBetter ? value > existing.value : value < existing.value);

  if (!isBetter) return withStreak;

  return {
    ...withStreak,
    bests: {
      ...withStreak.bests,
      [game]: { value, label, higherIsBetter },
    },
  };
}
