import { MathOp } from './crossMathEngine';

export type MathDifficulty = 'easy' | 'medium' | 'hard' | 'adaptive';

export interface MathQuestion {
  prompt: string;
  answer: number;
  options: number[];
}

export interface MissingOpPuzzle {
  kind: 'missing-op';
  a: number;
  b: number;
  target: number;
  answerOp: MathOp;
  hint: string;
}

export interface PatternPuzzle {
  kind: 'pattern';
  sequence: number[];
  answer: number;
  options: number[];
  hint: string;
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

function buildOptions(answer: number, rng: () => number): number[] {
  const set = new Set<number>([answer]);
  const deltas = [-10, -4, -3, -2, -1, 1, 2, 3, 4, 10, -12, 12, -5, 5];

  let safety = 0;
  while (set.size < 4 && safety < 60) {
    safety++;
    const delta = deltas[Math.floor(rng() * deltas.length)];
    const candidate = answer + delta;
    if (candidate >= 0 && candidate !== answer) {
      set.add(candidate);
    }
  }
  while (set.size < 4) {
    set.add(answer + set.size + 1);
  }
  return shuffled(Array.from(set), rng);
}

export function generateMathQuestion(
  seed: number,
  index: number,
  difficulty: MathDifficulty,
  adaptiveStep = index
): MathQuestion {
  const rng = mulberry32((seed * 7919 + index * 104729 + 31) >>> 0);

  let tier: 'easy' | 'medium' | 'hard';
  if (difficulty === 'adaptive') {
    tier = adaptiveStep < 5 ? 'easy' : adaptiveStep < 12 ? 'medium' : 'hard';
  } else {
    tier = difficulty;
  }

  const pick = (max: number) => Math.floor(rng() * max);
  let prompt = '';
  let answer = 0;

  if (tier === 'easy') {
    const kind = pick(4);
    if (kind === 0) {
      const a = 4 + pick(25);
      const b = 3 + pick(22);
      prompt = `${a} + ${b}`;
      answer = a + b;
    } else if (kind === 1) {
      const b = 3 + pick(18);
      const res = 2 + pick(20);
      const a = b + res;
      prompt = `${a} − ${b}`;
      answer = res;
    } else if (kind === 2) {
      const a = 2 + pick(9);
      const b = 2 + pick(9);
      prompt = `${a} × ${b}`;
      answer = a * b;
    } else {
      const b = 2 + pick(8);
      const res = 2 + pick(9);
      prompt = `${b * res} ÷ ${b}`;
      answer = res;
    }
  } else if (tier === 'medium') {
    const kind = pick(5);
    if (kind === 0) {
      const a = 18 + pick(65);
      const b = 14 + pick(55);
      prompt = `${a} + ${b}`;
      answer = a + b;
    } else if (kind === 1) {
      const b = 12 + pick(45);
      const res = 11 + pick(55);
      prompt = `${b + res} − ${b}`;
      answer = res;
    } else if (kind === 2) {
      const a = 6 + pick(11);
      const b = 4 + pick(11);
      prompt = `${a} × ${b}`;
      answer = a * b;
    } else if (kind === 3) {
      const b = 3 + pick(11);
      const res = 4 + pick(12);
      prompt = `${b * res} ÷ ${b}`;
      answer = res;
    } else {
      const pcts = [10, 20, 25, 50];
      const p = pcts[pick(pcts.length)];
      const base = (2 + pick(10)) * (p === 25 ? 4 : p === 20 ? 5 : p === 50 ? 2 : 10);
      prompt = `${p}% of ${base}`;
      answer = (p * base) / 100;
    }
  } else {
    const kind = pick(5);
    if (kind === 0) {
      const a = 12 + pick(14);
      const b = 7 + pick(13);
      prompt = `${a} × ${b}`;
      answer = a * b;
    } else if (kind === 1) {
      const n = 11 + pick(15);
      prompt = `${n}²`;
      answer = n * n;
    } else if (kind === 2) {
      const b = 7 + pick(12);
      const res = 9 + pick(16);
      prompt = `${b * res} ÷ ${b}`;
      answer = res;
    } else if (kind === 3) {
      const pcts = [15, 25, 30, 40, 75];
      const p = pcts[pick(pcts.length)];
      const mult = p === 15 || p === 75 ? 20 : 10;
      const base = (2 + pick(9)) * mult;
      prompt = `${p}% of ${base}`;
      answer = (p * base) / 100;
    } else {
      const a = 48 + pick(120);
      const b = 29 + pick(95);
      const c = 15 + pick(40);
      prompt = `${a} + ${b} − ${c}`;
      answer = a + b - c;
    }
  }

  return {
    prompt,
    answer,
    options: buildOptions(answer, rng),
  };
}

export function generateMissingOpPuzzle(seed: number): MissingOpPuzzle {
  const rng = mulberry32((seed * 4999 + 17) >>> 0);
  const ops: MathOp[] = ['+', '-', '×', '÷'];

  for (let i = 0; i < 60; i++) {
    const op = ops[Math.floor(rng() * ops.length)];
    let a = 3 + Math.floor(rng() * 14);
    let b = 2 + Math.floor(rng() * 11);
    let target = 0;

    if (op === '+') {
      target = a + b;
    } else if (op === '-') {
      if (a <= b) a = b + 2 + Math.floor(rng() * 10);
      target = a - b;
    } else if (op === '×') {
      a = 3 + Math.floor(rng() * 10);
      b = 3 + Math.floor(rng() * 9);
      target = a * b;
    } else {
      const res = 2 + Math.floor(rng() * 10);
      b = 2 + Math.floor(rng() * 9);
      a = res * b;
      target = res;
    }

    // Ensure unique operator produces target
    let matches = 0;
    if (a + b === target) matches++;
    if (a - b === target) matches++;
    if (a * b === target) matches++;
    if (b !== 0 && a % b === 0 && a / b === target) matches++;

    if (matches === 1) {
      return {
        kind: 'missing-op',
        a,
        b,
        target,
        answerOp: op,
        hint: `Try testing whether the result (${target}) is larger or smaller than ${a}.`,
      };
    }
  }

  return {
    kind: 'missing-op',
    a: 9,
    b: 6,
    target: 54,
    answerOp: '×',
    hint: 'Think about multiplication tables.',
  };
}

export function generatePatternPuzzle(seed: number): PatternPuzzle {
  const rng = mulberry32((seed * 6133 + 73) >>> 0);
  const type = Math.floor(rng() * 4);

  let seq: number[] = [];
  let answer = 0;
  let hint = '';

  if (type === 0) {
    // Constant step arithmetic
    const start = 3 + Math.floor(rng() * 12);
    const step = 4 + Math.floor(rng() * 11);
    seq = [0, 1, 2, 3, 4].map((i) => start + i * step);
    answer = start + 5 * step;
    hint = `Each term increases by a steady step (+${step}).`;
  } else if (type === 1) {
    // Growing step (+d, +2d, +3d...)
    const start = 2 + Math.floor(rng() * 8);
    const inc = 2 + Math.floor(rng() * 3);
    seq = [start];
    for (let i = 1; i <= 4; i++) {
      seq.push(seq[i - 1] + i * inc);
    }
    answer = seq[4] + 5 * inc;
    hint = `Look at the differences between numbers — they grow by +${inc} each time.`;
  } else if (type === 2) {
    // Squares + offset
    const offset = Math.floor(rng() * 6);
    const base = 1 + Math.floor(rng() * 3);
    seq = [0, 1, 2, 3, 4].map((i) => (base + i) * (base + i) + offset);
    answer = (base + 5) * (base + 5) + offset;
    hint = offset === 0 ? 'These are consecutive perfect squares.' : 'Compare each number to perfect squares (1, 4, 9, 16, 25...).';
  } else {
    // Alternating double / add or geometric x2 + c
    const start = 2 + Math.floor(rng() * 4);
    const add = 1 + Math.floor(rng() * 3);
    seq = [start];
    for (let i = 1; i <= 4; i++) {
      seq.push(seq[i - 1] * 2 + add);
    }
    answer = seq[4] * 2 + add;
    hint = `Try doubling each number and adding ${add}.`;
  }

  return {
    kind: 'pattern',
    sequence: seq,
    answer,
    options: buildOptions(answer, rng),
    hint,
  };
}
