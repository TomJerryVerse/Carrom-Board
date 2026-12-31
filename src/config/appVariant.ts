import type { GameId } from '../types/game';

export type AppVariantId = 'all' | GameId;

/**
 * Set this to 'guti3', 'guti16', or 'carrom' when exporting a dedicated
 * single-game Free4Talk app/repo. Set to 'all' for the combined bundle.
 */
export const ACTIVE_APP_VARIANT = 'carrom' as AppVariantId;

export const VARIANT_META: Record<
  AppVariantId,
  {
    name: string;
    heroTitle: string;
    description: string;
    repoSlug: string;
    games: GameId[];
  }
> = {
  all: {
    name: 'Deshi Board Games',
    heroTitle: 'Classic South Asian Board Games',
    description:
      'Play 3 Guti, 16 Guti, and Carrom Board live with friends or solo vs bots inside Free4Talk rooms.',
    repoSlug: 'deshi-board-games',
    games: ['guti3', 'guti16', 'carrom'],
  },
  guti3: {
    name: '3 Guti',
    heroTitle: '3 Guti (Teen Guti)',
    description:
      'Play classic 3 Guti live with friends in Free4Talk voice rooms or solo against smart bots.',
    repoSlug: '3-guti',
    games: ['guti3'],
  },
  guti16: {
    name: '16 Guti',
    heroTitle: '16 Guti (Sholo Guti)',
    description:
      'Play traditional 16 Guti (Sholo Guti) live with friends in Free4Talk rooms or solo vs bots.',
    repoSlug: '16-guti',
    games: ['guti16'],
  },
  carrom: {
    name: 'Carrom Board',
    heroTitle: 'Carrom Board',
    description:
      'Flick the striker, cover the Red Queen, and play Carrom live in Free4Talk rooms or vs bots.',
    repoSlug: 'carrom-board',
    games: ['carrom'],
  },
};

export const CURRENT_VARIANT = VARIANT_META[ACTIVE_APP_VARIANT];
export const IS_SINGLE_GAME = ACTIVE_APP_VARIANT !== 'all';
export const DEFAULT_GAME_ID: GameId =
  ACTIVE_APP_VARIANT === 'all' ? 'guti3' : ACTIVE_APP_VARIANT;
