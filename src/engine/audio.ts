import { readStorage, STORAGE_KEYS, writeStorage } from '../core/storage.ts';

export type SoundCue =
  | 'tap'
  | 'tick'
  | 'timer_warn'
  | 'timer_done'
  | 'night'
  | 'morning'
  | 'vote_cast'
  | 'reveal';

export interface AudioSettings {
  soundEnabled: boolean;
  voiceEnabled: boolean;
  speechRate: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  soundEnabled: true,
  voiceEnabled: true,
  speechRate: 0.95,
};

export interface SpeakResult {
  spoken: boolean;
  reason?: 'disabled' | 'unsupported' | 'error';
}

export interface SpeakOptions {
  rate?: number;
  voiceEnabled?: boolean;
  soundEnabled?: boolean;
  fallbackCue?: SoundCue;
  timeoutMs?: number;
}

function isValidAudioSettings(value: unknown): value is AudioSettings {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.soundEnabled === 'boolean' &&
    typeof v.voiceEnabled === 'boolean' &&
    typeof v.speechRate === 'number' &&
    Number.isFinite(v.speechRate) &&
    v.speechRate >= 0.7 &&
    v.speechRate <= 1.4
  );
}

export function loadAudioSettings(): AudioSettings {
  return readStorage<AudioSettings>(
    STORAGE_KEYS.audio,
    DEFAULT_AUDIO_SETTINGS,
    isValidAudioSettings,
  );
}

export function saveAudioSettings(settings: AudioSettings): boolean {
  return writeStorage(STORAGE_KEYS.audio, settings);
}

type AudioContextCtor = typeof AudioContext;

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    let ctx = sharedCtx;
    if (!ctx || ctx.state === 'closed') {
      ctx = new Ctor();
      sharedCtx = ctx;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

interface ToneSpec {
  freq: number;
  duration: number;
  delay?: number;
  gain?: number;
  type?: OscillatorType;
}

const CUE_PATTERNS: Record<SoundCue, ToneSpec[]> = {
  tap: [{ freq: 440, duration: 0.055, gain: 0.05, type: 'sine' }],
  tick: [{ freq: 620, duration: 0.045, gain: 0.04, type: 'triangle' }],
  reveal: [
    { freq: 392, duration: 0.09, gain: 0.06, type: 'sine' },
    { freq: 523.25, duration: 0.14, delay: 0.065, gain: 0.065, type: 'sine' },
  ],
  vote_cast: [
    { freq: 349.23, duration: 0.09, gain: 0.065, type: 'triangle' },
    { freq: 440, duration: 0.12, delay: 0.075, gain: 0.055, type: 'sine' },
  ],
  timer_warn: [
    { freq: 523.25, duration: 0.12, gain: 0.08, type: 'sine' },
    { freq: 523.25, duration: 0.14, delay: 0.18, gain: 0.08, type: 'sine' },
  ],
  timer_done: [
    { freq: 587.33, duration: 0.24, gain: 0.095, type: 'sine' },
    { freq: 440, duration: 0.26, delay: 0.22, gain: 0.095, type: 'sine' },
    { freq: 392, duration: 0.42, delay: 0.46, gain: 0.1, type: 'sine' },
  ],
  night: [
    { freq: 293.66, duration: 0.34, gain: 0.08, type: 'sine' },
    { freq: 220, duration: 0.5, delay: 0.24, gain: 0.085, type: 'sine' },
  ],
  morning: [
    { freq: 392, duration: 0.22, gain: 0.075, type: 'sine' },
    { freq: 493.88, duration: 0.22, delay: 0.16, gain: 0.075, type: 'sine' },
    { freq: 587.33, duration: 0.36, delay: 0.32, gain: 0.085, type: 'sine' },
  ],
};

export function playSound(cue: SoundCue, soundEnabled = true): boolean {
  if (!soundEnabled) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const notes = CUE_PATTERNS[cue];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? 'sine';
      osc.frequency.setValueAtTime(note.freq, now + (note.delay ?? 0));

      const start = now + (note.delay ?? 0);
      const peak = note.gain ?? 0.06;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + note.duration + 0.03);
    }
    return true;
  } catch {
    return false;
  }
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickRussianVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    const ruVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ru'));
    if (ruVoices.length === 0) return null;
    return ruVoices.find((v) => v.localService) ?? ruVoices[0];
  } catch {
    return null;
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synth cancel errors on restricted mobile WebViews
  }
}

export function speak(text: string, options: SpeakOptions = {}): Promise<SpeakResult> {
  const voiceEnabled = options.voiceEnabled ?? true;
  const soundEnabled = options.soundEnabled ?? true;
  const rate = options.rate ?? DEFAULT_AUDIO_SETTINGS.speechRate;
  const fallbackCue = options.fallbackCue;

  const triggerFallback = () => {
    if (fallbackCue && soundEnabled) {
      playSound(fallbackCue, true);
    }
  };

  if (!voiceEnabled) {
    triggerFallback();
    return Promise.resolve({ spoken: false, reason: 'disabled' });
  }

  if (!isSpeechSupported()) {
    triggerFallback();
    return Promise.resolve({ spoken: false, reason: 'unsupported' });
  }

  return new Promise<SpeakResult>((resolve) => {
    let settled = false;
    const finish = (result: SpeakResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!result.spoken) {
        triggerFallback();
      }
      resolve(result);
    };

    const estimatedMs = Math.max(2500, Math.min(12000, text.length * 110 + 1800));
    const timer = window.setTimeout(() => {
      stopSpeaking();
      finish({ spoken: true });
    }, options.timeoutMs ?? estimatedMs);

    try {
      stopSpeaking();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = 'ru-RU';
      utterance.rate = rate;
      const ruVoice = pickRussianVoice();
      if (ruVoice) {
        utterance.voice = ruVoice;
      }
      utterance.onend = () => finish({ spoken: true });
      utterance.onerror = () => finish({ spoken: false, reason: 'error' });
      window.speechSynthesis.speak(utterance);
    } catch {
      finish({ spoken: false, reason: 'error' });
    }
  });
}
