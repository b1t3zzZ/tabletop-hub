import { createId } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import type { VoteCandidate } from '../../engine/voting/votingLogic.ts';
import {
  ACTION_CARD_DEFS,
  ACTION_CARD_ORDER,
  BAGGAGE_TRAITS,
  BIOLOGY_TRAITS,
  BUNKER_CONDITIONS,
  CATASTROPHES,
  EXPERIENCE_LABELS,
  FACT_TRAITS,
  HEALTH_TRAITS,
  HOBBY_TRAITS,
  PHOBIA_TRAITS,
  PROFESSIONS,
} from './data.ts';
import { TRAIT_LABELS, TRAIT_ORDER } from './types.ts';
import type {
  ActionCardType,
  BunkerConditionCard,
  BunkerConfig,
  BunkerGameState,
  BunkerPlayer,
  BunkerRoundSpec,
  PlayerActionCard,
  TraitCategory,
} from './types.ts';

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeLogId(prefix: string, step: number): string {
  return `${prefix}-${step}-${createId(prefix).slice(-6)}`;
}

export function getRecommendedBunkerSlots(playerCount: number): number {
  if (playerCount <= 3) return 2;
  return Math.floor(playerCount / 2);
}

export function getDefaultBunkerConfig(playerCount: number): BunkerConfig {
  return {
    bunkerSlots: getRecommendedBunkerSlots(playerCount),
    actionCardsPerPlayer: playerCount <= 3 ? 1 : 2,
    voteMode: 'live',
    timerSeconds: 120,
    revealMode: 'tap',
    firstRoundNoExile: true,
  };
}

export function buildRoundPlan(
  playerCount: number,
  bunkerSlots: number,
  firstRoundNoExile: boolean,
): BunkerRoundSpec[] {
  const safeCount = Math.max(3, playerCount);
  const safeSlots = Math.max(1, Math.min(bunkerSlots, safeCount - 1));
  const exiles = Math.max(1, safeCount - safeSlots);
  const totalRounds = firstRoundNoExile
    ? Math.max(3, exiles + 1)
    : Math.max(exiles, exiles === 1 ? 2 : exiles);

  const voteStartRound = totalRounds - exiles + 1;
  const counts = new Array<number>(totalRounds).fill(1);
  const targetReveals = Math.min(totalRounds >= 6 ? 7 : 6, totalRounds * 2);
  let remaining = targetReveals - totalRounds;

  if (remaining > 0 && totalRounds <= 5) {
    counts[0] += 1;
    remaining -= 1;
  }

  let cursor = 1 % totalRounds;
  let guard = 0;
  while (remaining > 0 && guard < 32) {
    if (counts[cursor] < 2) {
      counts[cursor] += 1;
      remaining -= 1;
    }
    cursor += 1;
    if (cursor >= totalRounds) {
      cursor = 1 < totalRounds ? 1 : 0;
    }
    guard += 1;
  }

  return counts.map((traitsToReveal, idx) => {
    const round = idx + 1;
    return {
      round,
      traitsToReveal,
      requireProfession: round === 1,
      hasVote: round >= voteStartRound,
    };
  });
}

export interface BunkerValidationResult {
  ok: boolean;
  error?: string;
  exilesNeeded: number;
  plannedRounds: number;
}

export function validateBunkerConfig(
  config: BunkerConfig,
  players: Player[],
): BunkerValidationResult {
  if (players.length < 3) {
    return {
      ok: false,
      error: `Нужно минимум 3 игрока (сейчас ${players.length}).`,
      exilesNeeded: 0,
      plannedRounds: 0,
    };
  }

  if (config.bunkerSlots < 1 || config.bunkerSlots >= players.length) {
    return {
      ok: false,
      error: `Мест должно быть от 1 до ${players.length - 1}.`,
      exilesNeeded: 0,
      plannedRounds: 0,
    };
  }

  const plan = buildRoundPlan(players.length, config.bunkerSlots, config.firstRoundNoExile);
  return {
    ok: true,
    exilesNeeded: players.length - config.bunkerSlots,
    plannedRounds: plan.length,
  };
}

function dealActionCards(
  playerCount: number,
  perPlayer: 0 | 1 | 2,
  rng: () => number,
): PlayerActionCard[][] {
  const hands: PlayerActionCard[][] = Array.from({ length: playerCount }, () => []);
  if (perPlayer === 0) return hands;

  let bag: ActionCardType[] = shuffleWithRng(ACTION_CARD_ORDER, rng);
  let counter = 0;

  const drawForHand = (existing: ActionCardType[]): ActionCardType => {
    if (bag.length === 0) {
      bag = shuffleWithRng(ACTION_CARD_ORDER, rng);
    }
    let idx = bag.findIndex((t) => !existing.includes(t));
    if (idx === -1) {
      // Refill bag to avoid duplicate card in the same player's hand
      bag = [...bag, ...shuffleWithRng(ACTION_CARD_ORDER, rng)];
      idx = bag.findIndex((t) => !existing.includes(t));
    }
    const [picked] = bag.splice(Math.max(0, idx), 1);
    return picked;
  };

  for (let cardSlot = 0; cardSlot < perPlayer; cardSlot += 1) {
    for (let pIdx = 0; pIdx < playerCount; pIdx += 1) {
      const existingTypes = hands[pIdx].map((c) => c.type);
      const cardType = drawForHand(existingTypes);
      counter += 1;
      hands[pIdx].push({
        instanceId: `ac-${pIdx}-${counter}`,
        type: cardType,
        used: false,
        usedRound: null,
      });
    }
  }

  return hands;
}

function buildBunkerConditionDeck(rng: () => number): BunkerConditionCard[] {
  const shelters = shuffleWithRng(
    BUNKER_CONDITIONS.filter((c) => c.group === 'shelter'),
    rng,
  );
  const supplies = shuffleWithRng(
    BUNKER_CONDITIONS.filter((c) => c.group === 'supplies'),
    rng,
  );
  const equipment = shuffleWithRng(
    BUNKER_CONDITIONS.filter((c) => c.group === 'equipment'),
    rng,
  );
  const quirks = shuffleWithRng(
    BUNKER_CONDITIONS.filter((c) => c.group === 'quirk'),
    rng,
  );

  const first = shelters[0];
  const restPool = shuffleWithRng(
    [
      supplies[0],
      equipment[0],
      quirks[0],
      ...shelters.slice(1),
      ...supplies.slice(1),
      ...equipment.slice(1),
      ...quirks.slice(1),
    ],
    rng,
  );

  const picked = [first, supplies[0], equipment[0], quirks[0]];
  const usedIds = new Set(picked.map((c) => c.id));
  const extra = restPool.find((c) => !usedIds.has(c.id));
  if (extra) {
    picked.push(extra);
  }

  const tail = shuffleWithRng(picked.slice(1), rng);
  const ordered = [first, ...tail];

  return ordered.map((card, idx) => ({
    ...card,
    revealed: idx === 0,
    revealedRound: idx === 0 ? 1 : null,
  }));
}

function formatProfessions(baseList: readonly string[], rng: () => number): string[] {
  const shuffledProfs = shuffleWithRng(baseList, rng);
  const shuffledExp = shuffleWithRng(EXPERIENCE_LABELS, rng);
  return shuffledProfs.map((prof, idx) => `${prof} · ${shuffledExp[idx % shuffledExp.length]}`);
}

export function createBunkerGame(
  config: BunkerConfig,
  players: Player[],
  rng: () => number = Math.random,
): BunkerGameState {
  if (players.length < 3) {
    throw new Error('Для Бункера нужно минимум 3 игрока.');
  }

  const clampedSlots = Math.max(1, Math.min(config.bunkerSlots, players.length - 1));
  const normalizedConfig: BunkerConfig = {
    ...config,
    bunkerSlots: clampedSlots,
  };

  const roundPlan = buildRoundPlan(
    players.length,
    normalizedConfig.bunkerSlots,
    normalizedConfig.firstRoundNoExile,
  );

  const catastrophe = shuffleWithRng(CATASTROPHES, rng)[0];
  const bunkerCards = buildBunkerConditionDeck(rng);

  const professionDeck = formatProfessions(PROFESSIONS, rng);
  const biologyDeck = shuffleWithRng(BIOLOGY_TRAITS, rng);
  const healthDeck = shuffleWithRng(HEALTH_TRAITS, rng);
  const hobbyDeck = shuffleWithRng(HOBBY_TRAITS, rng);
  const phobiaDeck = shuffleWithRng(PHOBIA_TRAITS, rng);
  const baggageDeck = shuffleWithRng(BAGGAGE_TRAITS, rng);
  const factDeck = shuffleWithRng(FACT_TRAITS, rng);

  const hands = dealActionCards(players.length, normalizedConfig.actionCardsPerPlayer, rng);

  const bunkerPlayers: BunkerPlayer[] = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    alive: true,
    exiledRound: null,
    immuneRound: null,
    actionCards: hands[idx],
    traits: {
      profession: {
        category: 'profession',
        value: professionDeck[idx % professionDeck.length],
        revealed: false,
        revealedRound: null,
      },
      biology: {
        category: 'biology',
        value: biologyDeck[idx % biologyDeck.length],
        revealed: false,
        revealedRound: null,
      },
      health: {
        category: 'health',
        value: healthDeck[idx % healthDeck.length],
        revealed: false,
        revealedRound: null,
      },
      hobby: {
        category: 'hobby',
        value: hobbyDeck[idx % hobbyDeck.length],
        revealed: false,
        revealedRound: null,
      },
      phobia: {
        category: 'phobia',
        value: phobiaDeck[idx % phobiaDeck.length],
        revealed: false,
        revealedRound: null,
      },
      baggage: {
        category: 'baggage',
        value: baggageDeck[idx % baggageDeck.length],
        revealed: false,
        revealedRound: null,
      },
      fact: {
        category: 'fact',
        value: factDeck[idx % factDeck.length],
        revealed: false,
        revealedRound: null,
      },
    },
  }));

  const remainingProfessions =
    players.length < professionDeck.length ? professionDeck.slice(players.length) : [];
  const remainingBaggage =
    players.length < baggageDeck.length ? baggageDeck.slice(players.length) : [];

  return {
    config: normalizedConfig,
    phase: 'briefing',
    round: 1,
    roundPlan,
    catastrophe,
    bunkerCards,
    players: bunkerPlayers,
    roundRevealsDone: {},
    lastBanner: null,
    lastVerdict: null,
    log: [
      {
        id: makeLogId('start', 0),
        label: 'Старт',
        detail: `${catastrophe.title} · мест: ${normalizedConfig.bunkerSlots} из ${players.length}`,
      },
    ],
    remainingPools: {
      profession: remainingProfessions,
      baggage: remainingBaggage,
    },
  };
}

export function getCurrentRoundSpec(game: BunkerGameState): BunkerRoundSpec {
  const planned = game.roundPlan[game.round - 1];
  if (planned) return planned;

  const anyHidden = game.players.some(
    (p) => p.alive && TRAIT_ORDER.some((cat) => !p.traits[cat].revealed),
  );
  return {
    round: game.round,
    traitsToReveal: anyHidden ? 1 : 0,
    requireProfession: false,
    hasVote: true,
    isOvertime: true,
  };
}

export function getRemainingRevealsForPlayer(game: BunkerGameState, playerId: string): number {
  const player = game.players.find((p) => p.id === playerId);
  if (!player || !player.alive) return 0;

  const spec = getCurrentRoundSpec(game);
  const done = game.roundRevealsDone[playerId] ?? 0;
  const hiddenCount = TRAIT_ORDER.filter((cat) => !player.traits[cat].revealed).length;

  return Math.min(Math.max(0, spec.traitsToReveal - done), hiddenCount);
}

export function canRevealTrait(
  game: BunkerGameState,
  playerId: string,
  category: TraitCategory,
): { ok: boolean; reason?: string } {
  const player = game.players.find((p) => p.id === playerId);
  if (!player || !player.alive) {
    return { ok: false, reason: 'Игрок вне бункера' };
  }
  if (player.traits[category].revealed) {
    return { ok: false, reason: 'Уже открыто' };
  }

  const remaining = getRemainingRevealsForPlayer(game, playerId);
  if (remaining <= 0) {
    return { ok: false, reason: 'Норма раунда выполнена' };
  }

  const spec = getCurrentRoundSpec(game);
  if (
    spec.requireProfession &&
    !player.traits.profession.revealed &&
    category !== 'profession' &&
    remaining === 1
  ) {
    return { ok: false, reason: 'В 1-м раунде нужно открыть Профессию' };
  }

  return { ok: true };
}

export function revealPlayerTrait(
  game: BunkerGameState,
  playerId: string,
  category: TraitCategory,
): BunkerGameState {
  const check = canRevealTrait(game, playerId, category);
  if (!check.ok) {
    return game;
  }

  const player = game.players.find((p) => p.id === playerId)!;
  const updatedPlayers = game.players.map((p) => {
    if (p.id !== playerId) return p;
    return {
      ...p,
      traits: {
        ...p.traits,
        [category]: {
          ...p.traits[category],
          revealed: true,
          revealedRound: game.round,
        },
      },
    };
  });

  const nextDone = (game.roundRevealsDone[playerId] ?? 0) + 1;

  return {
    ...game,
    players: updatedPlayers,
    roundRevealsDone: {
      ...game.roundRevealsDone,
      [playerId]: nextDone,
    },
    log: [
      ...game.log,
      {
        id: makeLogId('rev', game.log.length + 1),
        label: `Р${game.round} · ${player.name}`,
        detail: `${TRAIT_LABELS[category]}: ${player.traits[category].value}`,
      },
    ],
  };
}

export function getNextPendingPlayerId(game: BunkerGameState): string | null {
  const next = game.players.find(
    (p) => p.alive && getRemainingRevealsForPlayer(game, p.id) > 0,
  );
  return next?.id ?? null;
}

export function areAllRoundRevealsComplete(game: BunkerGameState): boolean {
  return getNextPendingPlayerId(game) === null;
}

export interface ActionCardValidation {
  ok: boolean;
  reason?: string;
}

export function canPlayActionCard(
  game: BunkerGameState,
  actorId: string,
  cardInstanceId: string,
  targetPlayerId?: string,
  targetCategory?: TraitCategory,
): ActionCardValidation {
  const actor = game.players.find((p) => p.id === actorId);
  if (!actor || !actor.alive) {
    return { ok: false, reason: 'Игрок вне бункера' };
  }

  const card = actor.actionCards.find((c) => c.instanceId === cardInstanceId);
  if (!card) {
    return { ok: false, reason: 'Карта не найдена' };
  }
  if (card.used) {
    return { ok: false, reason: 'Уже использовано' };
  }

  const def = ACTION_CARD_DEFS[card.type];
  const alivePlayers = game.players.filter((p) => p.alive);
  const nonImmuneAliveCount = alivePlayers.filter((p) => p.immuneRound !== game.round).length;

  if (card.type === 'immunity') {
    if (actor.immuneRound === game.round) {
      return { ok: false, reason: 'У вас уже есть иммунитет' };
    }
    if (nonImmuneAliveCount - 1 < 2) {
      return { ok: false, reason: 'Нужно минимум 2 игрока без иммунитета' };
    }
    return { ok: true };
  }

  if (card.type === 'scout_bunker') {
    const hasHidden = game.bunkerCards.some((c) => !c.revealed);
    if (!hasHidden) {
      return { ok: false, reason: 'Все условия бункера уже открыты' };
    }
    return { ok: true };
  }

  if (card.type === 'reroll_profession') {
    if (game.remainingPools.profession.length === 0) {
      return { ok: false, reason: 'В колоде не осталось профессий' };
    }
    return { ok: true };
  }

  // Target validation
  if (def.targetMode !== 'none') {
    if (!targetPlayerId) {
      return { ok: false, reason: 'Выберите игрока' };
    }
    const target = game.players.find((p) => p.id === targetPlayerId);
    if (!target || !target.alive) {
      return { ok: false, reason: 'Цель должна быть в игре' };
    }

    if (
      (def.targetMode === 'other' || def.targetMode === 'other_hidden_trait') &&
      target.id === actor.id
    ) {
      return { ok: false, reason: 'Выберите другого игрока' };
    }

    if (card.type === 'share_immunity') {
      if (target.immuneRound === game.round) {
        return { ok: false, reason: 'У игрока уже есть иммунитет' };
      }
      if (nonImmuneAliveCount - 1 < 2) {
        return { ok: false, reason: 'Нужно минимум 2 игрока без иммунитета' };
      }
    }

    if (card.type === 'reroll_target_baggage' && game.remainingPools.baggage.length === 0) {
      return { ok: false, reason: 'В колоде не осталось багажа' };
    }

    if (card.type === 'force_reveal') {
      if (!targetCategory) {
        return { ok: false, reason: 'Выберите скрытую характеристику' };
      }
      if (target.traits[targetCategory].revealed) {
        return { ok: false, reason: 'Эта характеристика уже открыта' };
      }
    }
  }

  return { ok: true };
}

export interface PlayActionCardResult {
  state: BunkerGameState;
  message: string;
}

export function playActionCard(
  game: BunkerGameState,
  actorId: string,
  cardInstanceId: string,
  options: { targetPlayerId?: string; targetCategory?: TraitCategory } = {},
  rng: () => number = Math.random,
): PlayActionCardResult {
  const check = canPlayActionCard(
    game,
    actorId,
    cardInstanceId,
    options.targetPlayerId,
    options.targetCategory,
  );
  if (!check.ok) {
    return { state: game, message: check.reason ?? 'Невозможно применить карту' };
  }

  const actor = game.players.find((p) => p.id === actorId)!;
  const card = actor.actionCards.find((c) => c.instanceId === cardInstanceId)!;
  const target = options.targetPlayerId
    ? game.players.find((p) => p.id === options.targetPlayerId) ?? null
    : null;

  let nextPlayers = game.players.map((p) => ({
    ...p,
    traits: { ...p.traits },
    actionCards: p.actionCards.map((c) =>
      p.id === actorId && c.instanceId === cardInstanceId
        ? { ...c, used: true, usedRound: game.round }
        : c,
    ),
  }));

  let nextBunkerCards = game.bunkerCards;
  let nextPools = {
    profession: [...game.remainingPools.profession],
    baggage: [...game.remainingPools.baggage],
  };
  let message = '';

  const updatePlayer = (id: string, fn: (p: BunkerPlayer) => BunkerPlayer) => {
    nextPlayers = nextPlayers.map((p) => (p.id === id ? fn(p) : p));
  };

  switch (card.type) {
    case 'immunity': {
      updatePlayer(actor.id, (p) => ({ ...p, immuneRound: game.round }));
      message = `${actor.name} получает иммунитет на раунд ${game.round}.`;
      break;
    }

    case 'share_immunity': {
      if (!target) break;
      updatePlayer(target.id, (p) => ({ ...p, immuneRound: game.round }));
      message = `${actor.name} выдаёт иммунитет игроку ${target.name} на раунд ${game.round}.`;
      break;
    }

    case 'heal': {
      if (!target) break;
      updatePlayer(target.id, (p) => ({
        ...p,
        traits: {
          ...p.traits,
          health: { ...p.traits.health, value: 'Полностью здоров' },
        },
      }));
      message =
        target.id === actor.id
          ? `${actor.name} применяет лечение на себя: «Полностью здоров».`
          : `${actor.name} лечит игрока ${target.name}: «Полностью здоров».`;
      break;
    }

    case 'calm_phobia': {
      if (!target) break;
      updatePlayer(target.id, (p) => ({
        ...p,
        traits: {
          ...p.traits,
          phobia: { ...p.traits.phobia, value: 'Нет фобий' },
        },
      }));
      message =
        target.id === actor.id
          ? `${actor.name} снимает свою фобию: «Нет фобий».`
          : `${actor.name} снимает фобию у игрока ${target.name}: «Нет фобий».`;
      break;
    }

    case 'reroll_profession': {
      const idx = Math.floor(rng() * nextPools.profession.length);
      const [newProf] = nextPools.profession.splice(idx, 1);
      updatePlayer(actor.id, (p) => ({
        ...p,
        traits: {
          ...p.traits,
          profession: { ...p.traits.profession, value: newProf },
        },
      }));
      message = actor.traits.profession.revealed
        ? `${actor.name} меняет профессию на «${newProf}».`
        : `${actor.name} обновляет скрытую профессию.`;
      break;
    }

    case 'swap_baggage': {
      if (!target) break;
      const actorBag = actor.traits.baggage.value;
      const targetBag = target.traits.baggage.value;
      updatePlayer(actor.id, (p) => ({
        ...p,
        traits: { ...p.traits, baggage: { ...p.traits.baggage, value: targetBag } },
      }));
      updatePlayer(target.id, (p) => ({
        ...p,
        traits: { ...p.traits, baggage: { ...p.traits.baggage, value: actorBag } },
      }));
      message = `${actor.name} и ${target.name} меняются багажом.`;
      break;
    }

    case 'swap_profession': {
      if (!target) break;
      const actorProf = actor.traits.profession.value;
      const targetProf = target.traits.profession.value;
      updatePlayer(actor.id, (p) => ({
        ...p,
        traits: { ...p.traits, profession: { ...p.traits.profession, value: targetProf } },
      }));
      updatePlayer(target.id, (p) => ({
        ...p,
        traits: { ...p.traits, profession: { ...p.traits.profession, value: actorProf } },
      }));
      message = `${actor.name} и ${target.name} меняются профессиями.`;
      break;
    }

    case 'force_reveal': {
      if (!target || !options.targetCategory) break;
      const cat = options.targetCategory;
      const val = target.traits[cat].value;
      updatePlayer(target.id, (p) => ({
        ...p,
        traits: {
          ...p.traits,
          [cat]: { ...p.traits[cat], revealed: true, revealedRound: game.round },
        },
      }));
      message = `${actor.name} открывает у ${target.name} «${TRAIT_LABELS[cat]}»: ${val}.`;
      break;
    }

    case 'scout_bunker': {
      const nextIdx = game.bunkerCards.findIndex((c) => !c.revealed);
      if (nextIdx >= 0) {
        const revealedCard = game.bunkerCards[nextIdx];
        nextBunkerCards = game.bunkerCards.map((c, idx) =>
          idx === nextIdx ? { ...c, revealed: true, revealedRound: game.round } : c,
        );
        message = `Разведка бункера: «${revealedCard.title}».`;
      }
      break;
    }

    case 'reroll_target_baggage': {
      if (!target) break;
      const idx = Math.floor(rng() * nextPools.baggage.length);
      const [newBag] = nextPools.baggage.splice(idx, 1);
      updatePlayer(target.id, (p) => ({
        ...p,
        traits: {
          ...p.traits,
          baggage: { ...p.traits.baggage, value: newBag },
        },
      }));
      message = target.traits.baggage.revealed
        ? `${actor.name} заменяет багаж ${target.name} на «${newBag}».`
        : `${actor.name} переупаковывает скрытый багаж игрока ${target.name}.`;
      break;
    }
  }

  const cardDef = ACTION_CARD_DEFS[card.type];
  return {
    state: {
      ...game,
      players: nextPlayers,
      bunkerCards: nextBunkerCards,
      remainingPools: nextPools,
      lastBanner: message,
      log: [
        ...game.log,
        {
          id: makeLogId('act', game.log.length + 1),
          label: `Р${game.round} · ${cardDef.title}`,
          detail: message,
        },
      ],
    },
    message,
  };
}

function revealNextBunkerCard(
  cards: BunkerConditionCard[],
  round: number,
): { cards: BunkerConditionCard[]; revealedCard: BunkerConditionCard | null } {
  const nextIdx = cards.findIndex((c) => !c.revealed);
  if (nextIdx === -1) {
    return { cards, revealedCard: null };
  }
  const revealedCard = { ...cards[nextIdx], revealed: true, revealedRound: round };
  return {
    cards: cards.map((c, idx) => (idx === nextIdx ? revealedCard : c)),
    revealedCard,
  };
}

export function advanceAfterNoVoteRound(game: BunkerGameState): BunkerGameState {
  const nextRound = game.round + 1;
  const { cards, revealedCard } = revealNextBunkerCard(game.bunkerCards, nextRound);

  return {
    ...game,
    phase: 'table',
    round: nextRound,
    bunkerCards: cards,
    roundRevealsDone: {},
    lastBanner: revealedCard ? `Новое условие бункера: «${revealedCard.title}»` : null,
    log: revealedCard
      ? [
          ...game.log,
          {
            id: makeLogId('bunk', game.log.length + 1),
            label: `Раунд ${nextRound}`,
            detail: `Условие: ${revealedCard.title}`,
          },
        ]
      : game.log,
  };
}

export interface BunkerVotingParticipants {
  candidates: VoteCandidate[];
  voters: Player[];
  isJuryFinal: boolean;
}

export function getVotingParticipants(game: BunkerGameState): BunkerVotingParticipants {
  const toPlayer = (p: BunkerPlayer): Player => ({
    id: p.id,
    name: p.name,
    color: p.color,
    active: true,
    createdAt: 0,
  });

  const alive = game.players.filter((p) => p.alive);
  const candidates: VoteCandidate[] = alive.map((p) => ({
    player: toPlayer(p),
    immune: p.immuneRound === game.round,
    immuneReason: 'Иммунитет',
  }));

  const isJuryFinal = alive.length === 2 && game.players.length > 2;
  const voters: Player[] = isJuryFinal ? game.players.map(toPlayer) : alive.map(toPlayer);

  return { candidates, voters, isJuryFinal };
}

export function resolveBunkerVote(
  game: BunkerGameState,
  eliminatedId: string | null,
): BunkerGameState {
  const target = eliminatedId ? game.players.find((p) => p.id === eliminatedId) ?? null : null;

  const updatedPlayers = target
    ? game.players.map((p) =>
        p.id === target.id ? { ...p, alive: false, exiledRound: game.round } : p,
      )
    : game.players;

  return {
    ...game,
    players: updatedPlayers,
    phase: 'verdict',
    lastVerdict: {
      eliminatedId: target?.id ?? null,
      round: game.round,
    },
    log: [
      ...game.log,
      {
        id: makeLogId('vote', game.log.length + 1),
        label: `Голос · Р${game.round}`,
        detail: target ? `Выбывает ${target.name}` : 'Никто не выбыл',
      },
    ],
  };
}

export function advanceAfterVerdict(game: BunkerGameState): BunkerGameState {
  const aliveCount = game.players.filter((p) => p.alive).length;
  if (aliveCount <= game.config.bunkerSlots) {
    return {
      ...game,
      phase: 'results',
      lastBanner: null,
      log: [
        ...game.log,
        {
          id: makeLogId('end', game.log.length + 1),
          label: 'Финал',
          detail: `В бункере: ${aliveCount} из ${game.players.length}`,
        },
      ],
    };
  }

  const nextRound = game.round + 1;
  const { cards, revealedCard } = revealNextBunkerCard(game.bunkerCards, nextRound);

  return {
    ...game,
    phase: 'table',
    round: nextRound,
    bunkerCards: cards,
    roundRevealsDone: {},
    lastBanner: revealedCard ? `Новое условие бункера: «${revealedCard.title}»` : null,
    log: revealedCard
      ? [
          ...game.log,
          {
            id: makeLogId('bunk', game.log.length + 1),
            label: `Раунд ${nextRound}`,
            detail: `Условие: ${revealedCard.title}`,
          },
        ]
      : game.log,
  };
}
