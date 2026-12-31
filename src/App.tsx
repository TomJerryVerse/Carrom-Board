/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Clock,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { f4tSdk } from './free4talk/sdk';
import {
  GAME_META,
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
  type SeatInfo,
} from './types/game';
import { F4TAvatar, F4TName } from './components/F4TIdentity';
import { GameArtwork } from './components/GameArtwork';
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
  baselineYForSlot,
  createCarromState,
  findClosestClearBaselineX,
  resolveCarromShotEnd,
  xNormToBaselineX,
  type ShotTelemetry,
} from './games/carrom/physics';
import { chooseCarromBotShot } from './games/carrom/bot';
import { CarromBoard } from './games/carrom/CarromBoard';
import { sound } from './utils/sound';
import {
  CURRENT_VARIANT,
  DEFAULT_GAME_ID,
  IS_SINGLE_GAME,
} from './config/appVariant';

const KICK_COOLDOWN_MS = 30_000;
const KICK_STORAGE_KEY = 'dbg_kicked_until';
const GAME_ORDER: GameId[] = CURRENT_VARIANT.games;

function createDefaultSettings(): RoomSettings {
  return {
    guti3Variant: 'slide',
    guti16ForcedCapture: false,
    carromFlipView: true,
    botDifficulty: 'medium',
  };
}

function createEmptyLobby(ownerId: string | null, gameId: GameId = 'guti3'): LobbyState {
  return {
    active: false,
    ownerId,
    gameId,
    screen: 'TITLE',
    seats: [
      { slot: 0, kind: 'empty' },
      { slot: 1, kind: 'empty' },
    ],
    spectatorIds: [],
    settings: createDefaultSettings(),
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
  const [ownerTab, setOwnerTab] = useState<'friends' | 'solo'>('friends');
  const [lobby, setLobby] = useState<LobbyState>(() => createEmptyLobby(null, DEFAULT_GAME_ID));
  const [joinedRoom, setJoinedRoom] = useState<boolean>(false);
  const [soloDifficulty, setSoloDifficulty] = useState<BotDifficulty>('medium');
  const [rulesOpenFor, setRulesOpenFor] = useState<GameId | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [banner, setBanner] = useState<BannerNotice | null>(null);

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
    isBotPreview?: boolean;
  } | null>(null);
  const [carromStrikerPreview, setCarromStrikerPreview] = useState<number | null>(null);

  // Refs for authoritative host handlers & timers
  const lobbyRef = useRef<LobbyState>(lobby);
  const guti3Ref = useRef<Guti3State>(guti3State);
  const guti16Ref = useRef<Guti16State>(guti16State);
  const carromRef = useRef<CarromState>(carromState);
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
    (gameId: GameId, settings: RoomSettings) => {
      setCarromPendingShot(null);
      setCarromStrikerPreview(null);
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
      const s = createCarromState();
      carromRef.current = s;
      setCarromState(s);
      return s;
    },
    []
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

      const seats: [SeatInfo, SeatInfo] = [
        { ...current.seats[0] },
        { ...current.seats[1] },
      ];
      let spectatorIds = current.spectatorIds.filter((id) => id !== userId);

      // Prefer first empty seat; otherwise put as spectator
      const emptyIdx = seats.findIndex((s) => s.kind === 'empty');
      if (emptyIdx !== -1) {
        seats[emptyIdx] = { slot: emptyIdx as PlayerSlot, kind: 'human', userId };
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
    const seats: [SeatInfo, SeatInfo] = [
      current.seats[0].kind === 'human' && current.seats[0].userId === userId
        ? { slot: 0, kind: 'empty' }
        : { ...current.seats[0] },
      current.seats[1].kind === 'human' && current.seats[1].userId === userId
        ? { slot: 1, kind: 'empty' }
        : { ...current.seats[1] },
    ];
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

      guti3Ref.current = next;
      setGuti3State(next);
      broadcastGameState('guti3', next);

      if (next.winner !== null) {
        sound.playWin();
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

      guti16Ref.current = next;
      setGuti16State(next);
      broadcastGameState('guti16', next);

      if (next.winner !== null) {
        sound.playWin();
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
      expectedSlot?: PlayerSlot,
      isBotPreview = false
    ) => {
      const current = carromRef.current;
      if (current.phase !== 'aim' || current.winner !== null) return false;
      if (expectedSlot !== undefined && current.turn !== expectedSlot) return false;

      const clampedX = findClosestClearBaselineX(sx, current.turn, current.coins);
      const clampedY = baselineYForSlot(current.turn);
      const shotId = shotCounterRef.current++;

      const nextState: CarromState = {
        ...current,
        phase: 'moving',
        shotId,
        striker: {
          ...current.striker,
          x: clampedX,
          y: clampedY,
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
        sx: clampedX,
        sy: clampedY,
        vx,
        vy,
        turn: current.turn,
        isBotPreview,
      });

      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && f4tSdk.isMeOwner()) {
        f4tSdk.broadcast(
          {
            type: 'CARROM_SHOT',
            shotId,
            sx: clampedX,
            sy: clampedY,
            vx,
            vy,
            turn: current.turn,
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
          const seats: [SeatInfo, SeatInfo] = [
            curLobby.seats[0].kind === 'human' && curLobby.seats[0].userId === fromId
              ? { slot: 0, kind: 'empty' }
              : { ...curLobby.seats[0] },
            curLobby.seats[1].kind === 'human' && curLobby.seats[1].userId === fromId
              ? { slot: 1, kind: 'empty' }
              : { ...curLobby.seats[1] },
          ];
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
          if (targetSeat.kind !== 'empty') return;
          const cleared = removeUserFromLobby(curLobby, fromId);
          const seats: [SeatInfo, SeatInfo] = [{ ...cleared.seats[0] }, { ...cleared.seats[1] }];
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
          commitGuti3Move(payload.from, payload.to, senderSeat.slot);
          return;
        }
        if (payload.type === 'REQ_GUTI16_MOVE' && curLobby.gameId === 'guti16') {
          commitGuti16Move(payload.from, payload.to, senderSeat.slot);
          return;
        }
        if (payload.type === 'REQ_GUTI16_END_CHAIN' && curLobby.gameId === 'guti16') {
          commitGuti16EndChain(senderSeat.slot);
          return;
        }
        if (payload.type === 'REQ_CARROM_STRIKER' && curLobby.gameId === 'carrom') {
          if (carromRef.current.turn === senderSeat.slot && carromRef.current.phase === 'aim') {
            setCarromStrikerPreview(payload.xNorm);
            for (const p of f4tSdk.participants) {
              if (p.id !== f4tSdk.me?.id && p.id !== fromId) {
                f4tSdk.sendTo(
                  p.id,
                  { type: 'CARROM_STRIKER_PREVIEW', xNorm: payload.xNorm, turn: senderSeat.slot },
                  'UDP'
                );
              }
            }
          }
          return;
        }
        if (payload.type === 'REQ_CARROM_SHOT' && curLobby.gameId === 'carrom') {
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
          const fresh = initializeGameState(curLobby.gameId, curLobby.settings);
          commitLobby({ ...curLobby, matchNumber: curLobby.matchNumber + 1, screen: 'PLAYING' });
          broadcastGameState(curLobby.gameId, fresh);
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
          carromRef.current = payload.state;
          setCarromState(payload.state);
          setCarromPendingShot(null);
          if (payload.state.winner !== null) sound.playWin();
        } else if (payload.gameId === 'guti3') {
          const s = payload.state as Guti3State;
          guti3Ref.current = s;
          setGuti3State(s);
          if (s.winner !== null) sound.playWin();
          else sound.playMove();
        } else if (payload.gameId === 'guti16') {
          const s = payload.state as Guti16State;
          guti16Ref.current = s;
          setGuti16State(s);
          if (s.winner !== null) sound.playWin();
          else if (s.lastMove?.captured !== null) sound.playCapture();
          else sound.playMove();
        } else {
          const s = payload.state as CarromState;
          carromRef.current = s;
          setCarromState(s);
          setCarromPendingShot(null);
        }
        return;
      }

      if (payload.type === 'CARROM_STRIKER_PREVIEW') {
        const myCurrentSeat = lobbyRef.current.seats.find(
          (s) => s.kind === 'human' && s.userId === myUserId
        );
        if (myCurrentSeat && myCurrentSeat.slot === payload.turn) return;
        setCarromStrikerPreview(payload.xNorm);
        return;
      }

      if (payload.type === 'CARROM_SHOT') {
        setCarromStrikerPreview(null);
        const movingState: CarromState = { ...carromRef.current, phase: 'moving', shotId: payload.shotId };
        carromRef.current = movingState;
        setCarromState(movingState);
        setCarromPendingShot({
          shotId: payload.shotId,
          sx: payload.sx,
          sy: payload.sy,
          vx: payload.vx,
          vy: payload.vy,
          turn: payload.turn,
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
      initializeGameState,
      joinedRoom,
      launchCarromShot,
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
  const mySlot: PlayerSlot | null =
    playMode === 'local' ? null : activeSeat?.slot ?? null;

  // Can current client make moves right now?
  const currentTurnSlot: PlayerSlot =
    activeGameId === 'guti3'
      ? guti3State.turn
      : activeGameId === 'guti16'
      ? guti16State.turn
      : carromState.turn;

  const currentSeatInfo = lobby.seats[currentTurnSlot];
  const isHumanTurn = currentSeatInfo.kind === 'human';
  const canInteractBoard =
    effectiveScreen === 'PLAYING' &&
    (playMode === 'local'
      ? true
      : isHumanTurn && mySlot === currentTurnSlot);

  // ── Automatic Bot Turns (Host/Solo only) ──
  useEffect(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }

    if (effectiveScreen !== 'PLAYING' || !isHost) return;
    if (playMode === 'local') return;

    const seat = lobby.seats[currentTurnSlot];
    if (seat.kind !== 'bot') return;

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
      if (carromState.winner !== null || carromState.phase !== 'aim') return;
      botTimerRef.current = window.setTimeout(() => {
        const shot = chooseCarromBotShot(carromRef.current, currentTurnSlot, difficulty);
        launchCarromShot(shot.sx, shot.sy, shot.vx, shot.vy, currentTurnSlot, true);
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
    guti3State.moveCount,
    guti3State.winner,
    guti16State.moveCount,
    guti16State.chainPiece,
    guti16State.winner,
    carromState.phase,
    carromState.shotCount,
    carromState.winner,
    commitGuti3Move,
    commitGuti16Move,
    commitGuti16EndChain,
    launchCarromShot,
  ]);

  // ── User Actions ──
  const handleCreateFriendsRoom = (gameId: GameId) => {
    if (inFree4Talk && !isRoomOwner) return;
    playModeRef.current = 'friends';
    setPlayMode('friends');
    const ownerId = meId ?? f4tSdk.getOwnerId();
    const freshLobby: LobbyState = {
      active: true,
      ownerId,
      gameId,
      screen: 'LOBBY',
      seats: [
        ownerId ? { slot: 0, kind: 'human', userId: ownerId } : { slot: 0, kind: 'empty' },
        { slot: 1, kind: 'empty' },
      ],
      spectatorIds: [],
      settings: {
        ...createDefaultSettings(),
        botDifficulty: soloDifficulty,
      },
      kickedUntil: {},
      matchNumber: 0,
    };
    setJoinedRoom(true);
    commitLobby(freshLobby);
    showBanner({ text: `${GAME_META[gameId].title} lobby opened`, tone: 'gold' });
  };

  const handleStartSolo = (gameId: GameId) => {
    setPlayMode('solo');
    const uid = meId ?? 'local-player';
    const settings: RoomSettings = {
      ...createDefaultSettings(),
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
    setPlayMode('local');
    const settings = createDefaultSettings();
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
    setPlayMode('friends');
  };

  const handleSelectGame = (gameId: GameId) => {
    if (!isHost) return;
    commitLobby({ ...lobby, gameId });
  };

  const handleUpdateSettings = (patch: Partial<RoomSettings>) => {
    if (!isHost) return;
    commitLobby({ ...lobby, settings: { ...lobby.settings, ...patch } });
  };

  const handleSit = (slot: PlayerSlot) => {
    if (playMode === 'friends' && inFree4Talk && !isRoomOwner) {
      const ownerId = lobby.ownerId ?? f4tSdk.getOwnerId();
      if (ownerId) f4tSdk.sendTo(ownerId, { type: 'REQ_SIT', slot }, 'TCP');
      return;
    }
    if (!meId) return;
    const cleared = removeUserFromLobby(lobby, meId);
    const seats: [SeatInfo, SeatInfo] = [{ ...cleared.seats[0] }, { ...cleared.seats[1] }];
    if (seats[slot].kind === 'empty') {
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

  const handleAddBot = (slot: PlayerSlot) => {
    if (!isHost) return;
    const seats: [SeatInfo, SeatInfo] = [{ ...lobby.seats[0] }, { ...lobby.seats[1] }];
    seats[slot] = { slot, kind: 'bot', botDifficulty: lobby.settings.botDifficulty };
    commitLobby({ ...lobby, seats });
  };

  const handleRemoveBot = (slot: PlayerSlot) => {
    if (!isHost) return;
    const seats: [SeatInfo, SeatInfo] = [{ ...lobby.seats[0] }, { ...lobby.seats[1] }];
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
    const bothFilled = lobby.seats[0].kind !== 'empty' && lobby.seats[1].kind !== 'empty';
    if (!bothFilled) return;
    const fresh = initializeGameState(lobby.gameId, lobby.settings);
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
    const fresh = initializeGameState(lobby.gameId, lobby.settings);
    const nextLobby: LobbyState = {
      ...lobby,
      screen: 'PLAYING',
      matchNumber: lobby.matchNumber + 1,
    };
    commitLobby(nextLobby);
    broadcastGameState(lobby.gameId, fresh);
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
          { type: 'CARROM_STRIKER_PREVIEW', xNorm, turn: carromRef.current.turn },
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
    launchCarromShot(sx, sy, vx, vy, mySlot ?? undefined, false);
  };

  const handleCarromShotSettled = useCallback(
    (finalSim: CarromState, telemetry: ShotTelemetry, shotId: number) => {
      // Only authoritative host/local resolves rules and broadcasts final snapshot
      if (playModeRef.current === 'friends' && f4tSdk.inFree4Talk && !f4tSdk.isMeOwner()) {
        // Guests simply wait ~150ms for Owner's CARROM_SYNC (already visually settled)
        setCarromPendingShot((prev) => (prev?.shotId === shotId ? null : prev));
        return;
      }

      const resolved = resolveCarromShotEnd(finalSim, telemetry);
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

      if (resolved.winner !== null) {
        sound.playWin();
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
      : carromState.winner;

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
    const activeTurnSeat = lobby.seats[currentTurnSlot];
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

  return (
    <div className="app-root font-f4t">
      {/* Top Bar (strict single row, clean 3 zones) */}
      <header className="compact-header shrink-0 flex items-center justify-between gap-4 px-3 sm:px-5 py-2.5 border-b border-[#1c4a3e] bg-[#081f1a]/90">
        <div className="flex items-center gap-2 min-w-0">
          {effectiveScreen !== 'TITLE' && (
            <button
              type="button"
              onClick={effectiveScreen === 'PLAYING' ? handleBackToLobby : handleLeaveRoom}
              className="min-w-[40px] min-h-[40px] -ml-1 rounded-lg text-[#cfe0d7] hover:bg-[#133a30] hover:text-[#f4f1e8] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={effectiveScreen === 'PLAYING' ? 'Back to lobby' : 'Back to home'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <span className="text-[16px] sm:text-[18px] font-bold tracking-tight text-[#f4f1e8] whitespace-nowrap shrink-0">
            {CURRENT_VARIANT.name}
          </span>
        </div>

        <nav className="hidden sm:flex items-center gap-5 text-sm font-medium text-[#b4cabf]">
          {effectiveScreen === 'TITLE' && !IS_SINGLE_GAME && (
            GAME_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedTitleGame(id)}
                className={`whitespace-nowrap shrink-0 transition cursor-pointer ${
                  selectedTitleGame === id
                    ? 'text-[#e8b838] underline underline-offset-4'
                    : 'hover:text-[#f4f1e8]'
                }`}
              >
                {GAME_META[id].title}
              </button>
            ))
          )}
          {effectiveScreen === 'PLAYING' && (
            <span className="text-[#d6e4dc] font-semibold whitespace-nowrap">
              {GAME_META[activeGameId].title}
              <span aria-hidden="true" className="mx-2 text-[#4a806f]">·</span>
              {playMode === 'solo'
                ? 'Solo vs Bot'
                : playMode === 'local'
                ? 'Local 2P'
                : 'Friends Room'}
            </span>
          )}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setRulesOpenFor(effectiveScreen === 'TITLE' ? selectedTitleGame : activeGameId)
            }
            className="min-h-[40px] px-2.5 sm:px-3 rounded-lg bg-[#11352c] border border-[#215245] text-[#d6e4dc] hover:text-[#f4f1e8] hover:bg-[#18463a] text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
            aria-label="Open game rules"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Rules</span>
          </button>
          <button
            type="button"
            onClick={() => setMuted(sound.toggleMute())}
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#11352c] border border-[#215245] text-[#d6e4dc] hover:text-[#f4f1e8] hover:bg-[#18463a] flex items-center justify-center cursor-pointer"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Floating event banner (pure translate animation, ZERO scale overshoot!) */}
      {banner && (
        <div
          key={banner.id}
          className={`banner-anim pointer-events-none fixed left-1/2 top-[14%] sm:top-[18%] z-40 max-w-[94vw] px-4 py-2 rounded-xl border shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center gap-1.5 text-[13px] font-bold leading-[18px] ${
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
        <main className="flex-1 min-h-0 overflow-y-auto nice-scroll px-3 sm:px-6 py-4 sm:py-6 flex flex-col items-center">
          <div className="w-full max-w-[960px] flex flex-col gap-5">
            {/* Hero heading */}
            <div className="text-center flex flex-col items-center gap-1.5">
              <h1 className="text-[clamp(1.6rem,3.6vw,2.5rem)] font-bold tracking-tight leading-tight text-[#f4f1e8] [text-wrap:balance]">
                {CURRENT_VARIANT.heroTitle}
              </h1>
              <p className="text-sm sm:text-[15px] text-[#b4cabf] max-w-[54ch]">
                {CURRENT_VARIANT.description}
              </p>
            </div>

            {/* Guest waiting / live lobby card inside Free4Talk */}
            {inFree4Talk && !isRoomOwner ? (
              <div className="w-full max-w-[460px] mx-auto rounded-2xl bg-[#11352c] border border-[#2a6756] p-5 flex flex-col items-center text-center gap-3.5">
                {!lobby.active ? (
                  <>
                    <div className="w-11 h-11 rounded-full bg-[#17463a] border border-[#2f715f] text-[#e8b838] flex items-center justify-center">
                      <Clock className="w-5 h-5" />
                    </div>
                    <h2 className="text-lg font-bold text-[#f4f1e8]">
                      Waiting for room...
                    </h2>
                    <p className="text-sm text-[#b4cabf]">
                      {IS_SINGLE_GAME
                        ? `The room owner can open a ${CURRENT_VARIANT.name} lobby at any time. You will see the Join button here automatically.`
                        : 'The room owner can open a 3 Guti, 16 Guti, or Carrom Board lobby at any time. You will see the Join button here automatically.'}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="w-full h-[126px] rounded-xl overflow-hidden border border-[#225849]">
                      <GameArtwork gameId={lobby.gameId} />
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <h2 className="text-xl font-bold text-[#f4f1e8]">
                        {GAME_META[lobby.gameId].title}
                      </h2>
                      <div className="flex items-center justify-center gap-1 text-[13px] font-semibold leading-[18px] text-[#d6e4dc]">
                        <span className="inline-flex h-[18px] items-center leading-[18px]">
                          Lobby by
                        </span>
                        <F4TName
                          userId={lobby.ownerId}
                          fallbackLabel="Owner"
                          inFree4Talk={inFree4Talk}
                          widthClass="w-[96px]"
                          fontSize="13px"
                          fontWeight="700"
                          lineHeight="18px"
                          color="#E8B838"
                          textAlign="left"
                        />
                      </div>
                      <div className="text-xs text-[#b4cabf] tabular-nums">
                        {lobby.seats.filter((s) => s.kind !== 'empty').length}/2 seated
                        <span aria-hidden="true" className="mx-1.5 text-[#4a806f]">·</span>
                        {lobby.screen === 'PLAYING' ? 'Match in progress' : 'Open lobby'}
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
                      ) : (
                        <>
                          <Users className="w-4 h-4" />
                          Join Room
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            ) : (
              /* Owner (in Free4Talk) OR Standalone mode */
              <>
                {/* Mode segmented tabs for Room Owner inside Free4Talk */}
                {inFree4Talk && isRoomOwner && (
                  <div className="flex justify-center">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#081f19] border border-[#1f4d41]">
                      <button
                        type="button"
                        onClick={() => setOwnerTab('friends')}
                        className={`min-h-[40px] px-4 rounded-lg text-sm font-bold transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                          ownerTab === 'friends'
                            ? 'bg-[#e8b838] text-[#161512]'
                            : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                        }`}
                      >
                        <Users className="w-4 h-4" />
                        Friends Room
                      </button>
                      <button
                        type="button"
                        onClick={() => setOwnerTab('solo')}
                        className={`min-h-[40px] px-4 rounded-lg text-sm font-bold transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                          ownerTab === 'solo'
                            ? 'bg-[#e8b838] text-[#161512]'
                            : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                        }`}
                      >
                        <Bot className="w-4 h-4" />
                        Solo vs Bots
                      </button>
                    </div>
                  </div>
                )}

                {/* Difficulty selector when Solo mode is relevant */}
                {(!inFree4Talk || ownerTab === 'solo') && (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="text-[#b4cabf] font-semibold">Bot level:</span>
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#081f19] border border-[#1f4d41]">
                      {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setSoloDifficulty(lvl)}
                          className={`min-h-[34px] px-3 rounded-md font-bold capitalize transition whitespace-nowrap cursor-pointer ${
                            soloDifficulty === lvl
                              ? 'bg-[#34c77b] text-[#071f1a]'
                              : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Game Card(s) */}
                <div
                  className={
                    IS_SINGLE_GAME
                      ? 'w-full max-w-[440px] mx-auto grid grid-cols-1 gap-4'
                      : 'grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch'
                  }
                >
                  {GAME_ORDER.map((id) => {
                    const meta = GAME_META[id];
                    const selected = selectedTitleGame === id;
                    return (
                      <article
                        key={id}
                        onClick={() => setSelectedTitleGame(id)}
                        className={`rounded-2xl bg-[#11352c] border transition overflow-hidden flex flex-col cursor-pointer ${
                          selected
                            ? 'border-[#e8b838] shadow-[0_12px_32px_rgba(0,0,0,0.35)]'
                            : 'border-[#205245] hover:border-[#307462]'
                        }`}
                      >
                        <div className="w-full aspect-[3/2] bg-[#0d2b23] overflow-hidden border-b border-[#1c4a3e]">
                          <GameArtwork gameId={id} />
                        </div>

                        <div className="p-4 flex-1 flex flex-col gap-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <h2 className="text-lg font-bold text-[#f4f1e8]">
                              {meta.title}
                            </h2>
                            <span className="text-xs text-[#9eb9ac] whitespace-nowrap shrink-0">
                              {meta.minPlayers}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#c2d6cc] leading-relaxed">
                            {meta.subtitle}
                          </p>

                          <div className="mt-auto pt-3 flex flex-col gap-2">
                            {inFree4Talk && isRoomOwner ? (
                              ownerTab === 'friends' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCreateFriendsRoom(id);
                                  }}
                                  className="w-full min-h-[42px] px-4 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 transition whitespace-nowrap cursor-pointer"
                                >
                                  + Create Room
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartSolo(id);
                                  }}
                                  className="w-full min-h-[42px] px-4 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 transition whitespace-nowrap cursor-pointer"
                                >
                                  Play vs Bot
                                </button>
                              )
                            ) : (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartSolo(id);
                                  }}
                                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#e8b838] text-[#161512] font-bold text-xs sm:text-sm hover:brightness-105 transition whitespace-nowrap cursor-pointer"
                                >
                                  vs Bot
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartLocal2P(id);
                                  }}
                                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#17463a] border border-[#2b6b5a] text-[#f4f1e8] font-semibold text-xs sm:text-sm hover:bg-[#1f594a] transition whitespace-nowrap cursor-pointer"
                                >
                                  Local 2P
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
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
          onSit={handleSit}
          onStand={handleStand}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onKick={handleKick}
          onStart={handleStartMatch}
          onCloseRoom={handleCloseRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* ─── ACTIVE GAME TABLE ───────────────────────────────────────────── */}
      {effectiveScreen === 'PLAYING' && (
        <main className="compact-game-pad flex-1 min-h-0 px-2.5 sm:px-5 py-2 sm:py-3 flex flex-col items-center gap-2 overflow-hidden">
          {/* Compact Two-Seat Turn Bar */}
          <div className="compact-seat-bar w-full max-w-[680px] shrink-0 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
            {/* Seat 0 */}
            <div
              className={`min-w-0 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 border flex items-center gap-2 transition ${
                currentTurnSlot === 0 && activeWinner === null
                  ? 'bg-[#17473a] border-[#e8b838]'
                  : 'bg-[#0f2f27] border-[#1f4f42]'
              }`}
            >
              <F4TAvatar
                userId={lobby.seats[0].userId}
                isBot={lobby.seats[0].kind === 'bot'}
                inFree4Talk={inFree4Talk && playMode === 'friends'}
                sizeClass="w-7 h-7 sm:w-8 sm:h-8"
              />
              <div className="min-w-0 flex-1">
                <F4TName
                  userId={lobby.seats[0].userId}
                  fallbackLabel={getFallbackSeatName(0)}
                  isBot={lobby.seats[0].kind === 'bot'}
                  inFree4Talk={inFree4Talk && playMode === 'friends'}
                  widthClass="w-full"
                  fontSize="13px"
                  fontWeight="700"
                  lineHeight="18px"
                  color="#F4F1E8"
                  textAlign="left"
                />
                <div className="text-[11px] text-[#b4cabf] tabular-nums truncate">
                  {activeGameId === 'guti3'
                    ? 'Ivory'
                    : activeGameId === 'guti16'
                    ? `Ivory · ${guti16State.counts[0]} left`
                    : `White · ${carromState.pocketedWhite}/9`}
                </div>
              </div>
              <span
                className="w-3 h-3 rounded-full bg-[#f4e4bd] border border-[#8b6b23] shrink-0"
                aria-hidden="true"
              />
            </div>

            {/* Center Turn / Restart control */}
            <div className="flex flex-col items-center justify-center shrink-0">
              {isHost ? (
                <button
                  type="button"
                  onClick={handleRematch}
                  title="Restart match"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-[#11352c] border border-[#23594a] text-[#d6e4dc] hover:text-[#e8b838] hover:border-[#e8b838] flex items-center justify-center transition cursor-pointer"
                  aria-label="Restart match"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              ) : (
                <span className="text-[11px] font-bold text-[#9bb8aa] tabular-nums px-1.5">
                  vs
                </span>
              )}
            </div>

            {/* Seat 1 */}
            <div
              className={`min-w-0 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 border flex items-center gap-2 transition ${
                currentTurnSlot === 1 && activeWinner === null
                  ? 'bg-[#17473a] border-[#e8b838]'
                  : 'bg-[#0f2f27] border-[#1f4f42]'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-full shrink-0 border ${
                  activeGameId === 'carrom'
                    ? 'bg-[#25262a] border-[#9ca3af]'
                    : 'bg-[#c93531] border-[#fca5a5]'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 text-right">
                <F4TName
                  userId={lobby.seats[1].userId}
                  fallbackLabel={getFallbackSeatName(1)}
                  isBot={lobby.seats[1].kind === 'bot'}
                  inFree4Talk={inFree4Talk && playMode === 'friends'}
                  widthClass="w-full"
                  fontSize="13px"
                  fontWeight="700"
                  lineHeight="18px"
                  color="#F4F1E8"
                  textAlign="right"
                />
                <div className="text-[11px] text-[#b4cabf] tabular-nums truncate">
                  {activeGameId === 'guti3'
                    ? 'Crimson'
                    : activeGameId === 'guti16'
                    ? `Crimson · ${guti16State.counts[1]} left`
                    : `Black · ${carromState.pocketedBlack}/9`}
                </div>
              </div>
              <F4TAvatar
                userId={lobby.seats[1].userId}
                isBot={lobby.seats[1].kind === 'bot'}
                inFree4Talk={inFree4Talk && playMode === 'friends'}
                sizeClass="w-7 h-7 sm:w-8 sm:h-8"
              />
            </div>
          </div>

          {/* Active Turn Line (aligned system sans-serif beside F4TName) */}
          {activeWinner === null && (
            <div className="shrink-0 flex items-center justify-center gap-1 text-[13px] font-semibold leading-[18px] text-[#d6e4dc]">
              <F4TName
                userId={currentSeatInfo.userId}
                fallbackLabel={getFallbackSeatName(currentTurnSlot)}
                isBot={currentSeatInfo.kind === 'bot'}
                inFree4Talk={inFree4Talk && playMode === 'friends'}
                widthClass="w-[92px]"
                fontSize="13px"
                fontWeight="700"
                lineHeight="18px"
                color="#E8B838"
                textAlign="right"
              />
              <span className="inline-flex h-[18px] items-center leading-[18px]">
                &apos;s turn
              </span>
              {playMode === 'friends' && mySlot === null && (
                <>
                  <span aria-hidden="true" className="mx-1 text-[#4a806f]">·</span>
                  <span className="inline-flex h-[18px] items-center leading-[18px] text-[#b4cabf]">
                    Spectating
                  </span>
                </>
              )}
            </div>
          )}

          {/* Game Board Area */}
          <div className="flex-1 min-h-0 w-full flex items-center justify-center">
            {activeGameId === 'guti3' && (
              <Guti3Board
                state={guti3State}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                onMove={handleGuti3Move}
              />
            )}
            {activeGameId === 'guti16' && (
              <Guti16Board
                state={guti16State}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                onMove={handleGuti16Move}
                onEndChain={handleGuti16EndChain}
              />
            )}
            {activeGameId === 'carrom' && (
              <CarromBoard
                state={carromState}
                canInteract={canInteractBoard}
                mySlot={mySlot}
                flipForP2={lobby.settings.carromFlipView && playMode === 'friends'}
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

      {/* Match Result Modal */}
      {activeWinner !== null && (
        <ResultModal
          gameId={activeGameId}
          winner={activeWinner}
          summaryText={resultSummary}
          seats={lobby.seats}
          inFree4Talk={inFree4Talk && playMode === 'friends'}
          canRematch={isHost || playMode !== 'friends'}
          backLabel={playMode === 'friends' && inFree4Talk && !isRoomOwner ? 'Leave Table' : 'Back to Lobby'}
          onRematch={handleRematch}
          onBackToLobby={handleBackToLobby}
        />
      )}

      {/* Rules Modal */}
      {rulesOpenFor !== null && (
        <RulesModal gameId={rulesOpenFor} onClose={() => setRulesOpenFor(null)} />
      )}
    </div>
  );
}
