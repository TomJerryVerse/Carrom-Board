import type { BotDifficulty, Guti3Cell, Guti3State, PlayerSlot } from '../../types/game';

/**
 * 3 Guti (Teen Guti) board layout:
 * 0 — 1 — 2
 * | \ | / |
 * 3 — 4 — 5
 * | / | \ |
 * 6 — 7 — 8
 */
export const GUTI3_COORDS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 60, y: 60 },
  { x: 180, y: 60 },
  { x: 300, y: 60 },
  { x: 60, y: 180 },
  { x: 180, y: 180 },
  { x: 300, y: 180 },
  { x: 60, y: 300 },
  { x: 180, y: 300 },
  { x: 300, y: 300 },
];

export const GUTI3_ADJ: Record<number, number[]> = {
  0: [1, 3, 4],
  1: [0, 2, 4],
  2: [1, 4, 5],
  3: [0, 4, 6],
  4: [0, 1, 2, 3, 5, 6, 7, 8],
  5: [2, 4, 8],
  6: [3, 4, 7],
  7: [4, 6, 8],
  8: [4, 5, 7],
};

export const GUTI3_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1],
  [1, 2],
  [3, 4],
  [4, 5],
  [6, 7],
  [7, 8],
  [0, 3],
  [3, 6],
  [1, 4],
  [4, 7],
  [2, 5],
  [5, 8],
  [0, 4],
  [4, 8],
  [2, 4],
  [4, 6],
];

export const GUTI3_WIN_LINES: ReadonlyArray<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function stateKey(board: Guti3Cell[], turn: PlayerSlot): string {
  return `${turn}:${board.map((c) => (c === null ? '.' : c)).join('')}`;
}

export function createGuti3State(variant: 'slide' | 'place_and_slide' = 'slide'): Guti3State {
  const board: Guti3Cell[] =
    variant === 'slide'
      ? [1, 1, 1, null, null, null, 0, 0, 0]
      : [null, null, null, null, null, null, null, null, null];

  const turn: PlayerSlot = 0;
  const historyCounts: Record<string, number> = {};
  if (variant === 'slide') {
    historyCounts[stateKey(board, turn)] = 1;
  }

  return {
    variant,
    phase: variant === 'slide' ? 'slide' : 'place',
    board,
    turn,
    placed: variant === 'slide' ? [3, 3] : [0, 0],
    moveCount: 0,
    historyCounts,
    winner: null,
    winLine: null,
    lastMove: null,
  };
}

export function getGuti3WinLine(
  board: Guti3Cell[],
  player: PlayerSlot,
  variant: 'slide' | 'place_and_slide'
): number[] | null {
  for (const line of GUTI3_WIN_LINES) {
    if (board[line[0]] === player && board[line[1]] === player && board[line[2]] === player) {
      // In classic pre-placed Slide mode, your starting home row cannot win the game.
      if (variant === 'slide') {
        if (player === 0 && line[0] === 6 && line[1] === 7 && line[2] === 8) continue;
        if (player === 1 && line[0] === 0 && line[1] === 1 && line[2] === 2) continue;
      }
      return [...line];
    }
  }
  return null;
}

export function getGuti3ValidDestinations(state: Guti3State, from: number): number[] {
  if (state.winner !== null || state.phase !== 'slide') return [];
  if (state.board[from] !== state.turn) return [];
  return GUTI3_ADJ[from].filter((idx) => state.board[idx] === null);
}

export interface Guti3Move {
  from: number | null;
  to: number;
}

export function getGuti3LegalMoves(state: Guti3State, player: PlayerSlot = state.turn): Guti3Move[] {
  if (state.winner !== null) return [];
  const moves: Guti3Move[] = [];
  if (state.phase === 'place') {
    for (let i = 0; i < 9; i++) {
      if (state.board[i] === null) moves.push({ from: null, to: i });
    }
    return moves;
  }

  for (let i = 0; i < 9; i++) {
    if (state.board[i] === player) {
      for (const nxt of GUTI3_ADJ[i]) {
        if (state.board[nxt] === null) {
          moves.push({ from: i, to: nxt });
        }
      }
    }
  }
  return moves;
}

export function applyGuti3Move(state: Guti3State, from: number | null, to: number): Guti3State | null {
  if (state.winner !== null) return null;
  if (to < 0 || to > 8 || state.board[to] !== null) return null;

  const board = [...state.board];
  const placed: [number, number] = [state.placed[0], state.placed[1]];
  let phase = state.phase;

  if (state.phase === 'place') {
    if (from !== null) return null;
    board[to] = state.turn;
    placed[state.turn] += 1;
    if (placed[0] === 3 && placed[1] === 3) {
      phase = 'slide';
    }
  } else {
    if (from === null || from < 0 || from > 8) return null;
    if (board[from] !== state.turn) return null;
    if (!GUTI3_ADJ[from].includes(to)) return null;
    board[from] = null;
    board[to] = state.turn;
  }

  const winLine = getGuti3WinLine(board, state.turn, state.variant);
  const nextTurn: PlayerSlot = state.turn === 0 ? 1 : 0;
  const historyCounts = { ...state.historyCounts };
  let winner: PlayerSlot | 'draw' | null = null;

  if (winLine) {
    winner = state.turn;
  } else if (phase === 'slide') {
    const key = stateKey(board, nextTurn);
    historyCounts[key] = (historyCounts[key] || 0) + 1;
    if (historyCounts[key] >= 3) {
      winner = 'draw';
    } else {
      // Check stalemate for next player
      const nextCanMove = board.some(
        (c, i) => c === nextTurn && GUTI3_ADJ[i].some((adj) => board[adj] === null)
      );
      if (!nextCanMove) {
        winner = state.turn;
      }
    }
  }

  return {
    ...state,
    phase,
    board,
    placed,
    turn: winner !== null ? state.turn : nextTurn,
    moveCount: state.moveCount + 1,
    historyCounts,
    winner,
    winLine,
    lastMove: { from, to, player: state.turn },
  };
}

function evaluateGuti3(state: Guti3State, botSlot: PlayerSlot): number {
  const opp: PlayerSlot = botSlot === 0 ? 1 : 0;
  if (state.winner === botSlot) return 1000;
  if (state.winner === opp) return -1000;
  if (state.winner === 'draw') return 0;

  let score = 0;
  // Center control is strongest
  if (state.board[4] === botSlot) score += 28;
  else if (state.board[4] === opp) score -= 28;

  // Reward two-in-a-row threats along valid winning lines
  for (const line of GUTI3_WIN_LINES) {
    const isBotHome =
      state.variant === 'slide' &&
      ((botSlot === 0 && line[0] === 6 && line[2] === 8) ||
        (botSlot === 1 && line[0] === 0 && line[2] === 2));
    const isOppHome =
      state.variant === 'slide' &&
      ((opp === 0 && line[0] === 6 && line[2] === 8) ||
        (opp === 1 && line[0] === 0 && line[2] === 2));

    let botCount = 0;
    let oppCount = 0;
    for (const idx of line) {
      if (state.board[idx] === botSlot) botCount++;
      else if (state.board[idx] === opp) oppCount++;
    }
    if (!isBotHome && botCount === 2 && oppCount === 0) score += 16;
    if (!isOppHome && oppCount === 2 && botCount === 0) score -= 18;
  }

  return score;
}

function minimax(
  state: Guti3State,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  botSlot: PlayerSlot
): number {
  if (depth === 0 || state.winner !== null) {
    const raw = evaluateGuti3(state, botSlot);
    return raw > 0 ? raw + depth : raw < 0 ? raw - depth : 0;
  }

  const moves = getGuti3LegalMoves(state);
  if (moves.length === 0) return evaluateGuti3(state, botSlot);

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const next = applyGuti3Move(state, m.from, m.to);
      if (!next) continue;
      const val = minimax(next, depth - 1, alpha, beta, false, botSlot);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const next = applyGuti3Move(state, m.from, m.to);
      if (!next) continue;
      const val = minimax(next, depth - 1, alpha, beta, true, botSlot);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseGuti3BotMove(
  state: Guti3State,
  difficulty: BotDifficulty = 'medium'
): Guti3Move | null {
  const moves = getGuti3LegalMoves(state);
  if (moves.length === 0) return null;

  const botSlot = state.turn;

  // Always take immediate winning move on medium/hard
  if (difficulty !== 'easy') {
    for (const m of moves) {
      const next = applyGuti3Move(state, m.from, m.to);
      if (next?.winner === botSlot) return m;
    }
  }

  if (difficulty === 'easy') {
    if (Math.random() < 0.72) {
      return moves[Math.floor(Math.random() * moves.length)];
    }
  }

  const depth = difficulty === 'hard' ? 5 : difficulty === 'medium' ? 3 : 1;

  // Shuffle moves slightly so ties feel varied and natural
  const shuffled = [...moves].sort(() => Math.random() - 0.5);
  let bestMove = shuffled[0];
  let bestVal = -Infinity;

  for (const m of shuffled) {
    const next = applyGuti3Move(state, m.from, m.to);
    if (!next) continue;
    const val = minimax(next, depth - 1, -Infinity, Infinity, false, botSlot);
    if (val > bestVal) {
      bestVal = val;
      bestMove = m;
    }
  }
  return bestMove;
}
