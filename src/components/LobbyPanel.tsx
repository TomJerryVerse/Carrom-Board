import React, { useState } from 'react';
import {
  Play,
  Plus,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  GAME_META,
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

const CARROM_MODE_OPTIONS: ReadonlyArray<{
  id: 'freestyle' | 'single' | 'match25';
  label: string;
}> = [
  { id: 'freestyle', label: 'Freestyle' },
  { id: 'single', label: 'Single' },
  { id: 'match25', label: '25 Pts' },
];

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
  const playerCount: 2 | 4 = isCarrom ? lobby.settings.carromPlayerCount ?? 2 : 2;
  const activeMode = lobby.settings.carromMatchMode ?? 'freestyle';
  const activeSeats = lobby.seats.slice(0, playerCount);
  const mySeat = activeSeats.find((s) => s.kind === 'human' && s.userId === meId) ?? null;
  const filledCount = activeSeats.filter((s) => s.kind !== 'empty').length;
  const allSeatsReady = filledCount === playerCount;
  const openCount = playerCount - filledCount;
  const meta = GAME_META[lobby.gameId];

  // Split seats cleanly into 2 columns (Team White left, Team Black right)
  const leftSeats = activeSeats.filter((s) => s.slot % 2 === 0);
  const rightSeats = activeSeats.filter((s) => s.slot % 2 === 1);

  const renderCoinDot = (team: 0 | 1) => (
    <span
      aria-hidden="true"
      className={`w-2 h-2 rounded-full shrink-0 ${
        team === 0
          ? 'bg-[#efe1be] border border-[#8f7441]'
          : isCarrom
          ? 'bg-[#1f2429] border border-[#8a949e]'
          : 'bg-[#e0524e] border border-[#fca5a5]'
      }`}
    />
  );

  const renderSeatRow = (seat: SeatInfo) => {
    const isMine = seat.kind === 'human' && seat.userId === meId;
    const canKick =
      isOwner && seat.kind === 'human' && seat.userId && seat.userId !== meId;

    return (
      <div
        key={seat.slot}
        className="h-12 px-2.5 sm:px-3 flex items-center justify-between gap-2 min-w-0"
      >
        {/* Left: mini avatar + name */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {seat.kind === 'empty' ? (
            <button
              type="button"
              onClick={() => (isOwner ? onAddBot(seat.slot) : onSit(seat.slot))}
              title={isOwner ? 'Add bot' : mySeat ? 'Swap here' : 'Take seat'}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
            >
              <span className="w-7 h-7 rounded-full border border-dashed border-[#34695a] group-hover:border-[#e8b838] text-[#6e998b] group-hover:text-[#e8b838] flex items-center justify-center shrink-0 transition">
                <Plus className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-medium text-[#7da798] group-hover:text-[#e8b838] truncate transition">
                Open
              </span>
            </button>
          ) : seat.kind === 'bot' ? (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="rounded-full p-[1px] ring-1 ring-[#34c77b] bg-[#071c17] shrink-0">
                <F4TAvatar isBot inFree4Talk={inFree4Talk} sizeClass="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-[#f4f1e8] truncate">
                Bot
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="rounded-full p-[1px] ring-1 ring-[#e8b838] bg-[#071c17] shrink-0">
                <F4TAvatar
                  userId={seat.userId}
                  inFree4Talk={inFree4Talk}
                  sizeClass="w-6 h-6"
                />
              </div>
              <div className="min-w-0 flex-1 overflow-hidden">
                <F4TName
                  userId={seat.userId}
                  fallbackLabel={isMine ? 'You' : `P${seat.slot + 1}`}
                  inFree4Talk={inFree4Talk}
                  widthClass="w-full"
                  fontSize="12px"
                  fontWeight="600"
                  lineHeight="16px"
                  color="#F4F1E8"
                  textAlign="left"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right: compact single action */}
        <div className="flex items-center shrink-0">
          {seat.kind === 'empty' ? (
            <button
              type="button"
              onClick={() => (isOwner ? onAddBot(seat.slot) : onSit(seat.slot))}
              aria-label={isOwner ? 'Add bot' : 'Take seat'}
              title={isOwner ? 'Add bot' : mySeat ? 'Swap here' : 'Take seat'}
              className="w-6 h-6 rounded-md text-[#8db3a5] hover:text-[#e8b838] hover:bg-[#133b30] flex items-center justify-center transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          ) : seat.kind === 'bot' ? (
            isOwner ? (
              <button
                type="button"
                onClick={() => onRemoveBot(seat.slot)}
                aria-label="Remove bot"
                title="Remove bot"
                className="w-6 h-6 rounded-md text-[#8db3a5] hover:text-[#fecaca] hover:bg-[#461817] flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null
          ) : canKick ? (
            <button
              type="button"
              onClick={() => onKick(seat.userId!)}
              aria-label="Kick player"
              title="Kick player"
              className="w-6 h-6 rounded-md text-[#ff9f9b] hover:text-[#fecaca] hover:bg-[#461817] flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : isMine ? (
            <button
              type="button"
              onClick={onStand}
              aria-label="Stand up"
              title="Stand up"
              className="w-6 h-6 rounded-md text-[#7da798] hover:text-[#f4f1e8] hover:bg-[#153f34] flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex-1 min-h-0 overflow-y-auto nice-scroll px-3 sm:px-5 py-4 flex items-center justify-center fade-in-slide">
      <div className="w-full max-w-[400px] rounded-2xl bg-[#0b2620]/95 border border-[#1d4c3f] shadow-[0_18px_40px_rgba(0,0,0,0.38)] overflow-hidden flex flex-col">
        {/* Compact Brand Header + Settings toggle */}
        <div className="px-3.5 py-3 border-b border-[#194237] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-f4t text-sm font-bold text-[#f4f1e8] leading-tight truncate">
              {meta.title}
            </h1>
            <p className="font-f4t text-[11px] font-medium text-[#84ab9d] leading-tight mt-0.5 truncate">
              Built by Tom &amp; Jerry
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Match settings"
            aria-expanded={settingsOpen}
            title="Match settings"
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 ${
              settingsOpen
                ? 'bg-[#e8b838] border-[#e8b838] text-[#161512]'
                : 'bg-[#071c17] border-[#1d4a3d] text-[#8db3a5] hover:text-[#e8b838] hover:border-[#e8b838]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Multi-game switcher (only shown in multi-game bundle) */}
        {!IS_SINGLE_GAME && (
          <div className="px-3 pt-2.5">
            <div className="grid grid-cols-3 p-0.5 rounded-lg bg-[#071c17] border border-[#1d4a3d]">
              {GAME_ORDER.map((id) => {
                const active = lobby.gameId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!isOwner}
                    onClick={() => onSelectGame(id)}
                    className={`h-7 px-2 rounded-md text-[11px] font-bold transition whitespace-nowrap ${
                      active
                        ? 'bg-[#e8b838] text-[#161512]'
                        : 'text-[#84ab9d] hover:text-[#f4f1e8]'
                    } ${!isOwner ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
                  >
                    {GAME_META[id].title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Controls: 1vs1 / 2vs2 (2 columns) + Mode priority (Freestyle, Single, 25 Pts) */}
        {isCarrom && (
          <div className="p-3 border-b border-[#194237] flex flex-col gap-2">
            {isOwner ? (
              <>
                <div className="grid grid-cols-2 h-8 p-0.5 rounded-lg bg-[#071c17] border border-[#1d4a3d]">
                  {([2, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => onSetPlayerCount(cnt)}
                      className={`h-full rounded-md text-[11px] font-bold transition cursor-pointer ${
                        playerCount === cnt
                          ? 'bg-[#17483b] text-[#f4f1e8]'
                          : 'text-[#84ab9d] hover:text-[#f4f1e8]'
                      }`}
                    >
                      {cnt === 2 ? '1 VS 1' : '2 VS 2'}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 h-8 p-0.5 rounded-lg bg-[#071c17] border border-[#1d4a3d]">
                  {CARROM_MODE_OPTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateSettings({ carromMatchMode: item.id })}
                      className={`h-full px-2 rounded-md text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                        activeMode === item.id
                          ? 'bg-[#e8b838] text-[#161512]'
                          : 'text-[#84ab9d] hover:text-[#f4f1e8]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-center">
                <span className="h-7 rounded-lg bg-[#071c17] border border-[#1d4a3d] text-[11px] font-bold text-[#9fc0b2] inline-flex items-center justify-center">
                  {playerCount === 2 ? '1 VS 1' : '2 VS 2'}
                </span>
                <span className="h-7 rounded-lg bg-[#071c17] border border-[#1d4a3d] text-[11px] font-bold text-[#e8b838] inline-flex items-center justify-center">
                  {activeMode === 'freestyle'
                    ? 'Freestyle'
                    : activeMode === 'single'
                    ? 'Single'
                    : '25 Pts'}
                </span>
              </div>
            )}

            {activeMode === 'freestyle' && (
              <div className="flex items-center justify-center gap-3 pt-0.5 text-[11px] font-bold text-[#dfd2b0] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#e11d48]" aria-hidden="true" />
                  50
                </span>
                <span className="inline-flex items-center gap-1">
                  {renderCoinDot(0)}
                  20
                </span>
                <span className="inline-flex items-center gap-1">
                  {renderCoinDot(1)}
                  10
                </span>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Minimal Settings */}
        {settingsOpen && (
          <div className="px-3 py-2.5 border-b border-[#194237] bg-[#08201a] flex flex-col gap-2 fade-in-slide">
            {lobby.gameId === 'guti3' && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#9fc0b2]">Mode</span>
                {isOwner ? (
                  <div className="inline-flex p-0.5 rounded-md bg-[#061813] border border-[#1a4337]">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ guti3Variant: 'slide' })}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                        lobby.settings.guti3Variant === 'slide'
                          ? 'bg-[#e8b838] text-[#161512]'
                          : 'text-[#84ab9d] hover:text-[#f4f1e8]'
                      }`}
                    >
                      Slide
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ guti3Variant: 'place_and_slide' })}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                        lobby.settings.guti3Variant === 'place_and_slide'
                          ? 'bg-[#e8b838] text-[#161512]'
                          : 'text-[#84ab9d] hover:text-[#f4f1e8]'
                      }`}
                    >
                      Place &amp; Slide
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-bold text-[#f4f1e8]">
                    {lobby.settings.guti3Variant === 'slide' ? 'Slide' : 'Place & Slide'}
                  </span>
                )}
              </div>
            )}

            {lobby.gameId === 'guti16' && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#9fc0b2]">
                  Forced capture
                </span>
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        guti16ForcedCapture: !lobby.settings.guti16ForcedCapture,
                      })
                    }
                    className={`h-6 px-2.5 rounded text-[11px] font-bold transition cursor-pointer ${
                      lobby.settings.guti16ForcedCapture
                        ? 'bg-[#e8b838] text-[#161512]'
                        : 'bg-[#11352c] text-[#9fc0b2]'
                    }`}
                  >
                    {lobby.settings.guti16ForcedCapture ? 'On' : 'Off'}
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-[#f4f1e8]">
                    {lobby.settings.guti16ForcedCapture ? 'On' : 'Off'}
                  </span>
                )}
              </div>
            )}

            {isCarrom && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#9fc0b2]">Aim guide</span>
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        carromAimGuideEnabled: lobby.settings.carromAimGuideEnabled === false,
                      })
                    }
                    className={`h-6 px-2.5 rounded text-[11px] font-bold transition cursor-pointer ${
                      lobby.settings.carromAimGuideEnabled !== false
                        ? 'bg-[#34c77b] text-[#071c17]'
                        : 'bg-[#11352c] text-[#9fc0b2]'
                    }`}
                  >
                    {lobby.settings.carromAimGuideEnabled !== false ? 'On' : 'Off'}
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-[#f4f1e8]">
                    {lobby.settings.carromAimGuideEnabled !== false ? 'On' : 'Off'}
                  </span>
                )}
              </div>
            )}

            {isOwner && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#9fc0b2]">Bot level</span>
                <div className="inline-flex p-0.5 rounded-md bg-[#061813] border border-[#1a4337]">
                  {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onUpdateSettings({ botDifficulty: lvl })}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold capitalize transition cursor-pointer ${
                        lobby.settings.botDifficulty === lvl
                          ? 'bg-[#34c77b] text-[#071c17]'
                          : 'text-[#84ab9d] hover:text-[#f4f1e8]'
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

        {/* 2-Column Row List Seats */}
        <div className="grid grid-cols-2 divide-x divide-[#163b31] border-b border-[#163b31] bg-[#09211c]">
          <div className="h-7 px-2.5 sm:px-3 flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#e8d9b5]">
            {renderCoinDot(0)}
            <span>{isCarrom ? 'White' : 'Ivory'}</span>
          </div>
          <div className="h-7 px-2.5 sm:px-3 flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#9fc0b2]">
            {renderCoinDot(1)}
            <span>{isCarrom ? 'Black' : 'Crimson'}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-[#163b31]">
          <div className="divide-y divide-[#163b31] min-w-0">
            {leftSeats.map((seat) => renderSeatRow(seat))}
          </div>
          <div className="divide-y divide-[#163b31] min-w-0">
            {rightSeats.map((seat) => renderSeatRow(seat))}
          </div>
        </div>

        {/* Spectators (only when present) */}
        {lobby.spectatorIds.length > 0 && (
          <div className="px-3 py-2 border-t border-[#163b31] flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold text-[#84ab9d] inline-flex items-center gap-1 mr-0.5">
              <Users className="w-3 h-3" />
              {lobby.spectatorIds.length}
            </span>
            {lobby.spectatorIds.map((uid) => (
              <div
                key={uid}
                className="flex items-center gap-1 bg-[#08201a] border border-[#1d4a3d] rounded-full px-1.5 py-0.5"
              >
                <F4TAvatar userId={uid} inFree4Talk={inFree4Talk} sizeClass="w-4 h-4" />
                <F4TName
                  userId={uid}
                  fallbackLabel="Viewer"
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[56px]"
                  fontSize="10px"
                  fontWeight="600"
                  lineHeight="13px"
                  color="#F4F1E8"
                />
                {isOwner && uid !== meId && (
                  <button
                    type="button"
                    onClick={() => onKick(uid)}
                    aria-label="Kick spectator"
                    className="text-[#ff9f9b] hover:text-white cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Footer: Start + quiet links */}
        <div className="p-3 border-t border-[#194237] flex flex-col gap-2">
          {isOwner && openCount > 1 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onFillBots}
                className="text-[11px] font-semibold text-[#34c77b] hover:underline underline-offset-4 cursor-pointer"
              >
                Fill bots
              </button>
            </div>
          )}

          {isOwner ? (
            <button
              type="button"
              disabled={!allSeatsReady}
              onClick={onStart}
              className="w-full h-10 rounded-lg bg-[#e8b838] text-[#161512] text-sm font-bold hover:brightness-105 disabled:opacity-35 disabled:hover:brightness-100 disabled:cursor-not-allowed transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start
            </button>
          ) : (
            <div className="w-full h-10 rounded-lg bg-[#08201a] border border-[#1d4a3d] text-[#9fc0b2] text-xs font-semibold inline-flex items-center justify-center">
              {allSeatsReady ? 'Waiting for host...' : 'Waiting for players...'}
            </div>
          )}

          <div className="flex items-center justify-center gap-4 pt-0.5">
            {isOwner && isCarrom && (
              <>
                <button
                  type="button"
                  onClick={onStartPractice}
                  className="text-[11px] font-semibold text-[#84ab9d] hover:text-[#e8b838] transition cursor-pointer"
                >
                  Practice
                </button>
                <span className="w-px h-3 bg-[#1f4f42]" aria-hidden="true" />
              </>
            )}
            <button
              type="button"
              onClick={isOwner ? onCloseRoom : onLeaveRoom}
              className="text-[11px] font-semibold text-[#84ab9d] hover:text-[#f4f1e8] transition cursor-pointer"
            >
              {isOwner ? 'Close' : 'Leave'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
