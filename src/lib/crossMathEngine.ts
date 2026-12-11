export type CrossMathDifficulty = 'easy' | 'medium' | 'hard';
export type MathOp = '+' | '-' | '×' | '÷';

export type GridCell =
  | { kind: 'empty' }
  | { kind: 'op'; op: MathOp }
  | { kind: 'eq' }
  | { kind: 'num'; value: number; given: boolean; numId: number };

export interface CrossMathEquation {
  numIds: number[];
  ops: MathOp[];
  resultId: number;
}

export interface CrossMathPuzzle {
  gridSize: 5 | 7;
  cells: GridCell[][];
  solutionByNumId: Record<number, number>;
  blankNumIds: number[];
  tileBank: number[];
  equations: CrossMathEquation[];
  difficulty: CrossMathDifficulty;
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

function evalBinary(a: number, op: MathOp, b: number): number | null {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b > 0 ? a - b : null;
    case '×':
      return a * b;
    case '÷':
      return b !== 0 && a % b === 0 ? a / b : null;
  }
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generate5x5Matrix(
  seed: number,
  opsPool: MathOp[],
  maxOperand: number,
  maxResult: number,
  blanksCount: number,
  difficulty: CrossMathDifficulty
): CrossMathPuzzle {
  const rng = mulberry32(seed);
  const allOps: MathOp[] = ['+', '-', '×', '÷'];

  let n: number[] = [];
  let rowOps: MathOp[] = ['+', '+', '+'];
  let colOps: MathOp[] = ['+', '+', '+'];

  for (let attempt = 0; attempt < 500; attempt++) {
    const opR0 = opsPool[Math.floor(rng() * opsPool.length)];
    const opR1 = opsPool[Math.floor(rng() * opsPool.length)];
    const opC0 = opsPool[Math.floor(rng() * opsPool.length)];
    const opC1 = opsPool[Math.floor(rng() * opsPool.length)];

    const n0 = 1 + Math.floor(rng() * maxOperand);
    const n1 = 1 + Math.floor(rng() * maxOperand);
    const n3 = 1 + Math.floor(rng() * maxOperand);
    const n4 = 1 + Math.floor(rng() * maxOperand);

    const n2 = evalBinary(n0, opR0, n1);
    const n5 = evalBinary(n3, opR1, n4);
    const n6 = evalBinary(n0, opC0, n3);
    const n7 = evalBinary(n1, opC1, n4);

    if (
      n2 === null ||
      n5 === null ||
      n6 === null ||
      n7 === null ||
      n2 > maxResult ||
      n5 > maxResult ||
      n6 > maxResult ||
      n7 > maxResult
    ) {
      continue;
    }

    let foundMatch = false;
    for (const opR2 of shuffled(allOps, rng)) {
      const candR = evalBinary(n6, opR2, n7);
      if (candR === null || candR > maxResult) continue;
      for (const opC2 of shuffled(allOps, rng)) {
        const candC = evalBinary(n2, opC2, n5);
        if (candC === candR) {
          n = [n0, n1, n2, n3, n4, n5, n6, n7, candR];
          rowOps = [opR0, opR1, opR2];
          colOps = [opC0, opC1, opC2];
          foundMatch = true;
          break;
        }
      }
      if (foundMatch) break;
    }
    if (foundMatch) break;
  }

  // Deterministic addition fallback if random loop didn't hit
  if (n.length === 0) {
    const n0 = 2 + Math.floor(rng() * 8);
    const n1 = 2 + Math.floor(rng() * 8);
    const n3 = 2 + Math.floor(rng() * 8);
    const n4 = 2 + Math.floor(rng() * 8);
    const n2 = n0 + n1;
    const n5 = n3 + n4;
    const n6 = n0 + n3;
    const n7 = n1 + n4;
    const n8 = n6 + n7;
    n = [n0, n1, n2, n3, n4, n5, n6, n7, n8];
    rowOps = ['+', '+', '+'];
    colOps = ['+', '+', '+'];
  }

  const blankSet = new Set(
    shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8], rng).slice(0, blanksCount)
  );

  const cells: GridCell[][] = Array.from({ length: 5 }, () =>
    Array.from({ length: 5 }, () => ({ kind: 'empty' as const }))
  );

  const solutionByNumId: Record<number, number> = {};
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const id = r * 3 + c;
      solutionByNumId[id] = n[id];
      cells[r * 2][c * 2] = {
        kind: 'num',
        value: n[id],
        given: !blankSet.has(id),
        numId: id,
      };
    }
  }

  for (let r = 0; r < 3; r++) {
    cells[r * 2][1] = { kind: 'op', op: rowOps[r] };
    cells[r * 2][3] = { kind: 'eq' };
  }
  for (let c = 0; c < 3; c++) {
    cells[1][c * 2] = { kind: 'op', op: colOps[c] };
    cells[3][c * 2] = { kind: 'eq' };
  }

  const blankNumIds = Array.from(blankSet).sort((a, b) => a - b);
  const tileBank = shuffled(
    blankNumIds.map((id) => solutionByNumId[id]),
    rng
  );

  const equations: CrossMathEquation[] = [
    { numIds: [0, 1], ops: [rowOps[0]], resultId: 2 },
    { numIds: [3, 4], ops: [rowOps[1]], resultId: 5 },
    { numIds: [6, 7], ops: [rowOps[2]], resultId: 8 },
    { numIds: [0, 3], ops: [colOps[0]], resultId: 6 },
    { numIds: [1, 4], ops: [colOps[1]], resultId: 7 },
    { numIds: [2, 5], ops: [colOps[2]], resultId: 8 },
  ];

  return {
    gridSize: 5,
    cells,
    solutionByNumId,
    blankNumIds,
    tileBank,
    equations,
    difficulty,
  };
}

function generate7x7Matrix(seed: number): CrossMathPuzzle {
  const rng = mulberry32(seed);
  // 4x4 numbers with linear + / - operators so left-to-right has zero ambiguity
  // Using matching column/row sign structure guarantees n[3][3] reconciles cleanly.
  const baseOps: ('+' | '-')[] = ['+', '-'];
  let gridNums: number[][] = [];
  let rowOps: ('+' | '-')[][] = [];
  let colOps: ('+' | '-')[][] = [];

  for (let attempt = 0; attempt < 250; attempt++) {
    const rOp1: '+' | '-' = baseOps[Math.floor(rng() * 2)];
    const rOp2: '+' | '-' = baseOps[Math.floor(rng() * 2)];
    const cOp1: '+' | '-' = baseOps[Math.floor(rng() * 2)];
    const cOp2: '+' | '-' = baseOps[Math.floor(rng() * 2)];

    const core = Array.from({ length: 3 }, () =>
      Array.from({ length: 3 }, () => 2 + Math.floor(rng() * 14))
    );

    const eval3 = (a: number, op1: '+' | '-', b: number, op2: '+' | '-', c: number) => {
      const first = op1 === '+' ? a + b : a - b;
      return op2 === '+' ? first + c : first - c;
    };

    const g: number[][] = Array.from({ length: 4 }, () => new Array<number>(4).fill(0));
    let valid = true;

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        g[r][c] = core[r][c];
      }
      g[r][3] = eval3(g[r][0], rOp1, g[r][1], rOp2, g[r][2]);
      if (g[r][3] <= 0 || g[r][3] > 60) valid = false;
    }

    for (let c = 0; c < 3; c++) {
      g[3][c] = eval3(g[0][c], cOp1, g[1][c], cOp2, g[2][c]);
      if (g[3][c] <= 0 || g[3][c] > 60) valid = false;
    }

    const row3Res = eval3(g[3][0], rOp1, g[3][1], rOp2, g[3][2]);
    const col3Res = eval3(g[0][3], cOp1, g[1][3], cOp2, g[2][3]);

    if (!valid || row3Res !== col3Res || row3Res <= 0 || row3Res > 80) continue;

    g[3][3] = row3Res;
    gridNums = g;
    rowOps = [
      [rOp1, rOp2],
      [rOp1, rOp2],
      [rOp1, rOp2],
      [rOp1, rOp2],
    ];
    colOps = [
      [cOp1, cOp2],
      [cOp1, cOp2],
      [cOp1, cOp2],
      [cOp1, cOp2],
    ];
    break;
  }

  if (gridNums.length === 0) {
    // Pure addition fallback
    const core = [
      [4, 7, 3],
      [6, 2, 8],
      [5, 9, 1],
    ];
    gridNums = Array.from({ length: 4 }, () => new Array<number>(4).fill(0));
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) gridNums[r][c] = core[r][c];
      gridNums[r][3] = core[r][0] + core[r][1] + core[r][2];
    }
    for (let c = 0; c < 4; c++) {
      gridNums[3][c] = gridNums[0][c] + gridNums[1][c] + gridNums[2][c];
    }
    rowOps = Array.from({ length: 4 }, () => ['+', '+']);
    colOps = Array.from({ length: 4 }, () => ['+', '+']);
  }

  const allIds = Array.from({ length: 16 }, (_, i) => i);
  const blankSet = new Set(shuffled(allIds, rng).slice(0, 9));

  const cells: GridCell[][] = Array.from({ length: 7 }, () =>
    Array.from({ length: 7 }, () => ({ kind: 'empty' as const }))
  );

  const solutionByNumId: Record<number, number> = {};
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const id = r * 4 + c;
      solutionByNumId[id] = gridNums[r][c];
      cells[r * 2][c * 2] = {
        kind: 'num',
        value: gridNums[r][c],
        given: !blankSet.has(id),
        numId: id,
      };
    }
  }

  for (let r = 0; r < 4; r++) {
    cells[r * 2][1] = { kind: 'op', op: rowOps[r][0] };
    cells[r * 2][3] = { kind: 'op', op: rowOps[r][1] };
    cells[r * 2][5] = { kind: 'eq' };
  }
  for (let c = 0; c < 4; c++) {
    cells[1][c * 2] = { kind: 'op', op: colOps[c][0] };
    cells[3][c * 2] = { kind: 'op', op: colOps[c][1] };
    cells[5][c * 2] = { kind: 'eq' };
  }

  const blankNumIds = Array.from(blankSet).sort((a, b) => a - b);
  const tileBank = shuffled(
    blankNumIds.map((id) => solutionByNumId[id]),
    rng
  );

  const equations: CrossMathEquation[] = [];
  for (let r = 0; r < 4; r++) {
    equations.push({
      numIds: [r * 4, r * 4 + 1, r * 4 + 2],
      ops: rowOps[r],
      resultId: r * 4 + 3,
    });
  }
  for (let c = 0; c < 4; c++) {
    equations.push({
      numIds: [c, 4 + c, 8 + c],
      ops: colOps[c],
      resultId: 12 + c,
    });
  }

  return {
    gridSize: 7,
    cells,
    solutionByNumId,
    blankNumIds,
    tileBank,
    equations,
    difficulty: 'hard',
  };
}

export function generateCrossMath(
  seed: number,
  difficulty: CrossMathDifficulty
): CrossMathPuzzle {
  if (difficulty === 'easy') {
    return generate5x5Matrix(seed * 919 + 11, ['+', '-'], 12, 24, 4, 'easy');
  }
  if (difficulty === 'medium') {
    return generate5x5Matrix(seed * 919 + 22, ['+', '-', '×', '÷'], 14, 72, 6, 'medium');
  }
  return generate7x7Matrix(seed * 919 + 33);
}

export function evaluateCrossMathEquation(
  eq: CrossMathEquation,
  valuesByNumId: Record<number, number | null>
): 'incomplete' | 'correct' | 'wrong' {
  const resultVal = valuesByNumId[eq.resultId];
  if (resultVal === null || resultVal === undefined) return 'incomplete';

  let acc = valuesByNumId[eq.numIds[0]];
  if (acc === null || acc === undefined) return 'incomplete';

  for (let i = 0; i < eq.ops.length; i++) {
    const nextVal = valuesByNumId[eq.numIds[i + 1]];
    if (nextVal === null || nextVal === undefined) return 'incomplete';
    const op = eq.ops[i];
    if (op === '+') acc = acc + nextVal;
    else if (op === '-') acc = acc - nextVal;
    else if (op === '×') acc = acc * nextVal;
    else if (op === '÷') {
      if (nextVal === 0 || acc % nextVal !== 0) return 'wrong';
      acc = acc / nextVal;
    }
  }

  return acc === resultVal ? 'correct' : 'wrong';
}
