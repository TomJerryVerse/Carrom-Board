import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { CarromState, PlayerSlot } from '../../types/game';
import {
  BASELINE_MAX_X,
  BASELINE_MIN_X,
  BOARD_SIZE,
  CENTER,
  COIN_R,
  FRAME,
  INNER_MAX,
  INNER_MIN,
  MAX_SHOT_SPEED,
  MIN_SHOT_SPEED,
  POCKETS,
  POCKET_R,
  STRIKER_R,
  baselineXToNorm,
  baselineYForSlot,
  cloneCarromState,
  computeAimPreview,
  findClosestClearBaselineX,
  isStrikerSpotClear,
  stepCarromPhysics,
  xNormToBaselineX,
  type ShotTelemetry,
} from './physics';
import { sound } from '../../utils/sound';

interface CarromBoardProps {
  state: CarromState;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  flipForP2: boolean;
  pendingShot: {
    shotId: number;
    sx: number;
    sy: number;
    vx: number;
    vy: number;
    turn: PlayerSlot;
    isBotPreview?: boolean;
  } | null;
  strikerPreviewXNorm: number | null;
  onStrikerMove: (xNorm: number) => void;
  onShoot: (sx: number, sy: number, vx: number, vy: number) => void;
  onShotSettled: (finalState: CarromState, telemetry: ShotTelemetry, shotId: number) => void;
}

export const CarromBoard: React.FC<CarromBoardProps> = ({
  state,
  canInteract,
  mySlot,
  flipForP2,
  pendingShot,
  strikerPreviewXNorm,
  onStrikerMove,
  onShoot,
  onShotSettled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simStateRef = useRef<CarromState>(cloneCarromState(state));
  const rafRef = useRef<number | null>(null);
  const lastShotHandledRef = useRef<number>(0);
  const animShotRef = useRef<{
    active: boolean;
    shotId: number;
    telemetry: ShotTelemetry;
    lastTime: number;
  }>({
    active: false,
    shotId: 0,
    telemetry: {
      pocketedIds: [],
      hadCollision: false,
      maxHitIntensity: 0,
      maxWallIntensity: 0,
      pocketedQueen: false,
      pocketedStriker: false,
    },
    lastTime: 0,
  });

  const dragRef = useRef<{
    active: boolean;
    mode: 'aim' | null;
    pullX: number;
    pullY: number;
  }>({
    active: false,
    mode: null,
    pullX: 0,
    pullY: 0,
  });

  const botAimRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null);
  const botPreviewTimerRef = useRef<number | null>(null);
  const stateRef = useRef<CarromState>(state);
  stateRef.current = state;

  const [sliderNorm, setSliderNorm] = useState<number>(() =>
    baselineXToNorm(state.striker.x)
  );
  const [powerPct, setPowerPct] = useState<number>(0);

  const isFlipped = flipForP2 && mySlot === 1;

  // Keep local visual state synchronized whenever authoritative state updates and no local shot is mid-flight
  useEffect(() => {
    if (!animShotRef.current.active) {
      simStateRef.current = cloneCarromState(state);
      setSliderNorm(baselineXToNorm(state.striker.x));
    }
  }, [state]);

  // Reflect remote striker preview along active baseline
  useEffect(() => {
    if (strikerPreviewXNorm !== null && !animShotRef.current.active && state.phase === 'aim') {
      const targetX = findClosestClearBaselineX(
        xNormToBaselineX(strikerPreviewXNorm),
        state.turn,
        simStateRef.current.coins
      );
      simStateRef.current.striker.x = targetX;
      simStateRef.current.striker.y = baselineYForSlot(state.turn);
      setSliderNorm(baselineXToNorm(targetX));
    }
  }, [strikerPreviewXNorm, state.phase, state.turn]);

  // Draw the entire high-DPI rosewood & birch Carrom Board
  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const targetPx = Math.max(240, Math.round(rect.width * dpr));
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const scale = canvas.width / BOARD_SIZE;
    ctx.scale(scale, scale);

    if (isFlipped) {
      ctx.translate(BOARD_SIZE, BOARD_SIZE);
      ctx.rotate(Math.PI);
    }

    // 1. Outer rosewood frame
    const frameGrad = ctx.createLinearGradient(0, 0, BOARD_SIZE, BOARD_SIZE);
    frameGrad.addColorStop(0, '#5a2e18');
    frameGrad.addColorStop(0.5, '#3d1d0f');
    frameGrad.addColorStop(1, '#2a1309');
    ctx.fillStyle = frameGrad;
    ctx.beginPath();
    ctx.roundRect(0, 0, BOARD_SIZE, BOARD_SIZE, 26);
    ctx.fill();

    // Inner bevel gold hairline
    ctx.strokeStyle = 'rgba(232, 184, 56, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(FRAME - 2, FRAME - 2, INNER_MAX - INNER_MIN + 4, INNER_MAX - INNER_MIN + 4, 12);
    ctx.stroke();

    // 2. Smooth birch/maple playing surface
    const surfaceGrad = ctx.createRadialGradient(CENTER, CENTER, 40, CENTER, CENTER, 430);
    surfaceGrad.addColorStop(0, '#f4e0b8');
    surfaceGrad.addColorStop(0.65, '#e8ca94');
    surfaceGrad.addColorStop(1, '#d3ad71');
    ctx.fillStyle = surfaceGrad;
    ctx.beginPath();
    ctx.roundRect(INNER_MIN, INNER_MIN, INNER_MAX - INNER_MIN, INNER_MAX - INNER_MIN, 10);
    ctx.fill();

    // Subtle wood grain lines
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(INNER_MIN, INNER_MIN, INNER_MAX - INNER_MIN, INNER_MAX - INNER_MIN, 10);
    ctx.clip();
    ctx.strokeStyle = 'rgba(130, 82, 34, 0.055)';
    ctx.lineWidth = 2;
    for (let y = INNER_MIN + 8; y < INNER_MAX; y += 16) {
      ctx.beginPath();
      ctx.moveTo(INNER_MIN, y);
      ctx.bezierCurveTo(
        CENTER - 80,
        y + ((y % 32 === 0 ? 1 : -1) * 4),
        CENTER + 80,
        y - ((y % 32 === 0 ? 1 : -1) * 4),
        INNER_MAX,
        y
      );
      ctx.stroke();
    }
    ctx.restore();

    // 3. Corner pockets with subtle recessed depth
    for (const p of POCKETS) {
      const pGrad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, POCKET_R + 4);
      pGrad.addColorStop(0, '#090909');
      pGrad.addColorStop(0.75, '#19130f');
      pGrad.addColorStop(1, '#50341e');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 224, 178, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_R + 1, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Classic geometric Carrom center compass & star
    ctx.save();
    ctx.translate(CENTER, CENTER);

    ctx.strokeStyle = '#7c211d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#241c17';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 81, 0, Math.PI * 2);
    ctx.stroke();

    // 8-point compass star petals
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.moveTo(0, -80);
      ctx.lineTo(13, -24);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 30, 26, 0.75)' : 'rgba(34, 26, 20, 0.72)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, -80);
      ctx.lineTo(-13, -24);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 240, 205, 0.35)';
      ctx.fill();
      ctx.restore();
    }

    // Center red circle for the Queen
    ctx.fillStyle = '#c8322c';
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. Four diagonal corner arrows
    const arrowCorners = [
      { sx: INNER_MIN + 150, sy: INNER_MIN + 150, ex: INNER_MIN + 56, ey: INNER_MIN + 56 },
      { sx: INNER_MAX - 150, sy: INNER_MIN + 150, ex: INNER_MAX - 56, ey: INNER_MIN + 56 },
      { sx: INNER_MIN + 150, sy: INNER_MAX - 150, ex: INNER_MIN + 56, ey: INNER_MAX - 56 },
      { sx: INNER_MAX - 150, sy: INNER_MAX - 150, ex: INNER_MAX - 56, ey: INNER_MAX - 56 },
    ];
    for (const a of arrowCorners) {
      ctx.strokeStyle = '#2c221b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(a.ex, a.ey);
      ctx.stroke();

      // Arrow head pointing toward pocket
      const ang = Math.atan2(a.ey - a.sy, a.ex - a.sx);
      ctx.fillStyle = '#2c221b';
      ctx.beginPath();
      ctx.moveTo(a.ex, a.ey);
      ctx.lineTo(a.ex - Math.cos(ang - 0.35) * 14, a.ey - Math.sin(ang - 0.35) * 14);
      ctx.lineTo(a.ex - Math.cos(ang + 0.35) * 14, a.ey - Math.sin(ang + 0.35) * 14);
      ctx.closePath();
      ctx.fill();

      // Decorative arc near base
      ctx.strokeStyle = '#7c211d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(a.sx, a.sy, 22, ang - Math.PI * 0.75, ang + Math.PI * 0.75);
      ctx.stroke();
    }

    // 6. Double baselines on all 4 sides with red end circles
    const drawBaseline = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      isHorizontal: boolean,
      isActive: boolean
    ) => {
      const halfGap = 15;
      if (isActive) {
        ctx.fillStyle = 'rgba(52, 199, 123, 0.16)';
        if (isHorizontal) {
          ctx.beginPath();
          ctx.roundRect(x1 - 16, y1 - halfGap - 4, x2 - x1 + 32, halfGap * 2 + 8, 18);
          ctx.fill();
        }
      }

      ctx.strokeStyle = isActive ? '#157347' : '#2c221b';
      ctx.lineWidth = isActive ? 2.6 : 1.9;
      ctx.beginPath();
      if (isHorizontal) {
        ctx.moveTo(x1, y1 - halfGap);
        ctx.lineTo(x2, y2 - halfGap);
        ctx.moveTo(x1, y1 + halfGap);
        ctx.lineTo(x2, y2 + halfGap);
      } else {
        ctx.moveTo(x1 - halfGap, y1);
        ctx.lineTo(x2 - halfGap, y2);
        ctx.moveTo(x1 + halfGap, y1);
        ctx.lineTo(x2 + halfGap, y2);
      }
      ctx.stroke();

      // End circles
      const ends = [
        [x1, y1],
        [x2, y2],
      ];
      for (const [ex, ey] of ends) {
        ctx.fillStyle = '#c8322c';
        ctx.strokeStyle = '#241a13';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, halfGap, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f3e1bc';
        ctx.beginPath();
        ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const currentTurn = simStateRef.current.turn;
    const isAimPhase = simStateRef.current.phase === 'aim' && !animShotRef.current.active;
    drawBaseline(BASELINE_MIN_X, INNER_MAX - 92, BASELINE_MAX_X, INNER_MAX - 92, true, isAimPhase && currentTurn === 0);
    drawBaseline(BASELINE_MIN_X, INNER_MIN + 92, BASELINE_MAX_X, INNER_MIN + 92, true, isAimPhase && currentTurn === 1);
    drawBaseline(INNER_MIN + 92, BASELINE_MIN_X, INNER_MIN + 92, BASELINE_MAX_X, false, false);
    drawBaseline(INNER_MAX - 92, BASELINE_MIN_X, INNER_MAX - 92, BASELINE_MAX_X, false, false);

    // 7. Coins (turned wood concentric discs)
    const drawDisc = (
      x: number,
      y: number,
      r: number,
      type: 'white' | 'black' | 'queen' | 'striker',
      highlightClearError = false
    ) => {
      // Soft contact shadow
      ctx.fillStyle = 'rgba(28, 14, 4, 0.36)';
      ctx.beginPath();
      ctx.arc(x + 2, y + 3.2, r, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.1, x, y, r);
      if (type === 'white') {
        grad.addColorStop(0, '#fffdf6');
        grad.addColorStop(0.65, '#f0dfb4');
        grad.addColorStop(1, '#bfa163');
      } else if (type === 'black') {
        grad.addColorStop(0, '#626367');
        grad.addColorStop(0.55, '#2b2b2e');
        grad.addColorStop(1, '#111113');
      } else if (type === 'queen') {
        grad.addColorStop(0, '#ff8d85');
        grad.addColorStop(0.5, '#cf2929');
        grad.addColorStop(1, '#6f0f0f');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, '#f2e8c9');
        grad.addColorStop(0.78, '#d4af37');
        grad.addColorStop(1, '#846519');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = highlightClearError
        ? '#ef4444'
        : type === 'white'
        ? '#7e6330'
        : type === 'black'
        ? '#0a0a0c'
        : type === 'queen'
        ? '#4d0808'
        : '#5a4310';
      ctx.lineWidth = highlightClearError ? 3.5 : type === 'striker' ? 2.5 : 1.6;
      ctx.stroke();

      // Concentric lathe rings
      ctx.strokeStyle =
        type === 'white'
          ? 'rgba(120, 90, 35, 0.35)'
          : type === 'black'
          ? 'rgba(220, 220, 225, 0.25)'
          : type === 'queen'
          ? 'rgba(255, 220, 140, 0.5)'
          : 'rgba(90, 67, 16, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      if (type === 'striker') {
        // Brass inner star emblem
        ctx.beginPath();
        ctx.arc(x, y, r * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(202, 138, 4, 0.35)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(90, 67, 16, 0.5)';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    const sim = simStateRef.current;
    for (const c of sim.coins) {
      if (c.pocketed) continue;
      drawDisc(c.x, c.y, COIN_R, c.color);
    }

    // 8. Aiming line & slingshot power guide (player drag OR bot preview)
    const activeAim = dragRef.current.active
      ? {
          sx: sim.striker.x,
          sy: sim.striker.y,
          vx: (sim.striker.x - dragRef.current.pullX) * 7.8,
          vy: (sim.striker.y - dragRef.current.pullY) * 7.8,
        }
      : botAimRef.current;

    if (activeAim && !sim.striker.pocketed) {
      const speed = Math.min(MAX_SHOT_SPEED, Math.hypot(activeAim.vx, activeAim.vy));
      const ratio = Math.max(0, Math.min(1, speed / MAX_SHOT_SPEED));

      if (speed >= MIN_SHOT_SPEED) {
        const preview = computeAimPreview(
          activeAim.sx,
          activeAim.sy,
          activeAim.vx,
          activeAim.vy,
          sim.coins
        );

        // Dashed forward raycast line
        ctx.save();
        ctx.strokeStyle = ratio > 0.78 ? '#dc2626' : ratio > 0.45 ? '#d97706' : '#15803d';
        ctx.lineWidth = 2.8;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(activeAim.sx, activeAim.sy);
        ctx.lineTo(preview.hitX, preview.hitY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Ghost impact circle
        ctx.strokeStyle = 'rgba(20, 20, 20, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(preview.hitX, preview.hitY, STRIKER_R, 0, Math.PI * 2);
        ctx.stroke();

        // Target coin expected direction stub
        if (preview.hitCoin) {
          ctx.strokeStyle = 'rgba(20, 20, 20, 0.65)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(preview.hitCoin.x, preview.hitCoin.y);
          ctx.lineTo(
            preview.hitCoin.x + preview.deflectionX * 56,
            preview.hitCoin.y + preview.deflectionY * 56
          );
          ctx.stroke();
        }

        // Power ring around striker
        const ringColor = ratio > 0.78 ? '#ef4444' : ratio > 0.45 ? '#f59e0b' : '#22c55e';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          activeAim.sx,
          activeAim.sy,
          STRIKER_R + 6 + ratio * 16,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // Draw pullback band during player drag
      if (dragRef.current.active) {
        ctx.strokeStyle = 'rgba(60, 40, 20, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(activeAim.sx, activeAim.sy);
        ctx.lineTo(dragRef.current.pullX, dragRef.current.pullY);
        ctx.stroke();

        ctx.fillStyle = '#e8b838';
        ctx.strokeStyle = '#3d2508';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dragRef.current.pullX, dragRef.current.pullY, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 9. Striker
    if (!sim.striker.pocketed) {
      const clear =
        animShotRef.current.active ||
        isStrikerSpotClear(sim.striker.x, sim.striker.y, sim.coins);
      drawDisc(sim.striker.x, sim.striker.y, STRIKER_R, 'striker', !clear);
    }

    ctx.restore();
  }, [isFlipped]);

  // Initial & reactive redraw
  useEffect(() => {
    drawBoard();
  }, [drawBoard, state, strikerPreviewXNorm]);

  // Resize observer keeps canvas sharp on phones & orientation flips
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => drawBoard());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawBoard]);

  // Launch a physics shot animation when pendingShot updates
  useEffect(() => {
    if (!pendingShot || pendingShot.shotId === lastShotHandledRef.current) return;
    lastShotHandledRef.current = pendingShot.shotId;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const startPhysics = () => {
      botAimRef.current = null;
      const sim = cloneCarromState(stateRef.current);
      sim.turn = pendingShot.turn;
      sim.phase = 'moving';
      sim.striker.x = pendingShot.sx;
      sim.striker.y = pendingShot.sy;
      sim.striker.vx = pendingShot.vx;
      sim.striker.vy = pendingShot.vy;
      sim.striker.pocketed = false;
      simStateRef.current = sim;

      const telemetry: ShotTelemetry = {
        pocketedIds: [],
        hadCollision: false,
        maxHitIntensity: 0,
        maxWallIntensity: 0,
        pocketedQueen: false,
        pocketedStriker: false,
      };

      animShotRef.current = {
        active: true,
        shotId: pendingShot.shotId,
        telemetry,
        lastTime: performance.now(),
      };

      sound.playCarromHit(Math.min(1, Math.hypot(pendingShot.vx, pendingShot.vy) / MAX_SHOT_SPEED));

      const loop = (now: number) => {
        if (!animShotRef.current.active) return;
        const dt = (now - animShotRef.current.lastTime) / 1000;
        animShotRef.current.lastTime = now;

        const stopped = stepCarromPhysics(
          simStateRef.current,
          dt,
          animShotRef.current.telemetry,
          {
            onCoinHit: (intensity) => {
              if (intensity > 0.14) sound.playCarromHit(intensity);
            },
            onWallHit: (intensity) => {
              if (intensity > 0.18) sound.playCarromWall(intensity);
            },
            onPocket: (color) => {
              if (color === 'striker') sound.playFoul();
              else sound.playPocket(color === 'queen');
            },
          }
        );

        drawBoard();

        if (stopped) {
          animShotRef.current.active = false;
          rafRef.current = null;
          onShotSettled(
            cloneCarromState(simStateRef.current),
            { ...animShotRef.current.telemetry },
            pendingShot.shotId
          );
          return;
        }

        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    };

    if (pendingShot.isBotPreview) {
      if (botPreviewTimerRef.current !== null) {
        window.clearTimeout(botPreviewTimerRef.current);
      }
      // Brief visual lineup so the player watches the bot aim before striking
      simStateRef.current.striker.x = pendingShot.sx;
      simStateRef.current.striker.y = pendingShot.sy;
      botAimRef.current = {
        sx: pendingShot.sx,
        sy: pendingShot.sy,
        vx: pendingShot.vx,
        vy: pendingShot.vy,
      };
      drawBoard();
      botPreviewTimerRef.current = window.setTimeout(() => {
        botPreviewTimerRef.current = null;
        startPhysics();
      }, 520);
      return;
    }

    startPhysics();
  }, [pendingShot, drawBoard, onShotSettled]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (botPreviewTimerRef.current !== null) window.clearTimeout(botPreviewTimerRef.current);
      animShotRef.current.active = false;
    };
  }, []);

  // Convert pointer event to logical 700x700 board coords
  const eventToBoard = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: CENTER, y: CENTER };
    const rect = canvas.getBoundingClientRect();
    let x = ((e.clientX - rect.left) / rect.width) * BOARD_SIZE;
    let y = ((e.clientY - rect.top) / rect.height) * BOARD_SIZE;
    if (isFlipped) {
      x = BOARD_SIZE - x;
      y = BOARD_SIZE - y;
    }
    return { x, y };
  };

  const canAimNow =
    canInteract &&
    state.phase === 'aim' &&
    state.winner === null &&
    !animShotRef.current.active &&
    (mySlot === null || state.turn === mySlot);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canAimNow) return;
    const pt = eventToBoard(e);
    const s = simStateRef.current.striker;
    const dist = Math.hypot(pt.x - s.x, pt.y - s.y);

    // Allow grabbing near the striker (generous touch radius for phones)
    if (dist <= 62) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        active: true,
        mode: 'aim',
        pullX: pt.x,
        pullY: pt.y,
      };
      setPowerPct(0);
      drawBoard();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const pt = eventToBoard(e);
    const s = simStateRef.current.striker;
    const dx = pt.x - s.x;
    const dy = pt.y - s.y;
    const dist = Math.hypot(dx, dy);
    const maxPull = MAX_SHOT_SPEED / 7.8;

    if (dist > maxPull) {
      dragRef.current.pullX = s.x + (dx / dist) * maxPull;
      dragRef.current.pullY = s.y + (dy / dist) * maxPull;
    } else {
      dragRef.current.pullX = pt.x;
      dragRef.current.pullY = pt.y;
    }

    const spd = Math.hypot(s.x - dragRef.current.pullX, s.y - dragRef.current.pullY) * 7.8;
    setPowerPct(Math.round(Math.min(100, (spd / MAX_SHOT_SPEED) * 100)));
    drawBoard();
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    const s = simStateRef.current.striker;
    const pullX = dragRef.current.pullX;
    const pullY = dragRef.current.pullY;
    dragRef.current.active = false;
    setPowerPct(0);

    let vx = (s.x - pullX) * 7.8;
    let vy = (s.y - pullY) * 7.8;
    const spd = Math.hypot(vx, vy);

    if (spd < MIN_SHOT_SPEED) {
      drawBoard();
      return;
    }

    if (!isStrikerSpotClear(s.x, s.y, simStateRef.current.coins)) {
      sound.playFoul();
      drawBoard();
      return;
    }

    if (spd > MAX_SHOT_SPEED) {
      const k = MAX_SHOT_SPEED / spd;
      vx *= k;
      vy *= k;
    }

    drawBoard();
    onShoot(s.x, s.y, vx, vy);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canAimNow) return;
    const rawNorm = parseFloat(e.target.value);
    const norm = isFlipped ? 1 - rawNorm : rawNorm;
    const targetX = xNormToBaselineX(norm);
    const y = baselineYForSlot(state.turn);
    const clearX = findClosestClearBaselineX(targetX, state.turn, simStateRef.current.coins);
    simStateRef.current.striker.x = clearX;
    simStateRef.current.striker.y = y;
    const finalNorm = baselineXToNorm(clearX);
    setSliderNorm(finalNorm);
    drawBoard();
    onStrikerMove(finalNorm);
  };

  const queenText =
    state.queenStatus === 'on_board'
      ? 'Queen: On board'
      : state.queenStatus === 'pending_0'
      ? 'Queen: Seat 1 must cover'
      : state.queenStatus === 'pending_1'
      ? 'Queen: Seat 2 must cover'
      : state.queenStatus === 'covered_0'
      ? 'Queen: Seat 1'
      : 'Queen: Seat 2';

  const displaySliderVal = isFlipped ? 1 - sliderNorm : sliderNorm;

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-1.5 sm:gap-2">
      {/* Compact Queen + pocket counter strip */}
      <div className="font-f4t flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-xs text-[#d6e4dc] tabular-nums">
        <span>White potted: {state.pocketedWhite}/9</span>
        <span aria-hidden="true" className="text-[#4a806f]">·</span>
        <span>Black potted: {state.pocketedBlack}/9</span>
        <span aria-hidden="true" className="text-[#4a806f]">·</span>
        <span className={state.queenStatus.startsWith('pending') ? 'text-[#e8b838] font-bold' : ''}>
          {queenText}
        </span>
      </div>

      {/* Board Canvas */}
      <div className="relative h-full max-h-[470px] w-auto max-w-full aspect-square compact-board-wrap rounded-[24px] shadow-[0_20px_44px_rgba(0,0,0,0.5)] overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full block touch-none select-none ${
            canAimNow ? 'cursor-crosshair' : 'cursor-default'
          }`}
          aria-label="Carrom board canvas"
        />
      </div>

      {/* Baseline striker slider + power hint */}
      <div className="w-full max-w-[390px] px-2 flex flex-col gap-0.5">
        <div className="flex items-center gap-2.5">
          <span className="font-f4t text-[11px] font-semibold text-[#b4cabf] whitespace-nowrap shrink-0">
            Position
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={displaySliderVal}
            onChange={handleSliderChange}
            disabled={!canAimNow}
            aria-label="Slide striker along baseline"
            className="carrom-slider disabled:opacity-45"
          />
          <span className="font-f4t text-[11px] font-bold text-[#e8b838] tabular-nums w-9 text-right shrink-0">
            {powerPct > 0 ? `${powerPct}%` : '--'}
          </span>
        </div>
        <p className="font-f4t text-[11px] sm:text-xs text-[#b9cfc4] text-center compact-hide-landscape">
          {canAimNow
            ? 'Slide striker on the bar, then pull back from the striker to aim & release'
            : animShotRef.current.active || state.phase === 'moving'
            ? 'Shot in progress...'
            : 'Waiting for opponent to shoot'}
        </p>
      </div>
    </div>
  );
};
