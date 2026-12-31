import type { MafiaRoleId } from './types.ts';

export interface MafiaRoleMeta {
  id: MafiaRoleId;
  name: string;
  team: 'mafia' | 'town';
  shortHint: string;
  accent: 'mafia' | 'sheriff' | 'doctor' | 'special' | 'town';
}

export const MAFIA_ROLES: Record<MafiaRoleId, MafiaRoleMeta> = {
  civilian: {
    id: 'civilian',
    name: 'Мирный житель',
    team: 'town',
    shortHint: 'Вычислите мафию на дневном обсуждении.',
    accent: 'town',
  },
  mafia: {
    id: 'mafia',
    name: 'Мафия',
    team: 'mafia',
    shortHint: 'Ночью выбирайте цель вместе с командой.',
    accent: 'mafia',
  },
  don: {
    id: 'don',
    name: 'Дон Мафии',
    team: 'mafia',
    shortHint: 'Глава мафии. Ночью ищет Шерифа.',
    accent: 'mafia',
  },
  sheriff: {
    id: 'sheriff',
    name: 'Шериф',
    team: 'town',
    shortHint: 'Ночью проверяет одного игрока.',
    accent: 'sheriff',
  },
  doctor: {
    id: 'doctor',
    name: 'Доктор',
    team: 'town',
    shortHint: 'Ночью лечит одного игрока. Нельзя дважды подряд.',
    accent: 'doctor',
  },
  bodyguard: {
    id: 'bodyguard',
    name: 'Телохранитель',
    team: 'town',
    shortHint: 'Ночью защищает одного игрока от атаки.',
    accent: 'doctor',
  },
  scout: {
    id: 'scout',
    name: 'Разведчик',
    team: 'town',
    shortHint: 'Меняется картой с любым другим игроком.',
    accent: 'special',
  },
  trickster: {
    id: 'trickster',
    name: 'Фокусник',
    team: 'town',
    shortHint: 'Втайне меняет карты двух других игроков.',
    accent: 'special',
  },
  insomniac: {
    id: 'insomniac',
    name: 'Полуночник',
    team: 'town',
    shortHint: 'Последним смотрит свою итоговую карту.',
    accent: 'special',
  },
};

export function getRoleMeta(roleId: MafiaRoleId): MafiaRoleMeta {
  return MAFIA_ROLES[roleId];
}

export function isMafiaTeamRole(roleId: MafiaRoleId): boolean {
  return roleId === 'mafia' || roleId === 'don';
}
