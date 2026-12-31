import type { BotDifficulty, Guti16Cell, Guti16State, PlayerSlot } from '../../types/game';

export interface Guti16Node {
  idx: number;
  r: number;
  c: number;
  x: number;
  y: number;
}

export interface Guti16Jump {
  from: number;
  mid: number;
  to: number;
}

const PAD_X = 48;
const PAD_Y = 36;
const STEP_X = 66;
const STEP_Y = 56;

const RAW_NODES: Array<[number, number]> = [
  // Top annex (6)
  [0, 0],
  [0, 2],
  [0, 4],
  [1, 1],
  [1, 2],
  [1, 3],
  // Center 5x5 grid (25)
  [2, 0], [2, 1], [2, 2], [2, 3], [2, 4],
  [3, 0], [3, 1], [3, 2], [3, 3], [3, 4],
  [4, 0], [4, 1], [4, 2], [4, 3], [4, 4],
  [5, 0], [5, 1], [5, 2], [5, 3], [5, 4],
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4],
  // Bottom annex (6)
  [7, 1],
  [7, 2],
  [7, 3],
  [8, 0],
  [8, 2],
  [8, 4],
];

export const GUTI16_NODES: Guti16Node[] = RAW_NODES.map(([r, c], idx) => ({
  idx,
  r,
  c,
  x: PAD_X + c * STEP_X,
  y: PAD_Y + r * STEP_Y,
}));

const RC_TO_IDX = new Map<string, number>();
for (const n of GUTI16_NODES) {
  RC_TO_IDX.set(`${n.r},${n.c}`, n.idx);
}

function idOf(r: number, c: number): number | undefined {
  return RC_TO_IDX.get(`${r},${c}`);
}

const EDGE_SET = new Set<string>();
const EDGES: Array<[number, number]> = [];
const ADJ: number[][] = Array.from({ length: 37 }, () => []);

function addEdge(r1: number, c1: number, r2: number, c2: number) {
  const a = idOf(r1, c1);
  const b = idOf(r2, c2);
  if (a === undefined || b === undefined || a === b) return;
  const key = a < b ? `${a}-${b}` : `${b}-${a}`;
  if (EDGE_SET.has(key)) return;
  EDGE_SET.add(key);
  EDGES.push([a, b]);
  ADJ[a].push(b);
  ADJ[b].push(a);
}

// Top annex lines
addEdge(0, 0, 0, 2);
addEdge(0, 2, 0, 4);
addEdge(1, 1, 1, 2);
addEdge(1, 2, 1, 3);
addEdge(0, 2, 1, 2);
addEdge(1, 2, 2, 2);
addEdge(0, 0, 1, 1);
addEdge(1, 1, 2, 2);
addEdge(0, 4, 1, 3);
addEdge(1, 3, 2, 2);

// Center 5x5 orthogonal + Alquerque even-parity diagonals
for (let r = 2; r <= 6; r++) {
  for (let c = 0; c <= 4; c++) {
    if (c < 4) addEdge(r, c, r, c + 1);
    if (r < 6) addEdge(r, c, r + 1, c);
    if ((r + c) % 2 === 0) {
      if (r < 6 && c < 4) addEdge(r, c, r + 1, c + 1);
      if (r < 6 && c > 0) addEdge(r, c, r + 1, c - 1);
    }
  }
}

// Bottom annex lines
addEdge(8, 0, 8, 2);
addEdge(8, 2, 8, 4);
addEdge(7, 1, 7, 2);
addEdge(7, 2, 7, 3);
addEdge(6, 2, 7, 2);
addEdge(7, 2, 8, 2);
addEdge(6, 2, 7, 1);
addEdge(7, 1, 8, 0);
addEdge(6, 2, 7, 3);
addEdge(7, 3, 8, 4);

export const GUTI16_EDGES: ReadonlyArray<[number, number]> = EDGES;
export const GUTI16_ADJ: ReadonlyArray<ReadonlyArray<number>> = ADJ;

// Precompute all collinear jumps (from -> mid -> to) along drawn straight lines
const JUMPS_BY_FROM: Guti16Jump[][] = Array.from({ length: 37 }, () => []);
for (let from = 0; from < 37; from++) {
  const nFrom = GUTI16_NODES[from];
  for (const mid of ADJ[from]) {
    const nMid = GUTI16_NODES[mid];
    const dr = nMid.r - nFrom.r;
    const dc = nMid.c - nFrom.c;
    for (const to of ADJ[mid]) {
      if (to === from) continue;
      const nTo = GUTI16_NODES[to];
      if (nTo.r - nMid.r === dr && nTo.c - nMid.c === dc) {
        JUMPS_BY_FROM[from].push({ from, mid, to });
      }
    }
  }
}

export const GUTI16_JUMPS: ReadonlyArray<ReadonlyArray<Guti16Jump>> = JUMPS_BY_FROM;

export function createGuti16State(forcedCapture = false): Guti16State {
  const board: Guti16Cell[] = Array(37).fill(null);
  for (const n of GUTI16_NODES) {
    if (n.r <= 3) board[n.idx] = 1; // Top 16 beads (Crimson)
    else if (n.r >= 5) board[n.idx] = 0; // Bottom 16 beads (Ivory-Gold)
  }

  return {
    board,
    turn: 0,
    counts: [16, 16],
    captured: [0, 0],
    forcedCapture,
    chainPiece: null,
    moveCount: 0,
    quietMoves: 0,
    winner: null,
    winReason: null,
    lastMove: null,
  };
}

export function getGuti16CapturesForPiece(
  board: Guti16Cell[],
  from: number,
  player: PlayerSlot
): Guti16Jump[] {
  const opp: PlayerSlot = player === 0 ? 1 : 0;
  return GUTI16_JUMPS[from].filter(
    (j) => board[j.mid] === opp && board[j.to] === null
  );
}

export function getGuti16StepsForPiece(board: Guti16Cell[], from: number): number[] {
  return GUTI16_ADJ[from].filter((to) => board[to] === null);
}

export function playerHasAnyCapture(state: Guti16State, player: PlayerSlot): boolean {
  if (state.chainPiece !== null) {
    return getGuti16CapturesForPiece(state.board, state.chainPiece, player).length > 0;
  }
  for (let i = 0; i < 37; i++) {
    if (state.board[i] === player && getGuti16CapturesForPiece(state.board, i, player).length > 0) {
      return true;
    }
  }
  return false;
}

export function getValidTargetsForGuti16Piece(
  state: Guti16State,
  from: number
): { steps: number[]; jumps: Guti16Jump[] } {
  if (state.winner !== null) return { steps: [], jumps: [] };
  if (state.board[from] !== state.turn) return { steps: [], jumps: [] };
  if (state.chainPiece !== null && from !== state.chainPiece) {
    return { steps: [], jumps: [] };
  }

  const jumps = getGuti16CapturesForPiece(state.board, from, state.turn);
  if (state.chainPiece !== null) {
    return { steps: [], jumps };
  }
  if (state.forcedCapture && playerHasAnyCapture(state, state.turn)) {
    return { steps: [], jumps };
  }
  return {
    steps: getGuti16StepsForPiece(state.board, from),
    jumps,
  };
}

export function playerHasAnyLegalMove(state: Guti16State, player: PlayerSlot): boolean {
  for (let i = 0; i < 37; i++) {
    if (state.board[i] !== player) continue;
    if (getGuti16CapturesForPiece(state.board, i, player).length > 0) return true;
    if (getGuti16StepsForPiece(state.board, i).length > 0) return true;
  }
  return false;
}

export function applyGuti16Move(
  state: Guti16State,
  from: number,
  to: number
): Guti16State | null {
  if (state.winner !== null) return null;
  if (from < 0 || from >= 37 || to < 0 || to >= 37) return null;
  if (state.board[from] !== state.turn || state.board[to] !== null) return null;
  if (state.chainPiece !== null && from !== state.chainPiece) return null;

  const { steps, jumps } = getValidTargetsForGuti16Piece(state, from);
  const matchingJump = jumps.find((j) => j.to === to);
  const isStep = steps.includes(to);
  if (!matchingJump && !isStep) return null;

  const board = [...state.board];
  const counts: [number, number] = [state.counts[0], state.counts[1]];
  const captured: [number, number] = [state.captured[0], state.captured[1]];
  const opp: PlayerSlot = state.turn === 0 ? 1 : 0;

  board[from] = null;
  board[to] = state.turn;

  let capturedIdx: number | null = null;
  let nextChainPiece: number | null = null;
  let quietMoves = state.quietMoves + 1;

  if (matchingJump) {
    board[matchingJump.mid] = null;
    counts[opp] -= 1;
    captured[state.turn] += 1;
    capturedIdx = matchingJump.mid;
    quietMoves = 0;
  }

  // Win check if opponent has 0 beads left
  if (counts[opp] <= 0) {
    return {
      ...state,
      board,
      counts,
      captured,
      chainPiece: null,
      moveCount: state.moveCount + 1,
      quietMoves,
      winner: state.turn,
      winReason: 'captured_all',
      lastMove: { from, to, captured: capturedIdx, player: state.turn },
    };
  }

  // Check multi-jump continuation
  if (matchingJump) {
    const furtherJumps = getGuti16CapturesForPiece(board, to, state.turn);
    if (furtherJumps.length > 0) {
      nextChainPiece = to;
      return {
        ...state,
        board,
        counts,
        captured,
        chainPiece: nextChainPiece,
        moveCount: state.moveCount + 1,
        quietMoves,
        winner: null,
        winReason: null,
        lastMove: { from, to, captured: capturedIdx, player: state.turn },
      };
    }
  }

  // Pass turn
  const nextTurn: PlayerSlot = opp;
  const tempNext: Guti16State = {
    ...state,
    board,
    turn: nextTurn,
    counts,
    captured,
    chainPiece: null,
    moveCount: state.moveCount + 1,
    quietMoves,
    winner: null,
    winReason: null,
    lastMove: { from, to, captured: capturedIdx, player: state.turn },
  };

  if (!playerHasAnyLegalMove(tempNext, nextTurn)) {
    return {
      ...tempNext,
      turn: state.turn,
      winner: state.turn,
      winReason: 'no_moves',
    };
  }

  if (quietMoves >= 80) {
    return {
      ...tempNext,
      winner: 'draw',
      winReason: 'draw',
    };
  }

  return tempNext;
}

export function endGuti16Chain(state: Guti16State): Guti16State | null {
  if (state.winner !== null || state.chainPiece === null) return null;
  const nextTurn: PlayerSlot = state.turn === 0 ? 1 : 0;
  const tempNext: Guti16State = {
    ...state,
    turn: nextTurn,
    chainPiece: null,
  };
  if (!playerHasAnyLegalMove(tempNext, nextTurn)) {
    return {
      ...tempNext,
      turn: state.turn,
      winner: state.turn,
      winReason: 'no_moves',
    };
  }
  return tempNext;
}

export interface Guti16Move {
  from: number;
  to: number;
}

function getAllLegalMoves(state: Guti16State, player: PlayerSlot): Guti16Move[] {
  const jumps: Guti16Move[] = [];
  const steps: Guti16Move[] = [];

  if (state.chainPiece !== null && player === state.turn) {
    for (const j of getGuti16CapturesForPiece(state.board, state.chainPiece, player)) {
      jumps.push({ from: j.from, to: j.to });
    }
    return jumps;
  }

  for (let i = 0; i < 37; i++) {
    if (state.board[i] !== player) continue;
    for (const j of getGuti16CapturesForPiece(state.board, i, player)) {
      jumps.push({ from: j.from, to: j.to });
    }
    for (const to of getGuti16StepsForPiece(state.board, i)) {
      steps.push({ from: i, to });
    }
  }

  if (state.forcedCapture && jumps.length > 0) return jumps;
  return [...jumps, ...steps];
}

function scoreGuti16State(state: Guti16State, botSlot: PlayerSlot): number {
  const opp: PlayerSlot = botSlot === 0 ? 1 : 0;
  if (state.winner === botSlot) return 10000;
  if (state.winner === opp) return -10000;
  if (state.winner === 'draw') return 0;

  let score = (state.counts[botSlot] - state.counts[opp]) * 120;

  // Mild center control and forward pressure
  for (let i = 0; i < 37; i++) {
    const c = state.board[i];
    if (c === null) continue;
    const node = GUTI16_NODES[i];
    const centerDist = Math.abs(node.r - 4) + Math.abs(node.c - 2);
    const val = (6 - centerDist) * 4;
    if (c === botSlot) score += val;
    else score -= val;
  }

  // Penalize leaving pieces immediately capturable by opponent
  let oppCaps = 0;
  let botCaps = 0;
  for (let i = 0; i < 37; i++) {
    if (state.board[i] === opp) {
      oppCaps += getGuti16CapturesForPiece(state.board, i, opp).length;
    } else if (state.board[i] === botSlot) {
      botCaps += getGuti16CapturesForPiece(state.board, i, botSlot).length;
    }
  }

  score += state.turn === botSlot ? botCaps * 35 - oppCaps * 18 : botCaps * 15 - oppCaps * 52;
  return score;
}

export function chooseGuti16BotMove(
  state: Guti16State,
  difficulty: BotDifficulty = 'medium'
): Guti16Move | { endChain: true } | null {
  const botSlot = state.turn;
  const moves = getAllLegalMoves(state, botSlot);
  if (moves.length === 0) {
    if (state.chainPiece !== null) return { endChain: true };
    return null;
  }

  if (difficulty === 'easy') {
    const captureMoves = moves.filter((m) =>
      getGuti16CapturesForPiece(state.board, m.from, botSlot).some((j) => j.to === m.to)
    );
    if (captureMoves.length > 0 && Math.random() < 0.7) {
      return captureMoves[Math.floor(Math.random() * captureMoves.length)];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  const shuffled = [...moves].sort(() => Math.random() - 0.5);
  let bestMove = shuffled[0];
  let bestScore = -Infinity;

  for (const m of shuffled) {
    const next = applyGuti16Move(state, m.from, m.to);
    if (!next) continue;

    let evalScore = scoreGuti16State(next, botSlot);

    // Extra bonus for chaining more captures
    if (next.chainPiece !== null && next.turn === botSlot) {
      const more = getGuti16CapturesForPiece(next.board, next.chainPiece, botSlot);
      evalScore += 80 + more.length * 45;
    } else if (difficulty === 'hard' && next.winner === null) {
      // 1-ply opponent response worst-case (keeps bot fast & sharp!)
      const oppMoves = getAllLegalMoves(next, next.turn);
      const oppCaps = oppMoves.filter((om) =>
        getGuti16CapturesForPiece(next.board, om.from, next.turn).some((j) => j.to === om.to)
      );
      const toCheck = oppCaps.length > 0 ? oppCaps : oppMoves.slice(0, 12);
      if (toCheck.length > 0) {
        let worst = Infinity;
        for (const om of toCheck) {
          const afterOpp = applyGuti16Move(next, om.from, om.to);
          if (!afterOpp) continue;
          const s = scoreGuti16State(afterOpp, botSlot);
          if (s < worst) worst = s;
        }
        if (worst < Infinity) evalScore = worst;
      }
    }

    if (evalScore > bestScore) {
      bestScore = evalScore;
      bestMove = m;
    }
  }

  return bestMove;
}
