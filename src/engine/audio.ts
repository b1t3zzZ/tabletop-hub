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
  reason?: 'disabled' | 'unsupported' | 'error' | 'canceled';
}

export interface SpeakOptions {
  rate?: number;
  voiceEnabled?: boolean;
  soundEnabled?: boolean;
  fallbackCue?: SoundCue;
  timeoutMs?: number;
}

export interface VoiceStatus {
  supported: boolean;
  voiceCount: number;
  hasRussianVoice: boolean;
  voiceName: string | null;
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
let cachedVoices: SpeechSynthesisVoice[] = [];
let speechUnlocked = false;
let speakGeneration = 0;
let pendingSpeakTimer: number | null = null;
const activeUtterances = new Set<SpeechSynthesisUtterance>();
const voiceListeners = new Set<() => void>();
let voicesListenerBound = false;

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
    Boolean(window.speechSynthesis) &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) {
    cachedVoices = [];
    return cachedVoices;
  }
  try {
    const voices = window.speechSynthesis.getVoices();
    if (Array.isArray(voices)) {
      cachedVoices = voices;
    }
  } catch {
    cachedVoices = [];
  }
  return cachedVoices;
}

function bindVoicesChangedListener(): void {
  if (voicesListenerBound || !isSpeechSupported()) return;
  const synth = window.speechSynthesis;
  const handleChange = () => {
    refreshVoices();
    voiceListeners.forEach((listener) => listener());
  };
  try {
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', handleChange);
    } else {
      synth.onvoiceschanged = handleChange;
    }
    voicesListenerBound = true;
  } catch {
    // Ignore restricted WebView implementations
  }
}

export function pickRussianVoice(
  voices: SpeechSynthesisVoice[] = refreshVoices(),
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const ruVoices = voices.filter((v) => {
    const lang = (v.lang ?? '').toLowerCase().replace('_', '-');
    const name = v.name ?? '';
    return lang.startsWith('ru') || /russian|русск/i.test(name);
  });
  if (ruVoices.length === 0) return null;
  return (
    ruVoices.find((v) => v.localService) ??
    ruVoices.find((v) => v.default) ??
    ruVoices[0]
  );
}

export function getVoiceStatus(): VoiceStatus {
  if (!isSpeechSupported()) {
    return {
      supported: false,
      voiceCount: 0,
      hasRussianVoice: false,
      voiceName: null,
    };
  }
  bindVoicesChangedListener();
  const voices = refreshVoices();
  const ruVoice = pickRussianVoice(voices);
  return {
    supported: true,
    voiceCount: voices.length,
    hasRussianVoice: Boolean(ruVoice),
    voiceName: ruVoice?.name ?? null,
  };
}

export function subscribeVoiceChanges(listener: () => void): () => void {
  bindVoicesChangedListener();
  voiceListeners.add(listener);
  return () => {
    voiceListeners.delete(listener);
  };
}

function clearPendingSpeakTimer(): void {
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
}

export function unlockAudio(): void {
  getAudioContext();
  if (!isSpeechSupported()) return;
  bindVoicesChangedListener();
  refreshVoices();
  try {
    const synth = window.speechSynthesis;
    if (synth.paused && typeof synth.resume === 'function') {
      synth.resume();
    }
    if (!speechUnlocked && !synth.speaking && !synth.pending) {
      const primer = new window.SpeechSynthesisUtterance(' ');
      primer.lang = 'ru-RU';
      primer.volume = 0;
      primer.rate = 10;
      activeUtterances.add(primer);
      const cleanup = () => activeUtterances.delete(primer);
      primer.onend = cleanup;
      primer.onerror = cleanup;
      synth.speak(primer);
      speechUnlocked = true;
    }
  } catch {
    // Ignore synth unlock errors on restricted mobile WebViews
  }
}

export function stopSpeaking(): void {
  speakGeneration += 1;
  clearPendingSpeakTimer();
  activeUtterances.clear();
  if (!isSpeechSupported()) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
  } catch {
    // Ignore synth cancel errors on restricted mobile WebViews
  }
}

export function resetAudioStateForTests(): void {
  stopSpeaking();
  cachedVoices = [];
  speechUnlocked = false;
  voicesListenerBound = false;
  voiceListeners.clear();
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

  const synth = window.speechSynthesis;
  bindVoicesChangedListener();
  const myGen = ++speakGeneration;
  clearPendingSpeakTimer();

  const wasBusy = Boolean(synth.speaking || synth.pending);

  return new Promise<SpeakResult>((resolve) => {
    let settled = false;
    let utteranceRef: SpeechSynthesisUtterance | null = null;

    const finish = (result: SpeakResult, shouldFallback: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      if (utteranceRef) {
        activeUtterances.delete(utteranceRef);
      }
      if (shouldFallback && !result.spoken) {
        triggerFallback();
      }
      resolve(result);
    };

    const estimatedMs = Math.max(2500, Math.min(12000, text.length * 110 + 1800));
    const safetyTimer = window.setTimeout(() => {
      if (myGen === speakGeneration) {
        activeUtterances.clear();
        try {
          if (synth.speaking || synth.pending) {
            synth.cancel();
          }
        } catch {
          // Ignore cancel error on timeout cleanup
        }
      }
      finish({ spoken: true }, false);
    }, options.timeoutMs ?? estimatedMs);

    try {
      const utterance = new window.SpeechSynthesisUtterance(text);
      utteranceRef = utterance;
      utterance.lang = 'ru-RU';
      utterance.rate = rate;
      utterance.volume = 1;
      const ruVoice = pickRussianVoice();
      if (ruVoice) {
        try {
          utterance.voice = ruVoice;
        } catch {
          // Fall back to utterance.lang = 'ru-RU' if browser rejects voice object
        }
      }

      activeUtterances.add(utterance);
      utterance.onend = () => finish({ spoken: true }, false);
      utterance.onerror = (event: SpeechSynthesisErrorEvent | Event) => {
        const errorCode =
          event && 'error' in event && typeof event.error === 'string' ? event.error : '';
        const wasSuperseded =
          myGen !== speakGeneration ||
          ((errorCode === 'canceled' || errorCode === 'interrupted') &&
            myGen !== speakGeneration);
        if (wasSuperseded) {
          finish({ spoken: false, reason: 'canceled' }, false);
          return;
        }
        if (errorCode === 'canceled' || errorCode === 'interrupted') {
          finish({ spoken: false, reason: 'canceled' }, false);
          return;
        }
        finish({ spoken: false, reason: 'error' }, true);
      };

      const startSpeaking = () => {
        if (myGen !== speakGeneration || settled) {
          finish({ spoken: false, reason: 'canceled' }, false);
          return;
        }
        try {
          if (synth.paused && typeof synth.resume === 'function') {
            synth.resume();
          }
          speechUnlocked = true;
          synth.speak(utterance);
        } catch {
          finish({ spoken: false, reason: 'error' }, true);
        }
      };

      if (!wasBusy) {
        startSpeaking();
      } else {
        try {
          synth.cancel();
        } catch {
          // Ignore cancel errors before re-speaking
        }
        pendingSpeakTimer = window.setTimeout(() => {
          pendingSpeakTimer = null;
          startSpeaking();
        }, 60);
      }
    } catch {
      finish({ spoken: false, reason: 'error' }, true);
    }
  });
}
