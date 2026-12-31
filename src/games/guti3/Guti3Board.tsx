import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Guti3State, PlayerSlot } from '../../types/game';
import {
  GUTI3_COORDS,
  GUTI3_EDGES,
  getGuti3ValidDestinations,
} from './engine';
import { sound } from '../../utils/sound';
import { haptic } from '../../utils/haptics';
import {
  getGutiBoardTheme,
  getGutiPieceTheme,
  type GutiBoardThemeId,
  type GutiPieceThemeId,
} from '../../config/themes';

interface Guti3BoardProps {
  state: Guti3State;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  boardThemeId?: GutiBoardThemeId;
  pieceThemeId?: GutiPieceThemeId;
  onMove: (from: number | null, to: number) => void;
}

export const Guti3Board: React.FC<Guti3BoardProps> = ({
  state,
  canInteract,
  mySlot,
  boardThemeId = 'classic',
  pieceThemeId = 'classic',
  onMove,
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
    player: PlayerSlot;
    targets: number[];
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    wasSelected: boolean;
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

  const lastMoveSeenRef = useRef<number>(state.moveCount);
  const skipNextGlideRef = useRef<boolean>(false);

  useEffect(() => {
    setSelected(null);
    setDraggingFrom(null);
    setSnapTarget(null);
    dragRef.current = null;
  }, [state.turn, state.moveCount, state.winner]);

  // Smooth slide animation for moves that weren't just dragged by the player
  useEffect(() => {
    if (
      state.moveCount > 0 &&
      state.moveCount !== lastMoveSeenRef.current &&
      state.lastMove &&
      state.lastMove.from !== null
    ) {
      lastMoveSeenRef.current = state.moveCount;
      if (skipNextGlideRef.current) {
        skipNextGlideRef.current = false;
        return;
      }
      setGlide({
        from: state.lastMove.from,
        to: state.lastMove.to,
        player: state.lastMove.player,
      });
      const t = window.setTimeout(() => setGlide(null), 205);
      return () => window.clearTimeout(t);
    }
    lastMoveSeenRef.current = state.moveCount;
    skipNextGlideRef.current = false;
  }, [state.moveCount, state.lastMove]);

  // Drive glide via direct DOM transform with double rAF for guaranteed silky motion
  useEffect(() => {
    if (!glide) return;
    const el = glideBeadRef.current;
    if (!el) return;
    const fromPt = GUTI3_COORDS[glide.from];
    const toPt = GUTI3_COORDS[glide.to];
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

  const activeFrom = draggingFrom ?? selected;
  const validTargets = useMemo(
    () => (activeFrom !== null ? getGuti3ValidDestinations(state, activeFrom) : []),
    [state, activeFrom]
  );

  const clientToSvg = (clientX: number, clientY: number) => {
    const rect = cachedRectRef.current ?? svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 180, y: 180 };
    return {
      x: ((clientX - rect.left) / rect.width) * 360,
      y: ((clientY - rect.top) / rect.height) * 360,
    };
  };

  const applyDragTransform = () => {
    dragRafRef.current = null;
    const d = dragRef.current;
    const el = dragBeadRef.current;
    if (!d || !el) return;
    el.style.transform = `translate3d(${d.x}px, ${d.y}px, 0)`;
  };

  const handleEmptyNodeClick = (index: number) => {
    if (!isMyInteractiveTurn) return;
    if (state.phase === 'place') {
      if (state.board[index] === null) {
        haptic(12);
        onMove(null, index);
      }
      return;
    }
    if (selected !== null && state.board[index] === null && validTargets.includes(index)) {
      haptic(14);
      onMove(selected, index);
      setSelected(null);
    }
  };

  const handlePiecePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    idx: number
  ) => {
    if (!isMyInteractiveTurn || state.phase !== 'slide') return;
    if (state.board[idx] !== state.turn) return;
    e.stopPropagation();

    const svg = svgRef.current;
    cachedRectRef.current = svg ? svg.getBoundingClientRect() : null;
    const pt = clientToSvg(e.clientX, e.clientY);
    const targets = getGuti3ValidDestinations(state, idx);

    try {
      svg?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture issues
    }

    sound.playSelect();
    haptic(8);
    dragRef.current = {
      from: idx,
      player: state.turn,
      targets,
      pointerId: e.pointerId,
      startX: pt.x,
      startY: pt.y,
      x: pt.x,
      y: pt.y,
      moved: false,
      wasSelected: selected === idx,
      snapTarget: null,
    };
    setSelected(idx);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    d.x = pt.x;
    d.y = pt.y;

    if (!d.moved && Math.hypot(pt.x - d.startX, pt.y - d.startY) > 10) {
      d.moved = true;
      setDraggingFrom(d.from);
    }

    if (!d.moved) return;

    // Find closest valid snap target within generous 52px radius
    let best: number | null = null;
    let bestDist = 52;
    for (const t of d.targets) {
      const dist = Math.hypot(GUTI3_COORDS[t].x - pt.x, GUTI3_COORDS[t].y - pt.y);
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

    const { from, moved, snapTarget: target } = d;
    dragRef.current = null;
    cachedRectRef.current = null;
    setDraggingFrom(null);
    setSnapTarget(null);

    if (!moved) {
      if (d.wasSelected) setSelected(null);
      return;
    }

    if (target !== null) {
      skipNextGlideRef.current = true;
      haptic(14);
      onMove(from, target);
      setSelected(null);
    } else {
      setSelected(from);
    }
  };

  const isOpeningHint =
    isMyInteractiveTurn &&
    state.phase === 'slide' &&
    state.moveCount < 2 &&
    activeFrom === null;

  const hintText =
    state.winner !== null
      ? 'Match complete'
      : !canInteract
      ? 'Waiting for opponent'
      : state.phase === 'place'
      ? `Tap any empty point (${3 - state.placed[state.turn]} left)`
      : activeFrom !== null
      ? 'Drag or tap a glowing point'
      : state.variant === 'slide'
      ? 'Drag or tap a bead (home row cannot win)'
      : 'Drag or tap a bead to slide';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-2 sm:gap-3">
      <div
        className={`relative w-full max-w-[380px] sm:max-w-[420px] aspect-square compact-board-wrap rounded-2xl border-2 shadow-[0_18px_42px_rgba(0,0,0,0.48),inset_0_2px_6px_rgba(255,240,210,0.25)] p-2 sm:p-3 transition-colors duration-200 ${boardTheme.outerClass}`}
      >
        <div
          className={`w-full h-full rounded-xl border relative overflow-hidden transition-colors duration-200 ${boardTheme.innerClass}`}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 360 360"
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerCancel={handleBoardPointerUp}
            className="w-full h-full block select-none touch-none"
            role="img"
            aria-label="3 Guti board"
          >
            <defs>
              <radialGradient id="guti3P0" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor={pieceTheme.p0Stops[0]} />
                <stop offset="55%" stopColor={pieceTheme.p0Stops[1]} />
                <stop offset="100%" stopColor={pieceTheme.p0Stops[2]} />
              </radialGradient>
              <radialGradient id="guti3P1" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor={pieceTheme.p1Stops[0]} />
                <stop offset="48%" stopColor={pieceTheme.p1Stops[1]} />
                <stop offset="100%" stopColor={pieceTheme.p1Stops[2]} />
              </radialGradient>
            </defs>

            {/* Subtle home-row indicator bands in classic slide mode */}
            {state.variant === 'slide' && (
              <>
                <line
                  x1={52}
                  y1={60}
                  x2={308}
                  y2={60}
                  stroke={boardTheme.homeBandP1}
                  strokeWidth={11}
                  strokeLinecap="round"
                />
                <line
                  x1={52}
                  y1={300}
                  x2={308}
                  y2={300}
                  stroke={boardTheme.homeBandP0}
                  strokeWidth={11}
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Carved board lines */}
            {GUTI3_EDGES.map(([a, b]) => (
              <g key={`${a}-${b}`}>
                <line
                  x1={GUTI3_COORDS[a].x}
                  y1={GUTI3_COORDS[a].y}
                  x2={GUTI3_COORDS[b].x}
                  y2={GUTI3_COORDS[b].y}
                  stroke={boardTheme.edgeHighlight}
                  strokeWidth={6}
                  strokeLinecap="round"
                  opacity={0.35}
                />
                <line
                  x1={GUTI3_COORDS[a].x}
                  y1={GUTI3_COORDS[a].y}
                  x2={GUTI3_COORDS[b].x}
                  y2={GUTI3_COORDS[b].y}
                  stroke={boardTheme.edgeStroke}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              </g>
            ))}

            {/* Highlight winning line */}
            {state.winLine && (
              <g className="win-glow">
                <line
                  x1={GUTI3_COORDS[state.winLine[0]].x}
                  y1={GUTI3_COORDS[state.winLine[0]].y}
                  x2={GUTI3_COORDS[state.winLine[2]].x}
                  y2={GUTI3_COORDS[state.winLine[2]].y}
                  stroke="#fef08a"
                  strokeWidth={17}
                  strokeLinecap="round"
                  opacity={0.48}
                />
                <line
                  x1={GUTI3_COORDS[state.winLine[0]].x}
                  y1={GUTI3_COORDS[state.winLine[0]].y}
                  x2={GUTI3_COORDS[state.winLine[2]].x}
                  y2={GUTI3_COORDS[state.winLine[2]].y}
                  stroke="#22c55e"
                  strokeWidth={9}
                  strokeLinecap="round"
                  opacity={0.95}
                />
              </g>
            )}

            {/* Empty points & target rings */}
            {GUTI3_COORDS.map((pt, idx) => {
              const piece = state.board[idx];
              const isValidTarget =
                isMyInteractiveTurn &&
                ((state.phase === 'place' && piece === null) ||
                  validTargets.includes(idx));
              const isSnapping = snapTarget === idx;
              const isLastFrom = state.lastMove?.from === idx;

              return (
                <g
                  key={`node-${idx}`}
                  onClick={() => handleEmptyNodeClick(idx)}
                  className={isValidTarget ? 'cursor-pointer' : 'cursor-default'}
                >
                  <circle cx={pt.x} cy={pt.y} r={34} fill="transparent" />

                  {isLastFrom && piece === null && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={13}
                      fill="none"
                      stroke={boardTheme.edgeStroke}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      opacity={0.45}
                    />
                  )}

                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={idx === 4 ? 9 : 7}
                    fill={boardTheme.nodeFill}
                    stroke={boardTheme.nodeStroke}
                    strokeWidth={1.5}
                  />

                  {isValidTarget && piece === null && (
                    <g>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSnapping ? 26 : state.phase === 'place' ? 16 : 20}
                        fill={
                          isSnapping
                            ? 'rgba(34, 197, 94, 0.4)'
                            : 'rgba(22, 163, 74, 0.25)'
                        }
                        stroke={isSnapping ? '#4ade80' : '#15803d'}
                        strokeWidth={isSnapping ? 4 : 3}
                      />
                      <circle cx={pt.x} cy={pt.y} r={5.5} fill="#dcfce7" />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Pieces (zero SVG filter blur for silky 60/120fps drag!) */}
            {GUTI3_COORDS.map((pt, idx) => {
              const piece = state.board[idx];
              if (piece === null) return null;
              if (draggingFrom === idx) return null;
              if (glide && glide.to === idx) return null;

              const isSelected = selected === idx;
              const isWinNode = state.winLine?.includes(idx) ?? false;
              const isLastTo = state.lastMove?.to === idx;
              const movableHint =
                isOpeningHint &&
                piece === state.turn &&
                getGuti3ValidDestinations(state, idx).length > 0;

              return (
                <g
                  key={`piece-${idx}`}
                  onPointerDown={(e) => handlePiecePointerDown(e, idx)}
                  className={
                    isMyInteractiveTurn && piece === state.turn && state.phase === 'slide'
                      ? 'cursor-grab active:cursor-grabbing'
                      : 'cursor-default'
                  }
                >
                  {(isSelected || isWinNode) && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={27}
                      fill="none"
                      stroke={isWinNode ? '#22c55e' : '#f4be2a'}
                      strokeWidth={4}
                    />
                  )}
                  {movableHint && !isSelected && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={26}
                      fill="none"
                      stroke="#fef08a"
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                      opacity={0.8}
                    />
                  )}
                  {isLastTo && !isSelected && !isWinNode && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={26}
                      fill="none"
                      stroke="#fef3c7"
                      strokeWidth={2.2}
                      opacity={0.7}
                    />
                  )}
                  {/* Zero-cost crisp contact shadow */}
                  <circle cx={pt.x} cy={pt.y + 3.5} r={21} fill="rgba(16, 8, 2, 0.34)" />
                  <circle cx={pt.x} cy={pt.y} r={30} fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={21}
                    fill={piece === 0 ? 'url(#guti3P0)' : 'url(#guti3P1)'}
                    stroke={piece === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                    strokeWidth={2.5}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={12}
                    fill="none"
                    stroke={piece === 0 ? pieceTheme.p0Inner : pieceTheme.p1Inner}
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={pt.x - 5}
                    cy={pt.y - 6}
                    r={4}
                    fill="rgba(255,255,255,0.48)"
                  />
                </g>
              );
            })}

            {/* Gliding piece (direct DOM transform, GPU accelerated) */}
            {glide && (
              <g
                ref={glideBeadRef}
                className="pointer-events-none"
                style={{
                  willChange: 'transform',
                  transform: `translate3d(${GUTI3_COORDS[glide.from].x}px, ${GUTI3_COORDS[glide.from].y}px, 0)`,
                }}
              >
                <circle cx={0} cy={3.5} r={21} fill="rgba(16, 8, 2, 0.32)" />
                <circle
                  cx={0}
                  cy={0}
                  r={21}
                  fill={glide.player === 0 ? 'url(#guti3P0)' : 'url(#guti3P1)'}
                  stroke={glide.player === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                  strokeWidth={2.5}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={12}
                  fill="none"
                  stroke={glide.player === 0 ? pieceTheme.p0Inner : pieceTheme.p1Inner}
                  strokeWidth={1.5}
                />
                <circle cx={-5} cy={-6} r={4} fill="rgba(255,255,255,0.48)" />
              </g>
            )}

            {/* Actively dragged bead (updated directly via ref at 60/120fps!) */}
            {draggingFrom !== null && dragRef.current && (
              <g
                ref={dragBeadRef}
                className="pointer-events-none"
                style={{
                  willChange: 'transform',
                  transform: `translate3d(${dragRef.current.x}px, ${dragRef.current.y}px, 0)`,
                }}
              >
                <circle cx={0} cy={6} r={22} fill="rgba(16, 8, 2, 0.32)" />
                <circle cx={0} cy={0} r={27} fill="none" stroke="#f4be2a" strokeWidth={3.5} />
                <circle
                  cx={0}
                  cy={0}
                  r={22.5}
                  fill={state.turn === 0 ? 'url(#guti3P0)' : 'url(#guti3P1)'}
                  stroke={state.turn === 0 ? pieceTheme.p0Stroke : pieceTheme.p1Stroke}
                  strokeWidth={2.5}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={12.5}
                  fill="none"
                  stroke={state.turn === 0 ? pieceTheme.p0Inner : pieceTheme.p1Inner}
                  strokeWidth={1.5}
                />
                <circle cx={-5} cy={-6} r={4} fill="rgba(255,255,255,0.52)" />
              </g>
            )}
          </svg>
        </div>
      </div>

      <p className="font-f4t text-xs text-[#cfe0d7] text-center px-2 compact-hide-landscape">
        {hintText}
      </p>
    </div>
  );
};
