import React from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import type { CarromState, GameId, PlayerSlot, SeatInfo } from '../types/game';
import { FREESTYLE_TARGET_SCORE, GAME_META } from '../types/game';
import { F4TAvatar, F4TName } from './F4TIdentity';

interface ResultModalProps {
  gameId: GameId;
  winner: PlayerSlot | 'draw';
  summaryText: string;
  seats: SeatInfo[];
  inFree4Talk: boolean;
  canRematch: boolean;
  seriesScore?: [number, number];
  carromMatchMode?: 'match25' | 'single' | 'freestyle';
  carromMatchScores?: [number, number];
  carromBoardNumber?: number;
  carromBoardBreakdown?: CarromState['lastBoardBreakdown'];
  carromMatchWinner?: PlayerSlot | 'draw' | null;
  rematchLabel?: string;
  backLabel?: string;
  onRematch: () => void;
  onBackToLobby: () => void;
}

const CONFETTI_PIECES = [
  { left: '8%', color: '#e8b838', drift: '18px', spin: '240deg', dur: '2.2s', delay: '0.02s', size: 8 },
  { left: '16%', color: '#34c77b', drift: '-22px', spin: '-280deg', dur: '2.5s', delay: '0.1s', size: 7 },
  { left: '24%', color: '#f4f1e8', drift: '14px', spin: '310deg', dur: '2.3s', delay: '0.05s', size: 6 },
  { left: '33%', color: '#e0524e', drift: '-16px', spin: '-220deg', dur: '2.6s', delay: '0.14s', size: 8 },
  { left: '42%', color: '#e8b838', drift: '20px', spin: '290deg', dur: '2.1s', delay: '0s', size: 7 },
  { left: '51%', color: '#34c77b', drift: '-14px', spin: '-260deg', dur: '2.4s', delay: '0.08s', size: 8 },
  { left: '60%', color: '#f4e4bd', drift: '22px', spin: '240deg', dur: '2.3s', delay: '0.12s', size: 6 },
  { left: '69%', color: '#e8b838', drift: '-20px', spin: '-300deg', dur: '2.5s', delay: '0.04s', size: 8 },
  { left: '78%', color: '#e0524e', drift: '16px', spin: '270deg', dur: '2.2s', delay: '0.15s', size: 7 },
  { left: '86%', color: '#34c77b', drift: '-18px', spin: '-250deg', dur: '2.4s', delay: '0.06s', size: 7 },
  { left: '92%', color: '#f4f1e8', drift: '-12px', spin: '220deg', dur: '2.3s', delay: '0.11s', size: 6 },
  { left: '29%', color: '#e8b838', drift: '24px', spin: '320deg', dur: '2.7s', delay: '0.18s', size: 6 },
  { left: '64%', color: '#34c77b', drift: '-24px', spin: '-310deg', dur: '2.6s', delay: '0.16s', size: 7 },
  { left: '47%', color: '#f4f1e8', drift: '12px', spin: '260deg', dur: '2.5s', delay: '0.09s', size: 6 },
];

export const ResultModal: React.FC<ResultModalProps> = ({
  gameId,
  winner,
  summaryText,
  seats,
  inFree4Talk,
  canRematch,
  seriesScore,
  carromMatchMode,
  carromMatchScores,
  carromBoardNumber,
  carromBoardBreakdown,
  carromMatchWinner,
  rematchLabel,
  backLabel = 'Back to Lobby',
  onRematch,
  onBackToLobby,
}) => {
  const isCarromMatch25 = gameId === 'carrom' && carromMatchMode === 'match25';
  const isCarromFreestyle = gameId === 'carrom' && carromMatchMode === 'freestyle';
  const isMultiBoardCarrom = isCarromMatch25 || isCarromFreestyle;
  const matchDecided =
    isMultiBoardCarrom && carromMatchWinner !== null && carromMatchWinner !== undefined;
  const displayWinner: PlayerSlot | 'draw' = matchDecided ? carromMatchWinner! : winner;
  const winningSeat = displayWinner === 'draw' ? null : seats[displayWinner];
  const isTeamMode = gameId === 'carrom' && seats.length === 4;
  const winningTeamSeats =
    displayWinner === 'draw'
      ? []
      : isTeamMode
      ? displayWinner === 0
        ? [seats[0], seats[2]]
        : [seats[1], seats[3]]
      : winningSeat
      ? [winningSeat]
      : [];
  const effectiveRematchLabel =
    rematchLabel ?? (isMultiBoardCarrom && !matchDecided ? 'Next Board' : 'Play Again');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 px-4 py-4 overflow-hidden modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label="Match result"
    >
      {/* Subtle golden confetti burst on victory */}
      {winner !== 'draw' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              className="confetti-dot absolute -top-2 rounded-sm opacity-0"
              style={
                {
                  left: c.left,
                  width: `${c.size}px`,
                  height: `${Math.round(c.size * 1.4)}px`,
                  backgroundColor: c.color,
                  '--drift-x': c.drift,
                  '--spin': c.spin,
                  '--dur': c.dur,
                  '--delay': c.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      <div className="relative z-10 w-full max-w-[380px] max-h-[88dvh] overflow-y-auto nice-scroll rounded-2xl bg-[#11352c] border border-[#e8b838] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.6)] flex flex-col items-center gap-3 modal-card-in">
        <div className="relative flex items-center justify-center w-14 h-14">
          {winner !== 'draw' && (
            <span
              aria-hidden="true"
              className="trophy-halo absolute inset-0 rounded-full border-2 border-[#e8b838]"
            />
          )}
          <div className="relative w-12 h-12 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center shadow-[0_4px_16px_rgba(232,184,56,0.4)]">
            <Trophy className="w-6 h-6" />
          </div>
        </div>

        <div className="font-f4t text-xs font-semibold text-[#b4cabf]">
          {GAME_META[gameId].title} ·{' '}
          {isCarromFreestyle
            ? matchDecided
              ? 'Freestyle Complete'
              : `Freestyle · Board ${carromBoardNumber ?? 1}`
            : isCarromMatch25
            ? matchDecided
              ? 'Match Complete'
              : `Board ${carromBoardNumber ?? 1} of 8`
            : 'Match Complete'}
        </div>

        {displayWinner === 'draw' ? (
          <h2 className="font-f4t text-2xl font-bold text-[#f4f1e8]">
            Match Drawn
          </h2>
        ) : isTeamMode ? (
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-2">
              {winningTeamSeats.map((seat) =>
                seat ? (
                  <F4TAvatar
                    key={seat.slot}
                    userId={seat.userId}
                    isBot={seat.kind === 'bot'}
                    inFree4Talk={inFree4Talk}
                    sizeClass="w-11 h-11"
                    ringClass="border-2 border-[#e8b838]"
                  />
                ) : null
              )}
            </div>
            <h2 className="font-f4t text-xl font-bold text-[#e8b838]">
              {displayWinner === 0 ? 'Team White wins!' : 'Team Black wins!'}
              {matchDecided ? ' (Champion)' : ''}
            </h2>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <F4TAvatar
              userId={winningSeat?.userId}
              isBot={winningSeat?.kind === 'bot'}
              inFree4Talk={inFree4Talk}
              sizeClass="w-12 h-12"
              ringClass="border-2 border-[#e8b838]"
            />
            <div className="font-f4t flex items-center justify-center gap-1.5 text-[20px] font-bold leading-[26px] text-[#f4f1e8]">
              <F4TName
                userId={winningSeat?.userId}
                fallbackLabel={
                  winningSeat?.kind === 'bot'
                    ? 'Bot'
                    : displayWinner === 0
                    ? 'Seat 1'
                    : 'Seat 2'
                }
                isBot={winningSeat?.kind === 'bot'}
                inFree4Talk={inFree4Talk}
                widthClass="w-[120px]"
                fontSize="20px"
                fontWeight="700"
                lineHeight="26px"
                color="#E8B838"
                textAlign="right"
              />
              <span className="inline-flex h-[26px] items-center leading-[26px] text-[#f4f1e8]">
                wins{matchDecided ? ' match!' : '!'}
              </span>
            </div>
          </div>
        )}

        <p className="font-f4t text-sm text-[#d6e4dc] max-w-[30ch]">
          {summaryText}
        </p>

        {gameId === 'carrom' && carromBoardBreakdown && (
          <div className="w-full rounded-xl bg-[#0b2720] border border-[#24594a] px-3.5 py-2.5 flex flex-col gap-1.5 text-xs">
            <div className="flex items-center justify-between text-[#d6e4dc]">
              <span>Opponent coins left</span>
              <span className="font-bold tabular-nums text-[#f4f1e8]">
                +{carromBoardBreakdown.coinPoints}
              </span>
            </div>
            {(carromBoardBreakdown.queenBonus > 0 || carromBoardBreakdown.queenCappedAt21) && (
              <div className="flex items-center justify-between text-[#d6e4dc]">
                <span>
                  {carromBoardBreakdown.queenCappedAt21
                    ? 'Queen bonus skipped (≥21 pts)'
                    : 'Red Queen covered'}
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    carromBoardBreakdown.queenBonus > 0 ? 'text-[#fde047]' : 'text-[#9abcb0]'
                  }`}
                >
                  {carromBoardBreakdown.queenBonus > 0
                    ? `+${carromBoardBreakdown.queenBonus}`
                    : '+0'}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 border-t border-[#1e4b3e] text-[#e8b838] font-bold">
              <span>Board points ({carromBoardBreakdown.winner === 0 ? 'White' : 'Black'})</span>
              <span className="tabular-nums">+{carromBoardBreakdown.totalPoints} pts</span>
            </div>
          </div>
        )}

        {isCarromFreestyle && carromMatchScores ? (
          <div className="font-f4t text-xs font-bold text-[#e8b838] bg-[#0b2720] border border-[#24594a] px-3 py-1 rounded-lg tabular-nums">
            Board {carromBoardNumber ?? 1} · Freestyle {carromMatchScores[0]} – {carromMatchScores[1]} (to {FREESTYLE_TARGET_SCORE})
          </div>
        ) : isCarromMatch25 && carromMatchScores ? (
          <div className="font-f4t text-xs font-bold text-[#e8b838] bg-[#0b2720] border border-[#24594a] px-3 py-1 rounded-lg tabular-nums">
            Board {carromBoardNumber ?? 1}/8 · Match {carromMatchScores[0]} – {carromMatchScores[1]} (to 25)
          </div>
        ) : (
          seriesScore &&
          (seriesScore[0] > 0 || seriesScore[1] > 0) && (
            <div className="font-f4t text-xs font-bold text-[#e8b838] bg-[#0b2720] border border-[#24594a] px-3 py-1 rounded-lg tabular-nums">
              Series {seriesScore[0]} – {seriesScore[1]}
            </div>
          )
        )}

        <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-2">
          {canRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="font-f4t flex-1 min-h-[44px] px-4 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {effectiveRematchLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onBackToLobby}
            className="font-f4t flex-1 min-h-[44px] px-4 rounded-xl bg-[#18473b] border border-[#2c6b5a] text-[#f4f1e8] font-semibold text-sm hover:bg-[#1f584a] transition whitespace-nowrap cursor-pointer"
          >
            {backLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
