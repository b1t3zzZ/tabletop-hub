import { describe, expect, it } from 'vitest';
import { BUNKER_GAME } from '../bunker/meta.ts';
import { MAFIA_GAME } from '../mafia/meta.ts';
import { evaluatePlayerReadiness, GAME_REGISTRY, getGameById } from '../registry.ts';

describe('game registry and readiness', () => {
  it('registers Mafia, Bunker, and Spy (all ready) with unique IDs', () => {
    expect(GAME_REGISTRY.map((g) => g.id)).toEqual(['mafia', 'bunker', 'spy']);
    expect(getGameById('mafia')?.status).toBe('ready');
    expect(getGameById('bunker')?.status).toBe('ready');
    expect(getGameById('spy')?.status).toBe('ready');
    expect(getGameById('unknown')).toBeUndefined();
  });

  it('evaluates concise player readiness from 0 to 8 players', () => {
    expect(evaluatePlayerReadiness(MAFIA_GAME, 0).label).toBe('Нужно от 3');
    expect(evaluatePlayerReadiness(MAFIA_GAME, 2).label).toBe('Нужно от 3');

    const mafia3 = evaluatePlayerReadiness(MAFIA_GAME, 3);
    expect(mafia3.status).toBe('optimal');
    expect(mafia3.label).toContain('Одна ночь');

    expect(evaluatePlayerReadiness(MAFIA_GAME, 4).label).toBe('Готово (4)');
    expect(evaluatePlayerReadiness(BUNKER_GAME, 5).label).toBe('Готово (5)');
    expect(evaluatePlayerReadiness(BUNKER_GAME, 8).status).toBe('large_group');
  });
});
