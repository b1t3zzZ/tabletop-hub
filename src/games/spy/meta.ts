import type { GameDefinition } from '../../core/types.ts';

export const SPY_GAME: GameDefinition = {
  id: 'spy',
  title: 'Шпион',
  subtitle: 'Найди чужака',
  description: '',
  theme: 'spy',
  minPlayers: 3,
  recommendedMaxPlayers: 6,
  durationLabel: '5–15 мин',
  tags: ['46 локаций', 'Роли и шпион'],
  status: 'ready',
  highlights: [
    '46 семейных локаций в 4 наборах с ролями.',
    'Раздача карт за шторкой и быстрое подглядывание.',
    'Зачёркивание локаций, голосование и последний шанс шпиона.',
  ],
};
