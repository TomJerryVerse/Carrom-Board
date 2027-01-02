import React, { useEffect } from 'react';
import { BarChart3, Eye, X } from 'lucide-react';
import {
  FREESTYLE_TARGET_SCORE,
  type CarromState,
  type SeatInfo,
} from '../types/game';
import { F4TAvatar, F4TName } from './F4TIdentity';

interface CarromStatsModalProps {
  state: CarromState;
  seats: SeatInfo[];
  inFree4Talk: boolean;
  matchMode: 'match25' | 'single' | 'freestyle';
  matchScores: [number, number];
  boardNumber: number;
  spectatorCount: number;
  onClose: () => void;
}

export const CarromStatsModal: React.FC<CarromStatsModalProps> = ({
  state,
  seats,
  inFree4Talk,
  matchMode,
  matchScores,
  boardNumber,
  spectatorCount,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isFreestyle = !!state.freestyleMode || matchMode === 'freestyle';
  const isMatch25 = !isFreestyle && matchMode === 'match25';
  const isTeamMode = seats.length === 4;
  const whiteSeats = isTeamMode ? [seats[0], seats[2]] : [seats[0]];
  const blackSeats = isTeamMode ? [seats[1], seats[3]] : [seats[1]];

  const queenOnBoard = state.queenStatus === 'on_board';
  const queenLabel =
    state.queenStatus === 'covered_0'
      ? 'White'
      : state.queenStatus === 'covered_1'
      ? 'Black'
      : state.queenStatus === 'pending_0'
      ? 'Pending (W)'
      : state.queenStatus === 'pending_1'
      ? 'Pending (B)'
      : 'On board';

  const coinsLeft = state.coins.filter((c) => !c.pocketed).length;
  const dueWhite = state.dueCount?.[0] ?? 0;
  const dueBlack = state.dueCount?.[1] ?? 0;
  const modeLabel = state.practiceMode
    ? 'Practice'
    : isFreestyle
    ? `Freestyle · to ${FREESTYLE_TARGET_SCORE}`
    : isMatch25
    ? `Board ${boardNumber}/8 · to 25`
    : 'Single Board';

  const renderTeamHeader = (team: 0 | 1, teamSeats: SeatInfo[]) => (
    <div className="flex flex-col items-center gap-1.5 min-w-0">
      <div className="flex items-center justify-center -space-x-1.5">
        {teamSeats.map((s) =>
          s ? (
            <F4TAvatar
              key={s.slot}
              userId={s.userId}
              isBot={s.kind === 'bot'}
              inFree4Talk={inFree4Talk}
              sizeClass="w-7 h-7"
              ringClass={team === 0 ? 'ring-1 ring-[#e8b838]' : 'ring-1 ring-[#34c77b]'}
            />
          ) : null
        )}
      </div>
      <div className="flex items-center gap-1 text-[11px] font-bold text-[#f4f1e8] max-w-full">
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 ${
            team === 0
              ? 'bg-[#efe1be] border border-[#8f7441]'
              : 'bg-[#1f2429] border border-[#8a949e]'
          }`}
        />
        {isTeamMode ? (
          <span>{team === 0 ? 'White' : 'Black'}</span>
        ) : (
          <F4TName
            userId={teamSeats[0]?.userId}
            fallbackLabel={teamSeats[0]?.kind === 'bot' ? 'Bot' : team === 0 ? 'White' : 'Black'}
            isBot={teamSeats[0]?.kind === 'bot'}
            inFree4Talk={inFree4Talk}
            widthClass="w-[82px]"
            fontSize="11px"
            fontWeight="700"
            lineHeight="14px"
            color="#F4F1E8"
            textAlign="center"
          />
        )}
      </div>
    </div>
  );

  const statRows: Array<{ label: string; left: string | number; right: string | number }> = [
    ...(isFreestyle
      ? [
          {
            label: 'Points',
            left: `${matchScores[0]}/${FREESTYLE_TARGET_SCORE}`,
            right: `${matchScores[1]}/${FREESTYLE_TARGET_SCORE}`,
          },
        ]
      : isMatch25
      ? [
          {
            label: 'Match pts',
            left: `${matchScores[0]}/25`,
            right: `${matchScores[1]}/25`,
          },
        ]
      : []),
    {
      label: 'Pocketed',
      left: `${state.pocketedWhite}/9`,
      right: `${state.pocketedBlack}/9`,
    },
    {
      label: 'Fouls',
      left: state.foulCount[0],
      right: state.foulCount[1],
    },
    ...(!isFreestyle && (dueWhite > 0 || dueBlack > 0)
      ? [{ label: 'Due', left: dueWhite, right: dueBlack }]
      : []),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 py-4 modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label="Match stats"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[330px] rounded-2xl bg-[#0b2620] border border-[#225849] shadow-[0_24px_56px_rgba(0,0,0,0.58)] overflow-hidden modal-card-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-[#194237] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="w-4 h-4 text-[#e8b838] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-f4t text-sm font-bold text-[#f4f1e8] leading-tight">
                Match Stats
              </h2>
              <p className="font-f4t text-[10px] font-medium text-[#84ab9d] leading-tight">
                {modeLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stats"
            className="w-7 h-7 rounded-lg bg-[#071c17] border border-[#1d4a3d] text-[#9fc0b2] hover:text-[#f4f1e8] hover:border-[#3c7b67] flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Teams */}
        <div className="px-3.5 py-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-[#163b31]">
          {renderTeamHeader(0, whiteSeats)}
          <span className="text-[10px] font-extrabold tracking-[0.18em] text-[#e8b838]/85">
            VS
          </span>
          {renderTeamHeader(1, blackSeats)}
        </div>

        {/* Stat comparison rows */}
        <div className="divide-y divide-[#163b31]">
          {statRows.map((row) => (
            <div
              key={row.label}
              className="h-9 px-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs tabular-nums"
            >
              <span className="font-bold text-[#f4f1e8] text-center">{row.left}</span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7fa798] whitespace-nowrap">
                {row.label}
              </span>
              <span className="font-bold text-[#f4f1e8] text-center">{row.right}</span>
            </div>
          ))}
        </div>

        {/* Summary footer chips */}
        <div className="px-3.5 py-2.5 border-t border-[#194237] bg-[#08201a] flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#9fc0b2] tabular-nums">
          <span>
            Queen:{' '}
            <strong className={queenOnBoard ? 'text-[#f4f1e8]' : 'text-[#e8b838]'}>
              {queenLabel}
            </strong>
          </span>
          <span>
            Shots: <strong className="text-[#f4f1e8]">{state.shotCount}</strong>
          </span>
          <span>
            Left: <strong className="text-[#f4f1e8]">{coinsLeft}</strong>
          </span>
          {spectatorCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[#9fc0b2]">
              <Eye className="w-3 h-3 text-[#8cb8a8]" aria-hidden="true" />
              <strong className="text-[#f4f1e8]">{spectatorCount}</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
