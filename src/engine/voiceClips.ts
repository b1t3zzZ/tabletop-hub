export type VoiceClipId =
  | 'test_voice'
  | 'night_intro'
  | 'wake_mafia_classic'
  | 'sleep_mafia'
  | 'wake_don'
  | 'sleep_don'
  | 'wake_sheriff_classic'
  | 'sleep_sheriff'
  | 'wake_doctor'
  | 'sleep_doctor'
  | 'wake_bodyguard'
  | 'sleep_bodyguard'
  | 'wake_mafia_on'
  | 'wake_scout'
  | 'sleep_scout'
  | 'wake_trickster'
  | 'sleep_trickster'
  | 'wake_sheriff_on'
  | 'wake_insomniac'
  | 'sleep_insomniac'
  | 'morning_open_eyes'
  | 'morning_all_alive'
  | 'morning_casualty'
  | 'timer_done';

export const VOICE_CLIP_TEXT_MAP: Record<string, VoiceClipId> = {
  'Город засыпает. Голосовой ведущий готов.': 'test_voice',
  'Город засыпает. Все закрывают глаза.': 'night_intro',
  'Просыпается Мафия. Выберите цель.': 'wake_mafia_classic',
  'Мафия засыпает.': 'sleep_mafia',
  'Просыпается Дон. Кого проверить на Шерифа?': 'wake_don',
  'Дон засыпает.': 'sleep_don',
  'Просыпается Шериф. Кого проверить?': 'wake_sheriff_classic',
  'Шериф засыпает.': 'sleep_sheriff',
  'Просыпается Доктор. Кого вылечить?': 'wake_doctor',
  'Доктор засыпает.': 'sleep_doctor',
  'Просыпается Телохранитель. Кого защитить?': 'wake_bodyguard',
  'Телохранитель засыпает.': 'sleep_bodyguard',
  'Просыпается Мафия.': 'wake_mafia_on',
  'Просыпается Разведчик.': 'wake_scout',
  'Разведчик засыпает.': 'sleep_scout',
  'Просыпается Фокусник.': 'wake_trickster',
  'Фокусник засыпает.': 'sleep_trickster',
  'Просыпается Шериф.': 'wake_sheriff_on',
  'Просыпается Полуночник.': 'wake_insomniac',
  'Полуночник засыпает.': 'sleep_insomniac',
  'Наступает утро. Все открывают глаза.': 'morning_open_eyes',
  'Наступает утро. Этой ночью все выжили.': 'morning_all_alive',
  'Наступает утро. Этой ночью город потерял игрока.': 'morning_casualty',
  'Время вышло.': 'timer_done',
};

export const ALL_VOICE_CLIP_IDS: readonly VoiceClipId[] = [
  'test_voice',
  'night_intro',
  'wake_mafia_classic',
  'sleep_mafia',
  'wake_don',
  'sleep_don',
  'wake_sheriff_classic',
  'sleep_sheriff',
  'wake_doctor',
  'sleep_doctor',
  'wake_bodyguard',
  'sleep_bodyguard',
  'wake_mafia_on',
  'wake_scout',
  'sleep_scout',
  'wake_trickster',
  'sleep_trickster',
  'wake_sheriff_on',
  'wake_insomniac',
  'sleep_insomniac',
  'morning_open_eyes',
  'morning_all_alive',
  'morning_casualty',
  'timer_done',
];

export function findVoiceClipId(text: string): VoiceClipId | null {
  const trimmed = text.trim();
  const exact = VOICE_CLIP_TEXT_MAP[trimmed];
  if (exact) return exact;
  if (trimmed.startsWith('Наступает утро. Город потерял игрока')) {
    return 'morning_casualty';
  }
  return null;
}

export function getVoiceClipUrl(clipId: VoiceClipId): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/ru/${clipId}.mp3`;
}
