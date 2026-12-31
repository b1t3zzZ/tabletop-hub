import { describe, expect, it } from 'vitest';
import { BUNKER_GAME } from '../bunker/meta.ts';
import { MAFIA_GAME } from '../mafia/meta.ts';
import { evaluatePlayerReadiness, GAME_REGISTRY, getGameById } from '../registry.ts';

describe('game registry and readiness', () => {
  it('registers Mafia and Bunker with unique IDs', () => {
    expect(GAME_REGISTRY.map((g) => g.id)).toEqual(['mafia', 'bunker']);
    expect(getGameById('mafia')?.theme).toBe('mafia');
    expect(getGameById('bunker')?.theme).toBe('bunker');
    expect(getGameById('unknown')).toBeUndefined();
  });

  it('evaluates player readiness with accurate Russian grammar from 0 to 8 players', () => {
    expect(evaluatePlayerReadiness(MAFIA_GAME, 0).label).toBe('Нужно ещё 3 участника');
    expect(evaluatePlayerReadiness(MAFIA_GAME, 1).label).toBe('Нужно ещё 2 участника');
    expect(evaluatePlayerReadiness(MAFIA_GAME, 2).label).toBe('Нужен ещё 1 участник');

    const mafia3 = evaluatePlayerReadiness(MAFIA_GAME, 3);
    expect(mafia3.status).toBe('optimal');
    expect(mafia3.label).toContain('Одна ночь');

    const mafia4 = evaluatePlayerReadiness(MAFIA_GAME, 4);
    expect(mafia4.status).toBe('optimal');

    expect(evaluatePlayerReadiness(BUNKER_GAME, 3).status).toBe('optimal');
    expect(evaluatePlayerReadiness(BUNKER_GAME, 5).status).toBe('optimal');
    expect(evaluatePlayerReadiness(BUNKER_GAME, 6).status).toBe('optimal');
    expect(evaluatePlayerReadiness(BUNKER_GAME, 8).status).toBe('large_group');
  });
});
