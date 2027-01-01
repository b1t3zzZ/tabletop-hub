import { describe, expect, it } from 'vitest';
import type { Player } from '../../../core/types.ts';
import { SPY_LOCATIONS, SPY_PACKS } from '../data.ts';
import {
  createSpyGame,
  getDefaultSpyConfig,
  getMaxSpyCount,
  resolveSpyGuess,
  resolveSpyVote,
  toggleCrossedOutLocation,
  validateSpyConfig,
} from '../spyEngine.ts';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Игрок ${idx + 1}`,
    color: '#5e94b8',
    active: true,
    createdAt: idx,
  }));
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('spy dataset & engine', () => {
  it('contains 46 unique family-safe locations across 4 packs with >= 6 unique roles each', () => {
    expect(SPY_LOCATIONS).toHaveLength(46);
    expect(new Set(SPY_LOCATIONS.map((l) => l.id)).size).toBe(46);
    expect(new Set(SPY_LOCATIONS.map((l) => l.title)).size).toBe(46);

    for (const pack of SPY_PACKS) {
      expect(SPY_LOCATIONS.some((l) => l.pack === pack.id)).toBe(true);
    }

    for (const loc of SPY_LOCATIONS) {
      expect(loc.roles.length).toBeGreaterThanOrEqual(6);
      expect(new Set(loc.roles).size).toBe(loc.roles.length);
    }
  });

  it('bounds max spy count and validates configs for 2..8 players', () => {
    expect(getMaxSpyCount(3)).toBe(1);
    expect(getMaxSpyCount(4)).toBe(1);
    expect(getMaxSpyCount(5)).toBe(2);
    expect(getMaxSpyCount(6)).toBe(2);
    expect(getMaxSpyCount(7)).toBe(3);

    expect(validateSpyConfig(getDefaultSpyConfig(2), makePlayers(2)).ok).toBe(false);
    expect(
      validateSpyConfig({ ...getDefaultSpyConfig(4), enabledPacks: [] }, makePlayers(4)).ok,
    ).toBe(false);

    const valid6 = validateSpyConfig({ ...getDefaultSpyConfig(6), spyCount: 2 }, makePlayers(6));
    expect(valid6.ok).toBe(true);
    expect(valid6.civilianCount).toBe(4);
    expect(valid6.locationCount).toBe(46);
  });

  it('deals deterministic spies, unique roles, respects showRoles=false, and avoids recent locations', () => {
    const p6 = makePlayers(6);
    const config = { ...getDefaultSpyConfig(6), spyCount: 2, showRoles: true };

    const g1 = createSpyGame(config, p6, [], createSeededRng(123));
    const g2 = createSpyGame(config, p6, [], createSeededRng(123));
    expect(g1.location.id).toBe(g2.location.id);
    expect(g1.players.filter((p) => p.isSpy)).toHaveLength(2);
    expect(g1.players.filter((p) => p.isSpy).every((p) => p.role === null)).toBe(true);

    const civRoles = g1.players.filter((p) => !p.isSpy).map((p) => p.role);
    expect(civRoles.every(Boolean)).toBe(true);
    expect(new Set(civRoles).size).toBe(4);

    // Avoid recent location when alternatives exist
    const singlePack = { ...config, enabledPacks: ['adventure' as const] };
    const avoidIds = SPY_LOCATIONS.filter((l) => l.pack === 'adventure')
      .slice(0, 9)
      .map((l) => l.id);
    const remaining = SPY_LOCATIONS.filter(
      (l) => l.pack === 'adventure' && !avoidIds.includes(l.id),
    )[0];
    const gNoRepeat = createSpyGame(singlePack, p6, avoidIds, createSeededRng(5));
    expect(gNoRepeat.location.id).toBe(remaining.id);

    // showRoles=false leaves roles null for everyone
    const gNoRoles = createSpyGame({ ...config, showRoles: false }, p6, [], createSeededRng(9));
    expect(gNoRoles.players.every((p) => p.role === null)).toBe(true);
  });

  it('toggles scratchpad locations and resolves votes & last-chance spy guesses', () => {
    const p4 = makePlayers(4);
    let game = createSpyGame(getDefaultSpyConfig(4), p4, [], createSeededRng(42));
    game = { ...game, phase: 'play' };

    game = toggleCrossedOutLocation(game, game.location.id);
    expect(game.crossedOutLocationIds).toEqual([game.location.id]);
    game = toggleCrossedOutLocation(game, game.location.id);
    expect(game.crossedOutLocationIds).toEqual([]);

    const spy = game.players.find((p) => p.isSpy)!;
    const civ = game.players.find((p) => !p.isSpy)!;

    // No elimination returns to play
    expect(resolveSpyVote(game, null).phase).toBe('play');

    // Voting innocent ends immediately in spy win
    const wrongVote = resolveSpyVote(game, civ.id);
    expect(wrongVote.phase).toBe('results');
    expect(wrongVote.winner).toBe('spy');
    expect(wrongVote.winnerReason).toContain(civ.name);

    // Voting spy gives last-chance guess
    const caught = resolveSpyVote(game, spy.id);
    expect(caught.phase).toBe('spy_guess');
    expect(caught.caughtSpyId).toBe(spy.id);

    // Correct guess wins for spy
    const spyWin = resolveSpyGuess(caught, caught.location.id);
    expect(spyWin.phase).toBe('results');
    expect(spyWin.winner).toBe('spy');

    // Wrong guess wins for town
    const wrongId = SPY_LOCATIONS.find((l) => l.id !== caught.location.id)!.id;
    const townWin = resolveSpyGuess(caught, wrongId);
    expect(townWin.phase).toBe('results');
    expect(townWin.winner).toBe('town');

    // Surrender wins for town
    const surrender = resolveSpyGuess(caught, null);
    expect(surrender.phase).toBe('results');
    expect(surrender.winner).toBe('town');
  });
});
