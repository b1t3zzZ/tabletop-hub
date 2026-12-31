import type { GameDefinition } from '../../core/types.ts';

export const MAFIA_GAME: GameDefinition = {
  id: 'mafia',
  title: 'Мафия',
  subtitle: 'Классика и «Одна ночь»',
  description: '',
  theme: 'mafia',
  minPlayers: 3,
  recommendedMaxPlayers: 6,
  durationLabel: '10–30 мин',
  tags: ['Авто-ведущий', 'Живой ведущий', 'Шериф · Доктор'],
  status: 'ready',
  highlights: [
    'Мафия, Шериф, Доктор, Дон и Телохранитель.',
    'Классика и быстрая «Одна ночь» на 3–4 игроков.',
    'Голосовой, тихий или живой ведущий.',
    'Живое и тайное голосование внутри игры.',
  ],
};
