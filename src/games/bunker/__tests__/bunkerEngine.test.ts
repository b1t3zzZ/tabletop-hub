import { describe, expect, it } from 'vitest';
import type { Player } from '../../../core/types.ts';
import {
  advanceAfterNoVoteRound,
  advanceAfterVerdict,
  areAllRoundRevealsComplete,
  buildRoundPlan,
  canPlayActionCard,
  canRevealTrait,
  createBunkerGame,
  getDefaultBunkerConfig,
  getRecommendedBunkerSlots,
  getVotingParticipants,
  playActionCard,
  resolveBunkerVote,
  revealPlayerTrait,
  validateBunkerConfig,
} from '../bunkerEngine.ts';
import { TRAIT_ORDER } from '../types.ts';
import type { ActionCardType, BunkerGameState } from '../types.ts';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Игрок ${idx + 1}`,
    color: '#d89b3c',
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

let testCardCounter = 0;

function withCard(game: BunkerGameState, playerId: string, type: ActionCardType): {
  game: BunkerGameState;
  instanceId: string;
} {
  testCardCounter += 1;
  const instanceId = `test-${type}-${testCardCounter}`;
  return {
    instanceId,
    game: {
      ...game,
      players: game.players.map((p) =>
        p.id === playerId
          ? {
              ...p,
              actionCards: [
                ...p.actionCards,
                { instanceId, type, used: false, usedRound: null },
              ],
            }
          : p,
      ),
    },
  };
}

describe('bunkerEngine', () => {
  it('recommends slots and validates bounds for 2..8 players', () => {
    expect(getRecommendedBunkerSlots(3)).toBe(2);
    expect(getRecommendedBunkerSlots(4)).toBe(2);
    expect(getRecommendedBunkerSlots(5)).toBe(2);
    expect(getRecommendedBunkerSlots(6)).toBe(3);
    expect(getRecommendedBunkerSlots(7)).toBe(3);
    expect(getRecommendedBunkerSlots(8)).toBe(4);

    const p2 = makePlayers(2);
    expect(validateBunkerConfig(getDefaultBunkerConfig(2), p2).ok).toBe(false);

    const p6 = makePlayers(6);
    expect(validateBunkerConfig({ ...getDefaultBunkerConfig(6), bunkerSlots: 0 }, p6).ok).toBe(false);
    expect(validateBunkerConfig({ ...getDefaultBunkerConfig(6), bunkerSlots: 6 }, p6).ok).toBe(false);
    const valid6 = validateBunkerConfig(getDefaultBunkerConfig(6), p6);
    expect(valid6.ok).toBe(true);
    expect(valid6.exilesNeeded).toBe(3);
    expect(valid6.plannedRounds).toBe(4);
  });

  it('builds balanced round plans across player/slot configs', () => {
    const plan32 = buildRoundPlan(3, 2, true);
    expect(plan32.length).toBe(3);
    expect(plan32[0].requireProfession).toBe(true);
    expect(plan32.filter((r) => r.hasVote).map((r) => r.round)).toEqual([3]);

    const plan31 = buildRoundPlan(3, 1, true);
    expect(plan31.length).toBe(3);
    expect(plan31.filter((r) => r.hasVote).map((r) => r.round)).toEqual([2, 3]);

    const plan42 = buildRoundPlan(4, 2, true);
    expect(plan42.length).toBe(3);
    expect(plan42.filter((r) => r.hasVote).map((r) => r.round)).toEqual([2, 3]);

    const plan52 = buildRoundPlan(5, 2, true);
    expect(plan52.length).toBe(4);
    expect(plan52.filter((r) => r.hasVote).map((r) => r.round)).toEqual([2, 3, 4]);

    const plan63 = buildRoundPlan(6, 3, true);
    expect(plan63.length).toBe(4);
    expect(plan63.filter((r) => r.hasVote).map((r) => r.round)).toEqual([2, 3, 4]);

    const plan62 = buildRoundPlan(6, 2, true);
    expect(plan62.length).toBe(5);
    expect(plan62.filter((r) => r.hasVote).map((r) => r.round)).toEqual([2, 3, 4, 5]);

    const planNoSafe = buildRoundPlan(3, 2, false);
    expect(planNoSafe.length).toBe(2);
    expect(planNoSafe.filter((r) => r.hasVote).map((r) => r.round)).toEqual([2]);
  });

  it('deals unique traits across all 7 categories, 1/5 bunker cards open, and unique-per-hand action cards', () => {
    for (const count of [6, 8]) {
      const players = makePlayers(count);
      const gameA = createBunkerGame(
        { ...getDefaultBunkerConfig(count), actionCardsPerPlayer: 2 },
        players,
        createSeededRng(42),
      );
      const gameB = createBunkerGame(
        { ...getDefaultBunkerConfig(count), actionCardsPerPlayer: 2 },
        players,
        createSeededRng(42),
      );

      // Deterministic seed check
      expect(gameA.catastrophe.id).toBe(gameB.catastrophe.id);
      expect(gameA.players[0].traits.profession.value).toBe(
        gameB.players[0].traits.profession.value,
      );

      // Bunker condition cards
      expect(gameA.bunkerCards.length).toBe(5);
      expect(gameA.bunkerCards.filter((c) => c.revealed).length).toBe(1);
      expect(gameA.bunkerCards[0].group).toBe('shelter');
      expect(gameA.bunkerCards[0].revealed).toBe(true);

      // Zero duplicates in every trait category
      for (const cat of TRAIT_ORDER) {
        const values = gameA.players.map((p) => p.traits[cat].value);
        expect(new Set(values).size).toBe(count);
      }

      // Unique action cards per player's hand
      for (const p of gameA.players) {
        expect(p.actionCards.length).toBe(2);
        expect(new Set(p.actionCards.map((c) => c.type)).size).toBe(2);
      }
    }
  });

  it('enforces Round 1 Profession rule and clamps quota after force_reveal', () => {
    const players = makePlayers(4);
    let game = createBunkerGame(getDefaultBunkerConfig(4), players, createSeededRng(7));
    game = { ...game, phase: 'table' };

    // Round 1 quota is 2 traits with Profession required
    game = revealPlayerTrait(game, 'p1', 'hobby');
    const blocked = canRevealTrait(game, 'p1', 'baggage');
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('Профессию');

    game = revealPlayerTrait(game, 'p1', 'profession');
    expect(canRevealTrait(game, 'p1', 'baggage').ok).toBe(false);

    // Reveal all 6 hidden traits of p2 externally via force_reveal check
    const rigged = withCard(game, 'p1', 'force_reveal');
    const p2Forced = playActionCard(rigged.game, 'p1', rigged.instanceId, {
      targetPlayerId: 'p2',
      targetCategory: 'health',
    });
    expect(p2Forced.state.players[1].traits.health.revealed).toBe(true);
    expect(p2Forced.state.lastBanner).toContain('Здоровье');

    // Clamp test: if p2 has only 0 hidden traits left, round quota won't soft-lock
    const allOpenP2: BunkerGameState = {
      ...p2Forced.state,
      players: p2Forced.state.players.map((p) =>
        p.id === 'p2'
          ? {
              ...p,
              traits: Object.fromEntries(
                TRAIT_ORDER.map((cat) => [cat, { ...p.traits[cat], revealed: true }]),
              ) as typeof p.traits,
            }
          : p,
      ),
    };
    let finished = allOpenP2;
    for (const pid of ['p3', 'p4']) {
      finished = revealPlayerTrait(finished, pid, 'profession');
      finished = revealPlayerTrait(finished, pid, 'baggage');
    }
    expect(areAllRoundRevealsComplete(finished)).toBe(true);
  });

  it('executes all 10 action cards and enforces guardrails', () => {
    const players = makePlayers(4);
    const base = {
      ...createBunkerGame({ ...getDefaultBunkerConfig(4), actionCardsPerPlayer: 0 }, players, createSeededRng(99)),
      phase: 'table' as const,
    };

    // 1. immunity
    const imm1 = withCard(base, 'p1', 'immunity');
    const afterImm1 = playActionCard(imm1.game, 'p1', imm1.instanceId).state;
    expect(afterImm1.players[0].immuneRound).toBe(1);
    expect(getVotingParticipants(afterImm1).candidates[0].immune).toBe(true);

    // 2. share_immunity
    const share = withCard(afterImm1, 'p1', 'share_immunity');
    const afterShare = playActionCard(share.game, 'p1', share.instanceId, {
      targetPlayerId: 'p2',
    }).state;
    expect(afterShare.players[1].immuneRound).toBe(1);

    // Guardrail: with 4 alive and 2 already immune, a 3rd immunity must be blocked
    const imm3 = withCard(afterShare, 'p3', 'immunity');
    expect(canPlayActionCard(imm3.game, 'p3', imm3.instanceId).ok).toBe(false);

    // 3. heal
    const heal = withCard(base, 'p1', 'heal');
    const afterHeal = playActionCard(heal.game, 'p1', heal.instanceId, {
      targetPlayerId: 'p1',
    }).state;
    expect(afterHeal.players[0].traits.health.value).toBe('Полностью здоров');

    // 4. calm_phobia
    const calm = withCard(base, 'p1', 'calm_phobia');
    const afterCalm = playActionCard(calm.game, 'p1', calm.instanceId, {
      targetPlayerId: 'p2',
    }).state;
    expect(afterCalm.players[1].traits.phobia.value).toBe('Нет фобий');

    // 5. reroll_profession (no duplicate)
    const rerollProf = withCard(base, 'p1', 'reroll_profession');
    const oldProf = rerollProf.game.players[0].traits.profession.value;
    const afterRerollProf = playActionCard(rerollProf.game, 'p1', rerollProf.instanceId, {}, createSeededRng(1)).state;
    const newProf = afterRerollProf.players[0].traits.profession.value;
    expect(newProf).not.toBe(oldProf);
    expect(afterRerollProf.remainingPools.profession.length).toBe(
      base.remainingPools.profession.length - 1,
    );
    expect(afterRerollProf.players.filter((p) => p.traits.profession.value === newProf).length).toBe(1);

    // 6. swap_baggage
    const swapBag = withCard(base, 'p1', 'swap_baggage');
    const p1Bag = swapBag.game.players[0].traits.baggage.value;
    const p2Bag = swapBag.game.players[1].traits.baggage.value;
    const afterSwapBag = playActionCard(swapBag.game, 'p1', swapBag.instanceId, {
      targetPlayerId: 'p2',
    }).state;
    expect(afterSwapBag.players[0].traits.baggage.value).toBe(p2Bag);
    expect(afterSwapBag.players[1].traits.baggage.value).toBe(p1Bag);

    // 7. swap_profession
    const swapProf = withCard(base, 'p1', 'swap_profession');
    const p1Prof = swapProf.game.players[0].traits.profession.value;
    const p2Prof = swapProf.game.players[1].traits.profession.value;
    const afterSwapProf = playActionCard(swapProf.game, 'p1', swapProf.instanceId, {
      targetPlayerId: 'p2',
    }).state;
    expect(afterSwapProf.players[0].traits.profession.value).toBe(p2Prof);
    expect(afterSwapProf.players[1].traits.profession.value).toBe(p1Prof);

    // 8. force_reveal
    const force = withCard(base, 'p1', 'force_reveal');
    const afterForce = playActionCard(force.game, 'p1', force.instanceId, {
      targetPlayerId: 'p3',
      targetCategory: 'fact',
    }).state;
    expect(afterForce.players[2].traits.fact.revealed).toBe(true);

    // 9. scout_bunker (exhausts remaining 4 hidden cards and blocks 5th)
    let scouting: BunkerGameState = base;
    for (let i = 0; i < 4; i += 1) {
      const s = withCard(scouting, 'p1', 'scout_bunker');
      scouting = playActionCard(s.game, 'p1', s.instanceId).state;
    }
    expect(scouting.bunkerCards.every((c) => c.revealed)).toBe(true);
    const blockedScout = withCard(scouting, 'p1', 'scout_bunker');
    expect(canPlayActionCard(blockedScout.game, 'p1', blockedScout.instanceId).ok).toBe(false);

    // 10. reroll_target_baggage (no duplicate)
    const rerollBag = withCard(base, 'p1', 'reroll_target_baggage');
    const oldTargetBag = rerollBag.game.players[1].traits.baggage.value;
    const afterRerollBag = playActionCard(
      rerollBag.game,
      'p1',
      rerollBag.instanceId,
      { targetPlayerId: 'p2' },
      createSeededRng(3),
    ).state;
    expect(afterRerollBag.players[1].traits.baggage.value).not.toBe(oldTargetBag);
    expect(afterRerollBag.remainingPools.baggage.length).toBe(
      base.remainingPools.baggage.length - 1,
    );
  });

  it('handles no-elimination overtime, jury finale voting, and full transition to results', () => {
    const players = makePlayers(3);
    let game = createBunkerGame(
      { ...getDefaultBunkerConfig(3), bunkerSlots: 1, actionCardsPerPlayer: 0 },
      players,
      createSeededRng(12),
    );
    game = { ...game, phase: 'table' };

    // Round 1 (no vote) -> Round 2 (reveals bunker card #2)
    game = advanceAfterNoVoteRound(game);
    expect(game.round).toBe(2);
    expect(game.bunkerCards.filter((c) => c.revealed).length).toBe(2);

    // Round 2 vote: no elimination -> overtime/next round
    game = resolveBunkerVote(game, null);
    expect(game.phase).toBe('verdict');
    game = advanceAfterVerdict(game);
    expect(game.round).toBe(3);
    expect(game.phase).toBe('table');

    // Round 3 vote: exile p3 -> 2 alive out of 3 total triggers Jury Final!
    game = resolveBunkerVote(game, 'p3');
    game = advanceAfterVerdict(game);
    expect(game.round).toBe(4);
    expect(game.phase).toBe('table');

    const participants = getVotingParticipants(game);
    expect(participants.isJuryFinal).toBe(true);
    expect(participants.candidates.map((c) => c.player.id)).toEqual(['p1', 'p2']);
    expect(participants.voters.map((v) => v.id)).toEqual(['p1', 'p2', 'p3']);

    // Final vote exiles p2 -> results
    game = resolveBunkerVote(game, 'p2');
    game = advanceAfterVerdict(game);
    expect(game.phase).toBe('results');
    expect(game.players.filter((p) => p.alive).map((p) => p.id)).toEqual(['p1']);
  });
});
