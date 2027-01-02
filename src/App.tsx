/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Clock,
  Crosshair,
  Eye,
  Lock,
  RotateCcw,
  Settings,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { f4tSdk } from './free4talk/sdk';
import {
  FREESTYLE_TARGET_SCORE,
  GAME_META,
  teamOfSeat,
  type BannerNotice,
  type BotDifficulty,
  type CarromState,
  type F4TMessagePayload,
  type GameId,
  type Guti16State,
  type Guti3State,
  type LobbyState,
  type PlayMode,
  type PlayerSlot,
  type RoomSettings,
  type SeatIndex,
  type SeatInfo,
} from './types/game';
import { F4TAvatar, F4TName } from './components/F4TIdentity';
import { CarromStatsModal } from './components/CarromStatsModal';
import { LobbyPanel } from './components/LobbyPanel';
import { ResultModal } from './components/ResultModal';
import { RulesModal } from './components/RulesModal';
import {
  applyGuti3Move,
  chooseGuti3BotMove,
  createGuti3State,
} from './games/guti3/engine';
import { Guti3Board } from './games/guti3/Guti3Board';
import {
  applyGuti16Move,
  chooseGuti16BotMove,
  createGuti16State,
  endGuti16Chain,
} from './games/guti16/engine';
import { Guti16Board } from './games/guti16/Guti16Board';
import {
  cloneCarromState,
  createCarromState,
  findClosestClearBaselinePos,
  normFromBaselinePoint,
  resolveCarromShotEnd,
  returnCoinToBoard,
  sideForSeat,
  type ShotTelemetry,
} from './games/carrom/physics';
import { chooseCarromBotShot } from './games/carrom/bot';
import { CarromBoard } from './games/carrom/CarromBoard';
import { sound } from './utils/sound';
import { haptic } from './utils/haptics';
import {
  CURRENT_VARIANT,
  DEFAULT_GAME_ID,
  IS_SINGLE_GAME,
} from './config/appVariant';
import {
  loadThemePrefs,
  saveThemePrefs,
  type ThemePreferences,
} from './config/themes';

const KICK_COOLDOWN_MS = 30_000;
const TURN_TIMER_SEC = 30;
const KICK_STORAGE_KEY = 'dbg_kicked_until';
const GAME_ORDER: GameId[] = CURRENT_VARIANT.games;
const GAME_LOGO_SRC: Record<GameId, string> = {
  guti3: IS_SINGLE_GAME ? './logo.png' : './logo-guti3.png',
  guti16: IS_SINGLE_GAME ? './logo.png' : './logo-guti16.png',
  carrom: IS_SINGLE_GAME ? './logo.png' : './logo-carrom.png',
};

function createDefaultSettings(): RoomSettings {
  return {
    guti3Variant: 'slide',
    guti16ForcedCapture: false,
    carromFlipView: true,
    carromPlayerCount: 2,
    carromMatchMode: 'freestyle',
    carromAimGuideEnabled: true,
    turnTimerEnabled: true,
    botDifficulty: 'medium',
  };
}

function makeEmptySeats(count: 2 | 4): SeatInfo[] {
  return Array.from({ length: count }, (_, idx) => ({
    slot: idx as SeatIndex,
    kind: 'empty' as const,
  }));
}

function createEmptyLobby(ownerId: string | null, gameId: GameId = 'guti3'): LobbyState {
  const settings = createDefaultSettings();
  const count: 2 | 4 = gameId === 'carrom' ? settings.carromPlayerCount : 2;
  return {
    active: false,
    ownerId,
    gameId,
    screen: 'TITLE',
    seats: makeEmptySeats(count),
    spectatorIds: [],
    settings,
    kickedUntil: {},
    matchNumber: 0,
  };
}

function readPersistedKickDeadline(): number {
  try {
    const raw = sessionStorage.getItem(KICK_STORAGE_KEY);
    if (!raw) return 0;
    const val = Number(raw);
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function writePersistedKickDeadline(until: number) {
  try {
    if (until > Date.now()) {
      sessionStorage.setItem(KICK_STORAGE_KEY, String(until));
    } else {
      sessionStorage.removeItem(KICK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage issues in sandboxed iframes
  }
}

export default function App() {
  // Free4Talk environment state
  const [, setSdkTick] = useState(0);
  const inFree4Talk = f4tSdk.inFree4Talk;
  const meId = f4tSdk.me?.id ?? (inFree4Talk ? null : 'local-player');
  const isRoomOwner = f4tSdk.isMeOwner();
  const isMinimized = inFree4Talk && f4tSdk.displayMode === 'MINIMIZED';

  // UI & room state
  const [selectedTitleGame, setSelectedTitleGame] = useState<GameId>(DEFAULT_GAME_ID);
  const [playMode, setPlayMode] = useState<PlayMode>('friends');
  const [lobby, setLobby] = useState<LobbyState>(() => createEmptyLobby(null, DEFAULT_GAME_ID));
  const [joinedRoom, setJoinedRoom] = useState<boolean>(false);
  const [soloDifficulty, setSoloDifficulty] = useState<BotDifficulty>('medium');
  const [rulesOpenFor, setRulesOpenFor] = useState<GameId | null>(null);
  const [statsOpen, setStatsOpen] = useState<boolean>(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState<boolean>(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState<boolean>(false);

  useEffect(() => {
    if (!settingsMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setSettingsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsMenuOpen]);
  const [banner, setBanner] = useState<BannerNotice | null>(null);
  const [seriesWins, setSeriesWins] = useState<[number, number]>([0, 0]);
  const [carromMatchScores, setCarromMatchScores] = useState<[number, number]>([0, 0]);
  const [carromBoardNumber, setCarromBoardNumber] = useState<number>(1);
  const [undoCount, setUndoCount] = useState<number>(0);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(TURN_TIMER_SEC);
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() => loadThemePrefs());

  const handleThemeChange = useCallback((patch: Partial<ThemePreferences>) => {
    setThemePrefs((prev) => {
      const next = { ...prev, ...patch };
      saveThemePrefs(next);
      return next;
    });
  }, []);

  // Kick cooldown tracking for Guest UX
  const [kickedUntilLocal, setKickedUntilLocal] = useState<number>(() =>
    readPersistedKickDeadline()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Active game states
  const [guti3State, setGuti3State] = useState<Guti3State>(() => createGuti3State('slide'));
  const [guti16State, setGuti16State] = useState<Guti16State>(() => createGuti16State(false));
  const [carromState, setCarromState] = useState<CarromState>(() => createCarromState());
  const [carromPendingShot, setCarromPendingShot] = useState<{
    shotId: number;
    sx: number;
    sy: number;
    vx: number;
    vy: number;
    turn: PlayerSlot;
    activeSeat?: SeatIndex;
    isBotPreview?: boolean;
  } | null>(null);
  const [carromStrikerPreview, setCarromStrikerPreview] = useState<number | null>(null);

  // Refs for authoritative host handlers & timers
  const lobbyRef = useRef<LobbyState>(lobby);
  const guti3Ref = useRef<Guti3State>(guti3State);
  const guti16Ref = useRef<Guti16State>(guti16State);
  const carromRef = useRef<CarromState>(carromState);
  const carromMatchScoresRef = useRef<[number, number]>(carromMatchScores);
  const carromBoardNumberRef = useRef<number>(carromBoardNumber);
  const guti3HistoryRef = useRef<Guti3State[]>([]);
  const guti16HistoryRef = useRef<Guti16State[]>([]);
  const lastScoredMatchRef = useRef<string | null>(null);
  const playModeRef = useRef<PlayMode>(playMode);
  const seqRef = useRef<number>(0);
  const shotCounterRef = useRef<number>(1);
  const bannerIdRef = useRef<number>(1);
  const botTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const lastBroadcastPreviewRef = useRef<number>(0);

  lobbyRef.current = lobby;
  guti3Ref.current = guti3State;
  guti16Ref.current = guti16State;
  carromRef.current = carromState;
  carromMatchScoresRef.current = carromMatchScores;
  carromBoardNumberRef.current = carromBoardNumber;
  playModeRef.current = playMode;

  const showBanner = useCallback((notice: Omit<BannerNotice, 'id'>) => {
    const id = bannerIdRef.current++;
    setBanner({ ...notice, id });
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner((prev) => (prev?.id === id ? null : prev));
    }, 2250);
  }, []);

  // Tick timer only while kick cooldown is active
  const activeKickRemainingSec = Math.max(
    0,
    Math.ceil((kickedUntilLocal - nowMs) / 1000)
  );

  useEffect(() => {
    if (kickedUntilLocal <= Date.now()) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= kickedUntilLocal) {
        writePersistedKickDeadline(0);
        window.clearInterval(t);
      }
    }, 250);
    return () => window.clearInterval(t);
  }, [kickedUntilLocal]);

  // Helper: is the current user acting as the authoritative host for this room?
  const isAuthoritativeHost = useCallback((): boolean => {
    if (playModeRef.current !== 'friends') return true;
    if (!f4tSdk.inFree4Talk) return true;
    return f4tSdk.isMeOwner();
  }, []);

  const broadcastLobby = useCallback((nextLobby: LobbyState) => {
    if (f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
      f4tSdk.broadcast({ type: 'LOBBY_SYNC', lobby: nextLobby }, 'TCP');
    }
  }, []);

  const broadcastGameState = useCallback(
    (gameId: GameId, state: Guti3State | Guti16State | CarromState) => {
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        seqRef.current += 1;
        f4tSdk.broadcast({ type: 'STATE_SYNC', gameId, state, seq: seqRef.current }, 'TCP');
      }
    },
    []
  );

  const commitLobby = useCallback(
    (nextLobby: LobbyState) => {
      lobbyRef.current = nextLobby;
      setLobby(nextLobby);
      broadcastLobby(nextLobby);
    },
    [broadcastLobby]
  );

  const initializeGameState = useCallback(
    (
      gameId: GameId,
      settings: RoomSettings,
      options?: {
        breakBy?: PlayerSlot;
        practiceMode?: boolean;
        matchScores?: [number, number];
        boardNumber?: number;
      }
    ) => {
      setCarromPendingShot(null);
      setCarromStrikerPreview(null);
      guti3HistoryRef.current = [];
      guti16HistoryRef.current = [];
      setUndoCount(0);
      setTurnSecondsLeft(TURN_TIMER_SEC);
      if (gameId === 'guti3') {
        const s = createGuti3State(settings.guti3Variant);
        guti3Ref.current = s;
        setGuti3State(s);
        return s;
      }
      if (gameId === 'guti16') {
        const s = createGuti16State(settings.guti16ForcedCapture);
        guti16Ref.current = s;
        setGuti16State(s);
        return s;
      }
      const practiceMode = !!options?.practiceMode;
      const freestyleMode = !practiceMode && settings.carromMatchMode === 'freestyle';
      const breakBy: PlayerSlot = practiceMode
        ? 0
        : options?.breakBy ?? (Math.random() < 0.5 ? 0 : 1);
      const nextScores: [number, number] = options?.matchScores ?? [0, 0];
      const nextBoardNum = options?.boardNumber ?? 1;
      const s: CarromState = {
        ...createCarromState(practiceMode ? 2 : settings.carromPlayerCount, {
          breakBy,
          practiceMode,
          freestyleMode,
        }),
        matchScores: [nextScores[0], nextScores[1]],
        boardNumber: nextBoardNum,
      };
      carromMatchScoresRef.current = [nextScores[0], nextScores[1]];
      setCarromMatchScores([nextScores[0], nextScores[1]]);
      carromBoardNumberRef.current = nextBoardNum;
      setCarromBoardNumber(nextBoardNum);
      carromRef.current = s;
      setCarromState(s);
      if (practiceMode) {
        showBanner({ text: 'Practice Mode — shoot freely!', tone: 'gold' });
      } else if (freestyleMode) {
        showBanner({
          text:
            options?.breakBy !== undefined
              ? `Freestyle B${nextBoardNum} · ${nextScores[0]}–${nextScores[1]} (to ${FREESTYLE_TARGET_SCORE})`
              : `Freestyle! Red 50 · White 20 · Black 10 (to ${FREESTYLE_TARGET_SCORE})`,
          tone: 'gold',
        });
      } else {
        const winnerName = breakBy === 0 ? 'White' : 'Black';
        showBanner({
          text:
            options?.breakBy !== undefined
              ? `Board ${nextBoardNum} — ${winnerName} breaks first`
              : `Toss won by ${winnerName} — breaks first!`,
          tone: 'gold',
        });
      }
      return s;
    },
    [showBanner]
  );

  const computeCarromMatchWinner = useCallback(
    (
      scores: [number, number],
      boardNum: number,
      boardWinner: PlayerSlot | 'draw' | null,
      mode: 'match25' | 'single' | 'freestyle' = 'match25'
    ): PlayerSlot | 'draw' | null => {
      if (boardWinner === null) return null;
      if (mode === 'freestyle') {
        if (scores[0] >= FREESTYLE_TARGET_SCORE && scores[0] >= scores[1]) return 0;
        if (scores[1] >= FREESTYLE_TARGET_SCORE) return 1;
        return null;
      }
      if (scores[0] >= 25) return 0;
      if (scores[1] >= 25) return 1;
      if (boardNum >= 8) {
        if (scores[0] > scores[1]) return 0;
        if (scores[1] > scores[0]) return 1;
        return 'draw';
      }
      return null;
    },
    []
  );

  const performAuthoritativeRematch = useCallback(
    (curLobby: LobbyState) => {
      const curCarrom = carromRef.current;
      if (curLobby.gameId === 'carrom' && curCarrom.practiceMode) {
        const fresh = initializeGameState('carrom', curLobby.settings, {
          practiceMode: true,
        });
        const nextLobby: LobbyState = {
          ...curLobby,
          screen: 'PLAYING',
          matchNumber: curLobby.matchNumber + 1,
        };
        commitLobby(nextLobby);
        broadcastGameState('carrom', fresh);
        return;
      }

      let options:
        | {
            breakBy?: PlayerSlot;
            matchScores?: [number, number];
            boardNumber?: number;
          }
        | undefined;

      if (
        curLobby.gameId === 'carrom' &&
        (curLobby.settings.carromMatchMode === 'match25' ||
          curLobby.settings.carromMatchMode === 'freestyle') &&
        curCarrom.winner !== null
      ) {
        const mode = curLobby.settings.carromMatchMode;
        const curScores = carromMatchScoresRef.current;
        const curBoard = carromBoardNumberRef.current;
        const matchDone =
          computeCarromMatchWinner(curScores, curBoard, curCarrom.winner, mode) !== null;
        if (!matchDone) {
          const nextBreakBy: PlayerSlot = curCarrom.breakBy === 0 ? 1 : 0;
          options = {
            breakBy: nextBreakBy,
            matchScores: [curScores[0], curScores[1]],
            boardNumber: curBoard + 1,
          };
        } else {
          options = { matchScores: [0, 0], boardNumber: 1 };
        }
      } else if (curLobby.gameId === 'carrom') {
        options = { matchScores: [0, 0], boardNumber: 1 };
      }

      const fresh = initializeGameState(curLobby.gameId, curLobby.settings, options);
      const nextLobby: LobbyState = {
        ...curLobby,
        screen: 'PLAYING',
        matchNumber: curLobby.matchNumber + 1,
      };
      commitLobby(nextLobby);
      broadcastGameState(curLobby.gameId, fresh);
    },
    [broadcastGameState, commitLobby, computeCarromMatchWinner, initializeGameState]
  );

  // Authoritative helper: add a user into first open seat (or spectators if full)
  const addUserToLobby = useCallback(
    (current: LobbyState, userId: string): { next: LobbyState; rejectedKickUntil?: number } => {
      const now = Date.now();
      const kickedUntil = current.kickedUntil[userId] ?? 0;
      if (kickedUntil > now) {
        return { next: current, rejectedKickUntil: kickedUntil };
      }

      // Already seated?
      if (current.seats.some((s) => s.kind === 'human' && s.userId === userId)) {
        return { next: current };
      }

      const seats: SeatInfo[] = current.seats.map((s) => ({ ...s }));
      let spectatorIds = current.spectatorIds.filter((id) => id !== userId);

      // Prefer first empty seat; otherwise put as spectator
      const emptyIdx = seats.findIndex((s) => s.kind === 'empty');
      if (emptyIdx !== -1) {
        seats[emptyIdx] = { slot: emptyIdx as SeatIndex, kind: 'human', userId };
      } else {
        spectatorIds = [...spectatorIds, userId];
      }

      const nextKicked = { ...current.kickedUntil };
      if (userId in nextKicked) delete nextKicked[userId];

      return {
        next: {
          ...current,
          seats,
          spectatorIds,
          kickedUntil: nextKicked,
        },
      };
    },
    []
  );

  const removeUserFromLobby = useCallback((current: LobbyState, userId: string): LobbyState => {
    const seats: SeatInfo[] = current.seats.map((s) =>
      s.kind === 'human' && s.userId === userId ? { slot: s.slot, kind: 'empty' } : { ...s }
    );
    const spectatorIds = current.spectatorIds.filter((id) => id !== userId);
    return { ...current, seats, spectatorIds };
  }, []);

  // Process a validated 3 Guti move (authoritative host or local)
  const commitGuti3Move = useCallback(
    (from: number | null, to: number, expectedSlot?: PlayerSlot) => {
      const current = guti3Ref.current;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;
      const next = applyGuti3Move(current, from, to);
      if (!next) return false;

      if (playModeRef.current !== 'friends') {
        guti3HistoryRef.current = [...guti3HistoryRef.current, current];
        setUndoCount(guti3HistoryRef.current.length);
      }
      guti3Ref.current = next;
      setGuti3State(next);
      broadcastGameState('guti3', next);

      if (next.winner !== null) {
        sound.playWin();
        haptic([20, 30, 20]);
      } else {
        sound.playMove();
      }
      return true;
    },
    [broadcastGameState]
  );

  // Process a validated 16 Guti move (authoritative host or local)
  const commitGuti16Move = useCallback(
    (from: number, to: number, expectedSlot?: PlayerSlot) => {
      const current = guti16Ref.current;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;
      const next = applyGuti16Move(current, from, to);
      if (!next) return false;

      if (playModeRef.current !== 'friends') {
        guti16HistoryRef.current = [...guti16HistoryRef.current, current];
        setUndoCount(guti16HistoryRef.current.length);
      }
      guti16Ref.current = next;
      setGuti16State(next);
      broadcastGameState('guti16', next);

      if (next.winner !== null) {
        sound.playWin();
        haptic([20, 30, 20]);
      } else if (next.lastMove?.captured !== null) {
        sound.playCapture();
      } else {
        sound.playMove();
      }
      return true;
    },
    [broadcastGameState]
  );

  const commitGuti16EndChain = useCallback(
    (expectedSlot?: PlayerSlot) => {
      const current = guti16Ref.current;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;
      const next = endGuti16Chain(current);
      if (!next) return false;

      if (playModeRef.current !== 'friends') {
        guti16HistoryRef.current = [...guti16HistoryRef.current, current];
        setUndoCount(guti16HistoryRef.current.length);
      }
      guti16Ref.current = next;
      setGuti16State(next);
      broadcastGameState('guti16', next);
      sound.playMove();
      return true;
    },
    [broadcastGameState]
  );

  // Authoritative Carrom shot trigger
  const launchCarromShot = useCallback(
    (
      sx: number,
      sy: number,
      vx: number,
      vy: number,
      expectedSeat?: SeatIndex,
      isBotPreview = false
    ) => {
      const current = carromRef.current;
      if (current.phase !== 'aim' || current.winner !== null) return false;
      const activeSeatIdx: SeatIndex = current.activeSeat ?? current.turn;
      if (expectedSeat !== undefined && activeSeatIdx !== expectedSeat) return false;

      const playerCount: 2 | 4 = current.playerCount ?? 2;
      const side = sideForSeat(activeSeatIdx, playerCount);
      const norm = normFromBaselinePoint(sx, sy, side);
      const pos = findClosestClearBaselinePos(norm, side, current.coins);
      const shotId = shotCounterRef.current++;

      const nextState: CarromState = {
        ...current,
        phase: 'moving',
        shotId,
        activeSeat: activeSeatIdx,
        striker: {
          ...current.striker,
          x: pos.x,
          y: pos.y,
          vx,
          vy,
          pocketed: false,
        },
      };
      carromRef.current = nextState;
      setCarromState(nextState);
      setCarromStrikerPreview(null);
      setCarromPendingShot({
        shotId,
        sx: pos.x,
        sy: pos.y,
        vx,
        vy,
        turn: current.turn,
        activeSeat: activeSeatIdx,
        isBotPreview,
      });

      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        f4tSdk.broadcast(
          {
            type: 'CARROM_SHOT',
            shotId,
            sx: pos.x,
            sy: pos.y,
            vx,
            vy,
            turn: current.turn,
            activeSeat: activeSeatIdx,
          },
          'TCP'
        );
      }
      return true;
    },
    []
  );

  // Free4Talk postMessage handler
  const handleF4TMessage = useCallback(
    (fromId: string, payload: F4TMessagePayload) => {
      const myRoleIsOwner = f4tSdk.isMeOwner();
      const myUserId = f4tSdk.me?.id ?? null;

      // ── Authoritative Host handles Guest requests ──
      if (myRoleIsOwner && playModeRef.current === 'friends') {
        const curLobby = lobbyRef.current;
        if (!curLobby.active && payload.type !== 'REQ_SYNC') return;

        if (payload.type === 'REQ_SYNC') {
          if (curLobby.active) {
            f4tSdk.sendTo(fromId, { type: 'LOBBY_SYNC', lobby: curLobby }, 'TCP');
            if (curLobby.screen === 'PLAYING') {
              seqRef.current += 1;
              const gs =
                curLobby.gameId === 'guti3'
                  ? guti3Ref.current
                  : curLobby.gameId === 'guti16'
                  ? guti16Ref.current
                  : carromRef.current;
              f4tSdk.sendTo(
                fromId,
                { type: 'STATE_SYNC', gameId: curLobby.gameId, state: gs, seq: seqRef.current },
                'TCP'
              );
            }
          }
          return;
        }

        if (payload.type === 'REQ_JOIN') {
          const { next, rejectedKickUntil } = addUserToLobby(curLobby, fromId);
          if (rejectedKickUntil) {
            f4tSdk.sendTo(
              fromId,
              { type: 'KICKED', targetId: fromId, until: rejectedKickUntil },
              'TCP'
            );
            return;
          }
          commitLobby(next);
          showBanner({ userId: fromId, suffix: 'joined the room', tone: 'emerald' });
          if (next.screen === 'PLAYING') {
            seqRef.current += 1;
            const gs =
              next.gameId === 'guti3'
                ? guti3Ref.current
                : next.gameId === 'guti16'
                ? guti16Ref.current
                : carromRef.current;
            f4tSdk.sendTo(
              fromId,
              { type: 'STATE_SYNC', gameId: next.gameId, state: gs, seq: seqRef.current },
              'TCP'
            );
          }
          return;
        }

        if (payload.type === 'REQ_LEAVE') {
          const next = removeUserFromLobby(curLobby, fromId);
          commitLobby(next);
          return;
        }

        if (payload.type === 'REQ_STAND') {
          const seats: SeatInfo[] = curLobby.seats.map((s) =>
            s.kind === 'human' && s.userId === fromId ? { slot: s.slot, kind: 'empty' } : { ...s }
          );
          const spectators = curLobby.spectatorIds.includes(fromId)
            ? curLobby.spectatorIds
            : [...curLobby.spectatorIds, fromId];
          commitLobby({ ...curLobby, seats, spectatorIds: spectators });
          return;
        }

        if (payload.type === 'REQ_SIT') {
          const kickedUntil = curLobby.kickedUntil[fromId] ?? 0;
          if (kickedUntil > Date.now()) return;
          const targetSeat = curLobby.seats[payload.slot];
          if (!targetSeat || targetSeat.kind !== 'empty') return;
          const cleared = removeUserFromLobby(curLobby, fromId);
          const seats: SeatInfo[] = cleared.seats.map((s) => ({ ...s }));
          seats[payload.slot] = { slot: payload.slot, kind: 'human', userId: fromId };
          commitLobby({ ...cleared, seats });
          return;
        }

        // Gameplay requests (strictly validated against seated player slot!)
        const senderSeat = curLobby.seats.find(
          (s) => s.kind === 'human' && s.userId === fromId
        );
        if (!senderSeat) return;

        if (payload.type === 'REQ_GUTI3_MOVE' && curLobby.gameId === 'guti3') {
          commitGuti3Move(payload.from, payload.to, teamOfSeat(senderSeat.slot));
          return;
        }
        if (payload.type === 'REQ_GUTI16_MOVE' && curLobby.gameId === 'guti16') {
          commitGuti16Move(payload.from, payload.to, teamOfSeat(senderSeat.slot));
          return;
        }
        if (payload.type === 'REQ_GUTI16_END_CHAIN' && curLobby.gameId === 'guti16') {
          commitGuti16EndChain(teamOfSeat(senderSeat.slot));
          return;
        }
        if (payload.type === 'REQ_CARROM_STRIKER' && curLobby.gameId === 'carrom') {
          const activeSeatIdx: SeatIndex = carromRef.current.activeSeat ?? carromRef.current.turn;
          if (activeSeatIdx === senderSeat.slot && carromRef.current.phase === 'aim') {
            setCarromStrikerPreview(payload.xNorm);
            for (const p of f4tSdk.participants) {
              if (p.id !== f4tSdk.me?.id && p.id !== fromId) {
                f4tSdk.sendTo(
                  p.id,
                  {
                    type: 'CARROM_STRIKER_PREVIEW',
                    xNorm: payload.xNorm,
                    turn: carromRef.current.turn,
                    activeSeat: activeSeatIdx,
                  },
                  'UDP'
                );
              }
            }
          }
          return;
        }
        if (payload.type === 'REQ_CARROM_SHOT' && curLobby.gameId === 'carrom') {
          if (curLobby.screen !== 'PLAYING') return;
          launchCarromShot(
            payload.sx,
            payload.sy,
            payload.vx,
            payload.vy,
            senderSeat.slot,
            false
          );
          return;
        }
        if (payload.type === 'REQ_REMATCH') {
          performAuthoritativeRematch(curLobby);
          return;
        }
        return;
      }

      // ── Guests listen to Owner broadcasts ──
      if (payload.type === 'LOBBY_SYNC') {
        const incoming = payload.lobby;
        lobbyRef.current = incoming;
        setLobby(incoming);

        // If Owner's kickedUntil lists me, sync local cooldown
        if (myUserId && incoming.kickedUntil[myUserId]) {
          const until = incoming.kickedUntil[myUserId];
          if (until > Date.now()) {
            setKickedUntilLocal(until);
            setNowMs(Date.now());
            writePersistedKickDeadline(until);
            setJoinedRoom(false);
          }
        }

        const stillPresent =
          !!myUserId &&
          (incoming.seats.some((s) => s.kind === 'human' && s.userId === myUserId) ||
            incoming.spectatorIds.includes(myUserId));
        if (stillPresent) {
          setJoinedRoom(true);
        } else if (joinedRoom && !stillPresent) {
          setJoinedRoom(false);
        }
        return;
      }

      if (payload.type === 'LOBBY_CLOSED') {
        const empty = createEmptyLobby(null, lobbyRef.current.gameId);
        lobbyRef.current = empty;
        setLobby(empty);
        setJoinedRoom(false);
        setCarromPendingShot(null);
        showBanner({ text: 'Room closed by host', tone: 'neutral' });
        return;
      }

      if (payload.type === 'KICKED') {
        if (myUserId && payload.targetId === myUserId) {
          setKickedUntilLocal(payload.until);
          setNowMs(Date.now());
          writePersistedKickDeadline(payload.until);
          setJoinedRoom(false);
          showBanner({ text: 'Removed from room · wait 30s to rejoin', tone: 'crimson' });
        }
        return;
      }

      if (payload.type === 'STATE_SYNC' || payload.type === 'CARROM_SYNC') {
        if (payload.type === 'CARROM_SYNC') {
          const s = payload.state;
          carromRef.current = s;
          setCarromState(s);
          setCarromPendingShot(null);
          if (s.matchScores) {
            carromMatchScoresRef.current = [s.matchScores[0], s.matchScores[1]];
            setCarromMatchScores([s.matchScores[0], s.matchScores[1]]);
          }
          if (s.boardNumber) {
            carromBoardNumberRef.current = s.boardNumber;
            setCarromBoardNumber(s.boardNumber);
          }
          if (s.winner !== null && !s.practiceMode) {
            sound.playWin();
            haptic([20, 30, 20]);
          }
        } else if (payload.gameId === 'guti3') {
          const s = payload.state as Guti3State;
          guti3Ref.current = s;
          setGuti3State(s);
          if (s.winner !== null) {
            sound.playWin();
            haptic([20, 30, 20]);
          } else sound.playMove();
        } else if (payload.gameId === 'guti16') {
          const s = payload.state as Guti16State;
          guti16Ref.current = s;
          setGuti16State(s);
          if (s.winner !== null) {
            sound.playWin();
            haptic([20, 30, 20]);
          } else if (s.lastMove?.captured !== null) sound.playCapture();
          else sound.playMove();
        } else {
          const s = payload.state as CarromState;
          carromRef.current = s;
          setCarromState(s);
          setCarromPendingShot(null);
          if (s.matchScores) {
            carromMatchScoresRef.current = [s.matchScores[0], s.matchScores[1]];
            setCarromMatchScores([s.matchScores[0], s.matchScores[1]]);
          }
          if (s.boardNumber) {
            carromBoardNumberRef.current = s.boardNumber;
            setCarromBoardNumber(s.boardNumber);
          }
        }
        return;
      }

      if (payload.type === 'CARROM_STRIKER_PREVIEW') {
        const myCurrentSeat = lobbyRef.current.seats.find(
          (s) => s.kind === 'human' && s.userId === myUserId
        );
        const targetSeat = payload.activeSeat ?? payload.turn;
        if (myCurrentSeat && myCurrentSeat.slot === targetSeat) return;
        setCarromStrikerPreview(payload.xNorm);
        return;
      }

      if (payload.type === 'CARROM_SHOT') {
        // Ignore stale or already-resolved shots so a late packet never re-locks the Guest
        if (
          payload.shotId < carromRef.current.shotId ||
          (payload.shotId === carromRef.current.shotId && carromRef.current.phase !== 'moving')
        ) {
          return;
        }
        setCarromStrikerPreview(null);
        const shotSeat: SeatIndex = payload.activeSeat ?? payload.turn;
        const movingState: CarromState = {
          ...carromRef.current,
          turn: payload.turn,
          activeSeat: shotSeat,
          phase: 'moving',
          shotId: payload.shotId,
        };
        carromRef.current = movingState;
        setCarromState(movingState);
        setCarromPendingShot({
          shotId: payload.shotId,
          sx: payload.sx,
          sy: payload.sy,
          vx: payload.vx,
          vy: payload.vy,
          turn: payload.turn,
          activeSeat: shotSeat,
          isBotPreview: false,
        });
      }
    },
    [
      addUserToLobby,
      broadcastGameState,
      commitGuti16EndChain,
      commitGuti16Move,
      commitGuti3Move,
      commitLobby,
      joinedRoom,
      launchCarromShot,
      performAuthoritativeRematch,
      removeUserFromLobby,
      showBanner,
    ]
  );

  // Keep latest message handler ref so SDK listener never goes stale
  const handleF4TMessageRef = useRef(handleF4TMessage);
  handleF4TMessageRef.current = handleF4TMessage;

  // Initialize Free4Talk SDK ONCE
  useEffect(() => {
    const cleanup = f4tSdk.init(
      () => {
        setSdkTick((n) => n + 1);
      },
      (fromId, payload) => {
        handleF4TMessageRef.current(fromId, payload);
      }
    );
    return cleanup;
  }, []);

  // When a Guest enters inside Free4Talk, request current room state reliably even if ME & PARTICIPANT_LIST arrive out of order
  const currentOwnerId = inFree4Talk ? f4tSdk.getOwnerId() : null;
  useEffect(() => {
    if (!inFree4Talk || !meId || !f4tSdk.hasParticipantList || isRoomOwner || !currentOwnerId) {
      return;
    }
    if (lobby.active) return;

    f4tSdk.sendTo(currentOwnerId, { type: 'REQ_SYNC' }, 'TCP');
    let attempts = 0;
    const retry = window.setInterval(() => {
      attempts += 1;
      if (lobbyRef.current.active || attempts >= 4) {
        window.clearInterval(retry);
        return;
      }
      f4tSdk.sendTo(currentOwnerId, { type: 'REQ_SYNC' }, 'TCP');
    }, 2500);

    return () => window.clearInterval(retry);
  }, [inFree4Talk, meId, isRoomOwner, currentOwnerId, lobby.active]);

  // Self-heal Guest if Carrom stays in 'moving' after local animation ends (dropped CARROM_SYNC)
  useEffect(() => {
    if (!inFree4Talk || isRoomOwner || playMode !== 'friends') return;
    if (lobby.screen !== 'PLAYING' || lobby.gameId !== 'carrom') return;
    if (carromState.phase !== 'moving' || carromPendingShot !== null) return;
    if (!currentOwnerId) return;

    const timer = window.setTimeout(() => {
      if (carromRef.current.phase === 'moving') {
        f4tSdk.sendTo(currentOwnerId, { type: 'REQ_SYNC' }, 'TCP');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    inFree4Talk,
    isRoomOwner,
    playMode,
    lobby.screen,
    lobby.gameId,
    carromState.phase,
    carromPendingShot,
    currentOwnerId,
  ]);

  // Clean up disconnected participants from lobby if Owner
  useEffect(() => {
    if (!inFree4Talk || !isRoomOwner || !lobby.active || !f4tSdk.hasParticipantList) return;
    let changed = false;
    let next = lobby;
    for (const s of lobby.seats) {
      if (s.kind === 'human' && s.userId && s.userId !== meId && !f4tSdk.isParticipantPresent(s.userId)) {
        next = removeUserFromLobby(next, s.userId);
        changed = true;
      }
    }
    for (const uid of lobby.spectatorIds) {
      if (uid !== meId && !f4tSdk.isParticipantPresent(uid)) {
        next = removeUserFromLobby(next, uid);
        changed = true;
      }
    }
    if (changed) commitLobby(next);
  }, [inFree4Talk, isRoomOwner, lobby, meId, removeUserFromLobby, commitLobby]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  // ── Determine active screen for current user ──
  const isHost = isAuthoritativeHost();
  const effectiveScreen =
    playMode === 'friends' && inFree4Talk && !isRoomOwner && !joinedRoom
      ? 'TITLE'
      : lobby.screen;

  const activeGameId = lobby.gameId;
  const activeSeat =
    playMode === 'local'
      ? null
      : lobby.seats.find((s) => s.kind === 'human' && s.userId === meId) ?? null;
  const mySeatIdx: SeatIndex | null =
    playMode === 'local' ? null : activeSeat?.slot ?? null;
  const mySlot: PlayerSlot | null =
    playMode === 'local' ? null : mySeatIdx !== null ? teamOfSeat(mySeatIdx) : null;

  // Can current client make moves right now?
  const currentTurnSlot: PlayerSlot =
    activeGameId === 'guti3'
      ? guti3State.turn
      : activeGameId === 'guti16'
      ? guti16State.turn
      : carromState.turn;

  const carromActiveSeat: SeatIndex = carromState.activeSeat ?? carromState.turn;
  const currentActiveSeatIdx: SeatIndex =
    activeGameId === 'carrom' ? carromActiveSeat : currentTurnSlot;

  const currentSeatInfo = lobby.seats[currentActiveSeatIdx] ?? lobby.seats[currentTurnSlot];
  const isHumanTurn = currentSeatInfo.kind === 'human';
  const canInteractBoard =
    effectiveScreen === 'PLAYING' &&
    (playMode === 'local'
      ? true
      : isHumanTurn &&
        (activeGameId === 'carrom'
          ? mySeatIdx === carromActiveSeat
          : mySlot === currentTurnSlot));

  // ── Automatic Bot Turns (Host/Solo only) ──
  useEffect(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }

    if (effectiveScreen !== 'PLAYING' || !isHost) return;
    if (playMode === 'local') return;

    const seat = lobby.seats[currentActiveSeatIdx];
    if (!seat || seat.kind !== 'bot') return;

    const difficulty = seat.botDifficulty ?? lobby.settings.botDifficulty;

    if (activeGameId === 'guti3') {
      if (guti3State.winner !== null) return;
      botTimerRef.current = window.setTimeout(() => {
        const move = chooseGuti3BotMove(guti3Ref.current, difficulty);
        if (move) commitGuti3Move(move.from, move.to, currentTurnSlot);
      }, 560);
      return;
    }

    if (activeGameId === 'guti16') {
      if (guti16State.winner !== null) return;
      botTimerRef.current = window.setTimeout(() => {
        const choice = chooseGuti16BotMove(guti16Ref.current, difficulty);
        if (!choice) return;
        if ('endChain' in choice) {
          commitGuti16EndChain(currentTurnSlot);
        } else {
          commitGuti16Move(choice.from, choice.to, currentTurnSlot);
        }
      }, guti16State.chainPiece !== null ? 450 : 640);
      return;
    }

    if (activeGameId === 'carrom') {
      if (carromState.winner !== null || carromState.phase !== 'aim' || carromState.practiceMode) {
        return;
      }
      botTimerRef.current = window.setTimeout(() => {
        const shot = chooseCarromBotShot(
          carromRef.current,
          currentTurnSlot,
          difficulty,
          carromActiveSeat
        );
        launchCarromShot(shot.sx, shot.sy, shot.vx, shot.vy, carromActiveSeat, true);
      }, 650);
    }
  }, [
    effectiveScreen,
    isHost,
    playMode,
    lobby.seats,
    lobby.settings.botDifficulty,
    activeGameId,
    currentTurnSlot,
    currentActiveSeatIdx,
    carromActiveSeat,
    guti3State.moveCount,
    guti3State.winner,
    guti16State.moveCount,
    guti16State.chainPiece,
    guti16State.winner,
    carromState.phase,
    carromState.shotCount,
    carromState.winner,
    carromState.practiceMode,
    commitGuti3Move,
    commitGuti16Move,
    commitGuti16EndChain,
    launchCarromShot,
  ]);

  // ── Session Series Scoreboard & Optional 30s Turn Timer ──
  const activeMatchWinner: PlayerSlot | 'draw' | null =
    effectiveScreen !== 'PLAYING'
      ? null
      : activeGameId === 'guti3'
      ? guti3State.winner
      : activeGameId === 'guti16'
      ? guti16State.winner
      : carromState.practiceMode
      ? null
      : carromState.winner;

  useEffect(() => {
    if (effectiveScreen !== 'PLAYING' || activeMatchWinner === null) {
      setShowResultModal(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowResultModal(true);
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [effectiveScreen, activeMatchWinner, lobby.matchNumber, activeGameId]);

  useEffect(() => {
    if (effectiveScreen !== 'PLAYING') return;
    if (activeMatchWinner !== 0 && activeMatchWinner !== 1) return;
    const key = `${lobby.matchNumber}:${activeGameId}`;
    if (lastScoredMatchRef.current === key) return;
    lastScoredMatchRef.current = key;
    setSeriesWins((prev) =>
      activeMatchWinner === 0 ? [prev[0] + 1, prev[1]] : [prev[0], prev[1] + 1]
    );
  }, [effectiveScreen, activeMatchWinner, lobby.matchNumber, activeGameId]);

  const turnKey =
    activeGameId === 'guti3'
      ? `${lobby.matchNumber}:g3:${currentTurnSlot}:${guti3State.moveCount}`
      : activeGameId === 'guti16'
      ? `${lobby.matchNumber}:g16:${currentTurnSlot}:${guti16State.moveCount}:${guti16State.chainPiece ?? ''}`
      : `${lobby.matchNumber}:cr:${carromActiveSeat}:${carromState.shotCount}:${carromState.phase}`;

  const turnTimerRunning =
    effectiveScreen === 'PLAYING' &&
    lobby.settings.turnTimerEnabled &&
    activeMatchWinner === null &&
    currentSeatInfo.kind === 'human' &&
    (activeGameId !== 'carrom' || (carromState.phase === 'aim' && !carromState.practiceMode));

  useEffect(() => {
    if (!turnTimerRunning) {
      setTurnSecondsLeft(TURN_TIMER_SEC);
      return;
    }
    setTurnSecondsLeft(TURN_TIMER_SEC);
    const interval = window.setInterval(() => {
      setTurnSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [turnTimerRunning, turnKey]);

  // Subtle wood clock tick during final 5 seconds
  useEffect(() => {
    if (!turnTimerRunning) return;
    if (turnSecondsLeft >= 1 && turnSecondsLeft <= 5) {
      sound.playTick();
    }
  }, [turnTimerRunning, turnSecondsLeft]);

  useEffect(() => {
    if (!turnTimerRunning || !isHost || turnSecondsLeft > 0) return;
    if (activeGameId === 'guti3') {
      const move = chooseGuti3BotMove(guti3Ref.current, 'easy');
      if (move) {
        commitGuti3Move(move.from, move.to, currentTurnSlot);
        showBanner({ text: "Time's up — auto move", tone: 'gold' });
      }
      return;
    }
    if (activeGameId === 'guti16') {
      const choice = chooseGuti16BotMove(guti16Ref.current, 'easy');
      if (!choice) return;
      if ('endChain' in choice) {
        commitGuti16EndChain(currentTurnSlot);
      } else {
        commitGuti16Move(choice.from, choice.to, currentTurnSlot);
      }
      showBanner({ text: "Time's up — auto move", tone: 'gold' });
      return;
    }
    if (activeGameId === 'carrom') {
      const cur = cloneCarromState(carromRef.current);
      if (cur.phase !== 'aim' || cur.winner !== null) return;
      const playerCount: 2 | 4 = cur.playerCount ?? 2;
      const curSeat: SeatIndex = cur.activeSeat ?? cur.turn;
      const nextSeat: SeatIndex = (((curSeat + 1) % playerCount) as SeatIndex);
      const nextTurn: PlayerSlot = playerCount === 4 ? teamOfSeat(nextSeat) : cur.turn === 0 ? 1 : 0;

      // If timed-out player owed a pending Queen cover, return Queen to center
      const hadPendingMine =
        (cur.turn === 0 && cur.queenStatus === 'pending_0') ||
        (cur.turn === 1 && cur.queenStatus === 'pending_1');
      if (hadPendingMine) {
        returnCoinToBoard(cur.coins, 'queen');
        cur.queenStatus = 'on_board';
      }

      const nextSide = sideForSeat(nextSeat, playerCount);
      const nextPos = findClosestClearBaselinePos(0.5, nextSide, cur.coins);
      const nextState: CarromState = {
        ...cur,
        turn: nextTurn,
        activeSeat: nextSeat,
        phase: 'aim',
        striker: {
          x: nextPos.x,
          y: nextPos.y,
          vx: 0,
          vy: 0,
          pocketed: false,
        },
        lastEvent: {
          text: hadPendingMine
            ? "Time's up — Queen returned, striker passed"
            : "Time's up — striker passed",
          player: cur.turn,
          tone: 'bad',
          id: Date.now(),
        },
      };
      carromRef.current = nextState;
      setCarromState(nextState);
      setCarromPendingShot(null);
      setCarromStrikerPreview(null);
      sound.playFoul();
      haptic([25, 25]);
      showBanner({
        text: hadPendingMine
          ? "Time's up — Queen returned, striker passed"
          : "Time's up — striker passed",
        tone: 'crimson',
      });
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        seqRef.current += 1;
        f4tSdk.broadcast({ type: 'CARROM_SYNC', state: nextState, seq: seqRef.current }, 'TCP');
      }
    }
  }, [
    turnTimerRunning,
    turnSecondsLeft,
    isHost,
    activeGameId,
    currentTurnSlot,
    commitGuti3Move,
    commitGuti16Move,
    commitGuti16EndChain,
    showBanner,
  ]);

  const handleUndo = () => {
    if (playMode === 'friends' || activeGameId === 'carrom') return;
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (activeGameId === 'guti3') {
      const stack = guti3HistoryRef.current;
      if (stack.length === 0) return;
      let nextStack = [...stack];
      let prevState = nextStack.pop()!;
      if (playMode === 'solo') {
        while (prevState.turn !== 0 && nextStack.length > 0) {
          prevState = nextStack.pop()!;
        }
        if (prevState.turn !== 0) return;
      }
      guti3HistoryRef.current = nextStack;
      setUndoCount(nextStack.length);
      guti3Ref.current = prevState;
      setGuti3State(prevState);
      sound.playSelect();
      return;
    }
    if (activeGameId === 'guti16') {
      const stack = guti16HistoryRef.current;
      if (stack.length === 0) return;
      let nextStack = [...stack];
      let prevState = nextStack.pop()!;
      if (playMode === 'solo') {
        while (prevState.turn !== 0 && nextStack.length > 0) {
          prevState = nextStack.pop()!;
        }
        if (prevState.turn !== 0) return;
      }
      guti16HistoryRef.current = nextStack;
      setUndoCount(nextStack.length);
      guti16Ref.current = prevState;
      setGuti16State(prevState);
      sound.playSelect();
    }
  };

  // ── User Actions ──
  const handleCreateFriendsRoom = (gameId: GameId) => {
    if (inFree4Talk && !isRoomOwner) return;
    playModeRef.current = 'friends';
    setPlayMode('friends');
    setSeriesWins([0, 0]);
    setCarromMatchScores([0, 0]);
    setCarromBoardNumber(1);
    carromMatchScoresRef.current = [0, 0];
    carromBoardNumberRef.current = 1;
    lastScoredMatchRef.current = null;
    const ownerId = meId ?? f4tSdk.getOwnerId();
    const settings = {
      ...createDefaultSettings(),
      botDifficulty: soloDifficulty,
    };
    const seatCount: 2 | 4 = gameId === 'carrom' ? settings.carromPlayerCount : 2;
    const seats = makeEmptySeats(seatCount);
    if (ownerId) seats[0] = { slot: 0, kind: 'human', userId: ownerId };
    const freshLobby: LobbyState = {
      active: true,
      ownerId,
      gameId,
      screen: 'LOBBY',
      seats,
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: 0,
    };
    setJoinedRoom(true);
    commitLobby(freshLobby);
    showBanner({ text: `${GAME_META[gameId].title} lobby opened`, tone: 'gold' });
  };

  const handleStartSolo = (gameId: GameId) => {
    playModeRef.current = 'solo';
    setPlayMode('solo');
    setSeriesWins([0, 0]);
    setCarromMatchScores([0, 0]);
    setCarromBoardNumber(1);
    carromMatchScoresRef.current = [0, 0];
    carromBoardNumberRef.current = 1;
    lastScoredMatchRef.current = null;
    const uid = meId ?? 'local-player';
    const settings: RoomSettings = {
      ...createDefaultSettings(),
      carromPlayerCount: 2,
      botDifficulty: soloDifficulty,
    };
    const nextLobby: LobbyState = {
      active: true,
      ownerId: uid,
      gameId,
      screen: 'PLAYING',
      seats: [
        { slot: 0, kind: 'human', userId: uid },
        { slot: 1, kind: 'bot', botDifficulty: soloDifficulty },
      ],
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: 1,
    };
    initializeGameState(gameId, settings);
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    setJoinedRoom(true);
  };

  const handleStartLocal2P = (gameId: GameId) => {
    playModeRef.current = 'local';
    setPlayMode('local');
    setSeriesWins([0, 0]);
    setCarromMatchScores([0, 0]);
    setCarromBoardNumber(1);
    carromMatchScoresRef.current = [0, 0];
    carromBoardNumberRef.current = 1;
    lastScoredMatchRef.current = null;
    const settings: RoomSettings = { ...createDefaultSettings(), carromPlayerCount: 2 };
    const nextLobby: LobbyState = {
      active: true,
      ownerId: 'local-host',
      gameId,
      screen: 'PLAYING',
      seats: [
        { slot: 0, kind: 'human', userId: 'local-p1' },
        { slot: 1, kind: 'human', userId: 'local-p2' },
      ],
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: 1,
    };
    initializeGameState(gameId, settings);
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    setJoinedRoom(true);
  };

  const handleStartPractice = () => {
    playModeRef.current = 'solo';
    setPlayMode('solo');
    setSeriesWins([0, 0]);
    setCarromMatchScores([0, 0]);
    setCarromBoardNumber(1);
    carromMatchScoresRef.current = [0, 0];
    carromBoardNumberRef.current = 1;
    lastScoredMatchRef.current = null;
    const uid = meId ?? 'local-player';
    const settings: RoomSettings = {
      ...createDefaultSettings(),
      carromPlayerCount: 2,
      turnTimerEnabled: false,
    };
    const nextLobby: LobbyState = {
      active: true,
      ownerId: uid,
      gameId: 'carrom',
      screen: 'PLAYING',
      seats: [
        { slot: 0, kind: 'human', userId: uid },
        { slot: 1, kind: 'empty' },
      ],
      spectatorIds: [],
      settings,
      kickedUntil: {},
      matchNumber: 1,
    };
    initializeGameState('carrom', settings, { practiceMode: true });
    lobbyRef.current = nextLobby;
    setLobby(nextLobby);
    setJoinedRoom(true);
  };

  const handleGuestJoinRoom = () => {
    if (activeKickRemainingSec > 0) return;
    const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
    if (!ownerId || !inFree4Talk) return;
    f4tSdk.sendTo(ownerId, { type: 'REQ_JOIN' }, 'TCP');
  };

  const handleLeaveRoom = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_LEAVE' }, 'TCP');
      setJoinedRoom(false);
      return;
    }
    handleCloseRoom();
  };

  const handleCloseRoom = () => {
    if (playMode === 'friends' && inFree4Talk && isRoomOwner) {
      f4tSdk.broadcast({ type: 'LOBBY_CLOSED' }, 'TCP');
    }
    const empty = createEmptyLobby(null, lobby.gameId);
    lobbyRef.current = empty;
    setLobby(empty);
    setJoinedRoom(false);
    setCarromPendingShot(null);
    setSeriesWins([0, 0]);
    setCarromMatchScores([0, 0]);
    setCarromBoardNumber(1);
    carromMatchScoresRef.current = [0, 0];
    carromBoardNumberRef.current = 1;
    lastScoredMatchRef.current = null;
    guti3HistoryRef.current = [];
    guti16HistoryRef.current = [];
    setUndoCount(0);
    setPlayMode('friends');
  };

  const handleSelectGame = (gameId: GameId) => {
    if (!isHost) return;
    setSeriesWins([0, 0]);
    setCarromMatchScores([0, 0]);
    setCarromBoardNumber(1);
    carromMatchScoresRef.current = [0, 0];
    carromBoardNumberRef.current = 1;
    lastScoredMatchRef.current = null;
    const desiredCount: 2 | 4 = gameId === 'carrom' ? lobby.settings.carromPlayerCount : 2;
    const nextSeats = makeEmptySeats(desiredCount);
    for (let i = 0; i < Math.min(desiredCount, lobby.seats.length); i++) {
      nextSeats[i] = { ...lobby.seats[i], slot: i as SeatIndex };
    }
    commitLobby({ ...lobby, gameId, seats: nextSeats });
  };

  const handleSetCarromPlayerCount = (count: 2 | 4) => {
    if (!isHost || lobby.gameId !== 'carrom') return;
    if (lobby.settings.carromPlayerCount === count && lobby.seats.length === count) return;
    const nextSeats = makeEmptySeats(count);
    let spectatorIds = [...lobby.spectatorIds];
    for (let i = 0; i < lobby.seats.length; i++) {
      const seat = lobby.seats[i];
      if (i < count) {
        nextSeats[i] = { ...seat, slot: i as SeatIndex };
      } else if (seat.kind === 'human' && seat.userId && !spectatorIds.includes(seat.userId)) {
        spectatorIds.push(seat.userId);
      }
    }
    commitLobby({
      ...lobby,
      seats: nextSeats,
      spectatorIds,
      settings: { ...lobby.settings, carromPlayerCount: count },
    });
  };

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    if (!isHost) return;
    commitLobby({ ...lobby, settings: { ...lobby.settings, ...patch } });
  };

  const handleSit = (slot: SeatIndex) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_SIT', slot }, 'TCP');
      return;
    }
    if (!meId) return;
    const cleared = removeUserFromLobby(lobby, meId);
    const seats: SeatInfo[] = cleared.seats.map((s) => ({ ...s }));
    if (seats[slot] && seats[slot].kind === 'empty') {
      seats[slot] = { slot, kind: 'human', userId: meId };
      commitLobby({ ...cleared, seats });
    }
  };

  const handleStand = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_STAND' }, 'TCP');
      return;
    }
    if (!meId) return;
    const cleared = removeUserFromLobby(lobby, meId);
    const spectators = cleared.spectatorIds.includes(meId)
      ? cleared.spectatorIds
      : [...cleared.spectatorIds, meId];
    commitLobby({ ...cleared, spectatorIds: spectators });
  };

  const handleAddBot = (slot: SeatIndex) => {
    if (!isHost) return;
    const seats: SeatInfo[] = lobby.seats.map((s) => ({ ...s }));
    if (!seats[slot]) return;
    seats[slot] = { slot, kind: 'bot', botDifficulty: lobby.settings.botDifficulty };
    commitLobby({ ...lobby, seats });
  };

  const handleFillBots = () => {
    if (!isHost) return;
    const seats: SeatInfo[] = lobby.seats.map((s) =>
      s.kind === 'empty'
        ? { slot: s.slot, kind: 'bot', botDifficulty: lobby.settings.botDifficulty }
        : { ...s }
    );
    commitLobby({ ...lobby, seats });
  };

  const handleRemoveBot = (slot: SeatIndex) => {
    if (!isHost) return;
    const seats: SeatInfo[] = lobby.seats.map((s) => ({ ...s }));
    if (!seats[slot]) return;
    seats[slot] = { slot, kind: 'empty' };
    commitLobby({ ...lobby, seats });
  };

  const handleKick = (targetId: string) => {
    if (!isHost || !targetId || targetId === meId) return;
    const until = Date.now() + KICK_COOLDOWN_MS;
    const stripped = removeUserFromLobby(lobby, targetId);
    const nextLobby: LobbyState = {
      ...stripped,
      kickedUntil: { ...stripped.kickedUntil, [targetId]: until },
    };
    commitLobby(nextLobby);
    if (inFree4Talk) {
      f4tSdk.sendTo(targetId, { type: 'KICKED', targetId, until }, 'TCP');
    }
    showBanner({ userId: targetId, suffix: 'kicked (30s cooldown)', tone: 'crimson' });
  };

  const handleStartMatch = () => {
    if (!isHost) return;
    const requiredCount = lobby.gameId === 'carrom' ? lobby.settings.carromPlayerCount : 2;
    const allFilled = lobby.seats.slice(0, requiredCount).every((s) => s.kind !== 'empty');
    if (!allFilled) return;
    const fresh = initializeGameState(lobby.gameId, lobby.settings, {
      matchScores: [0, 0],
      boardNumber: 1,
    });
    const nextLobby: LobbyState = {
      ...lobby,
      screen: 'PLAYING',
      matchNumber: lobby.matchNumber + 1,
    };
    commitLobby(nextLobby);
    broadcastGameState(lobby.gameId, fresh);
  };

  const handleRematch = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_REMATCH' }, 'TCP');
      return;
    }
    performAuthoritativeRematch(lobby);
  };

  const handleBackToLobby = () => {
    if (playMode === 'solo' || playMode === 'local') {
      handleCloseRoom();
      return;
    }
    if (inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_LEAVE' }, 'TCP');
      setJoinedRoom(false);
      setCarromPendingShot(null);
      return;
    }
    commitLobby({ ...lobby, screen: 'LOBBY' });
    setCarromPendingShot(null);
  };

  // Board move dispatchers
  const handleGuti3Move = (from: number | null, to: number) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_GUTI3_MOVE', from, to }, 'TCP');
      return;
    }
    commitGuti3Move(from, to, mySlot ?? undefined);
  };

  const handleGuti16Move = (from: number, to: number) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_GUTI16_MOVE', from, to }, 'TCP');
      return;
    }
    commitGuti16Move(from, to, mySlot ?? undefined);
  };

  const handleGuti16EndChain = () => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_GUTI16_END_CHAIN' }, 'TCP');
      return;
    }
    commitGuti16EndChain(mySlot ?? undefined);
  };

  const handleCarromStrikerMove = (xNorm: number) => {
    const now = performance.now();
    if (now - lastBroadcastPreviewRef.current < 45) return;
    lastBroadcastPreviewRef.current = now;

    if (playMode === 'friends' && inFree4Talk) {
      if (!isRoomOwner) {
        const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
        if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_CARROM_STRIKER', xNorm }, 'UDP');
      } else {
        f4tSdk.broadcast(
          {
            type: 'CARROM_STRIKER_PREVIEW',
            xNorm,
            turn: carromRef.current.turn,
            activeSeat: carromRef.current.activeSeat ?? carromRef.current.turn,
          },
          'UDP'
        );
      }
    }
  };

  const handleCarromShoot = (sx: number, sy: number, vx: number, vy: number) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_CARROM_SHOT', sx, sy, vx, vy }, 'TCP');
      return;
    }
    launchCarromShot(sx, sy, vx, vy, mySeatIdx ?? undefined, false);
  };

  const handleCarromShotSettled = useCallback(
    (finalSim: CarromState, telemetry: ShotTelemetry, shotId: number) => {
      // Only authoritative host/local resolves rules and broadcasts final snapshot
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && !f4tSdk.isMeOwner()) {
        // Guests simply wait ~150ms for Owner's CARROM_SYNC (already visually settled)
        setCarromPendingShot((prev) => (prev?.shotId === shotId ? null : prev));
        return;
      }

      const resolved = resolveCarromShotEnd(finalSim, telemetry, carromMatchScoresRef.current);
      let nextScores: [number, number] = [
        carromMatchScoresRef.current[0],
        carromMatchScoresRef.current[1],
      ];
      const curBoardNum = carromBoardNumberRef.current;

      if (resolved.freestyleMode && resolved.matchScores) {
        nextScores = [resolved.matchScores[0], resolved.matchScores[1]];
        carromMatchScoresRef.current = nextScores;
        setCarromMatchScores(nextScores);
      } else if (
        !resolved.practiceMode &&
        (resolved.winner === 0 || resolved.winner === 1) &&
        resolved.lastBoardBreakdown &&
        lobbyRef.current.settings.carromMatchMode === 'match25'
      ) {
        nextScores =
          resolved.winner === 0
            ? [nextScores[0] + resolved.lastBoardBreakdown.totalPoints, nextScores[1]]
            : [nextScores[0], nextScores[1] + resolved.lastBoardBreakdown.totalPoints];
        carromMatchScoresRef.current = nextScores;
        setCarromMatchScores(nextScores);
      }

      resolved.matchScores = [nextScores[0], nextScores[1]];
      resolved.boardNumber = curBoardNum;

      carromRef.current = resolved;
      setCarromState(resolved);
      setCarromPendingShot(null);

      if (resolved.lastEvent?.text) {
        showBanner({
          text: resolved.lastEvent.text,
          tone:
            resolved.lastEvent.tone === 'bad'
              ? 'crimson'
              : resolved.lastEvent.tone === 'queen' || resolved.lastEvent.tone === 'good'
              ? 'gold'
              : 'neutral',
        });
      }

      if (resolved.winner !== null && !resolved.practiceMode) {
        sound.playWin();
        haptic([20, 30, 20]);
      }

      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        seqRef.current += 1;
        f4tSdk.broadcast(
          { type: 'CARROM_SYNC', state: resolved, seq: seqRef.current },
          'TCP'
        );
      }
    },
    [showBanner]
  );

  // Determine active winner & summary text for ResultModal
  const activeWinner: PlayerSlot | 'draw' | null =
    effectiveScreen !== 'PLAYING'
      ? null
      : activeGameId === 'guti3'
      ? guti3State.winner
      : activeGameId === 'guti16'
      ? guti16State.winner
      : carromState.practiceMode
      ? null
      : carromState.winner;

  const isCarromMatch25 =
    activeGameId === 'carrom' &&
    lobby.settings.carromMatchMode === 'match25' &&
    !carromState.practiceMode;
  const isCarromFreestyle =
    activeGameId === 'carrom' &&
    lobby.settings.carromMatchMode === 'freestyle' &&
    !carromState.practiceMode;

  const carromMatchWinner: PlayerSlot | 'draw' | null = isCarromFreestyle
    ? computeCarromMatchWinner(carromMatchScores, carromBoardNumber, carromState.winner, 'freestyle')
    : isCarromMatch25
    ? computeCarromMatchWinner(carromMatchScores, carromBoardNumber, carromState.winner, 'match25')
    : null;

  const resultSummary =
    activeGameId === 'guti3'
      ? guti3State.winner === 'draw'
        ? 'Three repeated board positions ended the game in a draw.'
        : 'Aligned three beads across the board to win the match.'
      : activeGameId === 'guti16'
      ? guti16State.winner === 'draw'
        ? 'Eighty moves passed without a capture — match drawn.'
        : guti16State.winReason === 'captured_all'
        ? 'Captured all 16 opponent beads!'
        : 'Left the opponent with zero legal moves!'
      : isCarromFreestyle
      ? carromMatchWinner !== null
        ? `${carromMatchWinner === 0 ? 'White' : 'Black'} reached ${carromMatchScores[carromMatchWinner === 0 ? 0 : 1]} pts to win Freestyle!`
        : `Board ${carromBoardNumber} complete — ${carromMatchScores[0]}–${carromMatchScores[1]} (first to ${FREESTYLE_TARGET_SCORE}).`
      : carromMatchWinner !== null
      ? carromMatchWinner === 'draw'
        ? `8 boards complete — tied ${carromMatchScores[0]}–${carromMatchScores[1]}.`
        : `${carromMatchWinner === 0 ? 'White' : 'Black'} wins the match (${carromMatchScores[0]}–${carromMatchScores[1]})!`
      : 'Cleared all 9 coins with the Red Queen decided!';

  const getFallbackSeatName = (slot: PlayerSlot): string => {
    const seat = lobby.seats[slot];
    if (seat.kind === 'bot') return 'Bot';
    if (playMode === 'local') return slot === 0 ? 'Seat 1' : 'Seat 2';
    if (seat.userId && seat.userId === meId) return 'You';
    return slot === 0 ? 'Seat 1' : 'Seat 2';
  };

  // ── Free4Talk Minimized Mode Bar ──
  if (isMinimized) {
    const activeTurnSeat = lobby.seats[currentActiveSeatIdx] ?? lobby.seats[currentTurnSlot];
    return (
      <div className="h-[100dvh] w-full bg-[#09221c] border border-[#24594a] px-3 flex items-center justify-between gap-2 font-f4t overflow-hidden">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold text-[#e8b838] whitespace-nowrap truncate">
            {lobby.active ? GAME_META[lobby.gameId].title : CURRENT_VARIANT.name}
          </span>
          {lobby.active && lobby.screen === 'PLAYING' && (
            <>
              <span aria-hidden="true" className="text-[#4a806f]">·</span>
              <div className="flex items-center gap-1 min-w-0">
                <F4TName
                  userId={activeTurnSeat.userId}
                  fallbackLabel={getFallbackSeatName(currentTurnSlot)}
                  isBot={activeTurnSeat.kind === 'bot'}
                  inFree4Talk={inFree4Talk}
                  widthClass="w-[74px]"
                  fontSize="12px"
                  fontWeight="700"
                  lineHeight="16px"
                  color="#F4F1E8"
                  textAlign="right"
                />
                <span className="inline-flex h-[16px] items-center text-[12px] leading-[16px] text-[#d6e4dc] whitespace-nowrap">
                  &apos;s turn
                </span>
              </div>
            </>
          )}
        </div>
        <span className="text-xs font-semibold text-[#b4cabf] whitespace-nowrap shrink-0 tabular-nums">
          {lobby.screen === 'PLAYING'
            ? activeGameId === 'guti16'
              ? `${guti16State.counts[0]}-${guti16State.counts[1]}`
              : activeGameId === 'carrom'
              ? `${carromState.pocketedWhite}-${carromState.pocketedBlack}`
              : `Move ${guti3State.moveCount}`
            : lobby.active
            ? 'Lobby'
            : 'Ready'}
        </span>
      </div>
    );
  }

  const isCarromLiveHud =
    effectiveScreen === 'PLAYING' &&
    activeGameId === 'carrom' &&
    !carromState.practiceMode;
  const carromSeatCount: 2 | 4 = lobby.seats.length === 4 ? 4 : 2;

  const renderCarromTeamPill = (team: PlayerSlot) => {
    const isWhite = team === 0;
    const teamSeats: SeatIndex[] =
      carromSeatCount === 4 ? (team === 0 ? [0, 2] : [1, 3]) : [team];
    const isTurn =
      carromState.winner === null && teamSeats.includes(carromActiveSeat);
    const pocketed = isWhite
      ? carromState.pocketedWhite
      : carromState.pocketedBlack;
    const teamDue = carromState.dueCount?.[team] ?? 0;
    const queenPendingMine =
      (team === 0 && carromState.queenStatus === 'pending_0') ||
      (team === 1 && carromState.queenStatus === 'pending_1');
    const queenCoveredMine =
      (team === 0 && carromState.queenStatus === 'covered_0') ||
      (team === 1 && carromState.queenStatus === 'covered_1');
    const isUrgent = isTurn && turnTimerRunning && turnSecondsLeft <= 5;
    const isWarning =
      isTurn && turnTimerRunning && turnSecondsLeft <= 10 && !isUrgent;
    const timerRatio =
      isTurn && turnTimerRunning
        ? Math.max(0, Math.min(1, turnSecondsLeft / TURN_TIMER_SEC))
        : 1;
    const ringRadius = 17;
    const ringCirc = 2 * Math.PI * ringRadius;
    const ringStroke = isUrgent ? '#ef4444' : isWarning ? '#f59e0b' : '#34c77b';
    const coinDiscClass = isWhite
      ? 'bg-[radial-gradient(circle_at_30%_30%,#ffffff,#ebe7dc_62%,#b7b0a0)] border border-[#6c6455] shadow-[0_1px_2px_rgba(0,0,0,0.4)]'
      : 'bg-[radial-gradient(circle_at_30%_30%,#737b88,#24262b_58%,#08090b)] border border-[#9ca3af] shadow-[0_1px_2px_rgba(0,0,0,0.5)]';

    return (
      <div
        key={team}
        className={`select-none flex items-center gap-1 sm:gap-2 pl-0.5 pr-1.5 sm:pl-1.5 sm:pr-2.5 py-0.5 rounded-full border transition-all duration-200 shrink-0 ${
          isTurn
            ? 'bg-gradient-to-b from-[#174a3c] to-[#0d2e25] border-[#e8b838] shadow-[0_0_0_1px_rgba(232,184,56,0.22),0_0_14px_rgba(232,184,56,0.28)]'
            : 'bg-gradient-to-b from-[#0e3228] to-[#08201a] border-[#2c6655]/85'
        }`}
      >
        <div
          className={`flex items-center shrink-0 ${
            carromSeatCount === 4 ? '-space-x-1.5 sm:space-x-0 sm:gap-1' : 'gap-1'
          }`}
        >
          {teamSeats.map((slot) => {
            const seat = lobby.seats[slot];
            const isSeatTurn =
              carromState.winner === null && carromActiveSeat === slot;
            return (
              <div
                key={slot}
                className={`relative shrink-0 flex items-center justify-center ${
                  isSeatTurn ? 'z-10' : carromSeatCount === 4 ? 'opacity-75' : ''
                }`}
              >
                {isSeatTurn && turnTimerRunning && (
                  <svg
                    viewBox="0 0 40 40"
                    aria-hidden="true"
                    className={`absolute -inset-[3px] w-[calc(100%+6px)] h-[calc(100%+6px)] -rotate-90 pointer-events-none ${
                      isUrgent ? 'animate-pulse' : ''
                    }`}
                  >
                    <circle
                      cx="20"
                      cy="20"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r={ringRadius}
                      fill="none"
                      stroke={ringStroke}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringCirc * (1 - timerRatio)}
                      className="transition-[stroke-dashoffset,stroke] duration-900 linear"
                    />
                  </svg>
                )}
                <F4TAvatar
                  userId={seat?.userId}
                  isBot={seat?.kind === 'bot'}
                  inFree4Talk={inFree4Talk && playMode === 'friends'}
                  sizeClass={
                    carromSeatCount === 4
                      ? 'w-5 h-5 sm:w-[26px] sm:h-[26px]'
                      : 'w-[22px] h-[22px] sm:w-[26px] sm:h-[26px]'
                  }
                  ringClass={
                    isSeatTurn && turnTimerRunning
                      ? 'border border-[#0b2720]'
                      : isSeatTurn
                      ? 'ring-2 ring-[#e8b838]'
                      : 'border border-[#367563]'
                  }
                />
                {isSeatTurn && !turnTimerRunning && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#e8b838] border border-[#0b2720] shadow-[0_0_6px_#e8b838]"
                  />
                )}
              </div>
            );
          })}
        </div>

        <span aria-hidden="true" className="w-px h-3.5 bg-[#2e6a58]/80 shrink-0" />

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span
            className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shrink-0 ${coinDiscClass}`}
            aria-hidden="true"
          />
          <span
            className={`font-f4t text-[10px] sm:text-[11px] font-bold tabular-nums leading-none whitespace-nowrap ${
              carromState.freestyleMode ? 'text-[#f4e4bd]' : 'text-[#9fc0b2]'
            }`}
          >
            {carromState.freestyleMode
              ? `${carromMatchScores[team]}/${FREESTYLE_TARGET_SCORE}`
              : `${pocketed}/9`}
          </span>
          {isTurn && turnTimerRunning && (
            <span
              className={`font-f4t inline-flex items-center h-[15px] sm:h-4 px-1 sm:px-1.5 rounded-full text-[8px] sm:text-[9px] font-extrabold leading-none border tabular-nums whitespace-nowrap ${
                isUrgent
                  ? 'bg-[#5c1f1c] border-[#ef4444] text-[#fecaca] animate-pulse'
                  : isWarning
                  ? 'bg-[#3d280b] border-[#f59e0b] text-[#fde68a]'
                  : 'bg-[#0e3828] border-[#34c77b] text-[#bbf7d0]'
              }`}
            >
              {turnSecondsLeft}s
            </span>
          )}
          {(queenPendingMine || queenCoveredMine) && (
            <span
              title={queenPendingMine ? 'Cover the Red Queen!' : 'Red Queen covered'}
              className={`inline-flex items-center gap-0.5 h-[15px] sm:h-4 px-1 sm:px-1.5 rounded-full text-[8px] sm:text-[9px] font-extrabold leading-none border whitespace-nowrap ${
                queenPendingMine
                  ? 'bg-[#3d1f14] border-[#e8b838] text-[#fde047]'
                  : 'bg-[#17402f] border-[#34c77b] text-[#bbf7d0]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48]" aria-hidden="true" />
              Q
            </span>
          )}
          {teamDue > 0 && (
            <span
              title="Unpaid foul Due coin(s)"
              className="inline-flex items-center h-[15px] sm:h-4 px-1 sm:px-1.5 rounded-full text-[8px] sm:text-[9px] font-extrabold leading-none bg-[#5c1f1c] border border-[#dc2626] text-[#fecaca] tabular-nums whitespace-nowrap"
            >
              D{teamDue}
            </span>
          )}
        </div>
      </div>
    );
  };

  const matchHud =
    effectiveScreen === 'PLAYING' ? (
      activeGameId === 'carrom' ? (
        carromState.practiceMode ? (
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 min-w-0">
            <span className="h-7 px-3 rounded-full bg-[#17473a] border border-[#e8b838] text-[11px] font-bold text-[#e8b838] inline-flex items-center gap-1.5 whitespace-nowrap">
              Practice Mode
            </span>
            <span className="text-[11px] font-bold text-[#d6e4dc] tabular-nums whitespace-nowrap">
              W {carromState.pocketedWhite}/9 · B {carromState.pocketedBlack}/9
            </span>
            <button
              type="button"
              onClick={handleRematch}
              className="h-7 px-2.5 rounded-lg bg-[#11352c] border border-[#2c6b5a] text-[#f4f1e8] hover:border-[#e8b838] hover:text-[#e8b838] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Rack
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-1 sm:gap-2 min-w-0">
            {renderCarromTeamPill(0)}
            {renderCarromTeamPill(1)}
          </div>
        )
      ) : (
      <div className="flex items-center justify-center gap-1 sm:gap-1.5 min-w-0">
        {/* Seat 0 slim pill */}
        <div
          className={`h-7 sm:h-[30px] rounded-full pl-0.5 pr-2 border flex items-center gap-1 transition shrink-0 ${
            activeWinner === 0
              ? 'bg-[#1f5343] border-[#e8b838] win-seat-highlight'
              : currentTurnSlot === 0 && activeWinner === null
              ? 'bg-[#17473a] border-[#e8b838] shadow-[0_0_8px_rgba(232,184,56,0.22)]'
              : 'bg-[#0f2f27] border-[#1f4f42]'
          }`}
        >
          <div className="flex items-center -space-x-1.5 shrink-0">
            <F4TAvatar
              userId={lobby.seats[0].userId}
              isBot={lobby.seats[0].kind === 'bot'}
              inFree4Talk={inFree4Talk && playMode === 'friends'}
              sizeClass="w-5 h-5 sm:w-6 sm:h-6"
            />
          </div>
          <F4TName
            userId={lobby.seats[0].userId}
            fallbackLabel={getFallbackSeatName(0)}
            isBot={lobby.seats[0].kind === 'bot'}
            inFree4Talk={inFree4Talk && playMode === 'friends'}
            widthClass="w-[52px] sm:w-[68px]"
            fontSize="11px"
            fontWeight="700"
            lineHeight="14px"
            color="#F4F1E8"
            textAlign="left"
          />
          {activeGameId === 'guti16' && (
            <span className="text-[10px] font-bold text-[#9fc0b2] tabular-nums shrink-0">
              {guti16State.counts[0]}
            </span>
          )}
          <span
            className="w-2 h-2 rounded-full bg-[#f4e4bd] border border-[#8b6b23] shrink-0"
            aria-hidden="true"
          />
        </div>

        {/* Center score & tiny quick icons */}
        <div className="flex items-center gap-1 shrink-0 px-0.5">
          <span
            className="text-[11px] sm:text-xs font-bold text-[#e8b838] tabular-nums whitespace-nowrap px-0.5"
            title="Series score"
          >
            {seriesWins[0]}–{seriesWins[1]}
          </span>
          {turnTimerRunning && (
            <span
              className={`text-[10px] font-bold tabular-nums ${
                turnSecondsLeft <= 8 ? 'text-[#f87171]' : 'text-[#e8b838]'
              }`}
            >
              {turnSecondsLeft}s
            </span>
          )}
          {(playMode === 'solo' || playMode === 'local') && (
            <button
              type="button"
              disabled={undoCount === 0 || activeWinner !== null}
              onClick={handleUndo}
              title="Undo move"
              className="w-6 h-6 rounded-md bg-[#11352c] border border-[#23594a] text-[#d6e4dc] hover:text-[#e8b838] hover:border-[#e8b838] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition cursor-pointer"
              aria-label="Undo move"
            >
              <Undo2 className="w-3 h-3" />
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={handleRematch}
              title="Restart match"
              className="w-6 h-6 rounded-md bg-[#11352c] border border-[#23594a] text-[#d6e4dc] hover:text-[#e8b838] hover:border-[#e8b838] flex items-center justify-center transition cursor-pointer"
              aria-label="Restart match"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Seat 1 slim pill */}
        <div
          className={`h-7 sm:h-[30px] rounded-full pl-2 pr-0.5 border flex items-center gap-1 transition shrink-0 ${
            activeWinner === 1
              ? 'bg-[#1f5343] border-[#e8b838] win-seat-highlight'
              : currentTurnSlot === 1 && activeWinner === null
              ? 'bg-[#17473a] border-[#e8b838] shadow-[0_0_8px_rgba(232,184,56,0.22)]'
              : 'bg-[#0f2f27] border-[#1f4f42]'
          }`}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0 border bg-[#c93531] border-[#fca5a5]"
            aria-hidden="true"
          />
          {activeGameId === 'guti16' && (
            <span className="text-[10px] font-bold text-[#9fc0b2] tabular-nums shrink-0">
              {guti16State.counts[1]}
            </span>
          )}
          <F4TName
            userId={lobby.seats[1].userId}
            fallbackLabel={getFallbackSeatName(1)}
            isBot={lobby.seats[1].kind === 'bot'}
            inFree4Talk={inFree4Talk && playMode === 'friends'}
            widthClass="w-[52px] sm:w-[68px]"
            fontSize="11px"
            fontWeight="700"
            lineHeight="14px"
            color="#F4F1E8"
            textAlign="right"
          />
          <div className="flex items-center -space-x-1.5 shrink-0">
            <F4TAvatar
              userId={lobby.seats[1].userId}
              isBot={lobby.seats[1].kind === 'bot'}
              inFree4Talk={inFree4Talk && playMode === 'friends'}
              sizeClass="w-5 h-5 sm:w-6 sm:h-6"
            />
          </div>
        </div>
      </div>
      )
    ) : null;

  return (
    <div className="app-root font-f4t">
      {/* Ultra-Compact Single-Row Top Bar (~40px) */}
      <header className="compact-header relative shrink-0 flex items-center justify-between gap-1 sm:gap-2 px-1.5 sm:px-3 py-1 border-b border-[#1c4a3e] bg-[#081f1a]/92">
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
          {effectiveScreen !== 'TITLE' && (
            <button
              type="button"
              onClick={effectiveScreen === 'PLAYING' ? handleBackToLobby : handleLeaveRoom}
              className={`${
                isCarromLiveHud ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7'
              } rounded-md text-[#cfe0d7] hover:bg-[#133a30] hover:text-[#f4f1e8] flex items-center justify-center shrink-0 cursor-pointer`}
              aria-label={effectiveScreen === 'PLAYING' ? 'Back to lobby' : 'Back to home'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          {IS_SINGLE_GAME && (
            <img
              src="./logo.png"
              alt={`${CURRENT_VARIANT.name} logo`}
              width={20}
              height={20}
              referrerPolicy="no-referrer"
              className={`w-5 h-5 rounded-full object-contain shrink-0 ${
                isCarromLiveHud ? 'hidden sm:block' : ''
              }`}
            />
          )}
          <span
            className={`text-[13px] sm:text-[14px] font-bold tracking-tight text-[#f4f1e8] whitespace-nowrap shrink-0 ${
              effectiveScreen === 'PLAYING' ? 'hidden md:inline' : 'inline'
            }`}
          >
            {CURRENT_VARIANT.name}
          </span>
        </div>

        {/* Center inline HUD during active match (always centered in header for live Carrom) */}
        {effectiveScreen === 'PLAYING' && matchHud && (
          <div
            className={
              isCarromLiveHud
                ? 'flex items-center justify-center flex-1 min-w-0 sm:flex-none sm:absolute sm:left-1/2 sm:-translate-x-1/2 sm:z-10'
                : 'hidden sm:flex items-center justify-center flex-1 min-w-0'
            }
          >
            {matchHud}
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          <div ref={settingsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((prev) => !prev)}
              aria-expanded={settingsMenuOpen}
              aria-haspopup="menu"
              aria-label="Open settings menu"
              title="Settings"
              className={`w-7 h-7 rounded-md border flex items-center justify-center cursor-pointer transition ${
                settingsMenuOpen
                  ? 'bg-[#194a3c] border-[#e8b838] text-[#e8b838]'
                  : 'bg-[#11352c] border-[#215245] text-[#d6e4dc] hover:text-[#f4f1e8] hover:border-[#3c836e]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            {settingsMenuOpen && (
              <div
                role="menu"
                className="fade-in-slide absolute right-0 top-[calc(100%+6px)] w-52 z-50 rounded-xl border border-[#24594a] bg-[#0b2620]/98 backdrop-blur-md shadow-[0_16px_38px_rgba(0,0,0,0.62)] p-1.5 flex flex-col gap-1"
              >
                {effectiveScreen === 'PLAYING' && activeGameId === 'carrom' && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!isHost}
                      onClick={() => {
                        if (!isHost) return;
                        const nextAim = lobby.settings.carromAimGuideEnabled === false;
                        handleUpdateSettings({ carromAimGuideEnabled: nextAim });
                        showBanner({
                          text: nextAim ? 'Aim guide enabled' : 'Aim guide disabled',
                          tone: nextAim ? 'emerald' : 'gold',
                        });
                      }}
                      title={
                        isHost
                          ? 'Toggle aim guide for everyone'
                          : 'Only the host can toggle the aim guide'
                      }
                      className={`w-full px-2.5 py-2 rounded-lg text-[12px] font-semibold flex items-center justify-between gap-2 transition ${
                        isHost
                          ? 'hover:bg-[#154236] text-[#f4f1e8] cursor-pointer'
                          : 'text-[#8cb2a4] opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Crosshair
                          className={`w-3.5 h-3.5 shrink-0 ${
                            lobby.settings.carromAimGuideEnabled !== false
                              ? 'text-[#34c77b]'
                              : 'text-[#f87171]'
                          }`}
                        />
                        <span className="truncate">Aim Guide</span>
                        {!isHost && (
                          <Lock className="w-3 h-3 text-[#7fa496] shrink-0" aria-label="Host only" />
                        )}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded leading-none border shrink-0 ${
                          lobby.settings.carromAimGuideEnabled !== false
                            ? 'bg-[#0e3828] border-[#34c77b] text-[#bbf7d0]'
                            : 'bg-[#441b19] border-[#dc2626] text-[#fecaca]'
                        }`}
                      >
                        {lobby.settings.carromAimGuideEnabled !== false ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSettingsMenuOpen(false);
                        setStatsOpen(true);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-[12px] font-semibold text-[#f4f1e8] hover:bg-[#154236] flex items-center gap-2 cursor-pointer transition"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-[#34c77b] shrink-0" />
                      <span>Stats</span>
                    </button>

                    {!carromState.practiceMode && isHost && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSettingsMenuOpen(false);
                          handleRematch();
                        }}
                        className="w-full px-2.5 py-2 rounded-lg text-[12px] font-semibold text-[#f4f1e8] hover:bg-[#154236] flex items-center gap-2 cursor-pointer transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#e8b838] shrink-0" />
                        <span>Restart Match</span>
                      </button>
                    )}

                    <div className="h-px bg-[#1e4d40] my-0.5" role="separator" />
                  </>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    setRulesOpenFor(
                      effectiveScreen === 'TITLE' ? selectedTitleGame : activeGameId
                    );
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-[12px] font-semibold text-[#f4f1e8] hover:bg-[#154236] flex items-center gap-2 cursor-pointer transition"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#9fc0b2] shrink-0" />
                  <span>Rules</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setMuted(sound.toggleMute())}
                  className="w-full px-2.5 py-2 rounded-lg text-[12px] font-semibold text-[#f4f1e8] hover:bg-[#154236] flex items-center justify-between gap-2 cursor-pointer transition"
                >
                  <span className="flex items-center gap-2">
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#34c77b] shrink-0" />
                    )}
                    <span>Sound</span>
                  </span>
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded leading-none border shrink-0 ${
                      muted
                        ? 'bg-[#441b19] border-[#dc2626] text-[#fecaca]'
                        : 'bg-[#0e3828] border-[#34c77b] text-[#bbf7d0]'
                    }`}
                  >
                    {muted ? 'OFF' : 'ON'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Floating event banner (pure translate animation, ZERO scale overshoot!) */}
      {banner && (
        <div
          key={banner.id}
          className={`banner-anim pointer-events-none fixed left-1/2 top-[52px] sm:top-[58px] z-40 max-w-[92vw] px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl border shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center gap-1.5 text-[12px] sm:text-[13px] font-bold leading-[18px] whitespace-nowrap ${
            banner.tone === 'crimson'
              ? 'bg-[#461817] border-[#a83b36] text-[#ffe5e3]'
              : banner.tone === 'gold'
              ? 'bg-[#362b0c] border-[#e8b838] text-[#fff4c9]'
              : banner.tone === 'emerald'
              ? 'bg-[#0e3828] border-[#34c77b] text-[#dcffec]'
              : 'bg-[#103028] border-[#286353] text-[#f4f1e8]'
          }`}
        >
          {banner.prefix && (
            <span className="inline-flex h-[18px] items-center leading-[18px] whitespace-nowrap">
              {banner.prefix}
            </span>
          )}
          {banner.userId && (
            <F4TName
              userId={banner.userId}
              fallbackLabel="Player"
              inFree4Talk={inFree4Talk}
              widthClass="w-[88px]"
              fontSize="13px"
              fontWeight="700"
              lineHeight="18px"
              color={
                banner.tone === 'crimson'
                  ? '#FFE5E3'
                  : banner.tone === 'gold'
                  ? '#FFF4C9'
                  : banner.tone === 'emerald'
                  ? '#DCFFEC'
                  : '#F4F1E8'
              }
              textAlign={banner.prefix ? 'left' : 'right'}
            />
          )}
          {banner.suffix && (
            <span className="inline-flex h-[18px] items-center leading-[18px] whitespace-nowrap">
              {banner.suffix}
            </span>
          )}
          {banner.text && (
            <span className="inline-flex h-[18px] items-center leading-[18px] truncate">
              {banner.text}
            </span>
          )}
        </div>
      )}

      {/* ─── TITLE SCREEN ────────────────────────────────────────────────── */}
      {effectiveScreen === 'TITLE' && (
        <main className="flex-1 min-h-0 overflow-y-auto nice-scroll px-3 sm:px-6 py-5 sm:py-8 flex flex-col items-center justify-center">
          <div className="w-full max-w-[840px] flex flex-col gap-5 sm:gap-6">
            {/* Clean minimal hero (shown only in the multi-game bundle) */}
            {!IS_SINGLE_GAME && (
              <div className="text-center flex flex-col items-center gap-2">
                <h1 className="text-[clamp(1.65rem,3.6vw,2.35rem)] font-bold tracking-tight leading-tight text-[#f4f1e8]">
                  {CURRENT_VARIANT.heroTitle}
                </h1>
              </div>
            )}

            {/* Guest waiting / live lobby card inside Free4Talk */}
            {inFree4Talk && !isRoomOwner ? (
              <div className="w-full max-w-[420px] mx-auto rounded-2xl bg-[#11352c] border border-[#2a6756] p-5 flex flex-col items-center text-center gap-3.5">
                {!lobby.active ? (
                  <>
                    <div className="w-11 h-11 rounded-full bg-[#17463a] border border-[#2f715f] text-[#e8b838] flex items-center justify-center">
                      <Clock className="w-5 h-5" />
                    </div>
                    <h2 className="text-lg font-bold text-[#f4f1e8]">
                      Waiting for room...
                    </h2>
                    <p className="text-sm text-[#b4cabf]">
                      The host will open a game shortly.
                    </p>
                  </>
                ) : (
                  <>
                    <img
                      src={GAME_LOGO_SRC[lobby.gameId]}
                      alt={`${GAME_META[lobby.gameId].title} logo`}
                      width={84}
                      height={84}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.4)]"
                    />
                    {(() => {
                      const totalSeats =
                        lobby.gameId === 'carrom'
                          ? lobby.settings.carromPlayerCount ?? lobby.seats.length
                          : 2;
                      const seatedCount = lobby.seats
                        .slice(0, totalSeats)
                        .filter((s) => s.kind !== 'empty').length;
                      const isRoomFull = seatedCount >= totalSeats;
                      return (
                        <>
                          <div className="flex flex-col items-center gap-1.5 w-full">
                            <h2 className="text-xl font-bold text-[#f4f1e8]">
                              {GAME_META[lobby.gameId].title}
                            </h2>
                            <div className="flex flex-col items-center gap-0.5 text-[12px] font-semibold leading-[16px] text-[#d6e4dc]">
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8cb8a8]">
                                Hosted by
                              </span>
                              <F4TName
                                userId={lobby.ownerId}
                                fallbackLabel="Owner"
                                inFree4Talk={inFree4Talk}
                                widthClass="w-[180px]"
                                fontSize="13px"
                                fontWeight="700"
                                lineHeight="18px"
                                color="#E8B838"
                                textAlign="center"
                              />
                            </div>
                            <div className="text-xs text-[#b4cabf] tabular-nums">
                              {seatedCount}/{totalSeats} seated
                              <span aria-hidden="true" className="mx-1.5 text-[#4a806f]">·</span>
                              {lobby.screen === 'PLAYING' ? 'Playing' : 'Lobby'}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={activeKickRemainingSec > 0}
                            onClick={handleGuestJoinRoom}
                            className="w-full min-h-[44px] px-5 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer inline-flex items-center justify-center gap-2"
                          >
                            {activeKickRemainingSec > 0 ? (
                              <>
                                <Clock className="w-4 h-4" />
                                Rejoin in {activeKickRemainingSec}s
                              </>
                            ) : isRoomFull ? (
                              <>
                                <Eye className="w-4 h-4" />
                                Watch Match
                              </>
                            ) : (
                              <>
                                <Users className="w-4 h-4" />
                                Join Room
                              </>
                            )}
                          </button>
                        </>
                      );
                    })()}
                  </>
                )}
              </div>
            ) : (
              /* Owner (in Free4Talk) OR Standalone / AI Studio Preview — identical clean design */
              <div
                className={
                  IS_SINGLE_GAME
                    ? 'w-full max-w-[360px] mx-auto grid grid-cols-1 gap-4'
                    : 'grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch'
                }
              >
                {GAME_ORDER.map((id) => {
                  const meta = GAME_META[id];
                  const selected = selectedTitleGame === id;
                  return (
                    <article
                      key={id}
                      onClick={() => setSelectedTitleGame(id)}
                      className={`rounded-2xl bg-[#11352c] border p-5 transition flex flex-col items-center text-center gap-4 cursor-pointer ${
                        selected
                          ? 'border-[#e8b838] shadow-[0_12px_30px_rgba(0,0,0,0.34)]'
                          : 'border-[#205245] hover:border-[#307462]'
                      }`}
                    >
                      <img
                        src={GAME_LOGO_SRC[id]}
                        alt={`${meta.title} logo`}
                        width={108}
                        height={108}
                        referrerPolicy="no-referrer"
                        className="w-24 h-24 sm:w-28 sm:h-28 object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.42)]"
                      />

                      <h2 className="text-xl font-bold text-[#f4f1e8] tracking-tight">
                        {meta.title}
                      </h2>
                      {id === 'carrom' && (
                        <p className="text-[11px] font-medium text-[#9fc0b2] -mt-2.5">
                          Built by Tom &amp; Jerry
                        </p>
                      )}

                      <div className="w-full mt-auto flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCreateFriendsRoom(id);
                          }}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 transition whitespace-nowrap cursor-pointer"
                        >
                          + Create Match
                        </button>
                        {id === 'carrom' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartPractice();
                            }}
                            className="w-full min-h-[38px] px-3 rounded-xl bg-[#0b2720] border border-[#225446] text-[#b4cabf] font-semibold text-xs hover:text-[#f4f1e8] hover:border-[#e8b838] transition whitespace-nowrap cursor-pointer"
                          >
                            Practice Mode
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {/* ─── LOBBY SCREEN ────────────────────────────────────────────────── */}
      {effectiveScreen === 'LOBBY' && (
        <LobbyPanel
          lobby={lobby}
          inFree4Talk={inFree4Talk}
          meId={meId}
          isOwner={isHost}
          onSelectGame={handleSelectGame}
          onUpdateSettings={handleUpdateSettings}
          onSetPlayerCount={handleSetCarromPlayerCount}
          onSit={handleSit}
          onStand={handleStand}
          onAddBot={handleAddBot}
          onFillBots={handleFillBots}
          onRemoveBot={handleRemoveBot}
          onKick={handleKick}
          onStart={handleStartMatch}
          onStartPractice={handleStartPractice}
          onCloseRoom={handleCloseRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* ─── ACTIVE GAME TABLE ───────────────────────────────────────────── */}
      {effectiveScreen === 'PLAYING' && (
        <main className="compact-game-pad flex-1 min-h-0 px-2 sm:px-4 py-1.5 sm:py-2 flex flex-col items-center gap-1 overflow-hidden">
          {/* Mobile-only compact HUD (on sm+ screens, or always for live Carrom, it sits inside the top header bar) */}
          {matchHud && !isCarromLiveHud && (
            <div className="sm:hidden shrink-0 w-full flex items-center justify-center py-0.5">
              {matchHud}
            </div>
          )}

          {/* Optional hairline timer bar (non-Carrom), Spectator label, or Winning Move beat */}
          {turnTimerRunning && activeWinner === null && activeGameId !== 'carrom' && (
            <div className="shrink-0 w-full max-w-[320px] mx-auto h-[3px] rounded-full bg-[#13382e] overflow-hidden">
              <div
                className={`h-full transition-[width] duration-1000 linear ${
                  turnSecondsLeft <= 8 ? 'bg-[#ef4444]' : 'bg-[#e8b838]'
                }`}
                style={{ width: `${(turnSecondsLeft / TURN_TIMER_SEC) * 100}%` }}
              />
            </div>
          )}
          {activeWinner !== null ? (
            <div className="shrink-0 flex items-center justify-center text-xs font-bold leading-[16px] text-[#e8b838] fade-in-slide">
              {activeWinner === 'draw' ? 'Match Drawn' : 'Winning Move!'}
            </div>
          ) : lobby.spectatorIds.length > 0 ? (
            <div
              className="shrink-0 h-5 px-1.5 rounded-full bg-[#0b2720]/88 border border-[#1f5042]/90 inline-flex items-center gap-1"
              aria-label={`${lobby.spectatorIds.length} watching`}
              title={`${lobby.spectatorIds.length} watching`}
            >
              <Eye className="w-3 h-3 text-[#8cb8a8] shrink-0" aria-hidden="true" />
              <div className="flex items-center -space-x-1.5">
                {lobby.spectatorIds.slice(0, 5).map((uid) => (
                  <F4TAvatar
                    key={uid}
                    userId={uid}
                    inFree4Talk={inFree4Talk && playMode === 'friends'}
                    sizeClass="w-3.5 h-3.5"
                    ringClass="ring-1 ring-[#0b2720]"
                  />
                ))}
              </div>
              {lobby.spectatorIds.length > 5 && (
                <span className="text-[9px] font-bold text-[#9fc0b2] tabular-nums leading-none pl-0.5">
                  +{lobby.spectatorIds.length - 5}
                </span>
              )}
            </div>
          ) : null}

          {/* Game Board Area */}
          <div key={`${activeGameId}-${lobby.matchNumber}`} className="flex-1 min-h-0 w-full flex items-center justify-center board-enter">
            {activeGameId === 'guti3' && (
              <Guti3Board
                state={guti3State}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                boardThemeId={themePrefs.gutiBoard}
                pieceThemeId={themePrefs.gutiPieces}
                onMove={handleGuti3Move}
              />
            )}
            {activeGameId === 'guti16' && (
              <Guti16Board
                state={guti16State}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                boardThemeId={themePrefs.gutiBoard}
                pieceThemeId={themePrefs.gutiPieces}
                onMove={handleGuti16Move}
                onEndChain={handleGuti16EndChain}
              />
            )}
            {activeGameId === 'carrom' && (
              <CarromBoard
                state={carromState}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                mySeat={mySeatIdx}
                seats={lobby.seats}
                inFree4Talk={inFree4Talk && playMode === 'friends'}
                meId={meId}
                matchScores={carromMatchScores}
                boardNumber={carromBoardNumber}
                matchMode={lobby.settings.carromMatchMode}
                turnSecondsLeft={turnTimerRunning ? turnSecondsLeft : null}
                turnTimerTotal={TURN_TIMER_SEC}
                aimGuideEnabled={lobby.settings.carromAimGuideEnabled !== false}
                strikerId={themePrefs.carromStriker ?? 'power'}
                onStrikerChange={(id) => handleThemeChange({ carromStriker: id })}
                flipForP2={lobby.settings.carromFlipView && playMode === 'friends'}
                boardThemeId={themePrefs.carromBoard}
                coinThemeId={themePrefs.carromCoins}
                pendingShot={carromPendingShot}
                strikerPreviewXNorm={carromStrikerPreview}
                onStrikerMove={handleCarromStrikerMove}
                onShoot={handleCarromShoot}
                onShotSettled={handleCarromShotSettled}
              />
            )}
          </div>
        </main>
      )}

      {/* Match Result Modal (delayed ~1.15s so players see the winning move clearly) */}
      {activeWinner !== null && showResultModal && (
        <ResultModal
          gameId={activeGameId}
          winner={activeWinner}
          summaryText={resultSummary}
          seats={lobby.seats}
          inFree4Talk={inFree4Talk && playMode === 'friends'}
          canRematch={isHost || playMode !== 'friends'}
          seriesScore={seriesWins}
          carromMatchMode={lobby.settings.carromMatchMode}
          carromMatchScores={carromMatchScores}
          carromBoardNumber={carromBoardNumber}
          carromBoardBreakdown={carromState.lastBoardBreakdown}
          carromMatchWinner={carromMatchWinner}
          rematchLabel={
            isCarromMatch25 || isCarromFreestyle
              ? carromMatchWinner === null
                ? 'Next Board'
                : 'New Match'
              : 'Play Again'
          }
          backLabel={playMode === 'friends' && inFree4Talk && !isRoomOwner ? 'Leave Table' : 'Back to Lobby'}
          onRematch={handleRematch}
          onBackToLobby={handleBackToLobby}
        />
      )}

      {/* Rules Modal */}
      {rulesOpenFor !== null && (
        <RulesModal gameId={rulesOpenFor} onClose={() => setRulesOpenFor(null)} />
      )}

      {/* Live Match Stats Modal */}
      {statsOpen && effectiveScreen === 'PLAYING' && activeGameId === 'carrom' && (
        <CarromStatsModal
          state={carromState}
          seats={lobby.seats}
          inFree4Talk={inFree4Talk && playMode === 'friends'}
          matchMode={lobby.settings.carromMatchMode}
          matchScores={carromMatchScores}
          boardNumber={carromBoardNumber}
          spectatorCount={lobby.spectatorIds.length}
          onClose={() => setStatsOpen(false)}
        />
      )}
    </div>
  );
}
