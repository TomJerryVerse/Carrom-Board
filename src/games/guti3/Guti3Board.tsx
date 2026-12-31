import React, { useEffect, useState } from 'react';
import type { Guti3State, PlayerSlot } from '../../types/game';
import {
  GUTI3_COORDS,
  GUTI3_EDGES,
  getGuti3ValidDestinations,
} from './engine';

interface Guti3BoardProps {
  state: Guti3State;
  canInteract: boolean;
  mySlot: PlayerSlot | null;
  onMove: (from: number | null, to: number) => void;
}

export const Guti3Board: React.FC<Guti3BoardProps> = ({
  state,
  canInteract,
  mySlot,
  onMove,
}) => {
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    setSelected(null);
  }, [state.turn, state.moveCount, state.winner]);

  const validTargets =
    selected !== null ? getGuti3ValidDestinations(state, selected) : [];

  const handleNodeClick = (index: number) => {
    if (!canInteract || state.winner !== null) return;
    if (mySlot !== null && state.turn !== mySlot) return;

    if (state.phase === 'place') {
      if (state.board[index] === null) {
        onMove(null, index);
      }
      return;
    }

    const piece = state.board[index];
    if (piece === state.turn) {
      setSelected((prev) => (prev === index ? null : index));
      return;
    }

    if (piece === null && selected !== null && validTargets.includes(index)) {
      onMove(selected, index);
      setSelected(null);
    }
  };

  const hintText =
    state.winner !== null
      ? 'Match complete'
      : !canInteract
      ? 'Waiting for active player'
      : state.phase === 'place'
      ? `Tap any empty point to place your bead (${3 - state.placed[state.turn]} left)`
      : selected !== null
      ? 'Tap a glowing point to slide'
      : state.variant === 'slide'
      ? 'Tap one of your beads to slide (home row does not win)'
      : 'Tap one of your beads to slide along a line';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full min-h-0 gap-2 sm:gap-3">
      <div className="relative w-full max-w-[380px] sm:max-w-[420px] aspect-square compact-board-wrap rounded-2xl border-2 border-[#6e4627] bg-gradient-to-br from-[#c99b62] via-[#b8874d] to-[#9b6c39] shadow-[0_18px_40px_rgba(0,0,0,0.45),inset_0_2px_6px_rgba(255,240,210,0.3)] p-2 sm:p-3">
        {/* Subtle inner wood rim */}
        <div className="w-full h-full rounded-xl border border-[#724722]/60 bg-gradient-to-b from-[#d3a76f] to-[#b8874f] relative overflow-hidden">
          <svg
            viewBox="0 0 360 360"
            className="w-full h-full block select-none"
            role="img"
            aria-label="3 Guti board"
          >
            <defs>
              <radialGradient id="guti3P0" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fffdf4" />
                <stop offset="55%" stopColor="#f0dfb2" />
                <stop offset="100%" stopColor="#b58d38" />
              </radialGradient>
              <radialGradient id="guti3P1" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#ff8880" />
                <stop offset="48%" stopColor="#c93531" />
                <stop offset="100%" stopColor="#5d1313" />
              </radialGradient>
              <filter id="guti3Shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#231206" floodOpacity="0.45" />
              </filter>
            </defs>

            {/* Subtle home-row indicator bands in classic slide mode */}
            {state.variant === 'slide' && (
              <>
                <line
                  x1={52}
                  y1={60}
                  x2={308}
                  y2={60}
                  stroke="#7f1d1d"
                  strokeWidth={10}
                  strokeLinecap="round"
                  opacity={0.18}
                />
                <line
                  x1={52}
                  y1={300}
                  x2={308}
                  y2={300}
                  stroke="#fff8e1"
                  strokeWidth={10}
                  strokeLinecap="round"
                  opacity={0.25}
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
                  stroke="#f4dbb2"
                  strokeWidth={6}
                  strokeLinecap="round"
                  opacity={0.35}
                />
                <line
                  x1={GUTI3_COORDS[a].x}
                  y1={GUTI3_COORDS[a].y}
                  x2={GUTI3_COORDS[b].x}
                  y2={GUTI3_COORDS[b].y}
                  stroke="#4c2c13"
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              </g>
            ))}

            {/* Highlight winning line */}
            {state.winLine && (
              <line
                x1={GUTI3_COORDS[state.winLine[0]].x}
                y1={GUTI3_COORDS[state.winLine[0]].y}
                x2={GUTI3_COORDS[state.winLine[2]].x}
                y2={GUTI3_COORDS[state.winLine[2]].y}
                stroke="#22c55e"
                strokeWidth={10}
                strokeLinecap="round"
                opacity={0.75}
              />
            )}

            {/* Intersection nodes + interactive hit areas */}
            {GUTI3_COORDS.map((pt, idx) => {
              const piece = state.board[idx];
              const isSelected = selected === idx;
              const isValidTarget =
                canInteract &&
                state.winner === null &&
                ((state.phase === 'place' && piece === null) ||
                  validTargets.includes(idx));
              const isLastFrom = state.lastMove?.from === idx;
              const isLastTo = state.lastMove?.to === idx;
              const isWinNode = state.winLine?.includes(idx) ?? false;

              return (
                <g
                  key={idx}
                  onClick={() => handleNodeClick(idx)}
                  className={
                    canInteract &&
                    state.winner === null &&
                    (isValidTarget || piece === state.turn)
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }
                >
                  {/* Generous touch target */}
                  <circle cx={pt.x} cy={pt.y} r={34} fill="transparent" />

                  {/* Last move origin ring */}
                  {isLastFrom && piece === null && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={13}
                      fill="none"
                      stroke="#4c2c13"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      opacity={0.55}
                    />
                  )}

                  {/* Base intersection dot */}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={idx === 4 ? 9 : 7}
                    fill="#4c2c13"
                    stroke="#f3d8ad"
                    strokeWidth={1.5}
                  />

                  {/* Valid destination highlight */}
                  {isValidTarget && piece === null && (
                    <g>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={state.phase === 'place' ? 16 : 19}
                        fill="rgba(22, 163, 74, 0.25)"
                        stroke="#15803d"
                        strokeWidth={3}
                      />
                      <circle cx={pt.x} cy={pt.y} r={5} fill="#dcfce7" />
                    </g>
                  )}

                  {/* Bead piece */}
                  {piece !== null && (
                    <g filter="url(#guti3Shadow)">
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
                      {isLastTo && !isSelected && !isWinNode && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={26}
                          fill="none"
                          stroke="#fef3c7"
                          strokeWidth={2.5}
                          opacity={0.75}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={21}
                        fill={piece === 0 ? 'url(#guti3P0)' : 'url(#guti3P1)'}
                        stroke={piece === 0 ? '#6e5012' : '#3a0909'}
                        strokeWidth={2.5}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={12}
                        fill="none"
                        stroke={piece === 0 ? 'rgba(110,80,18,0.35)' : 'rgba(255,220,210,0.35)'}
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={pt.x - 5}
                        cy={pt.y - 6}
                        r={4}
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

      <p className="font-f4t text-xs sm:text-[13px] text-[#cfe0d7] text-center px-2 compact-hide-landscape">
        {hintText}
      </p>
    </div>
  );
};
