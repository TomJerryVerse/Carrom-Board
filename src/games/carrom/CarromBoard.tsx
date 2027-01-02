import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import {
  teamOfSeat,
  type CarromCoin,
  type CarromState,
  type PlayerSlot,
  type SeatIndex,
  type SeatInfo,
} from '../../types/game';
import { F4TAvatar, F4TName } from '../../components/F4TIdentity';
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
  cloneCarromState,
  computeAimPreview,
  findClosestClearBaselinePos,
  isStrikerSpotClear,
  normFromBaselinePoint,
  sideForSeat,
  stepCarromPhysics,
  type ShotTelemetry,
} from './physics';
import { sound } from '../../utils/sound';
import { haptic } from '../../utils/haptics';
import {
  CARROM_STRIKERS,
  getCarromBoardTheme,
  getCarromCoinTheme,
  getCarromStriker,
  type CarromBoardThemeId,
  type CarromCoinThemeId,
  type CarromStrikerId,
} from '../../config/themes';

interface PocketDropAnim {
  color: CarromCoin['color'] | 'striker';
  startX: number;
  startY: number;
  pocketX: number;
  pocketY: number;
  startMs: number;
  durationMs: number;
}

interface CarromBoardProps {
  state: CarromState;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  mySeat?: SeatIndex | null;
  seats?: SeatInfo[];
  inFree4Talk?: boolean;
  meId?: string | null;
  matchScores?: [number, number];
  boardNumber?: number;
  matchMode?: 'match25' | 'single';
  turnSecondsLeft?: number | null;
  turnTimerTotal?: number;
  aimGuideEnabled?: boolean;
  strikerId?: CarromStrikerId;
  onStrikerChange?: (id: CarromStrikerId) => void;
  flipForP2: boolean;
  boardThemeId?: CarromBoardThemeId;
  coinThemeId?: CarromCoinThemeId;
  pendingShot: {
    shotId: number;
    sx: number;
    sy: number;
    vx: number;
    vy: number;
    turn: PlayerSlot;
    activeSeat?: SeatIndex;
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
  mySeat = null,
  seats = [],
  inFree4Talk = false,
  meId = null,
  matchScores = [0, 0],
  boardNumber = 1,
  matchMode = 'match25',
  turnSecondsLeft = null,
  turnTimerTotal = 30,
  aimGuideEnabled = true,
  strikerId = 'classic',
  onStrikerChange,
  flipForP2,
  boardThemeId = 'classic',
  coinThemeId = 'classic',
  pendingShot,
  strikerPreviewXNorm,
  onStrikerMove,
  onShoot,
  onShotSettled,
}) => {
  const boardTheme = getCarromBoardTheme(boardThemeId);
  const coinTheme = getCarromCoinTheme(coinThemeId);
  const strikerProfile = getCarromStriker(strikerId);
  const effectiveMaxSpeed = MAX_SHOT_SPEED * strikerProfile.powerMultiplier;
  const pullScale = 7.8 * strikerProfile.powerMultiplier;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simStateRef = useRef<CarromState>(cloneCarromState(state));
  const rafRef = useRef<number | null>(null);
  const lastShotHandledRef = useRef<number>(0);
  const pocketAnimsRef = useRef<PocketDropAnim[]>([]);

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

  // Anywhere-drag slingshot: tracks vector relative to anchor point so thumbs never hide the striker
  const dragRef = useRef<{
    active: boolean;
    anchorX: number;
    anchorY: number;
    curX: number;
    curY: number;
  }>({
    active: false,
    anchorX: 0,
    anchorY: 0,
    curX: 0,
    curY: 0,
  });

  const botAimRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null);
  const botPreviewTimerRef = useRef<number | null>(null);
  const stateRef = useRef<CarromState>(state);
  stateRef.current = state;

  const playerCount: 2 | 4 = state.playerCount ?? 2;
  const activeSeat: SeatIndex = state.activeSeat ?? state.turn;
  const activeSide = sideForSeat(activeSeat, playerCount);

  const [sliderNorm, setSliderNorm] = useState<number>(() =>
    normFromBaselinePoint(state.striker.x, state.striker.y, sideForSeat(state.activeSeat ?? state.turn, state.playerCount ?? 2))
  );
  const [powerPct, setPowerPct] = useState<number>(0);
  const [aimingCancelZone, setAimingCancelZone] = useState<boolean>(false);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);

  const isFlipped = playerCount === 2 && flipForP2 && mySlot === 1;

  // Reset shot dedupe on fresh matches (e.g., after Host reload or rematch)
  useEffect(() => {
    if (state.shotCount === 0 && state.shotId === 0) {
      lastShotHandledRef.current = 0;
    }
  }, [state.shotCount, state.shotId]);

  useEffect(() => {
    if (strikerPreviewXNorm !== null && !animShotRef.current.active && state.phase === 'aim') {
      const side = sideForSeat(state.activeSeat ?? state.turn, state.playerCount ?? 2);
      const pos = findClosestClearBaselinePos(
        strikerPreviewXNorm,
        side,
        simStateRef.current.coins
      );
      simStateRef.current.striker.x = pos.x;
      simStateRef.current.striker.y = pos.y;
      simStateRef.current.striker.pocketed = false;
      setSliderNorm(pos.norm);
    }
  }, [strikerPreviewXNorm, state.phase, state.turn, state.activeSeat, state.playerCount]);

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

    const isClassicBoard = boardTheme.id === 'classic';
    const isClassicCoins = coinTheme.id === 'classic';

    // 1. Rounded honey-wood outer frame with metallic bevel
    const outerR = 54;
    const frameGrad = ctx.createLinearGradient(0, 0, BOARD_SIZE, BOARD_SIZE);
    frameGrad.addColorStop(0, boardTheme.frame[0]);
    frameGrad.addColorStop(0.5, boardTheme.frame[1]);
    frameGrad.addColorStop(1, boardTheme.frame[2]);
    ctx.fillStyle = frameGrad;
    ctx.beginPath();
    ctx.roundRect(0, 0, BOARD_SIZE, BOARD_SIZE, outerR);
    ctx.fill();

    // Inner recessed wood lip bevel
    const lipGrad = ctx.createLinearGradient(0, 0, 0, BOARD_SIZE);
    lipGrad.addColorStop(0, 'rgba(255, 226, 160, 0.42)');
    lipGrad.addColorStop(0.5, 'rgba(130, 74, 24, 0.25)');
    lipGrad.addColorStop(1, 'rgba(255, 212, 128, 0.35)');
    ctx.strokeStyle = lipGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 8, BOARD_SIZE - 16, BOARD_SIZE - 16, outerR - 8);
    ctx.stroke();

    // 2. Smooth maple playing surface extending slightly into rounded pocket corners
    const surfPad = INNER_MIN - 14;
    const surfSize = BOARD_SIZE - surfPad * 2;
    const surfR = 38;
    const surfaceGrad = ctx.createRadialGradient(CENTER, CENTER - 30, 40, CENTER, CENTER, 460);
    surfaceGrad.addColorStop(0, boardTheme.surface[0]);
    surfaceGrad.addColorStop(0.62, boardTheme.surface[1]);
    surfaceGrad.addColorStop(1, boardTheme.surface[2]);
    ctx.fillStyle = surfaceGrad;
    ctx.beginPath();
    ctx.roundRect(surfPad, surfPad, surfSize, surfSize, surfR);
    ctx.fill();

    // Soft maple wood-plank streaks + realistic inner rim ambient shadow
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(surfPad, surfPad, surfSize, surfSize, surfR);
    ctx.clip();

    // Subtle soft plank bands
    const plankBands = [
      { y: surfPad, h: 120, a: 0.03 },
      { y: surfPad + 165, h: 95, a: 0.04 },
      { y: surfPad + 315, h: 130, a: 0.028 },
      { y: surfPad + 495, h: 110, a: 0.038 },
    ];
    for (const band of plankBands) {
      ctx.fillStyle = `rgba(148, 92, 34, ${band.a})`;
      ctx.fillRect(surfPad, band.y, surfSize, band.h);
    }

    ctx.strokeStyle = boardTheme.grain;
    ctx.lineWidth = 1.6;
    for (let y = surfPad + 6; y < BOARD_SIZE - surfPad; y += 11) {
      const wave = ((y * 13) % 7) - 3;
      ctx.beginPath();
      ctx.moveTo(surfPad, y);
      ctx.bezierCurveTo(
        CENTER - 130,
        y + wave * 1.4,
        CENTER + 130,
        y - wave * 1.4,
        BOARD_SIZE - surfPad,
        y + (wave > 0 ? 1.5 : -1.5)
      );
      ctx.stroke();
    }

    // Subtle vertical light sheen down center
    const sheen = ctx.createLinearGradient(surfPad, 0, BOARD_SIZE - surfPad, 0);
    sheen.addColorStop(0, 'rgba(255, 245, 220, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 248, 230, 0.14)');
    sheen.addColorStop(1, 'rgba(255, 245, 220, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(surfPad, surfPad, surfSize, surfSize);

    // 3D inner wall drop shadow on all 4 edges
    const shadowDepth = 26;
    const topSh = ctx.createLinearGradient(0, surfPad, 0, surfPad + shadowDepth);
    topSh.addColorStop(0, 'rgba(72, 36, 10, 0.42)');
    topSh.addColorStop(1, 'rgba(72, 36, 10, 0)');
    ctx.fillStyle = topSh;
    ctx.fillRect(surfPad, surfPad, surfSize, shadowDepth);

    const botSh = ctx.createLinearGradient(0, BOARD_SIZE - surfPad, 0, BOARD_SIZE - surfPad - shadowDepth);
    botSh.addColorStop(0, 'rgba(72, 36, 10, 0.36)');
    botSh.addColorStop(1, 'rgba(72, 36, 10, 0)');
    ctx.fillStyle = botSh;
    ctx.fillRect(surfPad, BOARD_SIZE - surfPad - shadowDepth, surfSize, shadowDepth);

    const leftSh = ctx.createLinearGradient(surfPad, 0, surfPad + shadowDepth, 0);
    leftSh.addColorStop(0, 'rgba(72, 36, 10, 0.36)');
    leftSh.addColorStop(1, 'rgba(72, 36, 10, 0)');
    ctx.fillStyle = leftSh;
    ctx.fillRect(surfPad, surfPad, shadowDepth, surfSize);

    const rightSh = ctx.createLinearGradient(BOARD_SIZE - surfPad, 0, BOARD_SIZE - surfPad - shadowDepth, 0);
    rightSh.addColorStop(0, 'rgba(72, 36, 10, 0.38)');
    rightSh.addColorStop(1, 'rgba(72, 36, 10, 0)');
    ctx.fillStyle = rightSh;
    ctx.fillRect(BOARD_SIZE - surfPad - shadowDepth, surfPad, shadowDepth, surfSize);

    ctx.restore();

    // Inner pocket frame crisp border
    ctx.strokeStyle = 'rgba(84, 42, 12, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(surfPad, surfPad, surfSize, surfSize, surfR);
    ctx.stroke();

    // Glossy gold/brass corner bumpers wrapping all 4 outer corners
    const drawCornerCap = (angleRad: number) => {
      ctx.save();
      ctx.translate(CENTER, CENTER);
      ctx.rotate(angleRad);
      ctx.translate(-CENTER, -CENTER);

      const capGrad = ctx.createLinearGradient(0, 0, 110, 110);
      capGrad.addColorStop(0, '#ffe57a');
      capGrad.addColorStop(0.42, '#eab308');
      capGrad.addColorStop(0.8, '#b87412');
      capGrad.addColorStop(1, '#7a4408');

      ctx.strokeStyle = capGrad;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(6, 98);
      ctx.lineTo(6, outerR);
      ctx.arc(outerR, outerR, outerR - 6, Math.PI, Math.PI * 1.5);
      ctx.lineTo(98, 6);
      ctx.stroke();

      // Specular metallic highlight streak along bumper
      ctx.strokeStyle = 'rgba(255, 252, 224, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(4, 92);
      ctx.lineTo(4, outerR);
      ctx.arc(outerR, outerR, outerR - 4, Math.PI, Math.PI * 1.5);
      ctx.lineTo(92, 4);
      ctx.stroke();

      ctx.restore();
    };
    drawCornerCap(0);
    drawCornerCap(Math.PI / 2);
    drawCornerCap(Math.PI);
    drawCornerCap((Math.PI * 3) / 2);

    // 3. Deep recessed circular corner pockets
    for (const p of POCKETS) {
      const pGrad = ctx.createRadialGradient(p.x - 3, p.y - 3, 2, p.x, p.y, POCKET_R + 5);
      pGrad.addColorStop(0, '#040201');
      pGrad.addColorStop(0.82, boardTheme.pocketInner);
      pGrad.addColorStop(1, boardTheme.pocketRim);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_R + 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 224, 150, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_R + 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Center circle (clean minimalist ring for classic, compass star for alt themes)
    ctx.save();
    ctx.translate(CENTER, CENTER);

    if (isClassicBoard) {
      ctx.strokeStyle = boardTheme.lineMain;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, 128, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = boardTheme.lineAccent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = boardTheme.lineMain;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 81, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        ctx.beginPath();
        ctx.moveTo(0, -80);
        ctx.lineTo(13, -24);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? boardTheme.starPrimary : boardTheme.starSecondary;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -80);
        ctx.lineTo(-13, -24);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fillStyle = boardTheme.starHighlight;
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = boardTheme.centerFill;
      ctx.strokeStyle = boardTheme.lineMain;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 5. Diagonal corner arrows (hidden on clean classic design)
    if (!isClassicBoard) {
      const arrowCorners = [
        { sx: INNER_MIN + 150, sy: INNER_MIN + 150, ex: INNER_MIN + 56, ey: INNER_MIN + 56 },
        { sx: INNER_MAX - 150, sy: INNER_MIN + 150, ex: INNER_MAX - 56, ey: INNER_MIN + 56 },
        { sx: INNER_MIN + 150, sy: INNER_MAX - 150, ex: INNER_MIN + 56, ey: INNER_MAX - 56 },
        { sx: INNER_MAX - 150, sy: INNER_MAX - 150, ex: INNER_MAX - 56, ey: INNER_MAX - 56 },
      ];
      for (const a of arrowCorners) {
        ctx.strokeStyle = boardTheme.lineMain;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(a.ex, a.ey);
        ctx.stroke();

        const ang = Math.atan2(a.ey - a.sy, a.ex - a.sx);
        ctx.fillStyle = boardTheme.lineMain;
        ctx.beginPath();
        ctx.moveTo(a.ex, a.ey);
        ctx.lineTo(a.ex - Math.cos(ang - 0.35) * 14, a.ey - Math.sin(ang - 0.35) * 14);
        ctx.lineTo(a.ex - Math.cos(ang + 0.35) * 14, a.ey - Math.sin(ang + 0.35) * 14);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = boardTheme.lineAccent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(a.sx, a.sy, 22, ang - Math.PI * 0.75, ang + Math.PI * 0.75);
        ctx.stroke();
      }
    }

    // 6. Double baselines with rich caramel end-circles
    const drawBaseline = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      isHorizontal: boolean,
      isActive: boolean
    ) => {
      const halfGap = 18;
      if (isActive) {
        ctx.fillStyle = boardTheme.baselineActiveGlow;
        ctx.beginPath();
        if (isHorizontal) {
          ctx.roundRect(x1 - halfGap - 6, y1 - halfGap - 6, x2 - x1 + halfGap * 2 + 12, halfGap * 2 + 12, 24);
        } else {
          ctx.roundRect(x1 - halfGap - 6, y1 - halfGap - 6, halfGap * 2 + 12, y2 - y1 + halfGap * 2 + 12, 24);
        }
        ctx.fill();
      }

      // Track double outline
      ctx.strokeStyle = isActive ? boardTheme.baselineActive : boardTheme.lineMain;
      ctx.lineWidth = isActive ? 3.2 : 2.6;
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

      // End circles with double brown ring + warm honey-caramel fill
      for (const [ex, ey] of [
        [x1, y1],
        [x2, y2],
      ]) {
        // Outer cream/wood ring backdrop
        ctx.fillStyle = boardTheme.surface[0];
        ctx.strokeStyle = isActive ? boardTheme.baselineActive : boardTheme.lineMain;
        ctx.lineWidth = isActive ? 3.2 : 2.6;
        ctx.beginPath();
        ctx.arc(ex, ey, halfGap, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner caramel disc
        const discGrad = ctx.createRadialGradient(ex - 4, ey - 4, 2, ex, ey, halfGap - 4);
        if (isClassicBoard) {
          discGrad.addColorStop(0, '#dc9849');
          discGrad.addColorStop(1, '#ab621e');
        } else {
          discGrad.addColorStop(0, boardTheme.baselineDotCenter);
          discGrad.addColorStop(1, boardTheme.centerFill);
        }
        ctx.fillStyle = discGrad;
        ctx.strokeStyle = boardTheme.lineMain;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, halfGap - 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    };

    const simCount = simStateRef.current.playerCount ?? 2;
    const simSeat = simStateRef.current.activeSeat ?? simStateRef.current.turn;
    const simSide = sideForSeat(simSeat, simCount);
    const isAimPhase = simStateRef.current.phase === 'aim' && !animShotRef.current.active;
    drawBaseline(BASELINE_MIN_X, INNER_MAX - 78, BASELINE_MAX_X, INNER_MAX - 78, true, isAimPhase && simSide === 'south');
    drawBaseline(BASELINE_MIN_X, INNER_MIN + 78, BASELINE_MAX_X, INNER_MIN + 78, true, isAimPhase && simSide === 'north');
    drawBaseline(INNER_MIN + 78, BASELINE_MIN_X, INNER_MIN + 78, BASELINE_MAX_X, false, isAimPhase && simSide === 'west');
    drawBaseline(INNER_MAX - 78, BASELINE_MIN_X, INNER_MAX - 78, BASELINE_MAX_X, false, isAimPhase && simSide === 'east');

    // Helper: draw glossy 3D grooved carrom coin or ornate pearl-gold floral mandala striker
    const drawDisc = (
      x: number,
      y: number,
      r: number,
      type: 'white' | 'black' | 'queen' | 'striker',
      alpha = 1,
      highlightClearError = false
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;

      // Grounded soft contact shadow
      ctx.fillStyle = 'rgba(42, 20, 6, 0.24)';
      ctx.beginPath();
      ctx.arc(x + 2.2, y + 4.2, r * 1.03, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(28, 12, 4, 0.34)';
      ctx.beginPath();
      ctx.arc(x + 1.4, y + 2.6, r * 0.99, 0, Math.PI * 2);
      ctx.fill();

      // Base radial body gradient
      const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.36, r * 0.08, x, y, r);
      if (type === 'white') {
        grad.addColorStop(0, coinTheme.white[0]);
        grad.addColorStop(0.58, coinTheme.white[1]);
        grad.addColorStop(1, coinTheme.white[2]);
      } else if (type === 'black') {
        grad.addColorStop(0, coinTheme.black[0]);
        grad.addColorStop(0.52, coinTheme.black[1]);
        grad.addColorStop(1, coinTheme.black[2]);
      } else if (type === 'queen') {
        grad.addColorStop(0, coinTheme.queen[0]);
        grad.addColorStop(0.5, coinTheme.queen[1]);
        grad.addColorStop(1, coinTheme.queen[2]);
      } else if (strikerId === 'power') {
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.28, '#145349');
        grad.addColorStop(0.76, '#092f29');
        grad.addColorStop(1, '#041714');
      } else {
        grad.addColorStop(0, coinTheme.striker[0]);
        grad.addColorStop(0.55, coinTheme.striker[1]);
        grad.addColorStop(0.86, coinTheme.striker[2]);
        grad.addColorStop(1, coinTheme.striker[3]);
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Crisp outer bevel border
      ctx.strokeStyle = highlightClearError
        ? '#ef4444'
        : type === 'white'
        ? coinTheme.whiteStroke
        : type === 'black'
        ? coinTheme.blackStroke
        : type === 'queen'
        ? coinTheme.queenStroke
        : strikerId === 'power'
        ? '#eab308'
        : coinTheme.strikerStroke;
      ctx.lineWidth = highlightClearError ? 3.5 : type === 'striker' ? (strikerId === 'power' ? 2.6 : 2.0) : 1.4;
      ctx.stroke();

      if (type === 'striker') {
        if (strikerId === 'power') {
          // Luxury 24k Gold & Emerald Power Pro Striker emblem
          ctx.save();
          ctx.translate(x, y);

          // Brushed gold double rim ring
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(52, 199, 123, 0.58)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
          ctx.stroke();

          // 8-point precision compass star
          for (let i = 0; i < 8; i++) {
            ctx.save();
            ctx.rotate((i * Math.PI) / 4);
            ctx.beginPath();
            ctx.moveTo(0, i % 2 === 0 ? -r * 0.72 : -r * 0.5);
            ctx.lineTo(r * 0.13, -r * 0.14);
            ctx.lineTo(0, 0);
            ctx.closePath();
            ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#34c77b';
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, i % 2 === 0 ? -r * 0.72 : -r * 0.5);
            ctx.lineTo(-r * 0.13, -r * 0.14);
            ctx.lineTo(0, 0);
            ctx.closePath();
            ctx.fillStyle = i % 2 === 0 ? '#ca8a04' : '#0f766e';
            ctx.fill();
            ctx.restore();
          }

          // Glowing power core jewel
          const core = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, r * 0.23);
          core.addColorStop(0, '#ffffff');
          core.addColorStop(0.45, '#fde047');
          core.addColorStop(1, '#d97706');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.21, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#713f12';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();

          // Glossy acrylic top arc highlight
          ctx.strokeStyle = 'rgba(255, 250, 220, 0.8)';
          ctx.lineWidth = 1.9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(x, y, r * 0.89, Math.PI * 1.12, Math.PI * 1.56);
          ctx.stroke();
        } else {
          // Double outer rim groove
          ctx.strokeStyle = isClassicCoins ? 'rgba(124, 83, 40, 0.38)' : coinTheme.strikerRing;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(x, y, r * 0.87, 0, Math.PI * 2);
          ctx.stroke();

          // Ornate carved floral mandala medallion
          ctx.save();
          ctx.translate(x, y);
          const ink = isClassicCoins ? '#784e24' : coinTheme.strikerRing;
          ctx.strokeStyle = ink;
          ctx.fillStyle = ink;

          // Outer scalloped ring
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.69, 0, Math.PI * 2);
          ctx.stroke();

          // 12 delicate outer teardrop petals
          const outerPetals = 12;
          for (let i = 0; i < outerPetals; i++) {
            ctx.save();
            ctx.rotate((i * Math.PI * 2) / outerPetals);
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.24);
            ctx.quadraticCurveTo(r * 0.14, -r * 0.5, 0, -r * 0.66);
            ctx.quadraticCurveTo(-r * 0.14, -r * 0.5, 0, -r * 0.24);
            ctx.lineWidth = 0.95;
            ctx.stroke();

            // Tiny accent dot between petal tip & rim
            ctx.beginPath();
            ctx.arc(0, -r * 0.74, r * 0.032, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // 6 inner rounded lotus petals
          const innerPetals = 6;
          for (let i = 0; i < innerPetals; i++) {
            ctx.save();
            ctx.rotate((i * Math.PI * 2) / innerPetals + Math.PI / 6);
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.1);
            ctx.quadraticCurveTo(r * 0.12, -r * 0.25, 0, -r * 0.36);
            ctx.quadraticCurveTo(-r * 0.12, -r * 0.25, 0, -r * 0.1);
            ctx.lineWidth = 0.95;
            ctx.stroke();
            ctx.restore();
          }

          // Center ring & dot
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2);
          ctx.fillStyle = coinTheme.striker[0];
          ctx.fill();
          ctx.lineWidth = 1.05;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.055, 0, Math.PI * 2);
          ctx.fillStyle = ink;
          ctx.fill();

          ctx.restore();

          // Top glossy acrylic highlight crescent
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.lineWidth = 2.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(x, y, r * 0.88, Math.PI * 1.12, Math.PI * 1.56);
          ctx.stroke();
        }
      } else {
        // 3 crisp turned concentric grooves for glossy coins (matching reference image!)
        const grooveRadii = [0.78, 0.56, 0.34];
        for (const gr of grooveRadii) {
          // Dark groove shadow
          ctx.strokeStyle =
            type === 'white'
              ? 'rgba(110, 108, 100, 0.45)'
              : type === 'black'
              ? 'rgba(0, 0, 0, 0.78)'
              : 'rgba(120, 10, 6, 0.58)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, r * gr, 0, Math.PI * 2);
          ctx.stroke();

          // Bright rim highlight on opposite edge of groove
          ctx.strokeStyle =
            type === 'white'
              ? 'rgba(255, 255, 255, 0.92)'
              : type === 'black'
              ? 'rgba(220, 224, 232, 0.44)'
              : 'rgba(255, 195, 175, 0.58)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(x, y, r * gr - 1.1, Math.PI * 0.95, Math.PI * 1.65);
          ctx.stroke();
        }

        // Crisp curved upper-left glossy specular sheen arc
        ctx.strokeStyle =
          type === 'white'
            ? 'rgba(255, 255, 255, 0.95)'
            : type === 'black'
            ? 'rgba(240, 244, 252, 0.55)'
            : 'rgba(255, 224, 210, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.88, Math.PI * 1.15, Math.PI * 1.58);
        ctx.stroke();
      }

      ctx.restore();
    };

    // 7. Smooth pocket drop animations + rim ripple rings
    const now = performance.now();
    const survivingAnims: PocketDropAnim[] = [];
    for (const anim of pocketAnimsRef.current) {
      const t = Math.min(1, (now - anim.startMs) / anim.durationMs);
      if (t >= 1) continue;
      survivingAnims.push(anim);

      const ease = 1 - Math.pow(1 - t, 3);
      const px = anim.startX + (anim.pocketX - anim.startX) * ease;
      const py = anim.startY + (anim.pocketY - anim.startY) * ease;
      const baseR = anim.color === 'striker' ? STRIKER_R : COIN_R;
      const r = baseR * (1 - ease * 0.62);
      const alpha = 1 - ease * 0.9;

      // Pocket rim ripple ring
      ctx.save();
      ctx.strokeStyle = anim.color === 'queen' ? '#facc15' : anim.color === 'striker' ? '#ef4444' : '#ffffff';
      ctx.globalAlpha = (1 - t) * 0.6;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(anim.pocketX, anim.pocketY, POCKET_R + ease * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawDisc(px, py, Math.max(2, r), anim.color, Math.max(0, alpha));
    }
    pocketAnimsRef.current = survivingAnims;

    // 8. Active coins
    const sim = simStateRef.current;
    for (const c of sim.coins) {
      if (c.pocketed) continue;
      drawDisc(c.x, c.y, COIN_R, c.color);
    }

    // 9. Aiming guide & ghost impact ring
    const activeAim = dragRef.current.active
      ? {
          sx: sim.striker.x,
          sy: sim.striker.y,
          vx: (dragRef.current.anchorX - dragRef.current.curX) * pullScale,
          vy: (dragRef.current.anchorY - dragRef.current.curY) * pullScale,
        }
      : botAimRef.current;

    if (activeAim && !sim.striker.pocketed) {
      const speed = Math.min(effectiveMaxSpeed, Math.hypot(activeAim.vx, activeAim.vy));
      const ratio = Math.max(0, Math.min(1, speed / effectiveMaxSpeed));

      if (speed >= MIN_SHOT_SPEED) {
        ctx.save();
        if (aimGuideEnabled) {
          const preview = computeAimPreview(
            activeAim.sx,
            activeAim.sy,
            activeAim.vx,
            activeAim.vy,
            sim.coins
          );

          const aimColor =
            strikerId === 'power'
              ? ratio > 0.78
                ? '#dc2626'
                : '#b45309'
              : ratio > 0.78
              ? '#dc2626'
              : ratio > 0.45
              ? '#d97706'
              : '#15803d';
          ctx.strokeStyle = aimColor;
          ctx.lineWidth = strikerId === 'power' ? 3.2 : 2.8;
          ctx.setLineDash([7, 6]);
          ctx.beginPath();
          ctx.moveTo(activeAim.sx, activeAim.sy);
          ctx.lineTo(preview.hitX, preview.hitY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = strikerId === 'power' ? 'rgba(202, 138, 4, 0.72)' : 'rgba(20, 20, 20, 0.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(preview.hitX, preview.hitY, STRIKER_R, 0, Math.PI * 2);
          ctx.stroke();

          if (preview.hitCoin) {
            ctx.strokeStyle = strikerId === 'power' ? 'rgba(180, 83, 9, 0.85)' : 'rgba(20, 20, 20, 0.68)';
            ctx.lineWidth = strikerId === 'power' ? 2.8 : 2.4;
            ctx.beginPath();
            ctx.moveTo(preview.hitCoin.x, preview.hitCoin.y);
            ctx.lineTo(
              preview.hitCoin.x + preview.deflectionX * strikerProfile.aimDeflectionLen,
              preview.hitCoin.y + preview.deflectionY * strikerProfile.aimDeflectionLen
            );
            ctx.stroke();
          } else if (
            strikerProfile.showWallBounce &&
            (preview.bounceX !== 0 || preview.bounceY !== 0)
          ) {
            // Extended Power Pro bank-shot rebound guide clamped inside playable wood walls
            let bx = preview.hitX + preview.bounceX * strikerProfile.wallBounceLen;
            let by = preview.hitY + preview.bounceY * strikerProfile.wallBounceLen;
            bx = Math.max(INNER_MIN + STRIKER_R, Math.min(INNER_MAX - STRIKER_R, bx));
            by = Math.max(INNER_MIN + STRIKER_R, Math.min(INNER_MAX - STRIKER_R, by));
            ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
            ctx.lineWidth = 2.4;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(preview.hitX, preview.hitY);
            ctx.lineTo(bx, by);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        const ringColor = ratio > 0.78 ? '#ef4444' : ratio > 0.45 ? '#f59e0b' : '#22c55e';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(activeAim.sx, activeAim.sy, STRIKER_R + 6 + ratio * 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (dragRef.current.active) {
        // Subtle dashed cancel ring around striker when inside cancel dead-zone
        ctx.save();
        ctx.strokeStyle = 'rgba(100, 100, 100, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(activeAim.sx, activeAim.sy, STRIKER_R + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw pullback band during player drag
      if (dragRef.current.active) {
        const pullVecX = dragRef.current.curX - dragRef.current.anchorX;
        const pullVecY = dragRef.current.curY - dragRef.current.anchorY;
        const endX = activeAim.sx + pullVecX;
        const endY = activeAim.sy + pullVecY;

        ctx.strokeStyle = 'rgba(60, 40, 20, 0.48)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(activeAim.sx, activeAim.sy);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        ctx.fillStyle = speed < MIN_SHOT_SPEED ? '#9ca3af' : '#e8b838';
        ctx.strokeStyle = '#3d2508';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(endX, endY, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 10. Striker
    if (!sim.striker.pocketed) {
      const clear =
        animShotRef.current.active ||
        isStrikerSpotClear(sim.striker.x, sim.striker.y, sim.coins);
      drawDisc(sim.striker.x, sim.striker.y, STRIKER_R, 'striker', 1, !clear);
    }

    ctx.restore();
  }, [isFlipped, boardTheme, coinTheme, aimGuideEnabled, strikerId, strikerProfile, effectiveMaxSpeed, pullScale]);

  // Authoritative state sync: when host sends aim/gameover (pendingShot === null),
  // ALWAYS cancel any lingering Guest RAF animation and snap cleanly to the new turn!
  useEffect(() => {
    const authoritativeReady =
      (state.phase === 'aim' || state.phase === 'gameover') && !pendingShot;

    if (authoritativeReady) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (botPreviewTimerRef.current !== null) {
        window.clearTimeout(botPreviewTimerRef.current);
        botPreviewTimerRef.current = null;
      }
      animShotRef.current.active = false;
      botAimRef.current = null;
      pocketAnimsRef.current = [];
      dragRef.current.active = false;
      setIsAnimating(false);
      setPowerPct(0);
      setAimingCancelZone(false);

      simStateRef.current = cloneCarromState(state);
      const syncSide = sideForSeat(state.activeSeat ?? state.turn, state.playerCount ?? 2);
      if (state.phase === 'aim') {
        const curNorm = normFromBaselinePoint(
          simStateRef.current.striker.x,
          simStateRef.current.striker.y,
          syncSide
        );
        const pos = findClosestClearBaselinePos(curNorm, syncSide, simStateRef.current.coins);
        simStateRef.current.striker.x = pos.x;
        simStateRef.current.striker.y = pos.y;
        simStateRef.current.striker.pocketed = false;
        setSliderNorm(pos.norm);
      } else {
        setSliderNorm(normFromBaselinePoint(simStateRef.current.striker.x, simStateRef.current.striker.y, syncSide));
      }
      drawBoard();
      return;
    }

    if (!animShotRef.current.active) {
      simStateRef.current = cloneCarromState(state);
      const syncSide = sideForSeat(state.activeSeat ?? state.turn, state.playerCount ?? 2);
      setSliderNorm(normFromBaselinePoint(state.striker.x, state.striker.y, syncSide));
      drawBoard();
    }
  }, [state, pendingShot, drawBoard]);

  useEffect(() => {
    drawBoard();
  }, [drawBoard, strikerPreviewXNorm]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => drawBoard());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawBoard]);

  // Escape key cancels active aim drag
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current.active) {
        dragRef.current.active = false;
        setPowerPct(0);
        setAimingCancelZone(false);
        drawBoard();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawBoard]);

  // Launch physics shot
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
      sim.activeSeat = pendingShot.activeSeat ?? pendingShot.turn;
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

      const shotStartMs = performance.now();
      animShotRef.current = {
        active: true,
        shotId: pendingShot.shotId,
        telemetry,
        lastTime: shotStartMs,
      };
      setIsAnimating(true);

      const flickPower = Math.min(1.25, Math.hypot(pendingShot.vx, pendingShot.vy) / MAX_SHOT_SPEED);
      sound.playCarromFlick(flickPower);
      haptic(Math.round(10 + Math.min(1, flickPower) * 14));

      let settledAt: number | null = null;
      let finished = false;

      const finishShot = () => {
        if (finished) return;
        finished = true;
        rafRef.current = null;
        animShotRef.current.active = false;
        setIsAnimating(false);
        onShotSettled(
          cloneCarromState(simStateRef.current),
          { ...animShotRef.current.telemetry },
          pendingShot.shotId
        );
      };

      const loop = (now: number) => {
        if (finished) return;
        if (!animShotRef.current.active && settledAt === null) {
          setIsAnimating(false);
          return;
        }

        if (animShotRef.current.active) {
          const dt = (now - animShotRef.current.lastTime) / 1000;
          animShotRef.current.lastTime = now;

          let stopped = stepCarromPhysics(
            simStateRef.current,
            dt,
            animShotRef.current.telemetry,
            {
              onCoinHit: (intensity) => {
                if (intensity > 0.12) sound.playCarromHit(intensity);
              },
              onWallHit: (intensity) => {
                if (intensity > 0.16) sound.playCarromWall(intensity);
              },
              onPocket: (color, x, y, pocketX, pocketY) => {
                pocketAnimsRef.current.push({
                  color,
                  startX: x,
                  startY: y,
                  pocketX,
                  pocketY,
                  startMs: performance.now(),
                  durationMs: 280,
                });
                if (color === 'striker') {
                  sound.playFoul();
                  haptic([35, 35, 45]);
                } else {
                  sound.playPocket(color === 'queen');
                  haptic(color === 'queen' ? [18, 25, 22, 25, 28] : 22);
                }
              },
            }
          );

          // Safety fast-forward so backgrounded/throttled tabs never freeze a shot forever
          if (!stopped && now - shotStartMs >= 7500) {
            let guard = 0;
            while (!stopped && guard < 400) {
              stopped = stepCarromPhysics(
                simStateRef.current,
                0.025,
                animShotRef.current.telemetry
              );
              guard += 1;
            }
            stopped = true;
          }

          if (stopped) {
            animShotRef.current.active = false;
            settledAt = now;
          }
        }

        drawBoard();

        if (!animShotRef.current.active) {
          if (pocketAnimsRef.current.length > 0 && now - (settledAt ?? now) < 320) {
            rafRef.current = requestAnimationFrame(loop);
            return;
          }
          finishShot();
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
      simStateRef.current.striker.x = pendingShot.sx;
      simStateRef.current.striker.y = pendingShot.sy;
      simStateRef.current.striker.pocketed = false;
      botAimRef.current = {
        sx: pendingShot.sx,
        sy: pendingShot.sy,
        vx: pendingShot.vx,
        vy: pendingShot.vy,
      };
      setIsAnimating(true);
      drawBoard();
      botPreviewTimerRef.current = window.setTimeout(() => {
        botPreviewTimerRef.current = null;
        startPhysics();
      }, 480);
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
    !isAnimating &&
    !pendingShot &&
    (mySeat !== null && mySeat !== undefined
      ? activeSeat === mySeat
      : mySlot === null || state.turn === mySlot);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canAimNow) return;
    const pt = eventToBoard(e);
    const s = simStateRef.current.striker;
    const curNorm = normFromBaselinePoint(s.x, s.y, activeSide);
    const pos = findClosestClearBaselinePos(curNorm, activeSide, simStateRef.current.coins);
    s.x = pos.x;
    s.y = pos.y;
    s.pocketed = false;
    // Anywhere-on-board drag: anchor on striker if grabbed nearby, otherwise anchor where thumb landed!
    const nearStriker = Math.hypot(pt.x - s.x, pt.y - s.y) <= 68;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback if pointer capture unavailable
    }
    dragRef.current = {
      active: true,
      anchorX: nearStriker ? s.x : pt.x,
      anchorY: nearStriker ? s.y : pt.y,
      curX: pt.x,
      curY: pt.y,
    };
    setPowerPct(0);
    setAimingCancelZone(true);
    drawBoard();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const pt = eventToBoard(e);
    const dx = pt.x - dragRef.current.anchorX;
    const dy = pt.y - dragRef.current.anchorY;
    const dist = Math.hypot(dx, dy);
    const maxPull = effectiveMaxSpeed / pullScale;

    if (dist > maxPull) {
      dragRef.current.curX = dragRef.current.anchorX + (dx / dist) * maxPull;
      dragRef.current.curY = dragRef.current.anchorY + (dy / dist) * maxPull;
    } else {
      dragRef.current.curX = pt.x;
      dragRef.current.curY = pt.y;
    }

    const spd =
      Math.hypot(
        dragRef.current.anchorX - dragRef.current.curX,
        dragRef.current.anchorY - dragRef.current.curY
      ) * pullScale;
    setPowerPct(Math.round(Math.min(100, (spd / effectiveMaxSpeed) * 100)));
    setAimingCancelZone(spd < MIN_SHOT_SPEED);
    drawBoard();
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active) return;
    const s = simStateRef.current.striker;
    let vx = (dragRef.current.anchorX - dragRef.current.curX) * pullScale;
    let vy = (dragRef.current.anchorY - dragRef.current.curY) * pullScale;
    dragRef.current.active = false;
    setPowerPct(0);
    setAimingCancelZone(false);

    const spd = Math.hypot(vx, vy);
    if (spd < MIN_SHOT_SPEED) {
      drawBoard();
      return;
    }

    if (!isStrikerSpotClear(s.x, s.y, simStateRef.current.coins)) {
      sound.playFoul();
      haptic(30);
      drawBoard();
      return;
    }

    if (spd > effectiveMaxSpeed) {
      const k = effectiveMaxSpeed / spd;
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
    const pos = findClosestClearBaselinePos(norm, activeSide, simStateRef.current.coins);
    simStateRef.current.striker.x = pos.x;
    simStateRef.current.striker.y = pos.y;
    setSliderNorm(pos.norm);
    drawBoard();
    onStrikerMove(pos.norm);
  };

  const displaySliderVal = isFlipped ? 1 - sliderNorm : sliderNorm;
  const powerColor =
    powerPct > 78 ? 'bg-[#ef4444]' : powerPct > 45 ? 'bg-[#e8b838]' : 'bg-[#34c77b]';

  const getFallbackName = (slot: SeatIndex, seat?: SeatInfo): string => {
    if (seat?.kind === 'bot') return 'Bot';
    if (seat?.kind === 'empty') return 'Open';
    if (seat?.userId && meId && seat.userId === meId) return 'You';
    if (seat?.userId === 'local-p1') return 'Player 1';
    if (seat?.userId === 'local-p2') return 'Player 2';
    return `Player ${slot + 1}`;
  };

  type SidePlacement = 'north' | 'south' | 'west' | 'east';
  const borderPlayers: Array<{ side: SidePlacement; slot: SeatIndex; seat?: SeatInfo }> =
    state.practiceMode
      ? [{ side: 'south', slot: 0, seat: seats[0] }]
      : playerCount === 4
      ? [
          { side: 'south', slot: 0, seat: seats[0] },
          { side: 'east', slot: 1, seat: seats[1] },
          { side: 'north', slot: 2, seat: seats[2] },
          { side: 'west', slot: 3, seat: seats[3] },
        ]
      : isFlipped
      ? [
          { side: 'north', slot: 0, seat: seats[0] },
          { side: 'south', slot: 1, seat: seats[1] },
        ]
      : [
          { side: 'south', slot: 0, seat: seats[0] },
          { side: 'north', slot: 1, seat: seats[1] },
        ];

  const renderBorderBadge = (
    side: SidePlacement,
    slot: SeatIndex,
    seat?: SeatInfo
  ) => {
    const team: PlayerSlot = playerCount === 4 ? teamOfSeat(slot) : slot === 0 ? 0 : 1;
    const isWhite = team === 0;
    const isTurn = !state.practiceMode && state.winner === null && activeSeat === slot;
    const isSideVertical = side === 'west' || side === 'east';
    const isBot = seat?.kind === 'bot';
    const colorLabel = isWhite ? 'White' : 'Black';
    const pocketed = isWhite ? state.pocketedWhite : state.pocketedBlack;
    const teamDue = state.dueCount?.[team] ?? 0;
    const queenPendingMine =
      (team === 0 && state.queenStatus === 'pending_0') ||
      (team === 1 && state.queenStatus === 'pending_1');
    const queenCoveredMine =
      (team === 0 && state.queenStatus === 'covered_0') ||
      (team === 1 && state.queenStatus === 'covered_1');
    const fallbackLabel = getFallbackName(slot, seat);
    const usesLiveIframeName = inFree4Talk && !!seat?.userId && !isBot;

    const posClass =
      side === 'north'
        ? 'top-0 left-1/2 -translate-x-1/2 -translate-y-[44%]'
        : side === 'south'
        ? 'bottom-0 left-1/2 -translate-x-1/2 translate-y-[44%]'
        : side === 'west'
        ? 'left-0 top-1/2 -translate-y-1/2 -translate-x-[68%] sm:-translate-x-[64%]'
        : 'right-0 top-1/2 -translate-y-1/2 translate-x-[68%] sm:translate-x-[64%]';

    const surfaceClass = isTurn
      ? 'bg-gradient-to-b from-[#174a3c]/98 to-[#0d2e25]/98 border-[#e8b838] shadow-[0_0_0_1px_rgba(232,184,56,0.28),0_0_20px_rgba(232,184,56,0.34),0_6px_16px_rgba(0,0,0,0.52)]'
      : 'bg-gradient-to-b from-[#0e3228]/96 to-[#08201a]/96 border-[#2c6655]/85 shadow-[0_6px_14px_rgba(0,0,0,0.48)]';

    const coinDiscClass = isWhite
      ? 'bg-[radial-gradient(circle_at_30%_30%,#ffffff,#ebe7dc_62%,#b7b0a0)] border border-[#6c6455] shadow-[0_1px_3px_rgba(0,0,0,0.4)]'
      : 'bg-[radial-gradient(circle_at_30%_30%,#737b88,#24262b_58%,#08090b)] border border-[#9ca3af] shadow-[0_1px_3px_rgba(0,0,0,0.5)]';

    const isUrgent = isTurn && turnSecondsLeft !== null && turnSecondsLeft <= 5;
    const isWarning = isTurn && turnSecondsLeft !== null && turnSecondsLeft <= 10 && !isUrgent;
    const timerRatio =
      isTurn && turnSecondsLeft !== null
        ? Math.max(0, Math.min(1, turnSecondsLeft / Math.max(1, turnTimerTotal)))
        : 1;
    const ringRadius = 17;
    const ringCirc = 2 * Math.PI * ringRadius;
    const ringStroke = isUrgent ? '#ef4444' : isWarning ? '#f59e0b' : '#34c77b';

    const renderAvatarWithTimer = (sizeClass: string) => (
      <div className="relative shrink-0 flex items-center justify-center">
        {isTurn && turnSecondsLeft !== null && (
          <svg
            viewBox="0 0 40 40"
            aria-hidden="true"
            className={`absolute -inset-[4px] w-[calc(100%+8px)] h-[calc(100%+8px)] -rotate-90 pointer-events-none ${
              isUrgent ? 'animate-pulse' : ''
            }`}
          >
            <circle
              cx="20"
              cy="20"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="2.8"
            />
            <circle
              cx="20"
              cy="20"
              r={ringRadius}
              fill="none"
              stroke={ringStroke}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringCirc * (1 - timerRatio)}
              className="transition-[stroke-dashoffset,stroke] duration-900 linear"
            />
          </svg>
        )}
        <F4TAvatar
          userId={seat?.userId}
          isBot={isBot}
          inFree4Talk={inFree4Talk}
          sizeClass={sizeClass}
          ringClass={
            isTurn && turnSecondsLeft !== null
              ? 'border border-[#0b2720]'
              : isTurn
              ? 'ring-2 ring-[#e8b838]'
              : 'border border-[#367563]'
          }
        />
        {isTurn && turnSecondsLeft === null && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#e8b838] border border-[#0b2720] shadow-[0_0_8px_#e8b838]"
          />
        )}
      </div>
    );

    if (isSideVertical) {
      return (
        <div
          key={side}
          className={`pointer-events-none select-none z-20 absolute ${posClass} flex flex-col items-center gap-1 w-[70px] sm:w-[88px] px-1.5 py-2 rounded-2xl border backdrop-blur-sm transition-all duration-200 ${surfaceClass}`}
        >
          {renderAvatarWithTimer('w-7 h-7 sm:w-8 sm:h-8')}
          <F4TName
            userId={seat?.userId}
            fallbackLabel={fallbackLabel}
            isBot={isBot}
            inFree4Talk={inFree4Talk}
            widthClass={usesLiveIframeName ? 'w-[58px] sm:w-[74px]' : 'max-w-[62px] sm:max-w-[78px]'}
            fontSize="10px"
            fontWeight="700"
            lineHeight="13px"
            color={isTurn ? '#FFF3C4' : '#F4F1E8'}
            textAlign="center"
          />
          <div className="flex items-center justify-center gap-1 text-[9px] font-bold leading-none">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${coinDiscClass}`} aria-hidden="true" />
            <span className={isWhite ? 'text-[#f4e4bd]' : 'text-[#c9d1d9]'}>{colorLabel}</span>
          </div>
          {!state.practiceMode && (
            <div className="flex flex-wrap items-center justify-center gap-1">
              <span className="font-f4t text-[9px] font-bold text-[#9fc0b2] tabular-nums leading-none">
                {pocketed}/9
              </span>
              {isTurn && turnSecondsLeft !== null && (
                <span
                  className={`font-f4t text-[8px] font-extrabold tabular-nums px-1 rounded leading-[13px] border ${
                    isUrgent
                      ? 'bg-[#5c1f1c] border-[#ef4444] text-[#fecaca]'
                      : isWarning
                      ? 'bg-[#3d280b] border-[#f59e0b] text-[#fde68a]'
                      : 'bg-[#0e3828] border-[#34c77b] text-[#bbf7d0]'
                  }`}
                >
                  {turnSecondsLeft}s
                </span>
              )}
              {(queenPendingMine || queenCoveredMine) && (
                <span
                  className={`inline-flex items-center gap-0.5 px-1 rounded text-[8px] font-extrabold leading-[13px] border ${
                    queenPendingMine
                      ? 'bg-[#3d1f14] border-[#e8b838] text-[#fde047]'
                      : 'bg-[#17402f] border-[#34c77b] text-[#bbf7d0]'
                  }`}
                >
                  Q
                </span>
              )}
              {teamDue > 0 && (
                <span className="px-1 rounded text-[8px] font-extrabold leading-[13px] bg-[#5c1f1c] border border-[#dc2626] text-[#fecaca] tabular-nums">
                  D:{teamDue}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        key={side}
        className={`pointer-events-none select-none z-20 absolute ${posClass} flex items-center gap-2 max-w-[90%] pl-1.5 pr-3 py-1 rounded-full border backdrop-blur-sm transition-all duration-200 ${surfaceClass}`}
      >
        {renderAvatarWithTimer('w-7 h-7 sm:w-[30px] sm:h-[30px]')}

        <F4TName
          userId={seat?.userId}
          fallbackLabel={fallbackLabel}
          isBot={isBot}
          inFree4Talk={inFree4Talk}
          widthClass={usesLiveIframeName ? 'w-[68px] sm:w-[86px]' : 'max-w-[96px]'}
          fontSize="12px"
          fontWeight="700"
          lineHeight="15px"
          color={isTurn ? '#FFF3C4' : '#F4F1E8'}
          textAlign="left"
        />

        <span aria-hidden="true" className="w-px h-4 bg-[#2e6a58]/80 shrink-0" />

        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`w-3 h-3 rounded-full shrink-0 ${coinDiscClass}`} aria-hidden="true" />
          <span
            className={`font-f4t text-[11px] font-bold leading-none whitespace-nowrap ${
              isWhite ? 'text-[#f6ead0]' : 'text-[#d1d5db]'
            }`}
          >
            {colorLabel}
          </span>
          <span className="font-f4t text-[11px] font-bold text-[#9fc0b2] tabular-nums leading-none whitespace-nowrap">
            {pocketed}/9
          </span>
          {isTurn && turnSecondsLeft !== null && (
            <span
              className={`font-f4t inline-flex items-center h-4 px-1.5 rounded-full text-[9px] font-extrabold leading-none border tabular-nums whitespace-nowrap ${
                isUrgent
                  ? 'bg-[#5c1f1c] border-[#ef4444] text-[#fecaca] animate-pulse'
                  : isWarning
                  ? 'bg-[#3d280b] border-[#f59e0b] text-[#fde68a]'
                  : 'bg-[#0e3828] border-[#34c77b] text-[#bbf7d0]'
              }`}
            >
              {turnSecondsLeft}s
            </span>
          )}
          {(queenPendingMine || queenCoveredMine) && (
            <span
              title={queenPendingMine ? 'Cover the Red Queen!' : 'Red Queen covered'}
              className={`inline-flex items-center gap-0.5 h-4 px-1.5 rounded-full text-[9px] font-extrabold leading-none border whitespace-nowrap ${
                queenPendingMine
                  ? 'bg-[#3d1f14] border-[#e8b838] text-[#fde047]'
                  : 'bg-[#17402f] border-[#34c77b] text-[#bbf7d0]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48]" aria-hidden="true" />
              Q
            </span>
          )}
          {teamDue > 0 && (
            <span
              title="Unpaid foul Due coin(s)"
              className="inline-flex items-center h-4 px-1.5 rounded-full text-[9px] font-extrabold leading-none bg-[#5c1f1c] border border-[#dc2626] text-[#fecaca] tabular-nums whitespace-nowrap"
            >
              Due {teamDue}
            </span>
          )}
        </div>
      </div>
    );
  };

  const queenLabel =
    state.queenStatus === 'on_board'
      ? 'Queen'
      : state.queenStatus === 'pending_0'
      ? 'Cover (White)'
      : state.queenStatus === 'pending_1'
      ? 'Cover (Black)'
      : state.queenStatus === 'covered_0'
      ? 'Q · White'
      : 'Q · Black';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-1 sm:gap-1.5">
      {/* Padded board stage with soft velvet arena spotlight */}
      <div
        className={`flex-1 min-h-0 w-full flex items-center justify-center pt-5 pb-5 sm:pt-6 sm:pb-6 ${
          playerCount === 4 ? 'px-[52px] sm:px-[72px]' : 'px-2'
        }`}
      >
        <div className="relative h-full max-h-[438px] sm:max-h-[456px] w-auto max-w-full aspect-square compact-board-wrap">
          {/* Subtle radial arena glow behind wood frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(232,184,56,0.10)_0%,rgba(20,76,60,0.22)_46%,rgba(8,31,26,0)_74%)]"
          />

          <div className="relative z-10 w-full h-full rounded-[34px] shadow-[0_24px_54px_rgba(0,0,0,0.58),0_0_0_1px_rgba(255,222,140,0.14)] overflow-hidden">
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

          {/* Player avatars, names, coin colors & live progress seated directly on the 4 borders */}
          {borderPlayers.map(({ side, slot, seat }) => renderBorderBadge(side, slot, seat))}
        </div>
      </div>

      {/* Unified Pro Shot Console: slider + power meter + compact match status */}
      <div className="w-full max-w-[460px] px-3 py-2 rounded-2xl bg-[#0b2720]/90 border border-[#1f5042] shadow-[0_10px_28px_rgba(0,0,0,0.34)] flex flex-col gap-1.5">
        <div className="flex items-center gap-2.5">
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={displaySliderVal}
            onChange={handleSliderChange}
            disabled={!canAimNow}
            aria-label="Slide striker along baseline"
            className="carrom-slider flex-1 disabled:opacity-45"
          />
          <div className="flex items-center gap-1.5 shrink-0 w-[92px]">
            <div className="flex-1 h-2 rounded-full bg-[#071915] border border-[#24594a] overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${powerColor}`}
                style={{ width: `${powerPct}%` }}
              />
            </div>
            <span className="font-f4t text-[11px] font-bold text-[#e8b838] tabular-nums w-8 text-right">
              {aimingCancelZone && dragRef.current.active ? 'Off' : powerPct > 0 ? `${powerPct}%` : '--'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 min-h-[20px]">
          {onStrikerChange ? (
            <div
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#071915] border border-[#225244] shrink-0"
              role="group"
              aria-label="Choose striker"
            >
              {CARROM_STRIKERS.map((s) => {
                const active = strikerId === s.id;
                const isPower = s.id === 'power';
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      sound.playSelect();
                      onStrikerChange(s.id);
                    }}
                    title={s.description}
                    className={`font-f4t h-5 px-2 rounded-md text-[9px] font-extrabold tracking-wide transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                      active
                        ? isPower
                          ? 'bg-[#e8b838] text-[#161512]'
                          : 'bg-[#1a5243] text-[#f4f1e8] ring-1 ring-[#3c836e]'
                        : 'text-[#8cb2a4] hover:text-[#f4f1e8]'
                    }`}
                  >
                    {isPower && <Zap className="w-2.5 h-2.5 fill-current" />}
                    {s.shortLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="font-f4t text-[10px] sm:text-[11px] text-[#9ec0b3] truncate compact-hide-landscape">
              {dragRef.current.active
                ? aimingCancelZone
                  ? 'Release to cancel shot'
                  : 'Release to flick striker'
                : canAimNow
                ? aimGuideEnabled
                  ? 'Slide to place · Drag board to aim'
                  : 'Aim guide off · Drag board to flick'
                : isAnimating || state.phase === 'moving'
                ? 'Shot in progress...'
                : 'Waiting for opponent'}
            </p>
          )}

          {!aimGuideEnabled && (
            <span className="font-f4t text-[9px] font-bold text-[#fca5a5] bg-[#441b19] border border-[#7c302c] rounded-md px-1.5 py-0.5 leading-none whitespace-nowrap">
              No Aim
            </span>
          )}

          {!state.practiceMode && (
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              {matchMode === 'match25' && (
                <span
                  className="font-f4t text-[10px] font-bold text-[#e8b838] bg-[#071c17] border border-[#245648] rounded-md px-1.5 py-0.5 leading-none tabular-nums whitespace-nowrap"
                  title={`Board ${boardNumber} of 8 · Match to 25 pts`}
                >
                  {matchScores[0]}–{matchScores[1]} <span className="text-[#8cb2a4] font-semibold">B{boardNumber}</span>
                </span>
              )}
              {state.isBreakShot && (
                <span className="font-f4t text-[9px] font-extrabold uppercase tracking-wider text-[#fde047] bg-[#362b0c] border border-[#a88635] rounded-md px-1.5 py-0.5 leading-none whitespace-nowrap">
                  Break
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-md border leading-none whitespace-nowrap ${
                  state.queenStatus.startsWith('pending')
                    ? 'bg-[#3d1f14] border-[#e8b838] text-[#fde047]'
                    : state.queenStatus.startsWith('covered')
                    ? 'bg-[#173b2d] border-[#34c77b] text-[#bbf7d0]'
                    : 'bg-[#071c17] border-[#245648] text-[#d6e4dc]'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] shrink-0" aria-hidden="true" />
                {queenLabel}
              </span>
              {turnSecondsLeft !== null && (
                <span
                  className={`font-f4t text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md border leading-none ${
                    turnSecondsLeft <= 8
                      ? 'bg-[#461817] border-[#dc2626] text-[#fecaca]'
                      : 'bg-[#071c17] border-[#245648] text-[#e8b838]'
                  }`}
                >
                  {turnSecondsLeft}s
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
