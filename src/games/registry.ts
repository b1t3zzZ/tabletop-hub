import type { GameDefinition, PlayerReadiness } from '../core/types.ts';
import { BUNKER_GAME } from './bunker/meta.ts';
import { MAFIA_GAME } from './mafia/meta.ts';
import { SPY_GAME } from './spy/meta.ts';

export const GAME_REGISTRY: GameDefinition[] = [MAFIA_GAME, BUNKER_GAME, SPY_GAME];

export function getGameById(id: string): GameDefinition | undefined {
  return GAME_REGISTRY.find((game) => game.id === id);
}

export function evaluatePlayerReadiness(
  game: GameDefinition,
  activeCount: number,
): PlayerReadiness {
  if (activeCount < game.minPlayers) {
    const missing = game.minPlayers - activeCount;
    return {
      status: 'too_few',
      label: `Нужно от ${game.minPlayers}`,
      hint: `Добавьте ещё ${missing}.`,
    };
  }

  if (activeCount === 3 && game.id === 'mafia') {
    return {
      status: 'optimal',
      label: 'Одна ночь',
      hint: 'Для 3 игроков доступен быстрый режим «Одна ночь».',
    };
  }

  if (activeCount > game.recommendedMaxPlayers) {
    return {
      status: 'large_group',
      label: `Большая (${activeCount})`,
      hint: `Оптимально до ${game.recommendedMaxPlayers}, можно и ${activeCount}.`,
    };
  }

  return {
    status: 'optimal',
    label: `Готово (${activeCount})`,
    hint: `Подходит для ${activeCount} игроков.`,
  };
}
