export type GameId = 'guti3' | 'guti16' | 'carrom';

export type ScreenMode = 'TITLE' | 'LOBBY' | 'PLAYING';

export type PlayMode = 'friends' | 'solo' | 'local';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type PlayerSlot = 0 | 1; // 0 = Ivory/Gold/White (Team 1), 1 = Crimson/Dark/Black (Team 2)
export type SeatIndex = 0 | 1 | 2 | 3; // 0=S(White), 1=E/N(Black), 2=N(White), 3=W(Black)

export function teamOfSeat(seat: number): PlayerSlot {
  return seat % 2 === 0 ? 0 : 1;
}

export interface SeatInfo {
  slot: SeatIndex;
  kind: 'empty' | 'human' | 'bot';
  userId?: string;
  botDifficulty?: BotDifficulty;
}

export interface RoomSettings {
  guti3Variant: 'slide' | 'place_and_slide';
  guti16ForcedCapture: boolean;
  carromFlipView: boolean;
  carromPlayerCount: 2 | 4;
  turnTimerEnabled: boolean;
  botDifficulty: BotDifficulty;
}

export interface LobbyState {
  active: boolean;
  ownerId: string | null;
  gameId: GameId;
  screen: ScreenMode;
  seats: SeatInfo[];
  spectatorIds: string[];
  settings: RoomSettings;
  kickedUntil: Record<string, number>; // userId -> epoch ms
  matchNumber: number;
}

// ─── 3 Guti ─────────────────────────────────────────────────────────────────
export type Guti3Cell = null | 0 | 1;

export interface Guti3State {
  variant: 'slide' | 'place_and_slide';
  phase: 'place' | 'slide';
  board: Guti3Cell[]; // length 9
  turn: PlayerSlot;
  placed: [number, number];
  moveCount: number;
  historyCounts: Record<string, number>;
  winner: PlayerSlot | 'draw' | null;
  winLine: number[] | null;
  lastMove: { from: number | null; to: number; player: PlayerSlot } | null;
}

// ─── 16 Guti ────────────────────────────────────────────────────────────────
export type Guti16Cell = null | 0 | 1;

export interface Guti16State {
  board: Guti16Cell[]; // length 37
  turn: PlayerSlot;
  counts: [number, number];
  captured: [number, number];
  forcedCapture: boolean;
  chainPiece: number | null; // piece index that must/may continue jumping
  moveCount: number;
  quietMoves: number; // moves without capture for draw safeguard
  winner: PlayerSlot | 'draw' | null;
  winReason: 'captured_all' | 'no_moves' | 'draw' | null;
  lastMove: {
    from: number;
    to: number;
    captured: number | null;
    player: PlayerSlot;
  } | null;
}

// ─── Carrom ─────────────────────────────────────────────────────────────────
export type CarromCoinColor = 'white' | 'black' | 'queen';

export interface CarromCoin {
  id: string;
  color: CarromCoinColor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pocketed: boolean;
}

export type QueenStatus = 'on_board' | 'pending_0' | 'pending_1' | 'covered_0' | 'covered_1';

export interface CarromState {
  coins: CarromCoin[];
  striker: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    pocketed: boolean;
  };
  turn: PlayerSlot;
  playerCount?: 2 | 4;
  activeSeat?: SeatIndex;
  phase: 'aim' | 'moving' | 'gameover';
  queenStatus: QueenStatus;
  pocketedWhite: number;
  pocketedBlack: number;
  shotCount: number;
  shotId: number;
  lastEvent: {
    text: string;
    player: PlayerSlot | null;
    tone: 'neutral' | 'good' | 'bad' | 'queen';
    id: number;
  } | null;
  winner: PlayerSlot | 'draw' | null;
  winReason: 'cleared' | null;
  foulCount: [number, number];
}

export interface BannerNotice {
  id: number;
  userId?: string | null;
  prefix?: string;
  suffix?: string;
  text?: string;
  tone?: 'gold' | 'emerald' | 'crimson' | 'neutral';
}

// ─── Free4Talk Room Messages ────────────────────────────────────────────────
export type F4TMessagePayload =
  | { type: 'REQ_SYNC' }
  | { type: 'REQ_JOIN' }
  | { type: 'REQ_LEAVE' }
  | { type: 'REQ_STAND' }
  | { type: 'REQ_SIT'; slot: SeatIndex }
  | { type: 'REQ_GUTI3_MOVE'; from: number | null; to: number }
  | { type: 'REQ_GUTI16_MOVE'; from: number; to: number }
  | { type: 'REQ_GUTI16_END_CHAIN' }
  | { type: 'REQ_CARROM_STRIKER'; xNorm: number }
  | { type: 'REQ_CARROM_SHOT'; sx: number; sy: number; vx: number; vy: number }
  | { type: 'REQ_REMATCH' }
  | { type: 'LOBBY_SYNC'; lobby: LobbyState }
  | { type: 'STATE_SYNC'; gameId: GameId; state: Guti3State | Guti16State | CarromState; seq: number }
  | { type: 'CARROM_STRIKER_PREVIEW'; xNorm: number; turn: PlayerSlot; activeSeat?: SeatIndex }
  | { type: 'CARROM_SHOT'; shotId: number; sx: number; sy: number; vx: number; vy: number; turn: PlayerSlot; activeSeat?: SeatIndex }
  | { type: 'CARROM_SYNC'; state: CarromState; seq: number }
  | { type: 'KICKED'; targetId: string; until: number }
  | { type: 'LOBBY_CLOSED' };

export const GAME_META: Record<
  GameId,
  {
    id: GameId;
    title: string;
    subtitle: string;
    rules: string[];
    minPlayers: string;
  }
> = {
  guti3: {
    id: 'guti3',
    title: '3 Guti',
    subtitle: 'Align three beads along any straight or diagonal line.',
    minPlayers: '2 Players',
    rules: [
      'Each player has 3 beads on a 3×3 crossed board with center diagonals.',
      'Slide mode starts with beads on opposite rows; you cannot win on your own starting row.',
      'Place & Slide mode lets you drop your 3 beads first, then slide along connected lines.',
      'First player to line up 3 beads in a row, column, or diagonal through the center wins.',
      'Three repeated board positions end the match in a draw.',
    ],
  },
  guti16: {
    id: 'guti16',
    title: '16 Guti',
    subtitle: 'Classic Sholo Guti strategy with chained jumps and captures.',
    minPlayers: '2 Players',
    rules: [
      'Each player commands 16 beads across the 37-intersection Sholo Guti board.',
      'On your turn, slide one bead to an adjacent connected empty point.',
      'Jump over an adjacent opponent bead along a straight line into an empty point to capture it.',
      'After a capture, you may chain additional jumps with the same bead or press End Chain.',
      'Capture all 16 opponent beads or leave them with zero legal moves to win.',
    ],
  },
  carrom: {
    id: 'carrom',
    title: 'Carrom Board',
    subtitle: 'Flick the striker, cover the Red Queen, and pocket all 9 coins.',
    minPlayers: '2 Players',
    rules: [
      'White coins belong to Seat 1; Black coins belong to Seat 2. Clear all 9 of your coins to win.',
      'Slide the striker along your baseline, then pull back from the striker to aim and shoot.',
      'Pocket your own coin to keep shooting. Pocketing the Red Queen requires covering it with your coin.',
      'If you fail to cover the Queen on your very next turn, it returns to the center circle.',
      'Pocketing the striker is a foul: your turn ends and one potted coin returns to center.',
    ],
  },
};
