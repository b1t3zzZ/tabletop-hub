import { describe, expect, it } from 'vitest';
import type { Player } from '../../core/types.ts';
import { tallyVotes } from '../voting/votingLogic.ts';

function makePlayers(names: string[]): Player[] {
  return names.map((name, i) => ({
    id: `p${i + 1}`,
    name,
    color: '#D98245',
    active: true,
    createdAt: i,
  }));
}

describe('votingLogic', () => {
  it('picks a clear unique winner across 3-6 players', () => {
    const [p1, p2, p3, p4] = makePlayers(['Мама', 'Папа', 'Аня', 'Максим']);
    const result = tallyVotes(
      [{ player: p1 }, { player: p2 }, { player: p3 }, { player: p4 }],
      [
        { voterId: p1.id, targetId: p3.id },
        { voterId: p2.id, targetId: p3.id },
        { voterId: p3.id, targetId: p2.id },
        { voterId: p4.id, targetId: null },
      ],
      { mode: 'secret', round: 1 },
    );

    expect(result.outcome).toBe('eliminated');
    expect(result.eliminatedId).toBe(p3.id);
    expect(result.tiedIds).toEqual([]);
    expect(result.abstainedCount).toBe(1);
    expect(result.totalBallots).toBe(4);
  });

  it('detects 2-way and 3-way ties accurately', () => {
    const players = makePlayers(['А', 'Б', 'В', 'Г', 'Д', 'Е']);
    const candidates = players.map((player) => ({ player }));

    const tie2 = tallyVotes(candidates, [
      { voterId: 'p1', targetId: 'p2' },
      { voterId: 'p2', targetId: 'p3' },
      { voterId: 'p3', targetId: 'p2' },
      { voterId: 'p4', targetId: 'p3' },
    ]);
    expect(tie2.outcome).toBe('tie');
    expect(tie2.eliminatedId).toBeNull();
    expect(tie2.tiedIds.sort()).toEqual(['p2', 'p3']);

    const tie3 = tallyVotes(candidates, [
      { voterId: 'p1', targetId: 'p4' },
      { voterId: 'p2', targetId: 'p5' },
      { voterId: 'p3', targetId: 'p6' },
    ]);
    expect(tie3.outcome).toBe('tie');
    expect(tie3.tiedIds.sort()).toEqual(['p4', 'p5', 'p6']);
  });

  it('returns no_elimination when everyone abstains or no ballots exist', () => {
    const players = makePlayers(['А', 'Б', 'В']);
    const candidates = players.map((player) => ({ player }));

    const allAbstain = tallyVotes(candidates, [
      { voterId: 'p1', targetId: null },
      { voterId: 'p2', targetId: null },
      { voterId: 'p3', targetId: null },
    ]);
    expect(allAbstain.outcome).toBe('no_elimination');
    expect(allAbstain.abstainedCount).toBe(3);

    const empty = tallyVotes(candidates, []);
    expect(empty.outcome).toBe('no_elimination');
    expect(empty.totalBallots).toBe(0);
  });

  it('rejects votes against immune or unknown targets and deduplicates voterId (last wins)', () => {
    const [p1, p2, p3] = makePlayers(['Мама', 'Папа', 'Аня']);
    const result = tallyVotes(
      [{ player: p1, immune: true, immuneReason: 'Иммунитет' }, { player: p2 }, { player: p3 }],
      [
        { voterId: p1.id, targetId: p2.id },
        { voterId: p1.id, targetId: p3.id }, // overrides previous ballot
        { voterId: p2.id, targetId: p1.id }, // immune -> ignored
        { voterId: p3.id, targetId: 'ghost' }, // unknown -> ignored
      ],
    );

    expect(result.totalBallots).toBe(3);
    expect(result.ignoredCount).toBe(2);
    expect(result.outcome).toBe('eliminated');
    expect(result.eliminatedId).toBe(p3.id);
    expect(result.tally.find((t) => t.player.id === p1.id)?.votes).toBe(0);
  });
});
