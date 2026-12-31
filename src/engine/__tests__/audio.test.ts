import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_AUDIO_SETTINGS,
  getVoiceStatus,
  loadAudioSettings,
  pickRussianVoice,
  playSound,
  resetAudioStateForTests,
  saveAudioSettings,
  speak,
  stopSpeaking,
  unlockAudio,
} from '../audio.ts';

class MockUtterance {
  text: string;
  lang = '';
  rate = 1;
  volume = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function makeVoice(
  name: string,
  lang: string,
  localService = false,
  isDefault = false,
): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: isDefault,
    voiceURI: name,
  };
}

describe('audio engine', () => {
  const originalSpeech = window.speechSynthesis;
  const originalUtterance = window.SpeechSynthesisUtterance;

  beforeEach(() => {
    vi.useFakeTimers();
    resetAudioStateForTests();
  });

  afterEach(() => {
    resetAudioStateForTests();
    vi.useRealTimers();
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: originalSpeech,
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: originalUtterance,
    });
  });

  it('persists valid audio settings and recovers from invalid stored data', () => {
    expect(loadAudioSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
    saveAudioSettings({ soundEnabled: false, voiceEnabled: true, speechRate: 1.1 });
    expect(loadAudioSettings()).toEqual({
      soundEnabled: false,
      voiceEnabled: true,
      speechRate: 1.1,
    });

    window.localStorage.setItem('tabletop_hub:audio:v1', JSON.stringify({ speechRate: 99 }));
    expect(loadAudioSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('returns false cleanly when muted or AudioContext is unavailable', () => {
    expect(playSound('tap', false)).toBe(false);
    expect(playSound('tap', true)).toBe(false); // jsdom has no AudioContext
  });

  it('handles disabled or unsupported SpeechSynthesis gracefully without throwing', async () => {
    const disabled = await speak('Тест', { voiceEnabled: false });
    expect(disabled).toEqual({ spoken: false, reason: 'disabled' });

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: undefined,
    });
    const unsupported = await speak('Тест', { voiceEnabled: true });
    expect(unsupported).toEqual({ spoken: false, reason: 'unsupported' });
    expect(getVoiceStatus().supported).toBe(false);
  });

  it('speaks synchronously without cancel() when synth is idle and respects safety timeout', async () => {
    const mockSpeak = vi.fn();
    const mockCancel = vi.fn();
    const mockResume = vi.fn();

    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: MockUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speaking: false,
        pending: false,
        paused: false,
        speak: mockSpeak,
        cancel: mockCancel,
        resume: mockResume,
        getVoices: () => [makeVoice('Milena', 'ru-RU', true, true)],
        addEventListener: vi.fn(),
      },
    });

    const promise = speak('Город засыпает', { timeoutMs: 500 });
    expect(mockCancel).not.toHaveBeenCalled();
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    expect(mockSpeak.mock.calls[0][0].lang).toBe('ru-RU');
    expect(mockSpeak.mock.calls[0][0].voice?.name).toBe('Milena');

    await vi.advanceTimersByTimeAsync(600);
    expect(await promise).toEqual({ spoken: true });
  });

  it('cancels and waits 60ms before speaking when synth is busy, and resumes when paused', async () => {
    const mockSpeak = vi.fn();
    const mockCancel = vi.fn();
    const mockResume = vi.fn();

    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: MockUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speaking: true,
        pending: false,
        paused: true,
        speak: mockSpeak,
        cancel: mockCancel,
        resume: mockResume,
        getVoices: () => [],
        addEventListener: vi.fn(),
      },
    });

    const promise = speak('Просыпается Мафия', { timeoutMs: 1000 });
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockSpeak).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(65);
    expect(mockResume).toHaveBeenCalledTimes(1);
    expect(mockSpeak).toHaveBeenCalledTimes(1);

    const utt = mockSpeak.mock.calls[0][0] as MockUtterance;
    utt.onend?.(new Event('end'));
    expect(await promise).toEqual({ spoken: true });
  });

  it('selects local Russian voice (including ru_RU) and exposes voice status', () => {
    const voices = [
      makeVoice('Samantha', 'en-US', true, true),
      makeVoice('Google русский', 'ru_RU', false, false),
      makeVoice('Milena', 'ru-RU', true, false),
    ];
    expect(pickRussianVoice(voices)?.name).toBe('Milena');

    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: MockUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speaking: false,
        pending: false,
        paused: false,
        speak: vi.fn(),
        cancel: vi.fn(),
        resume: vi.fn(),
        getVoices: () => voices,
        addEventListener: vi.fn(),
      },
    });

    expect(getVoiceStatus()).toEqual({
      supported: true,
      voiceCount: 3,
      hasRussianVoice: true,
      voiceName: 'Milena',
    });
  });

  it('ignores canceled error from superseded utterances and primes safely via unlockAudio()', async () => {
    const spoken: MockUtterance[] = [];
    const mockSpeak = vi.fn((utt: MockUtterance) => {
      spoken.push(utt);
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: MockUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speaking: false,
        pending: false,
        paused: false,
        speak: mockSpeak,
        cancel: vi.fn(),
        resume: vi.fn(),
        getVoices: () => [],
        addEventListener: vi.fn(),
      },
    });

    unlockAudio();
    expect(spoken).toHaveLength(1);
    expect(spoken[0].volume).toBe(0);

    const p1 = speak('Фраза 1');
    const p2 = speak('Фраза 2');
    const first = spoken[1];
    const second = spoken[2];

    const cancelEvent = Object.assign(new Event('error'), { error: 'canceled' });
    first.onerror?.(cancelEvent);
    expect(await p1).toEqual({ spoken: false, reason: 'canceled' });

    second.onend?.(new Event('end'));
    expect(await p2).toEqual({ spoken: true });

    stopSpeaking();
  });
});
