export type SudokuDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface SudokuPuzzle {
  puzzle: number[];
  solution: number[];
  difficulty: SudokuDifficulty;
}

export interface MiniSudokuPuzzle {
  size: 4 | 6;
  boxRows: number;
  boxCols: number;
  puzzle: number[];
  solution: number[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildGeneratedGrid(
  size: number,
  boxRows: number,
  boxCols: number,
  targetClues: number,
  seed: number
): { puzzle: number[]; solution: number[] } {
  const rng = mulberry32(seed);
  const total = size * size;
  const fullMask = (1 << size) - 1;
  const digits = Array.from({ length: size }, (_, i) => i + 1);

  const grid = new Array<number>(total).fill(0);
  const rowMask = new Array<number>(size).fill(0);
  const colMask = new Array<number>(size).fill(0);
  const boxMask = new Array<number>(size).fill(0);

  const boxIndex = (r: number, c: number) =>
    Math.floor(r / boxRows) * (size / boxCols) + Math.floor(c / boxCols);

  const place = (idx: number, val: number) => {
    const r = Math.floor(idx / size);
    const c = idx % size;
    const b = boxIndex(r, c);
    const bit = 1 << (val - 1);
    grid[idx] = val;
    rowMask[r] |= bit;
    colMask[c] |= bit;
    boxMask[b] |= bit;
  };

  const unplace = (idx: number, val: number) => {
    const r = Math.floor(idx / size);
    const c = idx % size;
    const b = boxIndex(r, c);
    const bit = ~(1 << (val - 1));
    grid[idx] = 0;
    rowMask[r] &= bit;
    colMask[c] &= bit;
    boxMask[b] &= bit;
  };

  const fillSolution = (idx: number): boolean => {
    if (idx === total) return true;
    const r = Math.floor(idx / size);
    const c = idx % size;
    const b = boxIndex(r, c);
    const avail = fullMask & ~(rowMask[r] | colMask[c] | boxMask[b]);
    if (avail === 0) return false;

    const order = shuffled(digits, rng);
    for (const d of order) {
      if (avail & (1 << (d - 1))) {
        place(idx, d);
        if (fillSolution(idx + 1)) return true;
        unplace(idx, d);
      }
    }
    return false;
  };

  fillSolution(0);
  const solution = [...grid];

  // Uniqueness counter using MRV
  const countSolutions = (limit: number): number => {
    let bestIdx = -1;
    let bestAvail = 0;
    let minOpts = size + 1;

    for (let i = 0; i < total; i++) {
      if (grid[i] !== 0) continue;
      const r = Math.floor(i / size);
      const c = i % size;
      const b = boxIndex(r, c);
      const avail = fullMask & ~(rowMask[r] | colMask[c] | boxMask[b]);
      if (avail === 0) return 0;

      // Count set bits
      let opts = 0;
      let tmp = avail;
      while (tmp) {
        tmp &= tmp - 1;
        opts++;
      }
      if (opts < minOpts) {
        minOpts = opts;
        bestIdx = i;
        bestAvail = avail;
        if (opts === 1) break;
      }
    }

    if (bestIdx === -1) return 1;

    let count = 0;
    for (let d = 1; d <= size; d++) {
      if (bestAvail & (1 << (d - 1))) {
        place(bestIdx, d);
        count += countSolutions(limit - count);
        unplace(bestIdx, d);
        if (count >= limit) return count;
      }
    }
    return count;
  };

  // Remove clues while preserving uniqueness
  const indices = shuffled(
    Array.from({ length: total }, (_, i) => i),
    rng
  );
  let remaining = total;
  for (const idx of indices) {
    if (remaining <= targetClues) break;
    const saved = grid[idx];
    if (saved === 0) continue;
    unplace(idx, saved);
    if (countSolutions(2) === 1) {
      remaining--;
    } else {
      place(idx, saved);
    }
  }

  return { puzzle: [...grid], solution };
}

const CLUES_BY_DIFFICULTY: Record<SudokuDifficulty, number> = {
  easy: 43,
  medium: 35,
  hard: 29,
  expert: 24,
};

const DIFF_SEED_SALT: Record<SudokuDifficulty, number> = {
  easy: 101,
  medium: 202,
  hard: 303,
  expert: 404,
};

export function generateSudoku(seed: number, difficulty: SudokuDifficulty): SudokuPuzzle {
  const mixedSeed = (seed * 2654435761 + DIFF_SEED_SALT[difficulty]) >>> 0;
  const { puzzle, solution } = buildGeneratedGrid(
    9,
    3,
    3,
    CLUES_BY_DIFFICULTY[difficulty],
    mixedSeed
  );
  return { puzzle, solution, difficulty };
}

export function generateMiniSudoku(seed: number, size: 4 | 6): MiniSudokuPuzzle {
  const boxRows = 2;
  const boxCols = size === 4 ? 2 : 3;
  const targetClues = size === 4 ? 8 : 17;
  const { puzzle, solution } = buildGeneratedGrid(size, boxRows, boxCols, targetClues, seed);
  return { size, boxRows, boxCols, puzzle, solution };
}
