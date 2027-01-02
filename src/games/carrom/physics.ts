import {
  FREESTYLE_POINTS,
  FREESTYLE_TARGET_SCORE,
  teamOfSeat,
  type CarromCoin,
  type CarromState,
  type PlayerSlot,
  type QueenStatus,
  type SeatIndex,
} from '../../types/game';

export const BOARD_SIZE = 700;
export const FRAME = 42;
export const INNER_MIN = FRAME;
export const INNER_MAX = BOARD_SIZE - FRAME;
export const CENTER = BOARD_SIZE / 2;

export const COIN_R = 14.5;
export const STRIKER_R = 19.5;
export const POCKET_R = 26;
export const COIN_MASS = 1.0;
export const STRIKER_MASS = 2.4;

export const BASELINE_MIN_X = INNER_MIN + 132;
export const BASELINE_MAX_X = INNER_MAX - 132;
export const BASELINE_Y_P0 = INNER_MAX - 78; // Bottom (White / Seat 1)
export const BASELINE_Y_P1 = INNER_MIN + 78; // Top (Black / Seat 2)

export const MAX_SHOT_SPEED = 1480;
export const MIN_SHOT_SPEED = 140;

export const POCKETS: ReadonlyArray<{ x: number; y: number }> = [
  { x: INNER_MIN + 16, y: INNER_MIN + 16 },
  { x: INNER_MAX - 16, y: INNER_MIN + 16 },
  { x: INNER_MIN + 16, y: INNER_MAX - 16 },
  { x: INNER_MAX - 16, y: INNER_MAX - 16 },
];

export type CarromSide = 'south' | 'east' | 'north' | 'west';

export function sideForSeat(seat: number, playerCount: 2 | 4 = 2): CarromSide {
  if (playerCount === 4) {
    const s = ((seat % 4) + 4) % 4;
    if (s === 0) return 'south';
    if (s === 1) return 'east';
    if (s === 2) return 'north';
    return 'west';
  }
  return seat === 0 ? 'south' : 'north';
}

export function baselineYForSlot(slot: PlayerSlot): number {
  return slot === 0 ? BASELINE_Y_P0 : BASELINE_Y_P1;
}

export function xNormToBaselineX(xNorm: number): number {
  const clamped = Math.max(0, Math.min(1, xNorm));
  return BASELINE_MIN_X + clamped * (BASELINE_MAX_X - BASELINE_MIN_X);
}

export function baselineXToNorm(x: number): number {
  const raw = (x - BASELINE_MIN_X) / (BASELINE_MAX_X - BASELINE_MIN_X);
  return Math.max(0, Math.min(1, raw));
}

export function baselinePointForNorm(norm: number, side: CarromSide): { x: number; y: number } {
  const coord = xNormToBaselineX(norm);
  switch (side) {
    case 'south':
      return { x: coord, y: BASELINE_Y_P0 };
    case 'north':
      return { x: coord, y: BASELINE_Y_P1 };
    case 'east':
      return { x: BASELINE_Y_P0, y: coord };
    case 'west':
      return { x: BASELINE_Y_P1, y: coord };
  }
}

export function normFromBaselinePoint(x: number, y: number, side: CarromSide): number {
  return side === 'east' || side === 'west' ? baselineXToNorm(y) : baselineXToNorm(x);
}

export function isStrikerSpotClear(
  x: number,
  y: number,
  coins: ReadonlyArray<CarromCoin>
): boolean {
  const minDist = COIN_R + STRIKER_R + 0.5;
  for (const c of coins) {
    if (c.pocketed) continue;
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < minDist * minDist) return false;
  }
  return true;
}

export function findClosestClearBaselineX(
  desiredX: number,
  slot: PlayerSlot,
  coins: ReadonlyArray<CarromCoin>
): number {
  const y = baselineYForSlot(slot);
  const clamped = Math.max(BASELINE_MIN_X, Math.min(BASELINE_MAX_X, desiredX));
  if (isStrikerSpotClear(clamped, y, coins)) return clamped;

  for (let delta = 4; delta <= BASELINE_MAX_X - BASELINE_MIN_X; delta += 4) {
    const right = clamped + delta;
    if (right <= BASELINE_MAX_X && isStrikerSpotClear(right, y, coins)) return right;
    const left = clamped - delta;
    if (left >= BASELINE_MIN_X && isStrikerSpotClear(left, y, coins)) return left;
  }
  return clamped;
}

export function findClosestClearBaselinePos(
  desiredNorm: number,
  side: CarromSide,
  coins: ReadonlyArray<CarromCoin>
): { x: number; y: number; norm: number } {
  const clamped = Math.max(0, Math.min(1, desiredNorm));
  const pt0 = baselinePointForNorm(clamped, side);
  if (isStrikerSpotClear(pt0.x, pt0.y, coins)) return { ...pt0, norm: clamped };

  const span = BASELINE_MAX_X - BASELINE_MIN_X;
  const step = 4 / span;
  for (let delta = step; delta <= 1; delta += step) {
    const up = clamped + delta;
    if (up <= 1) {
      const p = baselinePointForNorm(up, side);
      if (isStrikerSpotClear(p.x, p.y, coins)) return { ...p, norm: up };
    }
    const down = clamped - delta;
    if (down >= 0) {
      const p = baselinePointForNorm(down, side);
      if (isStrikerSpotClear(p.x, p.y, coins)) return { ...p, norm: down };
    }
  }
  return { ...pt0, norm: clamped };
}

export function createInitialCoins(): CarromCoin[] {
  const coins: CarromCoin[] = [];
  const d = COIN_R * 2 + 1.1;

  // Queen dead center
  coins.push({ id: 'queen', color: 'queen', x: CENTER, y: CENTER, vx: 0, vy: 0, pocketed: false });

  // Inner hexagon ring (6 coins: alternating white and black)
  let wIdx = 0;
  let bIdx = 0;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const isWhite = i % 2 === 0;
    coins.push({
      id: isWhite ? `w${wIdx++}` : `b${bIdx++}`,
      color: isWhite ? 'white' : 'black',
      x: CENTER + Math.cos(angle) * d,
      y: CENTER + Math.sin(angle) * d,
      vx: 0,
      vy: 0,
      pocketed: false,
    });
  }

  // Outer hexagon ring (12 coins: 6 white on vertices, 6 black on edges)
  const rOuterVertex = d * 2;
  const rOuterEdge = d * Math.sqrt(3);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6 - Math.PI / 2;
    const isVertex = i % 2 === 0;
    const rad = isVertex ? rOuterVertex : rOuterEdge;
    coins.push({
      id: isVertex ? `w${wIdx++}` : `b${bIdx++}`,
      color: isVertex ? 'white' : 'black',
      x: CENTER + Math.cos(angle) * rad,
      y: CENTER + Math.sin(angle) * rad,
      vx: 0,
      vy: 0,
      pocketed: false,
    });
  }

  return coins;
}

export function createCarromState(
  playerCount: 2 | 4 = 2,
  options?: { breakBy?: PlayerSlot; practiceMode?: boolean; freestyleMode?: boolean }
): CarromState {
  const coins = createInitialCoins();
  const breakBy: PlayerSlot = options?.practiceMode ? 0 : options?.breakBy ?? 0;
  const startSeat: SeatIndex = breakBy;
  const startSide = sideForSeat(startSeat, playerCount);
  const startPos = baselinePointForNorm(0.5, startSide);
  return {
    coins,
    striker: {
      x: startPos.x,
      y: startPos.y,
      vx: 0,
      vy: 0,
      pocketed: false,
    },
    turn: breakBy,
    playerCount,
    activeSeat: startSeat,
    phase: 'aim',
    queenStatus: 'on_board',
    pocketedWhite: 0,
    pocketedBlack: 0,
    shotCount: 0,
    shotId: 0,
    lastEvent: null,
    winner: null,
    winReason: null,
    foulCount: [0, 0],
    dueCount: [0, 0],
    isBreakShot: !options?.practiceMode,
    breakBy,
    practiceMode: !!options?.practiceMode,
    freestyleMode: !!options?.freestyleMode && !options?.practiceMode,
    lastBoardBreakdown: null,
  };
}

export interface ShotTelemetry {
  pocketedIds: string[];
  hadCollision: boolean;
  maxHitIntensity: number;
  maxWallIntensity: number;
  pocketedQueen: boolean;
  pocketedStriker: boolean;
}

export interface SimStepCallbacks {
  onCoinHit?: (intensity: number) => void;
  onWallHit?: (intensity: number) => void;
  onPocket?: (
    color: CarromCoin['color'] | 'striker',
    x: number,
    y: number,
    pocketX: number,
    pocketY: number
  ) => void;
}

function resolveCircleCollision(
  a: { x: number; y: number; vx: number; vy: number },
  b: { x: number; y: number; vx: number; vy: number },
  ra: number,
  rb: number,
  ma: number,
  mb: number,
  restitution: number
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = ra + rb;
  if (distSq >= minDist * minDist || distSq === 0) return 0;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;

  // Separate overlap proportional to inverse mass
  const invA = 1 / ma;
  const invB = 1 / mb;
  const invSum = invA + invB;
  const overlap = minDist - dist;
  a.x -= nx * overlap * (invA / invSum);
  a.y -= ny * overlap * (invA / invSum);
  b.x += nx * overlap * (invB / invSum);
  b.y += ny * overlap * (invB / invSum);

  // Relative velocity along normal
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return 0;

  const j = (-(1 + restitution) * velAlongNormal) / invSum;
  const ix = j * nx;
  const iy = j * ny;
  a.vx -= ix * invA;
  a.vy -= iy * invA;
  b.vx += ix * invB;
  b.vy += iy * invB;

  return Math.min(1, Math.abs(velAlongNormal) / 760);
}

/**
 * Advances live Carrom physics by dt seconds (clamped).
 * Mutates `state` in place during live animation frames for zero-GC 60fps.
 * Returns true if everything has stopped moving.
 */
export function stepCarromPhysics(
  state: CarromState,
  dtRaw: number,
  telemetry: ShotTelemetry,
  callbacks?: SimStepCallbacks
): boolean {
  const dt = Math.min(0.032, Math.max(0.001, dtRaw));
  const substeps = 8;
  const subDt = dt / substeps;
  const frictionPerSec = 0.29; // Silkier talcum-powdered birch glide
  const dampFactor = Math.pow(frictionPerSec, subDt);

  const striker = state.striker;
  const coins = state.coins;

  for (let s = 0; s < substeps; s++) {
    // Move striker
    if (!striker.pocketed) {
      striker.x += striker.vx * subDt;
      striker.y += striker.vy * subDt;
    }

    // Move coins
    for (const c of coins) {
      if (c.pocketed) continue;
      c.x += c.vx * subDt;
      c.y += c.vy * subDt;
    }

    // Wall bounces
    const handleWall = (
      body: { x: number; y: number; vx: number; vy: number },
      r: number,
      restitution: number
    ) => {
      let hit = 0;
      if (body.x - r < INNER_MIN) {
        body.x = INNER_MIN + r;
        hit = Math.max(hit, Math.abs(body.vx) / 720);
        body.vx = Math.abs(body.vx) * restitution;
      } else if (body.x + r > INNER_MAX) {
        body.x = INNER_MAX - r;
        hit = Math.max(hit, Math.abs(body.vx) / 720);
        body.vx = -Math.abs(body.vx) * restitution;
      }
      if (body.y - r < INNER_MIN) {
        body.y = INNER_MIN + r;
        hit = Math.max(hit, Math.abs(body.vy) / 720);
        body.vy = Math.abs(body.vy) * restitution;
      } else if (body.y + r > INNER_MAX) {
        body.y = INNER_MAX - r;
        hit = Math.max(hit, Math.abs(body.vy) / 720);
        body.vy = -Math.abs(body.vy) * restitution;
      }
      if (hit > 0.14) {
        telemetry.maxWallIntensity = Math.max(telemetry.maxWallIntensity, hit);
        callbacks?.onWallHit?.(Math.min(1, hit));
      }
    };

    if (!striker.pocketed) handleWall(striker, STRIKER_R, 0.76);
    for (const c of coins) {
      if (!c.pocketed) handleWall(c, COIN_R, 0.76);
    }

    // Striker <-> Coins
    if (!striker.pocketed) {
      for (const c of coins) {
        if (c.pocketed) continue;
        const hit = resolveCircleCollision(
          striker,
          c,
          STRIKER_R,
          COIN_R,
          STRIKER_MASS,
          COIN_MASS,
          0.90
        );
        if (hit > 0.06) {
          telemetry.hadCollision = true;
          telemetry.maxHitIntensity = Math.max(telemetry.maxHitIntensity, hit);
          callbacks?.onCoinHit?.(hit);
        }
      }
    }

    // Coin <-> Coin
    for (let i = 0; i < coins.length; i++) {
      const a = coins[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < coins.length; j++) {
        const b = coins[j];
        if (b.pocketed) continue;
        const hit = resolveCircleCollision(
          a,
          b,
          COIN_R,
          COIN_R,
          COIN_MASS,
          COIN_MASS,
          0.88
        );
        if (hit > 0.06) {
          telemetry.hadCollision = true;
          telemetry.maxHitIntensity = Math.max(telemetry.maxHitIntensity, hit);
          callbacks?.onCoinHit?.(hit);
        }
      }
    }

    // Pocket detection
    if (!striker.pocketed) {
      for (const p of POCKETS) {
        const dx = striker.x - p.x;
        const dy = striker.y - p.y;
        const captureR = POCKET_R + 1.5;
        if (dx * dx + dy * dy <= captureR * captureR) {
          const sx = striker.x;
          const sy = striker.y;
          striker.pocketed = true;
          striker.vx = 0;
          striker.vy = 0;
          telemetry.pocketedStriker = true;
          callbacks?.onPocket?.('striker', sx, sy, p.x, p.y);
          break;
        }
      }
    }

    for (const c of coins) {
      if (c.pocketed) continue;
      for (const p of POCKETS) {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const captureR = POCKET_R + 3.5;
        if (dx * dx + dy * dy <= captureR * captureR) {
          const cx = c.x;
          const cy = c.y;
          c.pocketed = true;
          c.vx = 0;
          c.vy = 0;
          telemetry.pocketedIds.push(c.id);
          if (c.color === 'queen') telemetry.pocketedQueen = true;
          callbacks?.onPocket?.(c.color, cx, cy, p.x, p.y);
          break;
        }
      }
    }

    // Linear + exponential friction decay
    const applyFriction = (body: { vx: number; vy: number }) => {
      body.vx *= dampFactor;
      body.vy *= dampFactor;
      const spd = Math.hypot(body.vx, body.vy);
      if (spd > 0) {
        const drag = 112 * subDt;
        if (spd <= drag) {
          body.vx = 0;
          body.vy = 0;
        } else {
          const factor = (spd - drag) / spd;
          body.vx *= factor;
          body.vy *= factor;
        }
      }
    };

    if (!striker.pocketed) applyFriction(striker);
    for (const c of coins) {
      if (!c.pocketed) applyFriction(c);
    }
  }

  // Check if all bodies have stopped
  const stopThresholdSq = 4.5 * 4.5;
  if (!striker.pocketed && striker.vx * striker.vx + striker.vy * striker.vy > stopThresholdSq) {
    return false;
  }
  for (const c of coins) {
    if (!c.pocketed && c.vx * c.vx + c.vy * c.vy > stopThresholdSq) {
      return false;
    }
  }

  // Zero out residual micro-velocities
  striker.vx = 0;
  striker.vy = 0;
  for (const c of coins) {
    c.vx = 0;
    c.vy = 0;
  }
  return true;
}

function findOpenCenterSpot(coins: ReadonlyArray<CarromCoin>): { x: number; y: number } {
  const minDist = COIN_R * 2 + 2;
  const clear = (x: number, y: number) =>
    coins.every((c) => c.pocketed || Math.hypot(c.x - x, c.y - y) >= minDist);

  if (clear(CENTER, CENTER)) return { x: CENTER, y: CENTER };

  for (let rad = 16; rad <= 160; rad += 12) {
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const x = CENTER + Math.cos(ang) * rad;
      const y = CENTER + Math.sin(ang) * rad;
      if (clear(x, y)) return { x, y };
    }
  }
  return { x: CENTER, y: CENTER };
}

export function returnCoinToBoard(coins: CarromCoin[], color: 'white' | 'black' | 'queen'): boolean {
  const target = coins.find((c) => c.pocketed && c.color === color);
  if (!target) return false;
  const spot = findOpenCenterSpot(coins);
  target.pocketed = false;
  target.x = spot.x;
  target.y = spot.y;
  target.vx = 0;
  target.vy = 0;
  return true;
}

export function cloneCarromState(state: CarromState): CarromState {
  return {
    ...state,
    coins: state.coins.map((c) => ({ ...c })),
    striker: { ...state.striker },
    foulCount: [state.foulCount[0], state.foulCount[1]],
    dueCount: state.dueCount ? [state.dueCount[0], state.dueCount[1]] : [0, 0],
    matchScores: state.matchScores ? [state.matchScores[0], state.matchScores[1]] : undefined,
    boardNumber: state.boardNumber,
    lastBoardBreakdown: state.lastBoardBreakdown ? { ...state.lastBoardBreakdown } : null,
    lastEvent: state.lastEvent ? { ...state.lastEvent } : null,
  };
}

/**
 * Resolves full official Carrom rules after a shot settles:
 * - Break shot (any coin potted keeps turn; striker potted is Foul + Due)
 * - Own coin keeps turn; opponent coin only passes turn; own + opp keeps turn
 * - Queen requires >=1 own coin pocketed first, then cover on next or same shot
 * - Foul incurs +1 Due (returned immediately or deferred until next own pocket)
 * - Cannot win with undecided Queen or unpaid Due
 * - Official scoring: 1 pt per remaining opponent coin + 3 pt Queen bonus (< 21 pts)
 */
export function resolveCarromShotEnd(
  rawState: CarromState,
  telemetry: ShotTelemetry,
  currentMatchScores?: [number, number]
): CarromState {
  const state = cloneCarromState(rawState);

  // Free Practice Mode: reset striker cleanly, never switch turns or apply penalties
  if (state.practiceMode) {
    const whitePocketed = state.coins.filter((c) => c.color === 'white' && c.pocketed).length;
    const blackPocketed = state.coins.filter((c) => c.color === 'black' && c.pocketed).length;
    const queenPocketed = state.coins.some((c) => c.color === 'queen' && c.pocketed);
    const nextPos = findClosestClearBaselinePos(0.5, 'south', state.coins);
    state.pocketedWhite = whitePocketed;
    state.pocketedBlack = blackPocketed;
    state.queenStatus = queenPocketed ? 'covered_0' : 'on_board';
    state.shotCount += 1;
    state.phase = 'aim';
    state.striker = { x: nextPos.x, y: nextPos.y, vx: 0, vy: 0, pocketed: false };
    return state;
  }

  // Freestyle Mode: pocket any coin! Red Queen = 50 (cover with any coin), White = 20, Black = 10.
  // Striker foul = -10 pts & return 1 coin (black first, else white). First to 250 wins!
  if (state.freestyleMode) {
    const shooter = state.turn;
    const opp: PlayerSlot = shooter === 0 ? 1 : 0;
    const dueCount: [number, number] = state.dueCount ? [state.dueCount[0], state.dueCount[1]] : [0, 0];
    const scores: [number, number] = currentMatchScores
      ? [currentMatchScores[0], currentMatchScores[1]]
      : state.matchScores
      ? [state.matchScores[0], state.matchScores[1]]
      : [0, 0];

    const pocketedWhiteShot = telemetry.pocketedIds.filter((id) => id.startsWith('w')).length;
    const pocketedBlackShot = telemetry.pocketedIds.filter((id) => id.startsWith('b')).length;
    const pocketedAnyCoin = pocketedWhiteShot + pocketedBlackShot;
    const coinShotPts =
      pocketedWhiteShot * FREESTYLE_POINTS.white +
      pocketedBlackShot * FREESTYLE_POINTS.black;

    let queenStatus: QueenStatus = state.queenStatus;
    const wasPendingMine =
      (shooter === 0 && queenStatus === 'pending_0') ||
      (shooter === 1 && queenStatus === 'pending_1');

    let keepTurn = false;
    let eventText = '';
    let eventTone: 'neutral' | 'good' | 'bad' | 'queen' = 'neutral';
    let gained = 0;

    if (telemetry.pocketedStriker) {
      state.foulCount[shooter] += 1;
      dueCount[shooter] += 1;
      if (telemetry.pocketedQueen || wasPendingMine) {
        returnCoinToBoard(state.coins, 'queen');
        queenStatus = 'on_board';
      }
      // Return a pocketed black coin first (else white) for the foul
      let repaid = false;
      while (dueCount[shooter] > 0) {
        const returned =
          returnCoinToBoard(state.coins, 'black') ||
          returnCoinToBoard(state.coins, 'white');
        if (!returned) break;
        dueCount[shooter] -= 1;
        repaid = true;
      }
      // Deduct 10 pts on foul (clamped at 0)
      const penalty = Math.min(scores[shooter], 10);
      scores[shooter] -= penalty;
      // Still award any non-queen coins legitimately potted? In freestyle foul forfeits turn and gives penalty.
      keepTurn = false;
      eventTone = 'bad';
      eventText = repaid
        ? penalty > 0
          ? `Foul! −${penalty} pts & coin returned`
          : 'Foul! Striker potted — coin returned'
        : penalty > 0
        ? `Foul! Striker potted (−${penalty} pts)`
        : 'Foul! Striker potted — turn passes';
    } else if (telemetry.pocketedQueen) {
      if (pocketedAnyCoin > 0) {
        queenStatus = shooter === 0 ? 'covered_0' : 'covered_1';
        gained = coinShotPts + FREESTYLE_POINTS.queen;
        scores[shooter] += gained;
        keepTurn = true;
        eventText = `Queen covered! +${gained} pts`;
        eventTone = 'queen';
      } else {
        queenStatus = shooter === 0 ? 'pending_0' : 'pending_1';
        keepTurn = true;
        eventText = 'Queen potted! Cover with any coin for +50';
        eventTone = 'queen';
      }
    } else if (wasPendingMine) {
      if (pocketedAnyCoin > 0) {
        queenStatus = shooter === 0 ? 'covered_0' : 'covered_1';
        gained = coinShotPts + FREESTYLE_POINTS.queen;
        scores[shooter] += gained;
        keepTurn = true;
        eventText = `Queen covered! +${gained} pts`;
        eventTone = 'queen';
      } else {
        returnCoinToBoard(state.coins, 'queen');
        queenStatus = 'on_board';
        keepTurn = false;
        eventText = 'Cover missed — Queen returned to center';
        eventTone = 'bad';
      }
    } else if (pocketedAnyCoin > 0) {
      gained = coinShotPts;
      scores[shooter] += gained;
      keepTurn = true;
      eventText = `+${gained} pts — shoot again!`;
      eventTone = 'good';
    }

    const whitePocketed = state.coins.filter((c) => c.color === 'white' && c.pocketed).length;
    const blackPocketed = state.coins.filter((c) => c.color === 'black' && c.pocketed).length;
    const remainingCoins = state.coins.filter((c) => !c.pocketed).length;
    const boardCleared = remainingCoins === 0;

    let winner: PlayerSlot | 'draw' | null = null;
    let winReason: 'cleared' | null = null;

    if (scores[0] >= FREESTYLE_TARGET_SCORE && scores[0] >= scores[1]) {
      winner = 0;
      winReason = 'cleared';
      eventText = `Team White reaches ${scores[0]} pts — WINS!`;
      eventTone = 'good';
    } else if (scores[1] >= FREESTYLE_TARGET_SCORE) {
      winner = 1;
      winReason = 'cleared';
      eventText = `Team Black reaches ${scores[1]} pts — WINS!`;
      eventTone = 'good';
    } else if (boardCleared) {
      // Board cleared before anyone reached 250 → lead team takes board, next board continues cumulative score
      winner = scores[0] > scores[1] ? 0 : scores[1] > scores[0] ? 1 : 'draw';
      winReason = 'cleared';
      eventText =
        winner === 'draw'
          ? `Board cleared — tied ${scores[0]}–${scores[1]}! Next board`
          : `Board cleared — ${winner === 0 ? 'White' : 'Black'} leads ${scores[0]}–${scores[1]}`;
      eventTone = 'good';
    }

    const playerCount: 2 | 4 = state.playerCount ?? 2;
    const activeSeat: SeatIndex = state.activeSeat ?? shooter;
    const nextSeat: SeatIndex =
      winner !== null || keepTurn
        ? activeSeat
        : (((activeSeat + 1) % playerCount) as SeatIndex);
    const nextTurn: PlayerSlot =
      winner !== null ? shooter : keepTurn ? shooter : playerCount === 4 ? teamOfSeat(nextSeat) : opp;
    const nextSide = sideForSeat(nextSeat, playerCount);
    const nextPos = findClosestClearBaselinePos(0.5, nextSide, state.coins);

    state.queenStatus = queenStatus;
    state.pocketedWhite = whitePocketed;
    state.pocketedBlack = blackPocketed;
    state.turn = nextTurn;
    state.playerCount = playerCount;
    state.activeSeat = nextSeat;
    state.phase = winner !== null ? 'gameover' : 'aim';
    state.winner = winner;
    state.winReason = winReason;
    state.dueCount = dueCount;
    state.isBreakShot = false;
    state.matchScores = [scores[0], scores[1]];
    state.lastBoardBreakdown = null;
    state.shotCount += 1;
    state.striker = {
      x: nextPos.x,
      y: nextPos.y,
      vx: 0,
      vy: 0,
      pocketed: false,
    };

    if (eventText) {
      state.lastEvent = {
        text: eventText,
        player: shooter,
        tone: eventTone,
        id: Date.now() + state.shotCount,
      };
    }

    return state;
  }

  const shooter = state.turn;
  const opp: PlayerSlot = shooter === 0 ? 1 : 0;
  const shooterColor: 'white' | 'black' = shooter === 0 ? 'white' : 'black';
  const wasBreakShot = !!state.isBreakShot;
  const dueCount: [number, number] = state.dueCount ? [state.dueCount[0], state.dueCount[1]] : [0, 0];

  const pocketedOwn = telemetry.pocketedIds.filter((id) =>
    id.startsWith(shooterColor === 'white' ? 'w' : 'b')
  ).length;
  const pocketedOpp = telemetry.pocketedIds.filter((id) =>
    id.startsWith(shooterColor === 'white' ? 'b' : 'w')
  ).length;

  // How many of shooter's own coins were ALREADY pocketed BEFORE this shot?
  const ownPocketedNow = state.coins.filter((c) => c.color === shooterColor && c.pocketed).length;
  const ownPocketedBefore = Math.max(0, ownPocketedNow - pocketedOwn);
  const canClaimQueen = ownPocketedBefore >= 1 || pocketedOwn > 0;

  let queenStatus: QueenStatus = state.queenStatus;
  let keepTurn = false;
  let eventText = '';
  let eventTone: 'neutral' | 'good' | 'bad' | 'queen' = 'neutral';

  const wasPendingMine =
    (shooter === 0 && queenStatus === 'pending_0') ||
    (shooter === 1 && queenStatus === 'pending_1');

  // 1. Striker Foul Penalty (+1 Due)
  if (telemetry.pocketedStriker) {
    state.foulCount[shooter] += 1;
    dueCount[shooter] += 1;

    // Return Queen immediately if pocketed on a foul or pending cover
    if (telemetry.pocketedQueen || wasPendingMine) {
      returnCoinToBoard(state.coins, 'queen');
      queenStatus = 'on_board';
    }
    keepTurn = false;
    eventTone = 'bad';
  } else if (telemetry.pocketedQueen) {
    // 2. Red Queen pocketed without foul
    if (!canClaimQueen) {
      // Rule 5.1: Must have at least 1 own coin pocketed first!
      returnCoinToBoard(state.coins, 'queen');
      queenStatus = 'on_board';
      keepTurn = wasBreakShot && pocketedOpp > 0;
      eventText = 'Queen returned — pocket 1 own coin first';
      eventTone = 'queen';
    } else if (pocketedOwn > 0) {
      // Rule 5.5 / 5.6: Same-shot own coin covers the Queen immediately!
      queenStatus = shooter === 0 ? 'covered_0' : 'covered_1';
      keepTurn = true;
      eventText = 'Red Queen pocketed & covered!';
      eventTone = 'queen';
    } else {
      // Rule 5.2: Pending cover opportunity on next turn
      queenStatus = shooter === 0 ? 'pending_0' : 'pending_1';
      keepTurn = true;
      eventText = 'Queen potted! Cover it with your coin';
      eventTone = 'queen';
    }
  } else if (wasPendingMine) {
    // 3. Shooter had a pending Queen cover from the previous shot
    if (pocketedOwn > 0) {
      queenStatus = shooter === 0 ? 'covered_0' : 'covered_1';
      keepTurn = true;
      eventText = 'Red Queen covered!';
      eventTone = 'queen';
    } else {
      // Failed to cover → Queen returns to center
      returnCoinToBoard(state.coins, 'queen');
      queenStatus = 'on_board';
      keepTurn = false;
      eventText = 'Cover missed — Queen returned to center';
      eventTone = 'bad';
    }
  } else if (wasBreakShot && (pocketedOwn > 0 || pocketedOpp > 0)) {
    // 4. Break Shot rule (Rule 8.3): any coin potted keeps the turn
    keepTurn = true;
    eventText =
      pocketedOwn > 0
        ? 'Great break! Shoot again'
        : 'Coin potted on break — shoot again';
    eventTone = 'good';
  } else if (pocketedOwn > 0) {
    // 5. Own coin potted (even if opponent coin also potted — Rule 4.5!)
    keepTurn = true;
    eventText =
      pocketedOwn > 1
        ? `Great shot! Pocketed ${pocketedOwn} coins`
        : pocketedOpp > 0
        ? 'Own & opponent coin potted — shoot again!'
        : 'Pocketed your coin — shoot again!';
    eventTone = 'good';
  } else if (pocketedOpp > 0) {
    // 6. Opponent coin only → turn passes (Rule 4.4)
    keepTurn = false;
    eventText = 'Opponent coin potted — turn passes';
    eventTone = 'neutral';
  }

  // 7. Repay any pending Due coins owed by shooter (immediate or deferred from earlier foul!)
  let repaidDue = 0;
  while (dueCount[shooter] > 0) {
    const returned = returnCoinToBoard(state.coins, shooterColor);
    if (!returned) break;
    dueCount[shooter] -= 1;
    repaidDue += 1;
  }

  if (telemetry.pocketedStriker) {
    eventText =
      repaidDue > 0
        ? `Foul! Striker potted — ${repaidDue} Due coin returned`
        : `Foul! Striker potted — Due owed (${dueCount[shooter]})`;
  } else if (repaidDue > 0) {
    eventText = `${repaidDue} Due penalty coin returned to center`;
    if (eventTone === 'neutral') eventTone = 'bad';
  }

  // Recompute counts directly from coins array (single source of truth)
  let whitePocketed = state.coins.filter((c) => c.color === 'white' && c.pocketed).length;
  let blackPocketed = state.coins.filter((c) => c.color === 'black' && c.pocketed).length;

  // Rule 5.7 / 9.2: Cannot win by clearing all 9 coins while Queen is still undecided
  const queenDecided = queenStatus === 'covered_0' || queenStatus === 'covered_1';
  if (!queenDecided) {
    if (whitePocketed === 9 && shooter === 0) {
      returnCoinToBoard(state.coins, 'white');
      whitePocketed = 8;
      eventText = 'Pocket & cover the Red Queen before your last coin';
      eventTone = 'queen';
    }
    if (blackPocketed === 9 && shooter === 1) {
      returnCoinToBoard(state.coins, 'black');
      blackPocketed = 8;
      eventText = 'Pocket & cover the Red Queen before your last coin';
      eventTone = 'queen';
    }
  }

  // Rule 9: Check board victory (all 9 coins + Queen decided + 0 unpaid Due!)
  let winner: PlayerSlot | 'draw' | null = null;
  let winReason: 'cleared' | null = null;
  let lastBoardBreakdown: CarromState['lastBoardBreakdown'] = null;

  if (whitePocketed === 9 && queenDecided && dueCount[0] === 0) {
    winner = 0;
    winReason = 'cleared';
  } else if (blackPocketed === 9 && queenDecided && dueCount[1] === 0) {
    winner = 1;
    winReason = 'cleared';
  }

  if (winner === 0 || winner === 1) {
    const oppRemaining = winner === 0 ? 9 - blackPocketed : 9 - whitePocketed;
    const winnerCoveredQueen =
      (winner === 0 && queenStatus === 'covered_0') ||
      (winner === 1 && queenStatus === 'covered_1');
    const prevScore = currentMatchScores ? currentMatchScores[winner] : 0;
    const queenCappedAt21 = winnerCoveredQueen && prevScore >= 21;
    const queenBonus = winnerCoveredQueen && prevScore < 21 ? 3 : 0;
    const totalPoints = oppRemaining + queenBonus;

    lastBoardBreakdown = {
      winner,
      coinPoints: oppRemaining,
      queenBonus,
      queenCappedAt21,
      totalPoints,
    };
    eventText = `${winner === 0 ? 'White' : 'Black'} wins the board (+${totalPoints} pts)!`;
    eventTone = 'good';
  }

  const playerCount: 2 | 4 = state.playerCount ?? 2;
  const activeSeat: SeatIndex = state.activeSeat ?? shooter;
  const nextSeat: SeatIndex =
    winner !== null || keepTurn
      ? activeSeat
      : (((activeSeat + 1) % playerCount) as SeatIndex);
  const nextTurn: PlayerSlot =
    winner !== null ? shooter : keepTurn ? shooter : playerCount === 4 ? teamOfSeat(nextSeat) : opp;
  const nextSide = sideForSeat(nextSeat, playerCount);
  const nextPos = findClosestClearBaselinePos(0.5, nextSide, state.coins);

  state.queenStatus = queenStatus;
  state.pocketedWhite = whitePocketed;
  state.pocketedBlack = blackPocketed;
  state.turn = nextTurn;
  state.playerCount = playerCount;
  state.activeSeat = nextSeat;
  state.phase = winner !== null ? 'gameover' : 'aim';
  state.winner = winner;
  state.winReason = winReason;
  state.dueCount = dueCount;
  state.isBreakShot = false;
  state.lastBoardBreakdown = lastBoardBreakdown;
  state.shotCount += 1;
  state.striker = {
    x: nextPos.x,
    y: nextPos.y,
    vx: 0,
    vy: 0,
    pocketed: false,
  };

  if (eventText) {
    state.lastEvent = {
      text: eventText,
      player: shooter,
      tone: eventTone,
      id: Date.now() + state.shotCount,
    };
  }

  return state;
}

/**
 * Raycasts the striker along direction (dx, dy) to find the first coin impact point
 * for rendering a crisp aim guide and ghost collision circle.
 */
export function computeAimPreview(
  sx: number,
  sy: number,
  dirX: number,
  dirY: number,
  coins: ReadonlyArray<CarromCoin>
): {
  hitX: number;
  hitY: number;
  hitCoin: CarromCoin | null;
  deflectionX: number;
  deflectionY: number;
  bounceX: number;
  bounceY: number;
} {
  const len = Math.hypot(dirX, dirY);
  if (len < 1e-4) {
    return { hitX: sx, hitY: sy, hitCoin: null, deflectionX: 0, deflectionY: 0, bounceX: 0, bounceY: 0 };
  }
  const ux = dirX / len;
  const uy = dirY / len;

  // Distance to inner walls + remember which wall was struck for rebound preview
  let tBest = 1000;
  let hitWallAxis: 'x' | 'y' | null = null;
  if (ux > 0) {
    const t = (INNER_MAX - STRIKER_R - sx) / ux;
    if (t < tBest) {
      tBest = t;
      hitWallAxis = 'x';
    }
  }
  if (ux < 0) {
    const t = (INNER_MIN + STRIKER_R - sx) / ux;
    if (t < tBest) {
      tBest = t;
      hitWallAxis = 'x';
    }
  }
  if (uy > 0) {
    const t = (INNER_MAX - STRIKER_R - sy) / uy;
    if (t < tBest) {
      tBest = t;
      hitWallAxis = 'y';
    }
  }
  if (uy < 0) {
    const t = (INNER_MIN + STRIKER_R - sy) / uy;
    if (t < tBest) {
      tBest = t;
      hitWallAxis = 'y';
    }
  }

  let hitCoin: CarromCoin | null = null;
  const sumR = STRIKER_R + COIN_R;
  const sumRSq = sumR * sumR;

  for (const c of coins) {
    if (c.pocketed) continue;
    const fx = sx - c.x;
    const fy = sy - c.y;
    const b = 2 * (fx * ux + fy * uy);
    const k = fx * fx + fy * fy - sumRSq;
    const disc = b * b - 4 * k;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / 2;
    if (t > 2 && t < tBest) {
      tBest = t;
      hitCoin = c;
      hitWallAxis = null;
    }
  }

  const hitX = sx + ux * tBest;
  const hitY = sy + uy * tBest;

  let deflectionX = 0;
  let deflectionY = 0;
  if (hitCoin) {
    const nx = hitCoin.x - hitX;
    const ny = hitCoin.y - hitY;
    const nLen = Math.hypot(nx, ny) || 1;
    deflectionX = nx / nLen;
    deflectionY = ny / nLen;
  }

  const bounceX = hitWallAxis === 'x' ? -ux : hitWallAxis === 'y' ? ux : 0;
  const bounceY = hitWallAxis === 'y' ? -uy : hitWallAxis === 'x' ? uy : 0;

  return { hitX, hitY, hitCoin, deflectionX, deflectionY, bounceX, bounceY };
}
