import React, { useEffect, useState } from 'react';
import type { Guti16State, PlayerSlot } from '../../types/game';
import {
  GUTI16_EDGES,
  GUTI16_NODES,
  getValidTargetsForGuti16Piece,
  playerHasAnyCapture,
} from './engine';

interface Guti16BoardProps {
  state: Guti16State;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  onMove: (from: number, to: number) => void;
  onEndChain: () => void;
}

export const Guti16Board: React.FC<Guti16BoardProps> = ({
  state,
  canInteract,
  mySlot,
  onMove,
  onEndChain,
}) => {
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    if (state.chainPiece !== null) {
      setSelected(state.chainPiece);
    } else {
      setSelected(null);
    }
  }, [state.turn, state.moveCount, state.chainPiece, state.winner]);

  const activeTargets =
    selected !== null
      ? getValidTargetsForGuti16Piece(state, selected)
      : { steps: [], jumps: [] };

  const captureAvailable =
    canInteract &&
    state.winner === null &&
    playerHasAnyCapture(state, state.turn);

  const handleNodeClick = (idx: number) => {
    if (!canInteract || state.winner !== null) return;
    if (mySlot !== null && state.turn !== mySlot) return;

    const piece = state.board[idx];

    if (state.chainPiece !== null) {
      const jump = activeTargets.jumps.find((j) => j.to === idx);
      if (jump) {
        onMove(state.chainPiece, idx);
      }
      return;
    }

    if (piece === state.turn) {
      setSelected((prev) => (prev === idx ? null : idx));
      return;
    }

    if (piece === null && selected !== null) {
      const isJump = activeTargets.jumps.some((j) => j.to === idx);
      const isStep = activeTargets.steps.includes(idx);
      if (isJump || isStep) {
        onMove(selected, idx);
        setSelected(null);
      }
    }
  };

  const hintText =
    state.winner !== null
      ? 'Match complete'
      : !canInteract
      ? 'Waiting for active player'
      : state.chainPiece !== null
      ? 'Chain jump available! Tap a red-ringed capture or press End Chain'
      : selected !== null
      ? activeTargets.jumps.length > 0
        ? 'Tap green dot to slide or amber-ringed dot to jump & capture'
        : activeTargets.steps.length > 0
        ? 'Tap a glowing point to slide'
        : state.forcedCapture && captureAvailable
        ? 'Forced capture is on — select a bead that can jump'
        : 'No moves for this bead — pick another'
      : state.forcedCapture && captureAvailable
      ? 'Capture available — tap a bead marked with gold ring'
      : 'Tap one of your beads to slide or jump over an opponent';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-2">
      <div className="relative h-full max-h-[540px] w-auto max-w-full aspect-[360/520] compact-board-wrap rounded-2xl border-2 border-[#6b4324] bg-gradient-to-br from-[#c99b62] via-[#b8864c] to-[#996a38] shadow-[0_18px_40px_rgba(0,0,0,0.45),inset_0_2px_6px_rgba(255,240,210,0.28)] p-1.5 sm:p-2.5">
        <div className="w-full h-full rounded-xl border border-[#6e4521]/55 bg-gradient-to-b from-[#d4a971] to-[#b5844a] overflow-hidden relative">
          <svg
            viewBox="0 0 360 520"
            className="w-full h-full block select-none"
            role="img"
            aria-label="16 Guti Sholo Guti board"
          >
            <defs>
              <radialGradient id="guti16P0" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fffdf5" />
                <stop offset="55%" stopColor="#f0deb0" />
                <stop offset="100%" stopColor="#b08833" />
              </radialGradient>
              <radialGradient id="guti16P1" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#ff8880" />
                <stop offset="48%" stopColor="#c6322d" />
                <stop offset="100%" stopColor="#561111" />
              </radialGradient>
            </defs>

            {/* Subtle tint over center 5x5 battlefield */}
            <rect
              x={48}
              y={148}
              width={264}
              height={224}
              rx={6}
              fill="rgba(76, 44, 19, 0.06)"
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
                    stroke="#f4dbb2"
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    opacity={0.3}
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#482911"
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Highlight captured spot briefly */}
            {state.lastMove?.captured !== null && state.lastMove?.captured !== undefined && (
              <circle
                cx={GUTI16_NODES[state.lastMove.captured].x}
                cy={GUTI16_NODES[state.lastMove.captured].y}
                r={15}
                fill="none"
                stroke="#ef4444"
                strokeWidth={2.5}
                strokeDasharray="3 3"
                opacity={0.75}
              />
            )}

            {/* Nodes and pieces */}
            {GUTI16_NODES.map((node) => {
              const piece = state.board[node.idx];
              const isSelected = selected === node.idx;
              const isStepTarget = activeTargets.steps.includes(node.idx);
              const isJumpTarget = activeTargets.jumps.some((j) => j.to === node.idx);
              const isCapturedMid = activeTargets.jumps.some((j) => j.mid === node.idx);
              const isLastTo = state.lastMove?.to === node.idx;
              const isLastFrom = state.lastMove?.from === node.idx;

              const ownCanJump =
                canInteract &&
                state.winner === null &&
                piece === state.turn &&
                (state.chainPiece === null || state.chainPiece === node.idx) &&
                getValidTargetsForGuti16Piece(state, node.idx).jumps.length > 0;

              const interactive =
                canInteract &&
                state.winner === null &&
                (isStepTarget ||
                  isJumpTarget ||
                  (piece === state.turn &&
                    (state.chainPiece === null || state.chainPiece === node.idx)));

              return (
                <g
                  key={node.idx}
                  onClick={() => handleNodeClick(node.idx)}
                  className={interactive ? 'cursor-pointer' : 'cursor-default'}
                >
                  {/* Generous touch target */}
                  <circle cx={node.x} cy={node.y} r={24} fill="transparent" />

                  {/* Last move origin */}
                  {isLastFrom && piece === null && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={9}
                      fill="none"
                      stroke="#482911"
                      strokeWidth={1.8}
                      strokeDasharray="3 2"
                      opacity={0.55}
                    />
                  )}

                  {/* Base intersection dot */}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={4.5}
                    fill="#482911"
                    stroke="#f3d8ad"
                    strokeWidth={1}
                  />

                  {/* Valid slide destination */}
                  {isStepTarget && piece === null && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={13}
                        fill="rgba(22, 163, 74, 0.3)"
                        stroke="#15803d"
                        strokeWidth={2.5}
                      />
                      <circle cx={node.x} cy={node.y} r={4} fill="#dcfce7" />
                    </g>
                  )}

                  {/* Valid jump destination */}
                  {isJumpTarget && piece === null && (
                    <g>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={15}
                        fill="rgba(234, 179, 8, 0.38)"
                        stroke="#b45309"
                        strokeWidth={3}
                      />
                      <circle cx={node.x} cy={node.y} r={4.5} fill="#fef3c7" />
                    </g>
                  )}

                  {/* Piece */}
                  {piece !== null && (
                    <g>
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
                          opacity={0.85}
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
                      {/* Drop shadow */}
                      <circle
                        cx={node.x}
                        cy={node.y + 2}
                        r={13.5}
                        fill="rgba(30, 14, 4, 0.35)"
                      />
                      {/* Bead body */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={13.5}
                        fill={piece === 0 ? 'url(#guti16P0)' : 'url(#guti16P1)'}
                        stroke={piece === 0 ? '#6e5012' : '#3a0909'}
                        strokeWidth={2}
                      />
                      <circle
                        cx={node.x - 3.5}
                        cy={node.y - 4}
                        r={2.8}
                        fill="rgba(255,255,255,0.45)"
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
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
