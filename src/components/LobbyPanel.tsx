import React from 'react';
import { Bot, Play, ShieldAlert, UserMinus, Users, X } from 'lucide-react';
import {
  GAME_META,
  type BotDifficulty,
  type GameId,
  type LobbyState,
  type PlayerSlot,
  type RoomSettings,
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
  onSit: (slot: PlayerSlot) => void;
  onStand: () => void;
  onAddBot: (slot: PlayerSlot) => void;
  onRemoveBot: (slot: PlayerSlot) => void;
  onKick: (userId: string) => void;
  onStart: () => void;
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
  onSit,
  onStand,
  onAddBot,
  onRemoveBot,
  onKick,
  onStart,
  onCloseRoom,
  onLeaveRoom,
}) => {
  const mySeat = lobby.seats.find((s) => s.kind === 'human' && s.userId === meId) ?? null;
  const bothSeatsReady = lobby.seats[0].kind !== 'empty' && lobby.seats[1].kind !== 'empty';
  const meta = GAME_META[lobby.gameId];

  const getSeatLabel = (slot: PlayerSlot) => {
    if (lobby.gameId === 'carrom') return slot === 0 ? 'Seat 1 · White Coins' : 'Seat 2 · Black Coins';
    return slot === 0 ? 'Seat 1 · Ivory Beads' : 'Seat 2 · Crimson Beads';
  };

  return (
    <div className="w-full max-w-[780px] mx-auto px-3 sm:px-5 py-3 sm:py-5 overflow-y-auto nice-scroll flex-1 min-h-0 flex flex-col gap-4 fade-in-slide">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#205245]">
        <div className="min-w-0">
          <div className="font-f4t flex items-center gap-1.5 text-[18px] sm:text-[20px] font-bold leading-[24px] text-[#f4f1e8]">
            <span className="truncate">{meta.title}</span>
            <span aria-hidden="true" className="text-[#4a806f]">·</span>
            <span className="text-[#d6e4dc] text-[14px] font-semibold leading-[20px] whitespace-nowrap">
              Lobby
            </span>
          </div>
          <div className="font-f4t flex items-center gap-1 text-[13px] leading-[18px] text-[#b4cabf] mt-0.5">
            <span className="inline-flex h-[18px] items-center leading-[18px]">Hosted by</span>
            <F4TName
              userId={lobby.ownerId}
              fallbackLabel="Host"
              inFree4Talk={inFree4Talk}
              widthClass="w-[100px]"
              fontSize="13px"
              fontWeight="700"
              lineHeight="18px"
              color="#E8B838"
              textAlign="left"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isOwner ? (
            <button
              type="button"
              onClick={onCloseRoom}
              className="font-f4t min-h-[40px] px-3.5 rounded-lg bg-[#163f34] border border-[#286353] text-[#f4f1e8] text-xs font-semibold hover:bg-[#1c4e40] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
            >
              <X className="w-4 h-4" />
              Close Room
            </button>
          ) : (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="font-f4t min-h-[40px] px-3.5 rounded-lg bg-[#163f34] border border-[#286353] text-[#f4f1e8] text-xs font-semibold hover:bg-[#1c4e40] transition whitespace-nowrap cursor-pointer"
            >
              Leave
            </button>
          )}
        </div>
      </div>

      {/* Game selector (only shown in multi-game bundle) */}
      {!IS_SINGLE_GAME && (
        <div>
          <div className="font-f4t text-xs font-semibold text-[#b4cabf] mb-2">
            Selected game
          </div>
          <div className="grid grid-cols-3 gap-2">
            {GAME_ORDER.map((id) => {
              const active = lobby.gameId === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!isOwner}
                  onClick={() => onSelectGame(id)}
                  className={`font-f4t min-h-[44px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap truncate ${
                    active
                      ? 'bg-[#e8b838] text-[#161512]'
                      : 'bg-[#11352c] border border-[#205245] text-[#d6e4dc] hover:bg-[#17463a]'
                  } ${!isOwner ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
                >
                  {GAME_META[id].title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Seats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {lobby.seats.map((seat) => {
          const isMine = seat.kind === 'human' && seat.userId === meId;
          const canKick = isOwner && seat.kind === 'human' && seat.userId && seat.userId !== meId;

          return (
            <div
              key={seat.slot}
              className="bg-[#11352c] border border-[#215245] rounded-xl p-3.5 flex flex-col gap-3 min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-f4t text-xs font-semibold text-[#b4cabf] flex items-center gap-2 min-w-0 truncate">
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 border ${
                      seat.slot === 0
                        ? 'bg-[#f4e4bd] border-[#8b6b23]'
                        : lobby.gameId === 'carrom'
                        ? 'bg-[#25262a] border-[#9ca3af]'
                        : 'bg-[#c93531] border-[#fca5a5]'
                    }`}
                  />
                  <span className="truncate">{getSeatLabel(seat.slot)}</span>
                </div>
                {isMine && (
                  <span className="font-f4t text-[11px] font-bold text-[#34c77b] whitespace-nowrap shrink-0">
                    Your seat
                  </span>
                )}
              </div>

              {seat.kind === 'empty' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 min-h-[44px]">
                  <span className="font-f4t text-sm text-[#95b3a6]">Open seat</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSit(seat.slot)}
                      className="font-f4t min-h-[40px] px-3.5 rounded-lg bg-[#e8b838] text-[#161512] text-xs font-bold hover:brightness-105 transition whitespace-nowrap cursor-pointer"
                    >
                      {mySeat ? 'Swap Here' : 'Take Seat'}
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => onAddBot(seat.slot)}
                        className="font-f4t min-h-[40px] px-3 rounded-lg bg-[#174337] border border-[#2a6756] text-[#f4f1e8] text-xs font-semibold hover:bg-[#1f5546] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        Add Bot
                      </button>
                    )}
                  </div>
                </div>
              ) : seat.kind === 'bot' ? (
                <div className="flex items-center justify-between gap-2 min-h-[44px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <F4TAvatar isBot inFree4Talk={inFree4Talk} sizeClass="w-9 h-9" />
                    <div className="min-w-0">
                      <div className="font-f4t text-sm font-bold text-[#f4f1e8] truncate">
                        Bot Opponent
                      </div>
                      <div className="font-f4t text-xs text-[#b4cabf] capitalize">
                        {seat.botDifficulty ?? lobby.settings.botDifficulty}
                      </div>
                    </div>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => onRemoveBot(seat.slot)}
                      className="font-f4t min-h-[40px] px-3 rounded-lg bg-[#193b32] border border-[#2d6051] text-[#f4f1e8] text-xs font-semibold hover:bg-[#235246] transition whitespace-nowrap cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 min-h-[44px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <F4TAvatar
                      userId={seat.userId}
                      inFree4Talk={inFree4Talk}
                      sizeClass="w-9 h-9"
                    />
                    <F4TName
                      userId={seat.userId}
                      fallbackLabel={seat.userId === meId ? 'You' : `Seat ${seat.slot + 1}`}
                      inFree4Talk={inFree4Talk}
                      widthClass="w-[120px] sm:w-[140px]"
                      fontSize="14px"
                      fontWeight="700"
                      lineHeight="20px"
                      color="#F4F1E8"
                      textAlign="left"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isMine && (
                      <button
                        type="button"
                        onClick={onStand}
                        className="font-f4t min-h-[40px] px-3 rounded-lg bg-[#193b32] border border-[#2d6051] text-[#d6e4dc] text-xs font-semibold hover:bg-[#235246] transition whitespace-nowrap cursor-pointer"
                      >
                        Stand
                      </button>
                    )}
                    {canKick && (
                      <button
                        type="button"
                        onClick={() => onKick(seat.userId!)}
                        title="Kick player (30s cooldown)"
                        className="font-f4t min-h-[40px] px-2.5 rounded-lg bg-[#4a1d1b] border border-[#8c3632] text-[#ffd7d5] text-xs font-semibold hover:bg-[#622624] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        Kick
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Room Options */}
      <div className="bg-[#0e2d25] border border-[#205245] rounded-xl p-3.5 flex flex-wrap items-center gap-x-5 gap-y-3">
        {lobby.gameId === 'guti3' && (
          <div className="flex items-center gap-2">
            <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Mode:</span>
            {isOwner ? (
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#081f19]">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ guti3Variant: 'slide' })}
                  className={`font-f4t px-2.5 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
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
                  className={`font-f4t px-2.5 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer ${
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
                className={`font-f4t min-h-[34px] px-3 rounded-lg text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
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

        {lobby.gameId === 'carrom' && (
          <div className="flex items-center gap-2">
            <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Flip Seat 2 view:</span>
            {isOwner ? (
              <button
                type="button"
                onClick={() => onUpdateSettings({ carromFlipView: !lobby.settings.carromFlipView })}
                className={`font-f4t min-h-[34px] px-3 rounded-lg text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
                  lobby.settings.carromFlipView
                    ? 'bg-[#e8b838] text-[#161512] border-[#e8b838]'
                    : 'bg-[#11352c] text-[#d6e4dc] border-[#265c4e]'
                }`}
              >
                {lobby.settings.carromFlipView ? 'On' : 'Off'}
              </button>
            ) : (
              <span className="font-f4t text-xs font-bold text-[#f4f1e8]">
                {lobby.settings.carromFlipView ? 'On' : 'Off'}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Turn timer (30s):</span>
          {isOwner ? (
            <button
              type="button"
              onClick={() => onUpdateSettings({ turnTimerEnabled: !lobby.settings.turnTimerEnabled })}
              className={`font-f4t min-h-[34px] px-3 rounded-lg text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
                lobby.settings.turnTimerEnabled
                  ? 'bg-[#e8b838] text-[#161512] border-[#e8b838]'
                  : 'bg-[#11352c] text-[#d6e4dc] border-[#265c4e]'
              }`}
            >
              {lobby.settings.turnTimerEnabled ? 'On' : 'Off'}
            </button>
          ) : (
            <span className="font-f4t text-xs font-bold text-[#f4f1e8]">
              {lobby.settings.turnTimerEnabled ? 'On' : 'Off'}
            </span>
          )}
        </div>

        {isOwner && (
          <div className="flex items-center gap-2">
            <span className="font-f4t text-xs font-semibold text-[#b4cabf]">Bot level:</span>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#081f19]">
              {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onUpdateSettings({ botDifficulty: lvl })}
                  className={`font-f4t px-2.5 py-1.5 rounded-md text-xs font-bold capitalize transition whitespace-nowrap cursor-pointer ${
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

      {/* Spectators */}
      {lobby.spectatorIds.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="font-f4t text-xs font-semibold text-[#b4cabf] inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>Spectators ({lobby.spectatorIds.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {lobby.spectatorIds.map((uid) => (
              <div
                key={uid}
                className="flex items-center gap-2 bg-[#11352c] border border-[#205245] rounded-lg px-2.5 py-1.5"
              >
                <F4TAvatar userId={uid} inFree4Talk={inFree4Talk} sizeClass="w-6 h-6" />
                <F4TName
                  userId={uid}
                  fallbackLabel="Spectator"
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[86px]"
                  fontSize="12px"
                  fontWeight="600"
                  lineHeight="16px"
                  color="#F4F1E8"
                />
                {isOwner && uid !== meId && (
                  <button
                    type="button"
                    onClick={() => onKick(uid)}
                    className="font-f4t text-[11px] font-bold text-[#ff9f9b] hover:text-[#ffffff] px-1.5 py-0.5 rounded cursor-pointer"
                    title="Kick spectator (30s cooldown)"
                  >
                    Kick
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Start bar */}
      <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="font-f4t text-xs text-[#b4cabf]">
          {bothSeatsReady
            ? isOwner
              ? 'Both seats are ready. Start whenever everyone is set.'
              : 'Waiting for the room owner to start the match.'
            : isOwner
            ? 'Wait for a friend to join or add a Bot to fill the open seat.'
            : 'Take an open seat or watch as a spectator.'}
        </p>

        {isOwner && (
          <button
            type="button"
            disabled={!bothSeatsReady}
            onClick={onStart}
            className="font-f4t min-h-[44px] px-6 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition whitespace-nowrap inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Match
          </button>
        )}
      </div>

      {inFree4Talk && isOwner && (
        <div className="font-f4t flex items-center gap-1.5 text-[11px] text-[#90afa1]">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Kicked players must wait 30 seconds before rejoining this room.</span>
        </div>
      )}
    </div>
  );
};
