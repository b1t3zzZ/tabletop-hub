import { describe, expect, it } from 'vitest';
import type { Player } from '../../../core/types.ts';
import {
  applyOneNightScoutSwap,
  applyOneNightTricksterSwap,
  checkClassicWinner,
  createMafiaGame,
  getDefaultMafiaConfig,
  getDonCheckResult,
  getPlayingPlayers,
  getSheriffCheckResult,
  resolveClassicDayElimination,
  resolveClassicNight,
  resolveOneNightSilentSwaps,
  resolveOneNightVote,
  startNextClassicNight,
  validateMafiaConfig,
} from '../mafiaEngine.ts';
import type { MafiaGameState } from '../types.ts';

function makePlayers(count: number): Player[] {
  const names = ['Мама', 'Папа', 'Аня', 'Максим', 'Оля', 'Игорь', 'Лена', 'Дима'];
  return names.slice(0, count).map((name, i) => ({
    id: `p${i + 1}`,
    name,
    color: '#C9A45C',
    active: true,
    createdAt: i,
  }));
}

const identityShuffle = <T,>(items: T[]): T[] => [...items];

describe('mafiaEngine', () => {
  it('selects sensible defaults and validates 2-8 player configs cleanly', () => {
    const p2 = makePlayers(2);
    expect(validateMafiaConfig(getDefaultMafiaConfig(2), p2).ok).toBe(false);

    const p3 = makePlayers(3);
    const def3 = getDefaultMafiaConfig(3);
    expect(def3.variant).toBe('one_night');
    expect(validateMafiaConfig(def3, p3).ok).toBe(true);
    expect(validateMafiaConfig({ ...def3, variant: 'classic' }, p3).ok).toBe(false);

    // 6 players with live host chosen from table => 5 playing players (max 1 mafia)
    const p6 = makePlayers(6);
    const liveInternal = {
      ...getDefaultMafiaConfig(6),
      variant: 'classic' as const,
      hostMode: 'live' as const,
      liveHostPlayerId: 'p1',
      mafiaCount: 2,
      includeDon: true,
    };
    expect(getPlayingPlayers(p6, liveInternal)).toHaveLength(5);
    const valInternal = validateMafiaConfig(liveInternal, p6);
    expect(valInternal.ok).toBe(true);
    expect(valInternal.maxMafia).toBe(1);
    expect(valInternal.rolePool.filter((r) => r === 'don' || r === 'mafia')).toHaveLength(1);

    // 6 players with external host => 6 playing players, 2 mafia slots including Don (1 Don + 1 Mafia)
    const liveExternal = { ...liveInternal, liveHostPlayerId: null };
    const valExternal = validateMafiaConfig(liveExternal, p6);
    expect(valExternal.ok).toBe(true);
    expect(valExternal.rolePool.filter((r) => r === 'don' || r === 'mafia')).toHaveLength(2);
    expect(valExternal.rolePool.filter((r) => r === 'don')).toHaveLength(1);
    expect(valExternal.rolePool.filter((r) => r === 'mafia')).toHaveLength(1);
  });

  it('resolves Classic night kills, doctor/bodyguard saves, checks, and win conditions', () => {
    const p5 = makePlayers(5);
    const config = {
      ...getDefaultMafiaConfig(5),
      variant: 'classic' as const,
      mafiaCount: 1,
      includeDon: true,
      includeSheriff: true,
      includeDoctor: true,
      includeBodyguard: true,
    };
    const game = createMafiaGame(config, p5, identityShuffle);
    // p1=don, p2=sheriff, p3=doctor, p4=bodyguard, p5=civilian
    expect(game.players[0].currentRole).toBe('don');
    expect(getSheriffCheckResult('don')).toBe('mafia');
    expect(getSheriffCheckResult('mafia')).toBe('mafia');
    expect(getSheriffCheckResult('civilian')).toBe('town');
    expect(getDonCheckResult('sheriff')).toBe('sheriff');
    expect(getDonCheckResult('doctor')).toBe('not_sheriff');

    // Doctor heals mafia target p5 -> everyone lives
    const savedNight = resolveClassicNight(game, {
      mafiaTargetId: 'p5',
      donCheckId: 'p2',
      sheriffCheckId: 'p1',
      doctorHealId: 'p5',
      bodyguardProtectId: null,
    });
    expect(savedNight.phase).toBe('morning');
    expect(savedNight.lastMorningSummary).toEqual({ killedId: null, saved: true });
    expect(savedNight.lastDoctorTargetId).toBe('p5');

    // Bodyguard protects target -> everyone lives
    const guardedNight = resolveClassicNight(
      { ...startNextClassicNight(savedNight) },
      {
        mafiaTargetId: 'p2',
        donCheckId: null,
        sheriffCheckId: null,
        doctorHealId: null,
        bodyguardProtectId: 'p2',
      },
    );
    expect(guardedNight.lastMorningSummary).toEqual({ killedId: null, saved: true });

    // Unprotected kill -> p5 dies
    const killNight = resolveClassicNight(startNextClassicNight(guardedNight), {
      mafiaTargetId: 'p5',
      donCheckId: null,
      sheriffCheckId: null,
      doctorHealId: 'p2',
      bodyguardProtectId: null,
    });
    expect(killNight.lastMorningSummary?.killedId).toBe('p5');
    expect(killNight.players.find((p) => p.id === 'p5')?.alive).toBe(false);

    // Eliminating the only Mafia (Don p1) wins for Town!
    const townWin = resolveClassicDayElimination(
      { ...killNight, phase: 'day_vote' },
      'p1',
    );
    expect(townWin.phase).toBe('game_over');
    expect(townWin.winner).toBe('town');

    // Mafia wins when aliveMafia >= aliveTown
    const parityCheck = checkClassicWinner([
      { ...game.players[0], alive: true }, // don
      { ...game.players[1], alive: true }, // sheriff
      { ...game.players[2], alive: false },
      { ...game.players[3], alive: false },
      { ...game.players[4], alive: false },
    ]);
    expect(parityCheck.winner).toBe('mafia');
  });

  it('handles One Night swaps (Scout & Trickster) and all victory outcomes including no-Mafia', () => {
    const p3 = makePlayers(3);
    const config = getDefaultMafiaConfig(3); // mafia, sheriff, scout, trickster, civilian, civilian
    const game = createMafiaGame(config, p3, identityShuffle);
    // Players: p1=mafia, p2=sheriff, p3=scout; center: trickster, civilian, civilian
    expect(game.centerCards).toHaveLength(3);

    // Scout (p3) swaps with Mafia (p1) -> p3 is now Mafia!
    const afterScout = applyOneNightScoutSwap(game, 'p3', 'p1');
    expect(afterScout.newRole).toBe('mafia');
    expect(afterScout.state.players.find((p) => p.id === 'p3')?.currentRole).toBe('mafia');
    expect(afterScout.state.players.find((p) => p.id === 'p1')?.currentRole).toBe('scout');

    // Voting out old Mafia p1 loses for Town; voting out new Mafia p3 wins!
    expect(resolveOneNightVote(afterScout.state, 'p1').winner).toBe('mafia');
    expect(resolveOneNightVote(afterScout.state, 'p3').winner).toBe('town');

    // Trickster swaps p1 and p2
    const afterTrick = applyOneNightTricksterSwap(game, 'p1', 'p2');
    expect(afterTrick.players.find((p) => p.id === 'p1')?.currentRole).toBe('sheriff');
    expect(afterTrick.players.find((p) => p.id === 'p2')?.currentRole).toBe('mafia');

    // No Mafia at table scenario:
    const noMafiaState: MafiaGameState = {
      ...game,
      players: game.players.map((p) => ({ ...p, initialRole: 'civilian', currentRole: 'civilian' })),
    };
    expect(resolveOneNightVote(noMafiaState, null).winner).toBe('town_no_mafia');
    expect(resolveOneNightVote(noMafiaState, 'p1').winner).toBe('mafia');
  });

  it('applies One Night silent swaps canonically (Scout before Trickster)', () => {
    const p4 = makePlayers(4);
    const config = {
      ...getDefaultMafiaConfig(4),
      variant: 'one_night' as const,
      oneNightMafiaCount: 1,
      includeOneNightSheriff: true,
      includeScout: true,
      includeTrickster: true,
      includeInsomniac: false,
    };
    const game = createMafiaGame(config, p4, identityShuffle);
    // p1=mafia, p2=sheriff, p3=scout, p4=trickster
    // Scout (p3) swaps with p1 -> p3 gets mafia, p1 gets scout.
    // Then Trickster swaps p3 and p2 -> p2 gets mafia (NOT scout!), p3 gets sheriff.
    const resolved = resolveOneNightSilentSwaps(
      game,
      { scoutId: 'p3', targetId: 'p1' },
      { firstId: 'p3', secondId: 'p2' },
    );
    expect(resolved.players.find((p) => p.id === 'p1')?.currentRole).toBe('scout');
    expect(resolved.players.find((p) => p.id === 'p2')?.currentRole).toBe('mafia');
    expect(resolved.players.find((p) => p.id === 'p3')?.currentRole).toBe('sheriff');
    expect(resolved.players.find((p) => p.id === 'p4')?.currentRole).toBe('trickster');
  });
});
