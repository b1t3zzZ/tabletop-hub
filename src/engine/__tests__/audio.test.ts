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
import { ALL_VOICE_CLIP_IDS, findVoiceClipId, getVoiceClipUrl } from '../voiceClips.ts';

class MockUtterance {
  text: string;
  lang = '';
  rate = 1;
  volume = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart: ((ev: Event) => void) | null = null;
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

describe('voiceClips registry', () => {
  it('maps Mafia Classic, One Night, morning casualty prefix, and timer phrases to 24 clip IDs', () => {
    expect(ALL_VOICE_CLIP_IDS).toHaveLength(24);
    expect(findVoiceClipId('Город засыпает. Голосовой ведущий готов.')).toBe('test_voice');
    expect(findVoiceClipId('Просыпается Мафия. Выберите цель.')).toBe('wake_mafia_classic');
    expect(findVoiceClipId('Просыпается Разведчик.')).toBe('wake_scout');
    expect(findVoiceClipId('Наступает утро. Город потерял игрока Папа.')).toBe('morning_casualty');
    expect(findVoiceClipId('Время вышло.')).toBe('timer_done');
    expect(findVoiceClipId('Произвольная неизвестная фраза')).toBeNull();
    expect(getVoiceClipUrl('test_voice')).toContain('audio/ru/test_voice.mp3');
  });
});

describe('audio engine', () => {
  const originalSpeech = window.speechSynthesis;
  const originalUtterance = window.SpeechSynthesisUtterance;
  const originalAudio = window.Audio;
  const originalAudioContext = (window as Window & { AudioContext?: typeof AudioContext })
    .AudioContext;
  const originalFetch = globalThis.fetch;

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
    Object.defineProperty(window, 'Audio', {
      configurable: true,
      value: originalAudio,
    });
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: originalAudioContext,
    });
    globalThis.fetch = originalFetch;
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

  it('plays bundled Russian MP3 clip via HTMLAudioElement even when speechSynthesis is missing', async () => {
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: undefined,
    });

    let lastAudio: MockAudio | null = null;
    class MockAudio {
      src = '';
      volume = 1;
      playbackRate = 1;
      currentTime = 0;
      preload = '';
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      setAttribute = vi.fn();
      pause = vi.fn();
      play = vi.fn(() => {
        setTimeout(() => this.onended?.(), 50);
        return Promise.resolve();
      });
      constructor() {
        lastAudio = this;
      }
    }
    Object.defineProperty(window, 'Audio', {
      configurable: true,
      value: MockAudio,
    });

    const promise = speak('Город засыпает. Голосовой ведущий готов.', { rate: 1.1 });
    expect(lastAudio).not.toBeNull();
    expect(lastAudio!.src).toContain('audio/ru/test_voice.mp3');
    expect(lastAudio!.playbackRate).toBe(1.1);

    await vi.advanceTimersByTimeAsync(60);
    expect(await promise).toEqual({ spoken: true, engine: 'clip' });
  });

  it('falls back to Web Audio decodeAudioData when HTMLAudioElement.play rejects', async () => {
    class RejectingAudio {
      src = '';
      volume = 1;
      playbackRate = 1;
      currentTime = 0;
      preload = '';
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      setAttribute = vi.fn();
      pause = vi.fn();
      play = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    }
    Object.defineProperty(window, 'Audio', {
      configurable: true,
      value: RejectingAudio,
    });

    const mockStart = vi.fn();
    class MockAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = vi.fn(() => Promise.resolve());
      decodeAudioData = vi.fn(async () => ({ duration: 1.2 }));
      createBufferSource = vi.fn(() => {
        const src = {
          buffer: null,
          playbackRate: { value: 1 },
          connect: vi.fn(),
          start: () => {
            mockStart();
            setTimeout(() => src.onended?.(), 40);
          },
          stop: vi.fn(),
          onended: null as (() => void) | null,
        };
        return src;
      });
    }
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: MockAudioContext,
    });
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    })) as unknown as typeof fetch;

    const promise = speak('Время вышло.');
    await vi.advanceTimersByTimeAsync(100);
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(await promise).toEqual({ spoken: true, engine: 'clip' });
  });

  it('handles disabled or unsupported SpeechSynthesis gracefully without throwing', async () => {
    const disabled = await speak('Произвольный текст', { voiceEnabled: false });
    expect(disabled).toEqual({ spoken: false, reason: 'disabled' });

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: undefined,
    });
    const unsupported = await speak('Произвольный текст', { voiceEnabled: true });
    expect(unsupported).toEqual({ spoken: false, reason: 'unsupported' });
    expect(getVoiceStatus().supported).toBe(false);
  });

  it('reports error on timeout if speechSynthesis never fires onstart, and spoken:true if it started', async () => {
    const spoken: MockUtterance[] = [];
    const mockSpeak = vi.fn((utt: MockUtterance) => {
      spoken.push(utt);
    });
    const mockCancel = vi.fn();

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
        resume: vi.fn(),
        getVoices: () => [makeVoice('Milena', 'ru-RU', true, true)],
        addEventListener: vi.fn(),
      },
    });

    // Case 1: never starts -> honest error
    const silentPromise = speak('Произвольный текст', { timeoutMs: 500, preferClip: false });
    expect(mockCancel).not.toHaveBeenCalled();
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(await silentPromise).toEqual({ spoken: false, reason: 'error' });

    // Case 2: onstart fires, then hangs -> resolves spoken:true
    const startedPromise = speak('Другой текст', { timeoutMs: 500, preferClip: false });
    spoken[1].onstart?.(new Event('start'));
    await vi.advanceTimersByTimeAsync(600);
    expect(await startedPromise).toEqual({ spoken: true, engine: 'speech' });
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

    const promise = speak('Просыпается Мафия', { timeoutMs: 1000, preferClip: false });
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockSpeak).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(65);
    expect(mockResume).toHaveBeenCalledTimes(1);
    expect(mockSpeak).toHaveBeenCalledTimes(1);

    const utt = mockSpeak.mock.calls[0][0] as MockUtterance;
    utt.onend?.(new Event('end'));
    expect(await promise).toEqual({ spoken: true, engine: 'speech' });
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

  it('ignores canceled error from superseded utterances and runs unlockAudio safely', async () => {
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
    const p1 = speak('Фраза 1', { preferClip: false });
    const p2 = speak('Фраза 2', { preferClip: false });
    const first = spoken[0];
    const second = spoken[1];

    const cancelEvent = Object.assign(new Event('error'), { error: 'canceled' });
    first.onerror?.(cancelEvent);
    expect(await p1).toEqual({ spoken: false, reason: 'canceled' });

    second.onend?.(new Event('end'));
    expect(await p2).toEqual({ spoken: true, engine: 'speech' });

    stopSpeaking();
  });
});
