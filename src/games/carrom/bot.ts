import type { BotDifficulty, CarromState, PlayerSlot } from '../../types/game';
import {
  BASELINE_MAX_X,
  BASELINE_MIN_X,
  COIN_R,
  MAX_SHOT_SPEED,
  POCKETS,
  STRIKER_R,
  baselineYForSlot,
  isStrikerSpotClear,
} from './physics';

export interface CarromShotVector {
  sx: number;
  sy: number;
  vx: number;
  vy: number;
}

function segmentBlocked(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  coins: CarromState['coins'],
  ignoreId: string,
  clearance: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return false;

  for (const c of coins) {
    if (c.pocketed || c.id === ignoreId) continue;
    const t = Math.max(0, Math.min(1, ((c.x - x1) * dx + (c.y - y1) * dy) / lenSq));
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    const dist = Math.hypot(c.x - px, c.y - py);
    if (dist < clearance) return true;
  }
  return false;
}

export function chooseCarromBotShot(
  state: CarromState,
  botSlot: PlayerSlot,
  difficulty: BotDifficulty = 'medium'
): CarromShotVector {
  const sy = baselineYForSlot(botSlot);
  const myColor = botSlot === 0 ? 'white' : 'black';
  const needCoverQueen =
    (botSlot === 0 && state.queenStatus === 'pending_0') ||
    (botSlot === 1 && state.queenStatus === 'pending_1');
  const myRemaining = state.coins.filter((c) => !c.pocketed && c.color === myColor);
  const queen = state.coins.find((c) => c.color === 'queen' && !c.pocketed);

  // Prioritize Queen when board allows & not blocked; otherwise own coins
  const targets = needCoverQueen
    ? myRemaining
    : queen && myRemaining.length <= 2
    ? [queen, ...myRemaining]
    : queen
    ? [...myRemaining, queen]
    : myRemaining;

  let bestScore = -Infinity;
  let bestShot: CarromShotVector | null = null;

  const sampleStep = difficulty === 'hard' ? 18 : 28;
  const sampleXs: number[] = [];
  for (let x = BASELINE_MIN_X; x <= BASELINE_MAX_X; x += sampleStep) {
    if (isStrikerSpotClear(x, sy, state.coins)) sampleXs.push(x);
  }
  if (sampleXs.length === 0) {
    sampleXs.push(state.striker.x);
  }

  for (const target of targets) {
    for (const pocket of POCKETS) {
      const pvx = pocket.x - target.x;
      const pvy = pocket.y - target.y;
      const pDist = Math.hypot(pvx, pvy);
      if (pDist < 10) continue;

      // Coin-to-pocket path blocked?
      if (segmentBlocked(target.x, target.y, pocket.x, pocket.y, state.coins, target.id, COIN_R * 1.95)) {
        continue;
      }

      const pux = pvx / pDist;
      const puy = pvy / pDist;

      // Ideal ghost striker center behind the coin along coin->pocket vector
      const gx = target.x - pux * (COIN_R + STRIKER_R);
      const gy = target.y - puy * (COIN_R + STRIKER_R);

      for (const sx of sampleXs) {
        const svx = gx - sx;
        const svy = gy - sy;
        const sDist = Math.hypot(svx, svy);
        if (sDist < 22) continue;

        const sux = svx / sDist;
        const suy = svy / sDist;

        // Cut angle alignment (1 = straight in, 0 = impossible 90 deg)
        const dot = sux * pux + suy * puy;
        if (dot < 0.25) continue;

        // Striker-to-ghost path blocked?
        if (segmentBlocked(sx, sy, gx, gy, state.coins, target.id, COIN_R + STRIKER_R * 0.85)) {
          continue;
        }

        // Strongly avoid shooting toward own side if it could scratch easily
        let score =
          dot * 120 -
          pDist * 0.14 -
          sDist * 0.08 +
          (target.color === 'queen' ? 28 : 0);

        // Prefer forward shots away from bot's own pockets slightly
        if (botSlot === 1 && suy > 0.2) score += 20;
        if (botSlot === 0 && suy < -0.2) score += 20;

        if (score > bestScore) {
          bestScore = score;
          const powerRatio = Math.min(
            0.94,
            Math.max(0.46, (sDist + pDist * 1.1) / 860)
          );
          const speed = MAX_SHOT_SPEED * powerRatio;
          bestShot = {
            sx,
            sy,
            vx: sux * speed,
            vy: suy * speed,
          };
        }
      }
    }
  }

  // Fallback: hit closest target coin cleanly
  if (!bestShot) {
    const fallbackTarget = targets[0] ?? state.coins.find((c) => !c.pocketed);
    const sx = sampleXs[Math.floor(sampleXs.length / 2)];
    if (fallbackTarget) {
      const dx = fallbackTarget.x - sx;
      const dy = fallbackTarget.y - sy;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = MAX_SHOT_SPEED * 0.68;
      bestShot = { sx, sy, vx: (dx / dist) * speed, vy: (dy / dist) * speed };
    } else {
      bestShot = { sx, sy, vx: 0, vy: botSlot === 1 ? 820 : -820 };
    }
  }

  // Add slight natural imperfection based on difficulty
  const jitter =
    difficulty === 'easy' ? 0.13 : difficulty === 'medium' ? 0.048 : 0.014;
  const angle = Math.atan2(bestShot.vy, bestShot.vx) + (Math.random() - 0.5) * jitter * 2;
  const speed = Math.hypot(bestShot.vx, bestShot.vy) * (1 + (Math.random() - 0.5) * jitter);

  return {
    sx: bestShot.sx,
    sy: bestShot.sy,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}
