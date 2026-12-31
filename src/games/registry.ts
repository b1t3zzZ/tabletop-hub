import type { GameDefinition, PlayerReadiness } from '../core/types.ts';
import { BUNKER_GAME } from './bunker/meta.ts';
import { MAFIA_GAME } from './mafia/meta.ts';

export const GAME_REGISTRY: GameDefinition[] = [MAFIA_GAME, BUNKER_GAME];

export function getGameById(id: string): GameDefinition | undefined {
  return GAME_REGISTRY.find((game) => game.id === id);
}

function formatMissingPlayers(missing: number): string {
  const mod10 = missing % 10;
  const mod100 = missing % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `Нужен ещё ${missing} участник`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `Нужно ещё ${missing} участника`;
  }
  return `Нужно ещё ${missing} участников`;
}

export function evaluatePlayerReadiness(
  game: GameDefinition,
  activeCount: number,
): PlayerReadiness {
  if (activeCount < game.minPlayers) {
    const missing = game.minPlayers - activeCount;
    return {
      status: 'too_few',
      label: formatMissingPlayers(missing),
      hint: `Сейчас за столом ${activeCount}. Для старта «${game.title}» нужно минимум ${game.minPlayers}.`,
    };
  }

  if (activeCount === 3 && game.id === 'mafia') {
    return {
      status: 'optimal',
      label: 'Готово: режим «Одна ночь»',
      hint: 'Для троих идеально подойдёт быстрая «Мафия за одну ночь» — играют все и никто не выбывает.',
    };
  }

  if (activeCount === 4 && game.id === 'mafia') {
    return {
      status: 'optimal',
      label: 'Готово для 4 игроков',
      hint: 'Можно сыграть и в быструю «Одну ночь», и в компактную Классику с авто-ведущим.',
    };
  }

  if (activeCount > game.recommendedMaxPlayers) {
    return {
      status: 'large_group',
      label: `Большая компания (${activeCount})`,
      hint: `Оптимально до ${game.recommendedMaxPlayers}, но игра спокойно потянет и ${activeCount} человек — партии просто станут чуть длиннее.`,
    };
  }

  return {
    status: 'optimal',
    label: `Отличный состав (${activeCount})`,
    hint: `За столом ${activeCount} — отличный состав для игры «${game.title}».`,
  };
}
