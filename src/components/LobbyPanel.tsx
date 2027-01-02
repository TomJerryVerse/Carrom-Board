import React, { useState } from 'react';
import { Bot, Play, Settings2, Target, UserMinus, UserPlus, Users, X } from 'lucide-react';
import {
  GAME_META,
  teamOfSeat,
  type BotDifficulty,
  type GameId,
  type LobbyState,
  type RoomSettings,
  type SeatIndex,
  type SeatInfo,
} from '../types/game';
import { F4TAvatar, F4TName } from './F4TIdentity';
import { CURRENT_VARIANT, IS_SINGLE_GAME } from '../config/appVariant';

interface LobbyPanelProps {
  lobby: LobbyState;
  inFree4Talk: boolean;
  meId: string | null;
  isOwner: boolean;
  onSelectGame: (gameId: GameId) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onSetPlayerCount: (count: 2 | 4) => void;
  onSit: (slot: SeatIndex) => void;
  onStand: () => void;
  onAddBot: (slot: SeatIndex) => void;
  onFillBots: () => void;
  onRemoveBot: (slot: SeatIndex) => void;
  onKick: (userId: string) => void;
  onStart: () => void;
  onStartPractice: () => void;
  onCloseRoom: () => void;
  onLeaveRoom: () => void;
}

const GAME_ORDER: GameId[] = CURRENT_VARIANT.games;

export const LobbyPanel: React.FC<LobbyPanelProps> = ({
  lobby,
  inFree4Talk,
  meId,
  isOwner,
  onSelectGame,
  onUpdateSettings,
  onSetPlayerCount,
  onSit,
  onStand,
  onAddBot,
  onFillBots,
  onRemoveBot,
  onKick,
  onStart,
  onStartPractice,
  onCloseRoom,
  onLeaveRoom,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isCarrom = lobby.gameId === 'carrom';
  const playerCount = isCarrom ? lobby.settings.carromPlayerCount ?? 2 : 2;
  const activeSeats = lobby.seats.slice(0, playerCount);
  const mySeat = activeSeats.find((s) => s.kind === 'human' && s.userId === meId) ?? null;
  const filledCount = activeSeats.filter((s) => s.kind !== 'empty').length;
  const allSeatsReady = filledCount === playerCount;
  const openCount = playerCount - filledCount;
  const meta = GAME_META[lobby.gameId];

  const getTeamDotClass = (team: 0 | 1) =>
    team === 0
      ? 'bg-[#f4e4bd] border-[#a88635]'
      : isCarrom
      ? 'bg-[#2a2c31] border-[#9ca3af]'
      : 'bg-[#e0524e] border-[#fca5a5]';

  const getTeamColorLabel = (team: 0 | 1) => {
    if (isCarrom) return team === 0 ? 'White' : 'Black';
    return team === 0 ? 'Ivory' : 'Crimson';
  };

  const getPositionLabel = (slot: SeatIndex) => {
    if (!isCarrom || playerCount === 2) return null;
    if (slot === 0) return 'Bottom';
    if (slot === 1) return 'Right';
    if (slot === 2) return 'Top';
    return 'Left';
  };

  const subtitle = allSeatsReady
    ? 'All players ready'
    : playerCount === 2
    ? 'Waiting for opponent'
    : `Waiting for players (${filledCount}/4)`;

  const renderSeatSlot = (seat: SeatInfo, compact = false) => {
    const team = isCarrom ? teamOfSeat(seat.slot) : (seat.slot === 0 ? 0 : 1);
    const isMine = seat.kind === 'human' && seat.userId === meId;
    const canKick = isOwner && seat.kind === 'human' && seat.userId && seat.userId !== meId;
    const posLabel = getPositionLabel(seat.slot);
    const avatarSize = compact ? 'w-[58px] h-[58px]' : 'w-[74px] h-[74px]';
    const circleSize = compact ? 'w-[60px] h-[60px]' : 'w-[76px] h-[76px]';

    return (
      <div
        key={seat.slot}
        className={`flex flex-col items-center text-center gap-1.5 min-w-0 ${
          compact ? 'w-[104px] sm:w-[116px]' : 'w-[130px] sm:w-[148px]'
        }`}
      >
        {/* Avatar / Empty circle */}
        {seat.kind === 'empty' ? (
          <button
            type="button"
            onClick={() => onSit(seat.slot)}
            title={mySeat ? 'Swap to this seat' : 'Take this seat'}
            className={`${circleSize} rounded-full border border-dashed border-[#4e8574] bg-[#08201a]/70 flex items-center justify-center text-[#9ec0b3] hover:border-[#e8b838] hover:text-[#e8b838] hover:bg-[#0e3229] transition cursor-pointer`}
          >
            <UserPlus className={compact ? 'w-5 h-5' : 'w-6 h-6'} />
          </button>
        ) : seat.kind === 'bot' ? (
          <div className="rounded-full p-[3px] ring-2 ring-[#34c77b] bg-[#09231c] shadow-[0_6px_18px_rgba(0,0,0,0.32)]">
            <F4TAvatar isBot inFree4Talk={inFree4Talk} sizeClass={avatarSize} />
          </div>
        ) : (
          <div className="rounded-full p-[3px] ring-2 ring-[#e8b838] bg-[#09231c] shadow-[0_6px_18px_rgba(0,0,0,0.36)]">
            <F4TAvatar
              userId={seat.userId}
              inFree4Talk={inFree4Talk}
              sizeClass={avatarSize}
            />
          </div>
        )}

        {/* Name */}
        <div className="mt-0.5 min-h-[20px] flex items-center justify-center max-w-full">
          {seat.kind === 'empty' ? (
            <span className="font-f4t text-[13px] sm:text-sm font-bold text-[#e6eee9] whitespace-nowrap">
              Open seat
            </span>
          ) : seat.kind === 'bot' ? (
            <span className="font-f4t text-[13px] sm:text-sm font-bold text-[#f4f1e8] whitespace-nowrap">
              Bot
              <span className="ml-1 text-[11px] font-medium text-[#8fb8a9] capitalize">
                · {seat.botDifficulty ?? lobby.settings.botDifficulty}
              </span>
            </span>
          ) : (
            <F4TName
              userId={seat.userId}
              fallbackLabel={seat.userId === meId ? 'You' : `Player ${seat.slot + 1}`}
              inFree4Talk={inFree4Talk}
              widthClass={compact ? 'w-[100px]' : 'w-[126px]'}
              fontSize="14px"
              fontWeight="700"
              lineHeight="20px"
              color="#F4F1E8"
              textAlign="center"
            />
          )}
        </div>

        {/* Team / coin indicator */}
        <div className="font-f4t flex items-center justify-center gap-1.5 text-xs text-[#b4cabf]">
          <span className={`w-2.5 h-2.5 rounded-full border shrink-0 ${getTeamDotClass(team)}`} />
          <span className="whitespace-nowrap">
            {getTeamColorLabel(team)}
            {posLabel ? ` · ${posLabel}` : ''}
          </span>
        </div>

        {/* Compact action button below seat */}
        <div className="min-h-[30px] flex items-center justify-center gap-1.5 mt-0.5">
          {seat.kind === 'empty' ? (
            isOwner ? (
              <button
                type="button"
                onClick={() => onAddBot(seat.slot)}
                className="font-f4t h-[30px] px-2.5 rounded-lg bg-[#0d2d25] border border-[#2c6554] text-[#f4f1e8] text-[11px] font-bold hover:border-[#e8b838] hover:bg-[#144035] transition whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5 text-[#e8b838]" />
                Add Bot
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSit(seat.slot)}
                className="font-f4t h-[30px] px-3 rounded-lg bg-[#e8b838] text-[#161512] text-[11px] font-bold hover:brightness-105 transition whitespace-nowrap cursor-pointer"
              >
                {mySeat ? 'Swap Here' : 'Take Seat'}
              </button>
            )
          ) : seat.kind === 'bot' ? (
            isOwner ? (
              <button
                type="button"
                onClick={() => onRemoveBot(seat.slot)}
                className="font-f4t h-[28px] px-2.5 rounded-lg bg-[#0d2d25] border border-[#27594a] text-[#b4cabf] text-[11px] font-semibold hover:text-[#f4f1e8] hover:border-[#3e7d69] transition whitespace-nowrap cursor-pointer"
              >
                Remove
              </button>
            ) : null
          ) : (
            <>
              {isMine && (
                <button
                  type="button"
                  onClick={onStand}
                  className="font-f4t h-[26px] px-2 rounded-md text-[#9bc0b2] text-[11px] font-semibold hover:text-[#f4f1e8] hover:bg-[#174337] transition whitespace-nowrap cursor-pointer"
                >
                  Stand
                </button>
              )}
              {canKick && (
                <button
                  type="button"
                  onClick={() => onKick(seat.userId!)}
                  title="Kick player (30s cooldown)"
                  className="font-f4t h-[26px] px-2 rounded-md bg-[#441b19] border border-[#7c302c] text-[#ffc9c6] text-[11px] font-semibold hover:bg-[#5c2421] transition whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserMinus className="w-3 h-3" />
                  Kick
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex-1 min-h-0 overflow-y-auto nice-scroll px-3 sm:px-5 py-4 flex items-center justify-center fade-in-slide">
      <div
        className={`relative w-full ${
          playerCount === 4 ? 'max-w-[660px]' : 'max-w-[520px]'
        } rounded-[26px] bg-[#0e2e26]/95 border border-[#295f4f] shadow-[0_24px_60px_rgba(0,0,0,0.45)] px-5 sm:px-8 py-6 sm:py-8 flex flex-col items-center gap-5`}
      >
        {/* Top-right subtle settings toggle */}
        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="Match settings"
          title="Match settings"
          className={`absolute top-4 right-4 w-9 h-9 rounded-full border flex items-center justify-center transition cursor-pointer ${
            settingsOpen
              ? 'bg-[#e8b838] border-[#e8b838] text-[#161512]'
              : 'bg-[#0a231d] border-[#26594a] text-[#b4cabf] hover:text-[#f4f1e8] hover:border-[#3c7b67]'
          }`}
        >
          <Settings2 className="w-4 h-4" />
        </button>

        {/* Centered Title & Status */}
        <div className="flex flex-col items-center text-center gap-1">
          <h1 className="font-f4t text-2xl sm:text-[28px] font-extrabold tracking-[0.06em] uppercase text-[#f4f1e8] leading-tight">
            {meta.title}
          </h1>
          <p className="font-f4t text-xs sm:text-sm font-medium text-[#b4cabf]">
            {subtitle}
          </p>
        </div>

        {/* Multi-game selector (only shown in multi-game bundle) */}
        {!IS_SINGLE_GAME && (
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#081f19] border border-[#1f4d41]">
            {GAME_ORDER.map((id) => {
              const active = lobby.gameId === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!isOwner}
                  onClick={() => onSelectGame(id)}
                  className={`font-f4t h-8 px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    active
                      ? 'bg-[#e8b838] text-[#161512]'
                      : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                  } ${!isOwner ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
                >
                  {GAME_META[id].title}
                </button>
              );
            })}
          </div>
        )}

        {/* Carrom 2P / 4P & Match Format selectors */}
        {isCarrom &&
          (isOwner ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#081f19] border border-[#1f4d41]">
                {([2, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => onSetPlayerCount(cnt)}
                    className={`font-f4t h-8 px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      playerCount === cnt
                        ? 'bg-[#1a5243] text-[#f4f1e8] ring-1 ring-[#3c836e]'
                        : 'text-[#9abcb0] hover:text-[#f4f1e8]'
                    }`}
                  >
                    {cnt === 2 ? '2 Players' : '4 Players · 2v2'}
                  </button>
                ))}
              </div>
              <div className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-[#081f19] border border-[#1f4d41]">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ carromMatchMode: 'match25' })}
                  className={`font-f4t h-8 px-2.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    (lobby.settings.carromMatchMode ?? 'match25') === 'match25'
                      ? 'bg-[#e8b838] text-[#161512]'
                      : 'text-[#9abcb0] hover:text-[#f4f1e8]'
                  }`}
                >
                  25 Pts / 8 Boards
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ carromMatchMode: 'single' })}
                  className={`font-f4t h-8 px-2.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    lobby.settings.carromMatchMode === 'single'
                      ? 'bg-[#e8b838] text-[#161512]'
                      : 'text-[#9abcb0] hover:text-[#f4f1e8]'
                  }`}
                >
                  Single Board
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ carromMatchMode: 'freestyle' })}
                  className={`font-f4t h-8 px-2.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    lobby.settings.carromMatchMode === 'freestyle'
                      ? 'bg-[#e8b838] text-[#161512]'
                      : 'text-[#9abcb0] hover:text-[#f4f1e8]'
                  }`}
                >
                  Freestyle
                </button>
              </div>
              {lobby.settings.carromMatchMode === 'freestyle' && (
                <div className="font-f4t text-[11px] font-semibold text-[#e8d9b5] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#e11d48]" aria-hidden="true" />
                    Red 50
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#f5efe0] border border-[#7c715c]" aria-hidden="true" />
                    White 20
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#24262b] border border-[#9ca3af]" aria-hidden="true" />
                    Black 10
                  </span>
                  <span className="text-[#e8b838] font-bold">First to 250</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="font-f4t text-[11px] font-bold uppercase tracking-wider text-[#8fb8a9] px-2.5 py-1 rounded-lg bg-[#081f19] border border-[#1f4d41]">
                {playerCount === 2 ? '2 Players · 1v1' : '4 Players · 2v2'}
              </span>
              <span className="font-f4t text-[11px] font-bold uppercase tracking-wider text-[#e8b838] px-2.5 py-1 rounded-lg bg-[#081f19] border border-[#1f4d41]">
                {lobby.settings.carromMatchMode === 'single'
                  ? 'Single Board'
                  : lobby.settings.carromMatchMode === 'freestyle'
                  ? 'Freestyle · 250 Pts'
                  : '25 Pts / 8 Boards'}
              </span>
            </div>
          ))}

        {/* Seats Layout */}
        {playerCount === 4 ? (
          <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-6 py-1">
            {/* White Team (Seats 0 & 2) */}
            <div className="flex flex-col items-center gap-2.5">
              <span className="font-f4t text-[11px] font-bold uppercase tracking-[0.12em] text-[#e8d9b5]">
                Team White
              </span>
              <div className="flex items-start justify-center gap-3 sm:gap-4">
                {renderSeatSlot(activeSeats[0], true)}
                {renderSeatSlot(activeSeats[2], true)}
              </div>
            </div>

            <span className="font-f4t text-xs font-extrabold tracking-[0.18em] text-[#e8b838] select-none">
              VS
            </span>

            {/* Black Team (Seats 1 & 3) */}
            <div className="flex flex-col items-center gap-2.5">
              <span className="font-f4t text-[11px] font-bold uppercase tracking-[0.12em] text-[#b4cabf]">
                Team Black
              </span>
              <div className="flex items-start justify-center gap-3 sm:gap-4">
                {renderSeatSlot(activeSeats[1], true)}
                {renderSeatSlot(activeSeats[3], true)}
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full flex items-start justify-center gap-5 sm:gap-10 py-2">
            {renderSeatSlot(activeSeats[0], false)}
            <span className="font-f4t text-xs sm:text-sm font-extrabold tracking-[0.18em] text-[#e8b838] pt-7 select-none">
              VS
            </span>
            {renderSeatSlot(activeSeats[1], false)}
          </div>
        )}

        {/* Quick actions: Fill Bots (4P) & Solo Practice (Carrom) */}
        {isOwner && ((playerCount === 4 && openCount >= 2) || isCarrom) && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {playerCount === 4 && openCount >= 2 && (
              <button
                type="button"
                onClick={onFillBots}
                className="font-f4t h-8 px-3.5 rounded-lg bg-[#0a231d] border border-[#2a6251] text-[#b4cabf] text-xs font-semibold hover:text-[#f4f1e8] hover:border-[#34c77b] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5 text-[#34c77b]" />
                Fill {openCount} open {openCount === 1 ? 'seat' : 'seats'} with Bots
              </button>
            )}
            {isCarrom && (
              <button
                type="button"
                onClick={onStartPractice}
                className="font-f4t h-8 px-3.5 rounded-lg bg-[#0a231d] border border-[#2a6251] text-[#b4cabf] text-xs font-semibold hover:text-[#f4f1e8] hover:border-[#e8b838] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5 text-[#e8b838]" />
                Practice
              </button>
            )}
          </div>
        )}

        {/* Collapsible Room Settings */}
        {settingsOpen && (
          <div className="w-full rounded-2xl bg-[#09221c] border border-[#225244] px-4 py-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 fade-in-slide">
            {lobby.gameId === 'guti3' && (
              <div className="flex items-center gap-2">
                <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Mode:</span>
                {isOwner ? (
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#061813]">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ guti3Variant: 'slide' })}
                      className={`font-f4t px-2.5 py-1 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                        lobby.settings.guti3Variant === 'slide'
                          ? 'bg-[#e8b838] text-[#161512]'
                          : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                      }`}
                    >
                      Classic Slide
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ guti3Variant: 'place_and_slide' })}
                      className={`font-f4t px-2.5 py-1 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                        lobby.settings.guti3Variant === 'place_and_slide'
                          ? 'bg-[#e8b838] text-[#161512]'
                          : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                      }`}
                    >
                      Place &amp; Slide
                    </button>
                  </div>
                ) : (
                  <span className="font-f4t text-xs font-bold text-[#f4f1e8]">
                    {lobby.settings.guti3Variant === 'slide' ? 'Classic Slide' : 'Place & Slide'}
                  </span>
                )}
              </div>
            )}

            {lobby.gameId === 'guti16' && (
              <div className="flex items-center gap-2">
                <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Forced capture:</span>
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ guti16ForcedCapture: !lobby.settings.guti16ForcedCapture })
                    }
                    className={`font-f4t h-7 px-3 rounded-lg text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
                      lobby.settings.guti16ForcedCapture
                        ? 'bg-[#e8b838] text-[#161512] border-[#e8b838]'
                        : 'bg-[#11352c] text-[#d6e4dc] border-[#265c4e]'
                    }`}
                  >
                    {lobby.settings.guti16ForcedCapture ? 'On' : 'Off'}
                  </button>
                ) : (
                  <span className="font-f4t text-xs font-bold text-[#f4f1e8]">
                    {lobby.settings.guti16ForcedCapture ? 'On' : 'Off'}
                  </span>
                )}
              </div>
            )}

            {isCarrom && (
              <div className="flex items-center gap-2">
                <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Aim guide:</span>
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        carromAimGuideEnabled: lobby.settings.carromAimGuideEnabled === false,
                      })
                    }
                    className={`font-f4t h-7 px-3 rounded-lg text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
                      lobby.settings.carromAimGuideEnabled !== false
                        ? 'bg-[#e8b838] text-[#161512] border-[#e8b838]'
                        : 'bg-[#11352c] text-[#d6e4dc] border-[#265c4e]'
                    }`}
                  >
                    {lobby.settings.carromAimGuideEnabled !== false ? 'On' : 'Off'}
                  </button>
                ) : (
                  <span className="font-f4t text-xs font-bold text-[#f4f1e8]">
                    {lobby.settings.carromAimGuideEnabled !== false ? 'On' : 'Off'}
                  </span>
                )}
              </div>
            )}

            {isOwner && (
              <div className="flex items-center gap-2">
                <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Bot level:</span>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#061813]">
                  {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onUpdateSettings({ botDifficulty: lvl })}
                      className={`font-f4t px-2.5 py-1 rounded-md text-xs font-bold capitalize transition whitespace-nowrap cursor-pointer ${
                        lobby.settings.botDifficulty === lvl
                          ? 'bg-[#34c77b] text-[#081f19]'
                          : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Spectators strip (only shown when spectators are present) */}
        {lobby.spectatorIds.length > 0 && (
          <div className="w-full flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="font-f4t text-[11px] font-semibold text-[#9abcb0] inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              Spectators ({lobby.spectatorIds.length}):
            </span>
            {lobby.spectatorIds.map((uid) => (
              <div
                key={uid}
                className="flex items-center gap-1.5 bg-[#09221c] border border-[#225244] rounded-full px-2 py-1"
              >
                <F4TAvatar userId={uid} inFree4Talk={inFree4Talk} sizeClass="w-5 h-5" />
                <F4TName
                  userId={uid}
                  fallbackLabel="Spectator"
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[74px]"
                  fontSize="11px"
                  fontWeight="600"
                  lineHeight="14px"
                  color="#F4F1E8"
                />
                {isOwner && uid !== meId && (
                  <button
                    type="button"
                    onClick={() => onKick(uid)}
                    className="font-f4t text-[10px] font-bold text-[#ff9f9b] hover:text-white px-1 cursor-pointer"
                    title="Kick spectator (30s cooldown)"
                  >
                    Kick
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Bottom Cancel + Start Match Bar */}
        <div className="w-full flex items-center gap-3 pt-2">
          {isOwner ? (
            <button
              type="button"
              onClick={onCloseRoom}
              className="font-f4t h-[46px] px-5 rounded-2xl bg-[#0a241d] border border-[#2b6252] text-[#f4f1e8] text-sm font-bold hover:bg-[#12382e] transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="font-f4t h-[46px] px-5 rounded-2xl bg-[#0a241d] border border-[#2b6252] text-[#f4f1e8] text-sm font-bold hover:bg-[#12382e] transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
              Leave
            </button>
          )}

          {isOwner ? (
            <button
              type="button"
              disabled={!allSeatsReady}
              onClick={onStart}
              className="font-f4t flex-1 h-[46px] px-6 rounded-2xl bg-[#e8b838] text-[#161512] text-sm font-extrabold hover:brightness-105 disabled:opacity-45 disabled:hover:brightness-100 disabled:cursor-not-allowed transition whitespace-nowrap inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Match
            </button>
          ) : (
            <div className="font-f4t flex-1 h-[46px] px-4 rounded-2xl bg-[#0a241d] border border-[#205042] text-[#b4cabf] text-xs sm:text-sm font-semibold inline-flex items-center justify-center whitespace-nowrap">
              {allSeatsReady ? 'Waiting for host to start...' : 'Waiting for players...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
