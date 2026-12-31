import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  playSound,
  saveAudioSettings,
  speak,
} from '../audio.ts';

describe('audio engine', () => {
  const originalSpeech = window.speechSynthesis;
  const originalUtterance = window.SpeechSynthesisUtterance;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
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
  });

  it('resolves via safety timeout if SpeechSynthesis never fires onend', async () => {
    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    const mockSpeak = vi.fn();
    const mockCancel = vi.fn();
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: MockUtterance,
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: mockSpeak,
        cancel: mockCancel,
        getVoices: () => [],
      },
    });

    const promise = speak('Город засыпает', { timeoutMs: 500 });
    expect(mockSpeak).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(600);
    const res = await promise;
    expect(res).toEqual({ spoken: true });
  });
});
