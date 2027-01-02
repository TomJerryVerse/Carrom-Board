export type CarromBoardThemeId =
  | 'classic'
  | 'tournament'
  | 'emerald'
  | 'obsidian'
  | 'bamboo'
  | 'ocean';

export type CarromCoinThemeId =
  | 'classic'
  | 'tournament'
  | 'royal'
  | 'jade'
  | 'metal';

export type GutiBoardThemeId =
  | 'classic'
  | 'walnut'
  | 'emerald'
  | 'marble'
  | 'slate'
  | 'sand';

export type GutiPieceThemeId =
  | 'classic'
  | 'contrast'
  | 'royal'
  | 'cobalt'
  | 'pastel'
  | 'metal';

export type CarromStrikerId = 'classic' | 'power';

export interface CarromStrikerProfile {
  id: CarromStrikerId;
  label: string;
  shortLabel: string;
  powerMultiplier: number;
  aimDeflectionLen: number;
  showWallBounce: boolean;
  wallBounceLen: number;
  description: string;
}

export const CARROM_STRIKERS: CarromStrikerProfile[] = [
  {
    id: 'classic',
    label: 'Classic Striker',
    shortLabel: 'Default',
    powerMultiplier: 1.0,
    aimDeflectionLen: 62,
    showWallBounce: false,
    wallBounceLen: 0,
    description: 'Standard power & aim guide',
  },
  {
    id: 'power',
    label: 'Power Pro',
    shortLabel: 'Power+',
    powerMultiplier: 1.32,
    aimDeflectionLen: 124,
    showWallBounce: true,
    wallBounceLen: 165,
    description: '+32% power · Extended aim & rebound',
  },
];

export interface ThemePreferences {
  carromBoard: CarromBoardThemeId;
  carromCoins: CarromCoinThemeId;
  carromStriker: CarromStrikerId;
  gutiBoard: GutiBoardThemeId;
  gutiPieces: GutiPieceThemeId;
}

export interface CarromBoardTheme {
  id: CarromBoardThemeId;
  label: string;
  frame: [string, string, string];
  bevel: string;
  surface: [string, string, string];
  grain: string;
  pocketRim: string;
  pocketInner: string;
  lineMain: string;
  lineAccent: string;
  starPrimary: string;
  starSecondary: string;
  starHighlight: string;
  centerFill: string;
  baselineActive: string;
  baselineActiveGlow: string;
  baselineDotCenter: string;
}

export interface CarromCoinTheme {
  id: CarromCoinThemeId;
  label: string;
  white: [string, string, string];
  whiteStroke: string;
  whiteRing: string;
  black: [string, string, string];
  blackStroke: string;
  blackRing: string;
  queen: [string, string, string];
  queenStroke: string;
  queenRing: string;
  striker: [string, string, string, string];
  strikerStroke: string;
  strikerRing: string;
  strikerCore: string;
}

export interface GutiBoardTheme {
  id: GutiBoardThemeId;
  label: string;
  outerClass: string;
  innerClass: string;
  edgeHighlight: string;
  edgeStroke: string;
  nodeFill: string;
  nodeStroke: string;
  fieldTint: string;
  homeBandP0: string;
  homeBandP1: string;
  previewFrame: string;
  previewSurface: string;
  previewLine: string;
}

export interface GutiPieceTheme {
  id: GutiPieceThemeId;
  label: string;
  p0Stops: [string, string, string];
  p0Stroke: string;
  p0Inner: string;
  p1Stops: [string, string, string];
  p1Stroke: string;
  p1Inner: string;
  trayP0Class: string;
  trayP1Class: string;
}

export const CARROM_BOARD_THEMES: CarromBoardTheme[] = [
  {
    id: 'classic',
    label: 'Classic Wood',
    frame: ['#d89742', '#9e5d1f', '#6b380f'],
    bevel: 'rgba(255, 224, 150, 0.55)',
    surface: ['#f8e3b8', '#ecc88d', '#d9ad6c'],
    grain: 'rgba(138, 86, 30, 0.065)',
    pocketRim: '#4a260a',
    pocketInner: '#080503',
    lineMain: '#8e4d16',
    lineAccent: '#b96d27',
    starPrimary: 'rgba(142, 77, 22, 0.25)',
    starSecondary: 'rgba(185, 109, 39, 0.18)',
    starHighlight: 'rgba(255, 240, 205, 0.28)',
    centerFill: '#c77c32',
    baselineActive: '#15803d',
    baselineActiveGlow: 'rgba(52, 199, 123, 0.22)',
    baselineDotCenter: '#c77c32',
  },
  {
    id: 'tournament',
    label: 'Tournament Pro',
    frame: ['#4b3526', '#332318', '#1d130d'],
    bevel: 'rgba(244, 241, 232, 0.25)',
    surface: ['#fdf8ed', '#f1e5ca', '#dfd0ad'],
    grain: 'rgba(110, 92, 64, 0.04)',
    pocketRim: '#3f2e21',
    pocketInner: '#050608',
    lineMain: '#1e293b',
    lineAccent: '#b91c1c',
    starPrimary: 'rgba(185, 28, 28, 0.85)',
    starSecondary: 'rgba(30, 41, 59, 0.82)',
    starHighlight: 'rgba(255, 255, 255, 0.45)',
    centerFill: '#dc2626',
    baselineActive: '#0f766e',
    baselineActiveGlow: 'rgba(20, 184, 166, 0.18)',
    baselineDotCenter: '#fdf8ed',
  },
  {
    id: 'emerald',
    label: 'Emerald Royal',
    frame: ['#4a2518', '#2f150c', '#1c0b06'],
    bevel: 'rgba(232, 184, 56, 0.55)',
    surface: ['#1d6b52', '#13503d', '#0b3629'],
    grain: 'rgba(255, 244, 210, 0.035)',
    pocketRim: '#2e1d12',
    pocketInner: '#040908',
    lineMain: '#e8d5a8',
    lineAccent: '#e8b838',
    starPrimary: 'rgba(232, 184, 56, 0.82)',
    starSecondary: 'rgba(244, 241, 232, 0.65)',
    starHighlight: 'rgba(255, 248, 220, 0.28)',
    centerFill: '#e8b838',
    baselineActive: '#4ade80',
    baselineActiveGlow: 'rgba(74, 222, 128, 0.2)',
    baselineDotCenter: '#0b3629',
  },
  {
    id: 'obsidian',
    label: 'Black & Gold',
    frame: ['#26262a', '#161619', '#09090b'],
    bevel: 'rgba(232, 184, 56, 0.5)',
    surface: ['#31343b', '#23262c', '#17191e'],
    grain: 'rgba(255, 255, 255, 0.025)',
    pocketRim: '#3f3622',
    pocketInner: '#020203',
    lineMain: '#d4b46c',
    lineAccent: '#f59e0b',
    starPrimary: 'rgba(232, 184, 56, 0.85)',
    starSecondary: 'rgba(148, 163, 184, 0.55)',
    starHighlight: 'rgba(255, 247, 209, 0.28)',
    centerFill: '#e8b838',
    baselineActive: '#facc15',
    baselineActiveGlow: 'rgba(250, 204, 21, 0.16)',
    baselineDotCenter: '#17191e',
  },
  {
    id: 'bamboo',
    label: 'Bamboo Zen',
    frame: ['#7a5c38', '#5e4426', '#3d2a16'],
    bevel: 'rgba(254, 243, 199, 0.35)',
    surface: ['#efe5c8', '#dfd0aa', '#c9b689'],
    grain: 'rgba(94, 72, 34, 0.055)',
    pocketRim: '#4f3a21',
    pocketInner: '#0c0b09',
    lineMain: '#1f4a45',
    lineAccent: '#b45309',
    starPrimary: 'rgba(15, 118, 110, 0.78)',
    starSecondary: 'rgba(180, 83, 9, 0.72)',
    starHighlight: 'rgba(255, 250, 232, 0.38)',
    centerFill: '#0f766e',
    baselineActive: '#0d9488',
    baselineActiveGlow: 'rgba(13, 148, 136, 0.18)',
    baselineDotCenter: '#efe5c8',
  },
  {
    id: 'ocean',
    label: 'Slate Blue',
    frame: ['#3b2a22', '#261a15', '#150d0a'],
    bevel: 'rgba(186, 230, 253, 0.3)',
    surface: ['#40617a', '#2c485e', '#1c3040'],
    grain: 'rgba(224, 242, 254, 0.03)',
    pocketRim: '#211c19',
    pocketInner: '#05080b',
    lineMain: '#e2e8f0',
    lineAccent: '#fb7185',
    starPrimary: 'rgba(251, 113, 133, 0.85)',
    starSecondary: 'rgba(226, 232, 240, 0.65)',
    starHighlight: 'rgba(255, 255, 255, 0.25)',
    centerFill: '#f43f5e',
    baselineActive: '#38bdf8',
    baselineActiveGlow: 'rgba(56, 189, 248, 0.2)',
    baselineDotCenter: '#1c3040',
  },
];

export const CARROM_COIN_THEMES: CarromCoinTheme[] = [
  {
    id: 'classic',
    label: 'Classic Wood',
    white: ['#ffffff', '#ecebe6', '#b8b6af'],
    whiteStroke: '#6b6a65',
    whiteRing: 'rgba(95, 93, 86, 0.42)',
    black: ['#525359', '#1e1f23', '#09090b'],
    blackStroke: '#060608',
    blackRing: 'rgba(230, 232, 238, 0.36)',
    queen: ['#ff6e61', '#e41d12', '#870c06'],
    queenStroke: '#520704',
    queenRing: 'rgba(255, 224, 196, 0.52)',
    striker: ['#ffffff', '#fbf6ea', '#e6d3b0', '#9f7d4d'],
    strikerStroke: '#735128',
    strikerRing: '#7c5328',
    strikerCore: '#7c5328',
  },
  {
    id: 'tournament',
    label: 'Pearl Acrylic',
    white: ['#ffffff', '#f1f5f9', '#cbd5e1'],
    whiteStroke: '#475569',
    whiteRing: 'rgba(71, 85, 105, 0.3)',
    black: ['#475569', '#1e293b', '#090d16'],
    blackStroke: '#020617',
    blackRing: 'rgba(203, 213, 225, 0.35)',
    queen: ['#fda4af', '#e11d48', '#881337'],
    queenStroke: '#4c0519',
    queenRing: 'rgba(255, 228, 230, 0.55)',
    striker: ['#f0f9ff', '#bae6fd', '#38bdf8', '#0369a1'],
    strikerStroke: '#075985',
    strikerRing: 'rgba(7, 89, 133, 0.45)',
    strikerCore: 'rgba(2, 132, 199, 0.35)',
  },
  {
    id: 'royal',
    label: 'Royal Gold',
    white: ['#fffbeb', '#fde68a', '#b45309'],
    whiteStroke: '#78350f',
    whiteRing: 'rgba(120, 53, 15, 0.4)',
    black: ['#52525b', '#27272a', '#09090b'],
    blackStroke: '#a16207',
    blackRing: 'rgba(250, 204, 21, 0.4)',
    queen: ['#f9a8d4', '#db2777', '#831843'],
    queenStroke: '#500724',
    queenRing: 'rgba(254, 240, 138, 0.6)',
    striker: ['#fffef5', '#fef08a', '#eab308', '#854d0e'],
    strikerStroke: '#713f12',
    strikerRing: 'rgba(113, 63, 12, 0.45)',
    strikerCore: 'rgba(234, 179, 8, 0.4)',
  },
  {
    id: 'jade',
    label: 'Jade & Coral',
    white: ['#ecfdf5', '#a7f3d0', '#059669'],
    whiteStroke: '#065f46',
    whiteRing: 'rgba(6, 95, 70, 0.35)',
    black: ['#334155', '#0f172a', '#020617'],
    blackStroke: '#10b981',
    blackRing: 'rgba(110, 231, 183, 0.35)',
    queen: ['#fecdd3', '#fb7185', '#be123c'],
    queenStroke: '#881337',
    queenRing: 'rgba(255, 241, 242, 0.55)',
    striker: ['#f0fdfa', '#99f6e4', '#14b8a6', '#115e59'],
    strikerStroke: '#134e4a',
    strikerRing: 'rgba(19, 78, 74, 0.45)',
    strikerCore: 'rgba(20, 184, 166, 0.38)',
  },
  {
    id: 'metal',
    label: 'Silver & Copper',
    white: ['#f8fafc', '#cbd5e1', '#64748b'],
    whiteStroke: '#334155',
    whiteRing: 'rgba(51, 65, 85, 0.35)',
    black: ['#a87654', '#5c3823', '#2a160c'],
    blackStroke: '#1d0f08',
    blackRing: 'rgba(253, 214, 181, 0.35)',
    queen: ['#ff9c94', '#dc2626', '#7f1d1d'],
    queenStroke: '#450a0a',
    queenRing: 'rgba(254, 240, 138, 0.5)',
    striker: ['#ffffff', '#fed7aa', '#ea580c', '#7c2d12'],
    strikerStroke: '#7c2d12',
    strikerRing: 'rgba(124, 45, 18, 0.4)',
    strikerCore: 'rgba(234, 88, 12, 0.32)',
  },
];

export const GUTI_BOARD_THEMES: GutiBoardTheme[] = [
  {
    id: 'classic',
    label: 'Classic Wood',
    outerClass: 'border-[#6e4627] bg-gradient-to-br from-[#c99b62] via-[#b8874d] to-[#9b6c39]',
    innerClass: 'border-[#724722]/60 bg-gradient-to-b from-[#d5aa72] to-[#b7854b]',
    edgeHighlight: '#f4dbb2',
    edgeStroke: '#4c2c13',
    nodeFill: '#4c2c13',
    nodeStroke: '#f3d8ad',
    fieldTint: 'rgba(76, 44, 19, 0.06)',
    homeBandP0: 'rgba(255, 248, 225, 0.28)',
    homeBandP1: 'rgba(127, 29, 29, 0.2)',
    previewFrame: '#6e4627',
    previewSurface: '#c99b62',
    previewLine: '#4c2c13',
  },
  {
    id: 'walnut',
    label: 'Walnut Royal',
    outerClass: 'border-[#3d2314] bg-gradient-to-br from-[#6b442a] via-[#4f2f1c] to-[#341d11]',
    innerClass: 'border-[#2c170c]/80 bg-gradient-to-b from-[#7a5033] to-[#563520]',
    edgeHighlight: 'rgba(232, 184, 56, 0.28)',
    edgeStroke: '#f3dfb2',
    nodeFill: '#e8b838',
    nodeStroke: '#3b2010',
    fieldTint: 'rgba(0, 0, 0, 0.12)',
    homeBandP0: 'rgba(255, 245, 204, 0.16)',
    homeBandP1: 'rgba(248, 113, 113, 0.18)',
    previewFrame: '#3d2314',
    previewSurface: '#6b442a',
    previewLine: '#f3dfb2',
  },
  {
    id: 'emerald',
    label: 'Emerald Felt',
    outerClass: 'border-[#5a351d] bg-gradient-to-br from-[#6c4226] via-[#4c2b17] to-[#301a0d]',
    innerClass: 'border-[#e8b838]/35 bg-gradient-to-b from-[#1d6e53] to-[#0f4534]',
    edgeHighlight: 'rgba(255, 248, 220, 0.2)',
    edgeStroke: '#e9d8a6',
    nodeFill: '#e8b838',
    nodeStroke: '#0d3629',
    fieldTint: 'rgba(255, 255, 255, 0.05)',
    homeBandP0: 'rgba(255, 251, 235, 0.16)',
    homeBandP1: 'rgba(248, 113, 113, 0.2)',
    previewFrame: '#4c2b17',
    previewSurface: '#185c46',
    previewLine: '#e9d8a6',
  },
  {
    id: 'marble',
    label: 'Marble Ivory',
    outerClass: 'border-[#64748b] bg-gradient-to-br from-[#94a3b8] via-[#64748b] to-[#475569]',
    innerClass: 'border-[#cbd5e1] bg-gradient-to-b from-[#f8fafc] to-[#e2e8f0]',
    edgeHighlight: '#ffffff',
    edgeStroke: '#334155',
    nodeFill: '#334155',
    nodeStroke: '#ffffff',
    fieldTint: 'rgba(15, 23, 42, 0.05)',
    homeBandP0: 'rgba(148, 163, 184, 0.24)',
    homeBandP1: 'rgba(225, 29, 72, 0.15)',
    previewFrame: '#475569',
    previewSurface: '#e2e8f0',
    previewLine: '#334155',
  },
  {
    id: 'slate',
    label: 'Slate Dark',
    outerClass: 'border-[#334155] bg-gradient-to-br from-[#1f2937] via-[#111827] to-[#090d16]',
    innerClass: 'border-[#d4af37]/30 bg-gradient-to-b from-[#2c3442] to-[#1b222c]',
    edgeHighlight: 'rgba(232, 184, 56, 0.22)',
    edgeStroke: '#d4b46c',
    nodeFill: '#e8b838',
    nodeStroke: '#111827',
    fieldTint: 'rgba(255, 255, 255, 0.03)',
    homeBandP0: 'rgba(255, 255, 255, 0.1)',
    homeBandP1: 'rgba(239, 68, 68, 0.18)',
    previewFrame: '#111827',
    previewSurface: '#272f3c',
    previewLine: '#d4b46c',
  },
  {
    id: 'sand',
    label: 'Sunset Sand',
    outerClass: 'border-[#9a5b32] bg-gradient-to-br from-[#c97e4a] via-[#ad6434] to-[#874922]',
    innerClass: 'border-[#9a5b32]/45 bg-gradient-to-b from-[#f6e2c4] to-[#e4c397]',
    edgeHighlight: '#fff5e6',
    edgeStroke: '#7c3214',
    nodeFill: '#7c3214',
    nodeStroke: '#fcead2',
    fieldTint: 'rgba(124, 50, 20, 0.06)',
    homeBandP0: 'rgba(255, 255, 255, 0.35)',
    homeBandP1: 'rgba(185, 28, 28, 0.16)',
    previewFrame: '#9a5b32',
    previewSurface: '#edd1aa',
    previewLine: '#7c3214',
  },
];

export const GUTI_PIECE_THEMES: GutiPieceTheme[] = [
  {
    id: 'classic',
    label: 'Ivory & Crimson',
    p0Stops: ['#fffdf5', '#f0dfb2', '#b58d38'],
    p0Stroke: '#6e5012',
    p0Inner: 'rgba(110,80,18,0.35)',
    p1Stops: ['#ff8880', '#c93531', '#5d1313'],
    p1Stroke: '#3a0909',
    p1Inner: 'rgba(255,220,210,0.35)',
    trayP0Class: 'bg-gradient-to-br from-[#fffdf4] to-[#b58d38] border-[#6b4f15]',
    trayP1Class: 'bg-gradient-to-br from-[#ff8a82] to-[#7a1616] border-[#420808]',
  },
  {
    id: 'contrast',
    label: 'Pearl & Onyx',
    p0Stops: ['#ffffff', '#e2e8f0', '#94a3b8'],
    p0Stroke: '#334155',
    p0Inner: 'rgba(51,65,85,0.35)',
    p1Stops: ['#64748b', '#1e293b', '#020617'],
    p1Stroke: '#020617',
    p1Inner: 'rgba(226,232,240,0.32)',
    trayP0Class: 'bg-gradient-to-br from-[#ffffff] to-[#94a3b8] border-[#334155]',
    trayP1Class: 'bg-gradient-to-br from-[#475569] to-[#020617] border-[#0f172a]',
  },
  {
    id: 'royal',
    label: 'Gold & Emerald',
    p0Stops: ['#fffbeb', '#facc15', '#a16207'],
    p0Stroke: '#713f12',
    p0Inner: 'rgba(113,63,18,0.35)',
    p1Stops: ['#6ee7b7', '#059669', '#064e3b'],
    p1Stroke: '#022c22',
    p1Inner: 'rgba(209,250,229,0.35)',
    trayP0Class: 'bg-gradient-to-br from-[#fef08a] to-[#a16207] border-[#713f12]',
    trayP1Class: 'bg-gradient-to-br from-[#34d399] to-[#064e3b] border-[#022c22]',
  },
  {
    id: 'cobalt',
    label: 'Amber & Sapphire',
    p0Stops: ['#ffedd5', '#fb923c', '#c2410c'],
    p0Stroke: '#7c2d12',
    p0Inner: 'rgba(124,45,18,0.35)',
    p1Stops: ['#93c5fd', '#2563eb', '#1e3a8a'],
    p1Stroke: '#172554',
    p1Inner: 'rgba(219,234,254,0.35)',
    trayP0Class: 'bg-gradient-to-br from-[#fdba74] to-[#c2410c] border-[#7c2d12]',
    trayP1Class: 'bg-gradient-to-br from-[#60a5fa] to-[#1e3a8a] border-[#172554]',
  },
  {
    id: 'pastel',
    label: 'Rose & Teal',
    p0Stops: ['#ffe4e6', '#fb7185', '#be123c'],
    p0Stroke: '#881337',
    p0Inner: 'rgba(255,241,242,0.4)',
    p1Stops: ['#99f6e4', '#0d9488', '#115e59'],
    p1Stroke: '#042f2e',
    p1Inner: 'rgba(204,251,241,0.38)',
    trayP0Class: 'bg-gradient-to-br from-[#fda4af] to-[#be123c] border-[#881337]',
    trayP1Class: 'bg-gradient-to-br from-[#5eead4] to-[#115e59] border-[#042f2e]',
  },
  {
    id: 'metal',
    label: 'Silver & Copper',
    p0Stops: ['#f8fafc', '#cbd5e1', '#64748b'],
    p0Stroke: '#334155',
    p0Inner: 'rgba(51,65,85,0.35)',
    p1Stops: ['#fdba74', '#b45309', '#451a03'],
    p1Stroke: '#2c1002',
    p1Inner: 'rgba(254,243,199,0.35)',
    trayP0Class: 'bg-gradient-to-br from-[#f1f5f9] to-[#64748b] border-[#334155]',
    trayP1Class: 'bg-gradient-to-br from-[#fb923c] to-[#78350f] border-[#451a03]',
  },
];

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  carromBoard: 'classic',
  carromCoins: 'classic',
  carromStriker: 'power',
  gutiBoard: 'classic',
  gutiPieces: 'classic',
};

const STORAGE_KEY = 'dbg_theme_prefs_v1';
const POWER_STRIKER_MIGRATED_KEY = 'dbg_power_striker_default_v1';

export function loadThemePrefs(): ThemePreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const migrated = localStorage.getItem(POWER_STRIKER_MIGRATED_KEY) === '1';
    const nextPrefs: ThemePreferences = {
      carromBoard: CARROM_BOARD_THEMES.some((t) => t.id === parsed.carromBoard)
        ? parsed.carromBoard!
        : DEFAULT_THEME_PREFS.carromBoard,
      carromCoins: CARROM_COIN_THEMES.some((t) => t.id === parsed.carromCoins)
        ? parsed.carromCoins!
        : DEFAULT_THEME_PREFS.carromCoins,
      carromStriker: !migrated
        ? 'power'
        : CARROM_STRIKERS.some((t) => t.id === parsed.carromStriker)
        ? parsed.carromStriker!
        : DEFAULT_THEME_PREFS.carromStriker,
      gutiBoard: GUTI_BOARD_THEMES.some((t) => t.id === parsed.gutiBoard)
        ? parsed.gutiBoard!
        : DEFAULT_THEME_PREFS.gutiBoard,
      gutiPieces: GUTI_PIECE_THEMES.some((t) => t.id === parsed.gutiPieces)
        ? parsed.gutiPieces!
        : DEFAULT_THEME_PREFS.gutiPieces,
    };
    if (!migrated) {
      localStorage.setItem(POWER_STRIKER_MIGRATED_KEY, '1');
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPrefs));
    }
    return nextPrefs;
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function saveThemePrefs(prefs: ThemePreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors inside restricted iframes
  }
}

export function getCarromBoardTheme(id: CarromBoardThemeId): CarromBoardTheme {
  return CARROM_BOARD_THEMES.find((t) => t.id === id) ?? CARROM_BOARD_THEMES[0];
}

export function getCarromCoinTheme(id: CarromCoinThemeId): CarromCoinTheme {
  return CARROM_COIN_THEMES.find((t) => t.id === id) ?? CARROM_COIN_THEMES[0];
}

export function getCarromStriker(id: CarromStrikerId): CarromStrikerProfile {
  return (
    CARROM_STRIKERS.find((s) => s.id === id) ??
    CARROM_STRIKERS.find((s) => s.id === 'power') ??
    CARROM_STRIKERS[0]
  );
}

export function getGutiBoardTheme(id: GutiBoardThemeId): GutiBoardTheme {
  return GUTI_BOARD_THEMES.find((t) => t.id === id) ?? GUTI_BOARD_THEMES[0];
}

export function getGutiPieceTheme(id: GutiPieceThemeId): GutiPieceTheme {
  return GUTI_PIECE_THEMES.find((t) => t.id === id) ?? GUTI_PIECE_THEMES[0];
}
