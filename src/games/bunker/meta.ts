import type { GameDefinition } from '../../core/types.ts';

export const BUNKER_GAME: GameDefinition = {
  id: 'bunker',
  title: 'Бункер',
  subtitle: 'Семейный выживач',
  description: '',
  theme: 'bunker',
  minPlayers: 3,
  recommendedMaxPlayers: 6,
  durationLabel: '25–50 мин',
  tags: ['7 характеристик', 'Карты действий'],
  status: 'planned',
  stageLabel: 'Скоро',
  highlights: [
    'Катастрофы, условия бункера и 7 характеристик.',
    'Общий стол и личная карточка за шторкой.',
    'Карты действий и иммунитет на голосовании.',
  ],
};
