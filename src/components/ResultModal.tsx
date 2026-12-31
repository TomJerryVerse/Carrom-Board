import React from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import type { GameId, PlayerSlot, SeatInfo } from '../types/game';
import { GAME_META } from '../types/game';
import { F4TAvatar, F4TName } from './F4TIdentity';

interface ResultModalProps {
  gameId: GameId;
  winner: PlayerSlot | 'draw';
  summaryText: string;
  seats: [SeatInfo, SeatInfo];
  inFree4Talk: boolean;
  canRematch: boolean;
  backLabel?: string;
  onRematch: () => void;
  onBackToLobby: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  gameId,
  winner,
  summaryText,
  seats,
  inFree4Talk,
  canRematch,
  backLabel = 'Back to Lobby',
  onRematch,
  onBackToLobby,
}) => {
  const winningSeat = winner === 'draw' ? null : seats[winner];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 py-4"
      role="dialog"
      aria-modal="true"
      aria-label="Match result"
    >
      <div className="w-full max-w-[380px] max-h-[88dvh] overflow-y-auto nice-scroll rounded-2xl bg-[#11352c] border border-[#e8b838] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.6)] flex flex-col items-center gap-3 fade-in-slide">
        <div className="w-12 h-12 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center">
          <Trophy className="w-6 h-6" />
        </div>

        <div className="font-f4t text-xs font-semibold text-[#b4cabf]">
          {GAME_META[gameId].title} · Match Complete
        </div>

        {winner === 'draw' ? (
          <h2 className="font-f4t text-2xl font-bold text-[#f4f1e8]">
            Match Drawn
          </h2>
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
                    : winner === 0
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
                wins!
              </span>
            </div>
          </div>
        )}

        <p className="font-f4t text-sm text-[#d6e4dc] max-w-[30ch]">
          {summaryText}
        </p>

        <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-2">
          {canRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="font-f4t flex-1 min-h-[44px] px-4 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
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
