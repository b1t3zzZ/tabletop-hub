import { readStorage, STORAGE_KEYS, writeStorage } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import { getLocationsByPacks, SPY_LOCATIONS } from './data.ts';
import type { SpyConfig, SpyGameState, SpyPlayerState } from './types.ts';

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getMaxSpyCount(playerCount: number): number {
  if (playerCount <= 4) return 1;
  return Math.max(1, Math.floor((playerCount - 1) / 2));
}

export function getDefaultSpyConfig(playerCount: number): SpyConfig {
  return {
    spyCount: playerCount >= 7 ? 2 : 1,
    enabledPacks: ['everyday', 'travel', 'culture', 'adventure'],
    showRoles: true,
    spiesKnowEachOther: true,
    voteMode: 'live',
    timerSeconds: 300,
    revealMode: 'tap',
  };
}

export interface SpyValidationResult {
  ok: boolean;
  error?: string;
  maxSpies: number;
  locationCount: number;
  civilianCount: number;
}

export function validateSpyConfig(config: SpyConfig, players: Player[]): SpyValidationResult {
  const maxSpies = getMaxSpyCount(players.length);
  const pool = getLocationsByPacks(config.enabledPacks);
  const clampedSpies = Math.max(1, Math.min(config.spyCount, maxSpies));

  if (players.length < 3) {
    return {
      ok: false,
      error: `Нужно от 3 игроков (сейчас ${players.length}).`,
      maxSpies: 1,
      locationCount: pool.length,
      civilianCount: 0,
    };
  }

  if (pool.length === 0) {
    return {
      ok: false,
      error: 'Выберите хотя бы один набор локаций.',
      maxSpies,
      locationCount: 0,
      civilianCount: Math.max(0, players.length - clampedSpies),
    };
  }

  return {
    ok: true,
    maxSpies,
    locationCount: pool.length,
    civilianCount: players.length - clampedSpies,
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function loadRecentSpyLocationIds(): string[] {
  return readStorage<string[]>(STORAGE_KEYS.spyRecentLocations, [], isStringArray);
}

export function recordRecentSpyLocationId(locationId: string, totalPoolSize: number): string[] {
  const current = loadRecentSpyLocationIds().filter((id) => id !== locationId);
  const maxKeep = Math.max(1, totalPoolSize - 1);
  const next = [...current, locationId].slice(-maxKeep);
  writeStorage(STORAGE_KEYS.spyRecentLocations, next);
  return next;
}

export function createSpyGame(
  config: SpyConfig,
  players: Player[],
  recentLocationIds: readonly string[] = [],
  rng: () => number = Math.random,
): SpyGameState {
  const validation = validateSpyConfig(config, players);
  if (!validation.ok) {
    throw new Error(validation.error ?? 'Неверные настройки для игры «Шпион»');
  }

  const pool = getLocationsByPacks(config.enabledPacks);
  const recentSet = new Set(recentLocationIds);
  const freshPool = pool.filter((loc) => !recentSet.has(loc.id));
  const candidates = freshPool.length > 0 ? freshPool : pool;
  const location = candidates[Math.floor(rng() * candidates.length)];

  const spyCount = Math.max(1, Math.min(config.spyCount, validation.maxSpies));
  const normalizedConfig: SpyConfig = {
    ...config,
    spyCount,
  };

  const shuffledIndices = shuffleWithRng(
    players.map((_, idx) => idx),
    rng,
  );
  const spyIndices = new Set(shuffledIndices.slice(0, spyCount));

  const roleDeck = shuffleWithRng(location.roles, rng);
  let roleCursor = 0;

  const spyPlayers: SpyPlayerState[] = players.map((p, idx) => {
    const isSpy = spyIndices.has(idx);
    let role: string | null = null;
    if (!isSpy && normalizedConfig.showRoles) {
      role = roleDeck[roleCursor % roleDeck.length];
      roleCursor += 1;
    }
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      isSpy,
      role,
    };
  });

  const firstPlayerId = players[Math.floor(rng() * players.length)].id;

  return {
    config: normalizedConfig,
    phase: 'deal',
    location,
    activeLocationIds: pool.map((loc) => loc.id),
    players: spyPlayers,
    dealIndex: 0,
    firstPlayerId,
    crossedOutLocationIds: [],
    caughtSpyId: null,
    votedOutPlayerId: null,
    spyGuessedLocationId: null,
    winner: null,
    winnerReason: '',
  };
}

export function toggleCrossedOutLocation(game: SpyGameState, locationId: string): SpyGameState {
  const exists = game.crossedOutLocationIds.includes(locationId);
  return {
    ...game,
    crossedOutLocationIds: exists
      ? game.crossedOutLocationIds.filter((id) => id !== locationId)
      : [...game.crossedOutLocationIds, locationId],
  };
}

export function resolveSpyVote(game: SpyGameState, eliminatedId: string | null): SpyGameState {
  if (!eliminatedId) {
    return {
      ...game,
      phase: 'play',
    };
  }

  const target = game.players.find((p) => p.id === eliminatedId);
  if (!target) {
    return {
      ...game,
      phase: 'play',
    };
  }

  if (target.isSpy) {
    return {
      ...game,
      phase: 'spy_guess',
      caughtSpyId: target.id,
      votedOutPlayerId: target.id,
    };
  }

  return {
    ...game,
    phase: 'results',
    votedOutPlayerId: target.id,
    winner: 'spy',
    winnerReason:
      game.config.spyCount > 1
        ? `Выбыл мирный ${target.name}. Шпионы остались незамеченными!`
        : `Выбыл мирный ${target.name}. Шпион остался незамеченным!`,
  };
}

export function resolveSpyGuess(
  game: SpyGameState,
  guessedLocationId: string | null,
): SpyGameState {
  if (!guessedLocationId) {
    return {
      ...game,
      phase: 'results',
      spyGuessedLocationId: null,
      winner: 'town',
      winnerReason: game.caughtSpyId
        ? 'Шпион разоблачён и сдался.'
        : 'Шпион сдался. Победа мирных!',
    };
  }

  if (guessedLocationId === game.location.id) {
    return {
      ...game,
      phase: 'results',
      spyGuessedLocationId: guessedLocationId,
      winner: 'spy',
      winnerReason: `Шпион угадал локацию: «${game.location.title}»!`,
    };
  }

  const guessedTitle =
    SPY_LOCATIONS.find((loc) => loc.id === guessedLocationId)?.title ?? guessedLocationId;
  return {
    ...game,
    phase: 'results',
    spyGuessedLocationId: guessedLocationId,
    winner: 'town',
    winnerReason: `Шпион ошибся: назвал «${guessedTitle}», а было «${game.location.title}».`,
  };
}
