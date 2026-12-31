import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Guti16State, PlayerSlot } from '../../types/game';
import {
  GUTI16_EDGES,
  GUTI16_NODES,
  getValidTargetsForGuti16Piece,
  playerHasAnyCapture,
} from './engine';
import { sound } from '../../utils/sound';
import { haptic } from '../../utils/haptics';
import {
  getGutiBoardTheme,
  getGutiPieceTheme,
  type GutiBoardThemeId,
  type GutiPieceThemeId,
} from '../../config/themes';

interface Guti16BoardProps {
  state: Guti16State;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  boardThemeId?: GutiBoardThemeId;
  pieceThemeId?: GutiPieceThemeId;
  onMove: (from: number, to: number) => void;
  onEndChain: () => void;
}

const CapturedTray: React.FC<{
  count: number;
  beadClass: string;
}> = ({ count, beadClass }) => (
  <div className="flex items-center justify-center gap-1 min-h-[14px] flex-wrap max-w-[300px]">
    {count === 0 ? (
      <span className="font-f4t text-[10px] text-[#7fa193] opacity-70">No captures yet</span>
    ) : (
      Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border shrink-0 ${beadClass}`}
          aria-hidden="true"
        />
      ))
    )}
  </div>
);

export const Guti16Board: React.FC<Guti16BoardProps> = ({
  state,
  canInteract,
  mySlot,
  boardThemeId = 'classic',
  pieceThemeId = 'classic',
  onMove,
  onEndChain,
}) => {
  const boardTheme = getGutiBoardTheme(boardThemeId);
  const pieceTheme = getGutiPieceTheme(pieceThemeId);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragBeadRef = useRef<SVGGElement | null>(null);
  const glideBeadRef = useRef<SVGGElement | null>(null);
  const cachedRectRef = useRef<DOMRect | null>(null);
  const dragRafRef = useRef<number | null>(null);

  const dragRef = useRef<{
    from: number;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    steps: number[];
    jumps: { from: number; mid: number; to: number }[];
    snapTarget: number | null;
  } | null>(null);

  const [selected, setSelected] = useState<number | null>(null);
  const [draggingFrom, setDraggingFrom] = useState<number | null>(null);
  const [snapTarget, setSnapTarget] = useState<number | null>(null);
  const [glide, setGlide] = useState<{
    from: number;
    to: number;
    player: PlayerSlot;
  } | null>(null);
  const [captureFlash, setCaptureFlash] = useState<number | null>(null);

  const lastMoveSeenRef = useRef<number>(state.moveCount);
  const skipNextGlideRef = useRef<boolean>(false);

  useEffect(() => {
    if (state.chainPiece !== null) {
      setSelected(state.chainPiece);
    } else {
      setSelected(null);
    }
    setDraggingFrom(null);
    setSnapTarget(null);
    dragRef.current = null;
  }, [state.turn, state.moveCount, state.chainPiece, state.winner]);

  // Smooth slide animation for moves that weren't just dragged directly
  useEffect(() => {
    if (state.moveCount > 0 && state.moveCount !== lastMoveSeenRef.current && state.lastMove) {
      lastMoveSeenRef.current = state.moveCount;
      const { from, to, player, captured } = state.lastMove;
      let t2: number | undefined;
      if (captured !== null) {
        setCaptureFlash(captured);
        t2 = window.setTimeout(() => setCaptureFlash(null), 460);
      }
      if (skipNextGlideRef.current) {
        skipNextGlideRef.current = false;
        return () => {
          if (t2) window.clearTimeout(t2);
        };
      }
      setGlide({ from, to, player });
      const t1 = window.setTimeout(() => setGlide(null), 205);
      return () => {
        window.clearTimeout(t1);
        if (t2) window.clearTimeout(t2);
      };
    }
    lastMoveSeenRef.current = state.moveCount;
    skipNextGlideRef.current = false;
  }, [state.moveCount, state.lastMove]);

  // Double rAF GPU-accelerated slide transition
  useEffect(() => {
    if (!glide) return;
    const el = glideBeadRef.current;
    if (!el) return;
    const fromPt = GUTI16_NODES[glide.from];
    const toPt = GUTI16_NODES[glide.to];
    el.style.transition = 'none';
    el.style.transform = `translate3d(${fromPt.x}px, ${fromPt.y}px, 0)`;

    let r1 = 0;
    let r2 = 0;
    r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        if (!glideBeadRef.current) return;
        glideBeadRef.current.style.transition =
          'transform 175ms cubic-bezier(0.22, 1, 0.36, 1)';
        glideBeadRef.current.style.transform = `translate3d(${toPt.x}px, ${toPt.y}px, 0)`;
      });
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [glide]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current);
    };
  }, []);

  const isMyInteractiveTurn =
    canInteract &&
    state.winner === null &&
    (mySlot === null || state.turn === mySlot);

  // Precompute jump-capable beads ONCE per state change (fixes lag on 37 nodes!)
  const jumpCapableSet = useMemo(() => {
    const s = new Set<number>();
    if (!isMyInteractiveTurn) return s;
    for (const node of GUTI16_NODES) {
      if (state.board[node.idx] !== state.turn) continue;
      if (state.chainPiece !== null && state.chainPiece !== node.idx) continue;
      if (getValidTargetsForGuti16Piece(state, node.idx).jumps.length > 0) {
        s.add(node.idx);
      }
    }
    return s;
  }, [state, isMyInteractiveTurn]);

  const activeFrom = draggingFrom ?? selected;
  const activeTargets = useMemo(
    () =>
      activeFrom !== null
        ? getValidTargetsForGuti16Piece(state, activeFrom)
        : { steps: [], jumps: [] },
    [state, activeFrom]
  );

  const captureAvailable =
    isMyInteractiveTurn && playerHasAnyCapture(state, state.turn);

  const clientToSvg = (clientX: number, clientY: number) => {
    const rect = cachedRectRef.current ?? svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 180, y: 260 };
    return {
      x: ((clientX - rect.left) / rect.width) * 360,
      y: ((clientY - rect.top) / rect.height) * 520,
    };
  };

  const applyDragTransform = () => {
    dragRafRef.current = null;
    const d = dragRef.current;
    const el = dragBeadRef.current;
    if (!d || !el) return;
    el.style.transform = `translate3d(${d.x}px, ${d.y}px, 0)`;
  };

  const handleEmptyTargetClick = (idx: number) => {
    if (!isMyInteractiveTurn) return;
    if (state.chainPiece !== null) {
      const jump = activeTargets.jumps.find((j) => j.to === idx);
      if (jump) {
        haptic([14, 22, 14]);
        onMove(state.chainPiece, idx);
      }
      return;
    }
    if (selected !== null && state.board[idx] === null) {
      const jump = activeTargets.jumps.find((j) => j.to === idx);
      const isStep = activeTargets.steps.includes(idx);
      if (jump || isStep) {
        haptic(jump ? [12, 20, 12] : 12);
        onMove(selected, idx);
        setSelected(null);
      }
    }
  };

  const handlePiecePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    idx: number
  ) => {
    if (!isMyInteractiveTurn) return;
    if (state.board[idx] !== state.turn) return;
    if (state.chainPiece !== null && state.chainPiece !== idx) return;
    e.stopPropagation();

    const svg = svgRef.current;
    cachedRectRef.current = svg ? svg.getBoundingClientRect() : null;
    const pt = clientToSvg(e.clientX, e.clientY);
    const targets = getValidTargetsForGuti16Piece(state, idx);

    try {
      svg?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture issues
    }

    dragRef.current = {
      from: idx,
      pointerId: e.pointerId,
      startX: pt.x,
      startY: pt.y,
      x: pt.x,
      y: pt.y,
      moved: false,
      steps: targets.steps,
      jumps: targets.jumps,
      snapTarget: null,
    };
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    d.x = pt.x;
    d.y = pt.y;

    if (!d.moved && Math.hypot(pt.x - d.startX, pt.y - d.startY) > 10) {
      d.moved = true;
      sound.playSelect();
      haptic(8);
      setSelected(d.from);
      setDraggingFrom(d.from);
    }

    if (!d.moved) return;

    const allTargets = [...d.jumps.map((j) => j.to), ...d.steps];
    let best: number | null = null;
    let bestDist = 44;
    for (const t of allTargets) {
      const dist = Math.hypot(GUTI16_NODES[t].x - pt.x, GUTI16_NODES[t].y - pt.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = t;
      }
    }
    if (best !== d.snapTarget) {
      d.snapTarget = best;
      setSnapTarget(best);
    }

    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(applyDragTransform);
    }
  };

  const handleBoardPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;

    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }

    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    const { from, moved, snapTarget: target, steps, jumps } = d;
    dragRef.current = null;
    cachedRectRef.current = null;
    setDraggingFrom(null);
    setSnapTarget(null);

    if (!moved) {
      // Crisp tap behavior with one-tap smart move!
      if (state.chainPiece !== null) return;
      if (selected === from) {
        setSelected(null);
        return;
      }
      const totalMoves = steps.length + jumps.length;
      if (totalMoves === 1) {
        const dest = jumps[0]?.to ?? steps[0];
        haptic(jumps.length > 0 ? [12, 20, 12] : 12);
        onMove(from, dest);
        setSelected(null);
        return;
      }
      sound.playSelect();
      haptic(8);
      setSelected(from);
      return;
    }

    if (target !== null) {
      const isJump = jumps.some((j) => j.to === target);
      skipNextGlideRef.current = true;
      haptic(isJump ? [12, 20, 12] : 12);
      onMove(from, target);
      setSelected(null);
    } else {
      setSelected(from);
    }
  };

  const hintText =
    state.winner !== null
      ? 'Match complete'
      : !canInteract
      ? 'Waiting for opponent'
      : state.chainPiece !== null
      ? 'Chain jump ready! Drag/tap target or End Chain'
      : selected !== null
      ? activeTargets.jumps.length > 0
        ? 'Drag or tap gold dot to capture'
        : activeTargets.steps.length > 0
        ? 'Drag or tap green dot to slide'
        : state.forcedCapture && captureAvailable
        ? 'Pick a gold-ringed bead to capture'
        : 'Pick another bead'
      : state.forcedCapture && captureAvailable
      ? 'Capture available — drag or tap gold-ringed bead'
      : 'Drag or tap a bead (1-tap auto-slides)';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-1.5">
      {/* Top tray: Seat 1 beads captured by Seat 2 */}
      <div className="compact-hide-landscape shrink-0">
        <CapturedTray count={state.captured[1]} beadClass={pieceTheme.trayP0Class} />
      </div>

      <div
        className={`relative h-full max-h-[500px] w-auto max-w-full aspect-[360/520] compact-board-wrap rounded-2xl border-2 shadow-[0_18px_42px_rgba(0,0,0,0.48),inset_0_2px_6px_rgba(255,240,210,0.24)] p-1.5 sm:p-2.5 transition-colors duration-200 ${boardTheme.outerClass}`}
      >
        <div
          className={`w-full h-full rounded-xl border overflow-hidden relative transition-colors duration-200 ${boardTheme.innerClass}`}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 360 520"
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerCancel={handleBoardPointerUp}
            className="w-full h-full block select-none touch-none"
            role="img"
            aria-label="16 Guti Sholo Guti board"
          >
            <defs>
              <radialGradient id="guti16P0" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor={pieceTheme.p0Stops[0]} />
                <stop offset="55%" stopColor={pieceTheme.p0Stops[1]} />
                <stop offset="100%" stopColor={pieceTheme.p0Stops[2]} />
              </radialGradient>
              <radialGradient id="guti16P1" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor={pieceTheme.p1Stops[0]} />
                <stop offset="48%" stopColor={pieceTheme.p1Stops[1]} />
                <stop offset="100%" stopColor={pieceTheme.p1Stops[2]} />
              </radialGradient>
            </defs>

            {/* Subtle center 5x5 battlefield tint */}
            <rect
              x={48}
              y={148}
              width={264}
              height={224}
              rx={6}
              fill={boardTheme.fieldTint}
            />

            {/* Drawn Sholo Guti lines */}
            {GUTI16_EDGES.map(([a, b]) => {
              const p1 = GUTI16_NODES[a];
              const p2 = GUTI16_NODES[b];
              return (
                <g key={`${a}-${b}`}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={boardTheme.edgeHighlight}
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    opacity={0.3}
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={boardTheme.edgeStroke}
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Jump path dashed preview arrows for active bead */}
            {activeTargets.jumps.map((j) => {
              const fromPt = GUTI16_NODES[j.from];
              const toPt = GUTI16_NODES[j.to];
              return (
                <line
                  key={`arrow-${j.from}-${j.to}`}
                  x1={fromPt.x}
                  y1={fromPt.y}
                  x2={toPt.x}
                  y2={toPt.y}
                  stroke="#d97706"
                  strokeWidth={4}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                  opacity={0.85}
                />
              );
            })}

            {/* Capture pop ripple */}
            {captureFlash !== null && (
              <circle
                cx={GUTI16_NODES[captureFlash].x}
                cy={GUTI16_NODES[captureFlash].y}
                r={18}
                fill="none"
                stroke="#ef4444"
                strokeWidth={3.5}
                className="capture-ring"
              />
            )}

            {/* Empty points & target highlights */}
            {GUTI16_NODES.map((node) => {
              const piece = state.board[node.idx];
              const isStepTarget = activeTargets.steps.includes(node.idx);
              const isJumpTarget = activeTargets.jumps.some((j) => j.to === node.idx);
              const isSnapping = snapTarget === node.idx;
              const isLastFrom = state.lastMove?.from === node.idx;

              return (
                <g
                  key={`pt-${node.idx}`}
                  onClick={() => handleEmptyTargetClick(node.idx)}
                  className={isStepTarget || isJumpTarget ? 'cursor-pointer' : 'cursor-default'}
                >
                  <circle cx={node.x} cy={node.y} r={24} fill="transparent" />

                  {isLastFrom && piece === null && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={9}
                      fill="none"
                      stroke={boardTheme.edgeStroke}
                      strokeWidth={1.8}
                      strokeDasharray="3 2"
                      opacity={0.45}
                    />
                  )}

                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={4.5}
                    fill={boardTheme.nodeFill}
                    stroke={boardTheme.nodeStroke}
                    strokeWidth={1}
                  />

                  {isStepTarget && piece === null && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSnapping ? 19 : 13}
                        fill={
                          isSnapping
                            ? 'rgba(34, 197, 94, 0.45)'
                            : 'rgba(22, 163, 74, 0.3)'
                        }
                        stroke={isSnapping ? '#4ade80' : '#15803d'}
                        strokeWidth={isSnapping ? 3.5 : 2.5}
                      />
                      <circle cx={node.x} cy={node.y} r={4} fill="#dcfce7" />
                    </g>
                  )}

                  {isJumpTarget && piece === null && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSnapping ? 21 : 15.5}
                        fill={
                          isSnapping
                            ? 'rgba(250, 204, 21, 0.56)'
                            : 'rgba(234, 179, 8, 0.4)'
                        }
                        stroke={isSnapping ? '#fde047' : '#b45309'}
                        strokeWidth={isSnapping ? 3.8 : 3}
                      />
                      <circle cx={node.x} cy={node.y} r={4.5} fill="#fef3c7" />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Pieces */}
            {GUTI16_NODES.map((node) => {
              const piece = state.board[node.idx];
              if (piece === null) return null;
              if (draggingFrom === node.idx) return null;
              if (glide?.to === node.idx) return null;

              const isSelected = selected === node.idx;
              const isCapturedMid = activeTargets.jumps.some((j) => j.mid === node.idx);
              const isLastTo = state.lastMove?.to === node.idx;
              const ownCanJump = jumpCapableSet.has(node.idx);
              const draggable =
                isMyInteractiveTurn &&
                piece === state.turn &&
                (state.chainPiece === null || state.chainPiece === node.idx);

              return (
                <g
                  key={`bead-${node.idx}`}
                  onPointerDown={(e) => handlePiecePointerDown(e, node.idx)}
                  className={draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}
                >
                  <circle cx={node.x} cy={node.y} r={22} fill="transparent" />
                  {isCapturedMid && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={18.5}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth={3}
                      strokeDasharray="4 2"
                    />
                  )}
                  {isSelected && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={18.5}
                      fill="none"
                      stroke="#f4be2a"
                      strokeWidth={3.5}
                    />
                  )}
                  {!isSelected && ownCanJump && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={17.5}
                      fill="none"
                      stroke="#fef08a"
                      strokeWidth={2.2}
                      opacity={0.9}
                    />
                  )}
                  {isLastTo && !isSelected && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={16.5}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={1.8}
                      opacity={0.65}
                    />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y + 2.2}
                    r={13.5}
                    fill="rgba(16, 8, 2, 0.34)"
                  />
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={13.5}
                    fill={piece === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                    stroke={piece === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                    strokeWidth={2}
                  />
                  <circle
                    cx={node.x - 3.5}
                    cy={node.y - 4}
                    r={2.8}
                    fill="rgba(255,255,255,0.48)"
                  />
                </g>
              );
            })}

            {/* Gliding bead (direct DOM GPU transform) */}
            {glide && (
              <g
                ref={glideBeadRef}
                className="pointer-events-none"
                style={{
                  willChange: 'transform',
                  transform: `translate3d(${GUTI16_NODES[glide.from].x}px, ${GUTI16_NODES[glide.from].y}px, 0)`,
                }}
              >
                <circle cx={0} cy={2.2} r={13.5} fill="rgba(16, 8, 2, 0.34)" />
                <circle
                  cx={0}
                  cy={0}
                  r={13.5}
                  fill={glide.player === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                  stroke={glide.player === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                  strokeWidth={2}
                />
                <circle cx={-3.5} cy={-4} r={2.8} fill="rgba(255,255,255,0.48)" />
              </g>
            )}

            {/* Actively dragged bead (zero React re-renders during drag!) */}
            {draggingFrom !== null && dragRef.current && (
              <g
                ref={dragBeadRef}
                className="pointer-events-none"
                style={{
                  willChange: 'transform',
                  transform: `translate3d(${dragRef.current.x}px, ${dragRef.current.y}px, 0)`,
                }}
              >
                <circle cx={0} cy={4} r={15} fill="rgba(16, 8, 2, 0.34)" />
                <circle cx={0} cy={0} r={19.5} fill="none" stroke="#f4be2a" strokeWidth={3} />
                <circle
                  cx={0}
                  cy={0}
                  r={15}
                  fill={state.turn === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                  stroke={state.turn === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                  strokeWidth={2}
                />
                <circle cx={-4} cy={-4.5} r={3.2} fill="rgba(255,255,255,0.52)" />
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Bottom tray: Seat 2 beads captured by Seat 1 */}
      <div className="compact-hide-landscape shrink-0">
        <CapturedTray count={state.captured[0]} beadClass={pieceTheme.trayP1Class} />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 px-2">
        {canInteract && state.chainPiece !== null && (
          <button
            type="button"
            onClick={onEndChain}
            className="font-f4t min-h-[40px] px-4 py-1.5 rounded-lg bg-[#e8b838] text-[#161512] font-bold text-xs sm:text-sm hover:brightness-105 active:translate-y-px transition whitespace-nowrap cursor-pointer"
          >
            End Chain Turn
          </button>
        )}
        <p className="font-f4t text-xs text-[#cfe0d7] text-center compact-hide-landscape">
          {hintText}
        </p>
      </div>
    </div>
  );
};
