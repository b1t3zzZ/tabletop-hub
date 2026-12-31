import { createId } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import { getRoleMeta, isMafiaTeamRole } from './roles.ts';
import type {
  ClassicNightActions,
  MafiaConfig,
  MafiaGameState,
  MafiaPlayerState,
  MafiaRoleId,
  MafiaWinner,
} from './types.ts';

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getPlayingPlayers(activePlayers: Player[], config: MafiaConfig): Player[] {
  if (config.hostMode === 'live' && config.liveHostPlayerId) {
    return activePlayers.filter((p) => p.id !== config.liveHostPlayerId);
  }
  return activePlayers;
}

export function getDefaultMafiaConfig(activeCount: number): MafiaConfig {
  if (activeCount <= 3) {
    return {
      variant: 'one_night',
      hostMode: 'auto_silent',
      liveHostPlayerId: null,
      voteMode: 'secret',
      timerSeconds: 120,
      revealMode: 'tap',
      revealRoleOnElimination: true,
      mafiaCount: 1,
      includeSheriff: true,
      includeDoctor: false,
      doctorCanHealSelf: true,
      includeDon: false,
      includeBodyguard: false,
      oneNightMafiaCount: 1,
      includeOneNightSheriff: true,
      includeScout: true,
      includeTrickster: true,
      includeInsomniac: false,
    };
  }

  return {
    variant: 'classic',
    hostMode: 'auto_voice',
    liveHostPlayerId: null,
    voteMode: 'live',
    timerSeconds: 120,
    revealMode: 'tap',
    revealRoleOnElimination: true,
    mafiaCount: activeCount >= 6 ? 2 : 1,
    includeSheriff: true,
    includeDoctor: true,
    doctorCanHealSelf: true,
    includeDon: false,
    includeBodyguard: false,
    oneNightMafiaCount: activeCount >= 6 ? 2 : 1,
    includeOneNightSheriff: true,
    includeScout: true,
    includeTrickster: true,
    includeInsomniac: activeCount >= 5,
  };
}

export interface MafiaValidationResult {
  ok: boolean;
  error?: string;
  playingCount: number;
  rolePool: MafiaRoleId[];
  civilianCount: number;
  maxMafia: number;
}

export function validateMafiaConfig(
  config: MafiaConfig,
  activePlayers: Player[],
): MafiaValidationResult {
  const playing = getPlayingPlayers(activePlayers, config);
  const playingCount = playing.length;

  if (config.variant === 'classic') {
    const maxMafia = Math.max(1, Math.floor((playingCount - 2) / 2));
    if (playingCount < 4) {
      return {
        ok: false,
        error:
          playingCount === 3
            ? 'Для Классики нужно от 4 игроков. Выберите «Одна ночь».'
            : `Нужно от 4 игроков (сейчас ${playingCount}).`,
        playingCount,
        rolePool: [],
        civilianCount: 0,
        maxMafia: 1,
      };
    }

    const totalMafia = Math.max(1, Math.min(config.mafiaCount, maxMafia));
    const pool: MafiaRoleId[] = [];
    if (config.includeDon) {
      pool.push('don');
      for (let i = 1; i < totalMafia; i += 1) {
        pool.push('mafia');
      }
    } else {
      for (let i = 0; i < totalMafia; i += 1) {
        pool.push('mafia');
      }
    }
    if (config.includeSheriff) pool.push('sheriff');
    if (config.includeDoctor) pool.push('doctor');
    if (config.includeBodyguard) pool.push('bodyguard');

    if (pool.length > playingCount) {
      return {
        ok: false,
        error: 'Слишком много ролей для такого числа игроков.',
        playingCount,
        rolePool: [],
        civilianCount: 0,
        maxMafia,
      };
    }

    const civilianCount = playingCount - pool.length;
    for (let i = 0; i < civilianCount; i += 1) {
      pool.push('civilian');
    }

    return {
      ok: true,
      playingCount,
      rolePool: pool,
      civilianCount,
      maxMafia,
    };
  }

  // One Night variant: playingCount + 3 center cards
  if (playingCount < 3) {
    return {
      ok: false,
      error: `Нужно от 3 игроков (сейчас ${playingCount}).`,
      playingCount,
      rolePool: [],
      civilianCount: 0,
      maxMafia: 1,
    };
  }

  const maxMafia = Math.max(1, Math.min(2, Math.floor(playingCount / 2)));
  const poolSize = playingCount + 3;
  const pool: MafiaRoleId[] = [];
  const mafiaCount = Math.max(1, Math.min(config.oneNightMafiaCount, maxMafia));

  for (let i = 0; i < mafiaCount; i += 1) {
    pool.push('mafia');
  }
  if (config.includeOneNightSheriff) pool.push('sheriff');
  if (config.includeScout) pool.push('scout');
  if (config.includeTrickster) pool.push('trickster');
  if (config.includeInsomniac) pool.push('insomniac');

  if (pool.length > poolSize) {
    return {
      ok: false,
      error: 'Слишком много ролей для колоды «Одна ночь».',
      playingCount,
      rolePool: [],
      civilianCount: 0,
      maxMafia,
    };
  }

  const civilianCount = poolSize - pool.length;
  for (let i = 0; i < civilianCount; i += 1) {
    pool.push('civilian');
  }

  return {
    ok: true,
    playingCount,
    rolePool: pool,
    civilianCount,
    maxMafia,
  };
}

export function createMafiaGame(
  config: MafiaConfig,
  activePlayers: Player[],
  randomShuffle: <T>(items: T[]) => T[] = shuffle,
): MafiaGameState {
  const validation = validateMafiaConfig(config, activePlayers);
  if (!validation.ok) {
    throw new Error(validation.error ?? 'Invalid Mafia config');
  }

  const playing = getPlayingPlayers(activePlayers, config);
  const deck = randomShuffle(validation.rolePool);

  const normalizedConfig: MafiaConfig =
    config.variant === 'classic'
      ? { ...config, mafiaCount: Math.max(1, Math.min(config.mafiaCount, validation.maxMafia)) }
      : {
          ...config,
          oneNightMafiaCount: Math.max(1, Math.min(config.oneNightMafiaCount, validation.maxMafia)),
        };

  const players: MafiaPlayerState[] = playing.map((p, idx) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    initialRole: deck[idx],
    currentRole: deck[idx],
    alive: true,
  }));

  const centerCards =
    config.variant === 'one_night' ? deck.slice(playing.length, playing.length + 3) : [];

  return {
    config: normalizedConfig,
    phase: 'deal',
    round: 1,
    players,
    centerCards,
    dealIndex: 0,
    lastDoctorTargetId: null,
    lastMorningSummary: null,
    lastDayVerdict: null,
    winner: null,
    winnerReason: '',
    log: [],
  };
}

export function checkClassicWinner(players: MafiaPlayerState[]): {
  winner: MafiaWinner;
  reason: string;
} {
  let aliveMafia = 0;
  let aliveTown = 0;

  for (const p of players) {
    if (!p.alive) continue;
    if (isMafiaTeamRole(p.currentRole)) {
      aliveMafia += 1;
    } else {
      aliveTown += 1;
    }
  }

  if (aliveMafia === 0) {
    return { winner: 'town', reason: 'Вся мафия выбыла.' };
  }
  if (aliveMafia >= aliveTown) {
    return { winner: 'mafia', reason: 'Мафия сравнялась с мирными.' };
  }
  return { winner: null, reason: '' };
}

export function getSheriffCheckResult(targetRole: MafiaRoleId): 'mafia' | 'town' {
  return isMafiaTeamRole(targetRole) ? 'mafia' : 'town';
}

export function getDonCheckResult(targetRole: MafiaRoleId): 'sheriff' | 'not_sheriff' {
  return targetRole === 'sheriff' ? 'sheriff' : 'not_sheriff';
}

export function resolveClassicNight(
  state: MafiaGameState,
  actions: ClassicNightActions,
): MafiaGameState {
  const target = actions.mafiaTargetId
    ? state.players.find((p) => p.id === actions.mafiaTargetId && p.alive) ?? null
    : null;

  const protectedByDoctor =
    target !== null && actions.doctorHealId !== null && actions.doctorHealId === target.id;
  const protectedByGuard =
    target !== null &&
    actions.bodyguardProtectId !== null &&
    actions.bodyguardProtectId === target.id;
  const saved = target !== null && (protectedByDoctor || protectedByGuard);

  let killedId: string | null = null;
  let nextPlayers = state.players;

  if (target && !saved) {
    killedId = target.id;
    nextPlayers = state.players.map((p) =>
      p.id === target.id
        ? { ...p, alive: false, eliminatedOn: `Ночь ${state.round}` }
        : p,
    );
  }

  const detail = killedId
    ? `Выбывает: ${target?.name ?? ''}`
    : saved
      ? 'Все живы (защита)'
      : 'Все живы';

  const nextLog = [
    ...state.log,
    {
      id: createId('log'),
      label: `Ночь ${state.round}`,
      detail,
    },
  ];

  const win = checkClassicWinner(nextPlayers);

  return {
    ...state,
    players: nextPlayers,
    lastDoctorTargetId: actions.doctorHealId,
    lastMorningSummary: { killedId, saved },
    winner: win.winner,
    winnerReason: win.reason,
    phase: win.winner ? 'game_over' : 'morning',
    log: nextLog,
  };
}

export function resolveClassicDayElimination(
  state: MafiaGameState,
  eliminatedId: string | null,
): MafiaGameState {
  const target = eliminatedId
    ? state.players.find((p) => p.id === eliminatedId && p.alive) ?? null
    : null;

  const nextPlayers = target
    ? state.players.map((p) =>
        p.id === target.id
          ? { ...p, alive: false, eliminatedOn: `День ${state.round}` }
          : p,
      )
    : state.players;

  const nextLog = [
    ...state.log,
    {
      id: createId('log'),
      label: `День ${state.round}`,
      detail: target
        ? state.config.revealRoleOnElimination
          ? `Выбывает: ${target.name} (${getRoleMeta(target.currentRole).name})`
          : `Выбывает: ${target.name}`
        : 'Никто не выбыл',
    },
  ];

  const win = checkClassicWinner(nextPlayers);

  return {
    ...state,
    players: nextPlayers,
    lastDayVerdict: {
      eliminatedId: target?.id ?? null,
      role: target?.currentRole ?? null,
    },
    winner: win.winner,
    winnerReason: win.reason,
    phase: win.winner ? 'game_over' : 'day_verdict',
    log: nextLog,
  };
}

export function startNextClassicNight(state: MafiaGameState): MafiaGameState {
  return {
    ...state,
    round: state.round + 1,
    phase: 'night',
    lastMorningSummary: null,
    lastDayVerdict: null,
  };
}

export function applyOneNightScoutSwap(
  state: MafiaGameState,
  scoutId: string,
  targetId: string,
): { state: MafiaGameState; newRole: MafiaRoleId | null } {
  const scout = state.players.find((p) => p.id === scoutId);
  const target = state.players.find((p) => p.id === targetId);
  if (!scout || !target || scout.id === target.id) {
    return { state, newRole: scout?.currentRole ?? null };
  }

  const newScoutRole = target.currentRole;
  const newTargetRole = scout.currentRole;

  const nextPlayers = state.players.map((p) => {
    if (p.id === scout.id) return { ...p, currentRole: newScoutRole };
    if (p.id === target.id) return { ...p, currentRole: newTargetRole };
    return p;
  });

  return {
    state: {
      ...state,
      players: nextPlayers,
      log: [
        ...state.log,
        {
          id: createId('log'),
          label: 'Разведчик',
          detail: `${scout.name} ↔ ${target.name}`,
        },
      ],
    },
    newRole: newScoutRole,
  };
}

export function applyOneNightTricksterSwap(
  state: MafiaGameState,
  playerAId: string,
  playerBId: string,
): MafiaGameState {
  const playerA = state.players.find((p) => p.id === playerAId);
  const playerB = state.players.find((p) => p.id === playerBId);
  if (!playerA || !playerB || playerA.id === playerB.id) {
    return state;
  }

  const roleA = playerA.currentRole;
  const roleB = playerB.currentRole;

  const nextPlayers = state.players.map((p) => {
    if (p.id === playerA.id) return { ...p, currentRole: roleB };
    if (p.id === playerB.id) return { ...p, currentRole: roleA };
    return p;
  });

  return {
    ...state,
    players: nextPlayers,
    log: [
      ...state.log,
      {
        id: createId('log'),
        label: 'Фокусник',
        detail: `${playerA.name} ↔ ${playerB.name}`,
      },
    ],
  };
}

export function resolveOneNightSilentSwaps(
  game: MafiaGameState,
  scoutSwap: { scoutId: string; targetId: string } | null,
  tricksterSwap: { firstId: string; secondId: string } | null,
): MafiaGameState {
  let next = game;
  if (scoutSwap) {
    next = applyOneNightScoutSwap(next, scoutSwap.scoutId, scoutSwap.targetId).state;
  }
  if (tricksterSwap) {
    next = applyOneNightTricksterSwap(next, tricksterSwap.firstId, tricksterSwap.secondId);
  }
  return next;
}

export function resolveOneNightVote(
  state: MafiaGameState,
  eliminatedId: string | null,
): MafiaGameState {
  const target = eliminatedId
    ? state.players.find((p) => p.id === eliminatedId) ?? null
    : null;
  const hasMafiaAtTable = state.players.some((p) => p.currentRole === 'mafia');

  let winner: MafiaWinner;
  let winnerReason: string;

  if (!hasMafiaAtTable) {
    if (target === null) {
      winner = 'town_no_mafia';
      winnerReason = 'Мафии не было — победа города!';
    } else {
      winner = 'mafia';
      winnerReason = 'Мафии не было, но выбыл мирный.';
    }
  } else if (target && target.currentRole === 'mafia') {
    winner = 'town';
    winnerReason = `Мафия разоблачена: ${target.name}!`;
  } else {
    winner = 'mafia';
    winnerReason = target
      ? `${target.name} — мирный житель.`
      : 'Мафия осталась в городе.';
  }

  const nextPlayers = target
    ? state.players.map((p) =>
        p.id === target.id ? { ...p, alive: false, eliminatedOn: 'Финал' } : p,
      )
    : state.players;

  return {
    ...state,
    players: nextPlayers,
    lastDayVerdict: {
      eliminatedId: target?.id ?? null,
      role: target?.currentRole ?? null,
    },
    winner,
    winnerReason,
    phase: 'game_over',
    log: [
      ...state.log,
      {
        id: createId('log'),
        label: 'Голосование',
        detail: target
          ? `Выбывает: ${target.name} (${getRoleMeta(target.currentRole).name})`
          : 'Никто не выбыл',
      },
    ],
  };
}
