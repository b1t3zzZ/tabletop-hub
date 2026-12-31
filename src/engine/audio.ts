import { readStorage, STORAGE_KEYS, writeStorage } from '../core/storage.ts';
import { findVoiceClipId, getVoiceClipUrl } from './voiceClips.ts';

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
  engine?: 'clip' | 'speech';
  reason?: 'disabled' | 'unsupported' | 'error' | 'canceled';
}

export interface SpeakOptions {
  rate?: number;
  voiceEnabled?: boolean;
  soundEnabled?: boolean;
  fallbackCue?: SoundCue;
  timeoutMs?: number;
  preferClip?: boolean;
}

export interface VoiceStatus {
  supported: boolean;
  voiceCount: number;
  hasRussianVoice: boolean;
  voiceName: string | null;
}

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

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
let sharedClipAudio: HTMLAudioElement | null = null;
let clipAudioUnlocked = false;
let clipAudioPlaying = false;
let activeBufferSource: AudioBufferSourceNode | null = null;
const decodedClipCache = new Map<string, AudioBuffer>();

let cachedVoices: SpeechSynthesisVoice[] = [];
let speakGeneration = 0;
let pendingSpeakTimer: number | null = null;
const activeUtterances = new Set<SpeechSynthesisUtterance>();
const voiceListeners = new Set<() => void>();
let voicesListenerBound = false;

function enablePlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore unsupported audioSession API
  }
}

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

function getSharedClipAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof window.Audio !== 'function') {
    return null;
  }
  if (!sharedClipAudio) {
    try {
      const el = new window.Audio();
      el.preload = 'auto';
      el.setAttribute?.('playsinline', 'true');
      el.setAttribute?.('webkit-playsinline', 'true');
      sharedClipAudio = el;
    } catch {
      return null;
    }
  }
  return sharedClipAudio;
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
  enablePlaybackAudioSession();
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

function stopClipPlayback(): void {
  clipAudioPlaying = false;
  if (sharedClipAudio) {
    try {
      sharedClipAudio.onended = null;
      sharedClipAudio.onerror = null;
      sharedClipAudio.pause();
    } catch {
      // Ignore pause errors in jsdom / restricted WebViews
    }
  }
  if (activeBufferSource) {
    try {
      activeBufferSource.onended = null;
      activeBufferSource.stop();
    } catch {
      // Already stopped
    }
    activeBufferSource = null;
  }
}

export function unlockAudio(): void {
  enablePlaybackAudioSession();
  getAudioContext();

  const el = getSharedClipAudio();
  if (el && !clipAudioUnlocked && !clipAudioPlaying) {
    try {
      el.onended = null;
      el.onerror = null;
      el.src = SILENT_WAV_DATA_URI;
      el.volume = 0;
      const playRes = el.play();
      if (playRes && typeof playRes.then === 'function') {
        void playRes
          .then(() => {
            clipAudioUnlocked = true;
          })
          .catch(() => {});
      }
    } catch {
      // Ignore unlock failures on restricted browsers
    }
  }

  if (isSpeechSupported()) {
    bindVoicesChangedListener();
    refreshVoices();
    try {
      const synth = window.speechSynthesis;
      if (synth.paused && typeof synth.resume === 'function') {
        synth.resume();
      }
    } catch {
      // Ignore resume errors
    }
  }
}

export function installAutoAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};
  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    window.removeEventListener('pointerdown', onFirstGesture);
    window.removeEventListener('touchstart', onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
  };
  const onFirstGesture = () => {
    unlockAudio();
    cleanup();
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('touchstart', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true });
  return cleanup;
}

export function stopSpeaking(): void {
  speakGeneration += 1;
  clearPendingSpeakTimer();
  stopClipPlayback();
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
  sharedClipAudio = null;
  clipAudioUnlocked = false;
  clipAudioPlaying = false;
  decodedClipCache.clear();
  voicesListenerBound = false;
  voiceListeners.clear();
}

function tryPlayWithSpeechSynthesis(
  text: string,
  rate: number,
  myGen: number,
  timeoutMs: number | undefined,
  onDone: (result: SpeakResult, shouldFallback: boolean) => void,
): void {
  if (!isSpeechSupported()) {
    onDone({ spoken: false, reason: 'unsupported' }, true);
    return;
  }

  const synth = window.speechSynthesis;
  bindVoicesChangedListener();
  const wasBusy = Boolean(synth.speaking || synth.pending);

  let settled = false;
  let started = false;
  let utteranceRef: SpeechSynthesisUtterance | null = null;

  const finish = (result: SpeakResult, shouldFallback: boolean) => {
    if (settled) return;
    settled = true;
    window.clearTimeout(safetyTimer);
    if (utteranceRef) {
      activeUtterances.delete(utteranceRef);
    }
    onDone(result, shouldFallback);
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
    // Only report spoken:true on timeout if speech actually started firing onstart!
    if (started) {
      finish({ spoken: true, engine: 'speech' }, false);
    } else {
      finish({ spoken: false, reason: 'error' }, true);
    }
  }, timeoutMs ?? estimatedMs);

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
    utterance.onstart = () => {
      started = true;
    };
    utterance.onend = () => finish({ spoken: true, engine: 'speech' }, false);
    utterance.onerror = (event: SpeechSynthesisErrorEvent | Event) => {
      const errorCode =
        event && 'error' in event && typeof event.error === 'string' ? event.error : '';
      if (myGen !== speakGeneration || errorCode === 'canceled' || errorCode === 'interrupted') {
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
}

async function tryPlayClipViaWebAudio(
  clipUrl: string,
  rate: number,
  myGen: number,
): Promise<'played' | 'canceled' | 'failed'> {
  const ctx = getAudioContext();
  if (!ctx || typeof ctx.decodeAudioData !== 'function' || typeof fetch !== 'function') {
    return 'failed';
  }

  try {
    let buffer = decodedClipCache.get(clipUrl) ?? null;
    if (!buffer) {
      const res = await fetch(clipUrl);
      if (!res.ok) return 'failed';
      const arr = await res.arrayBuffer();
      buffer = await ctx.decodeAudioData(arr);
      decodedClipCache.set(clipUrl, buffer);
    }
    if (myGen !== speakGeneration) {
      return 'canceled';
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    return await new Promise<'played' | 'canceled' | 'failed'>((resolve) => {
      try {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = Math.max(0.7, Math.min(1.4, rate));
        source.connect(ctx.destination);
        activeBufferSource = source;

        const maxMs = Math.max(2500, Math.ceil((buffer.duration / Math.max(0.7, rate)) * 1000) + 1200);
        const timer = window.setTimeout(() => {
          if (activeBufferSource === source) {
            activeBufferSource = null;
          }
          resolve(myGen === speakGeneration ? 'played' : 'canceled');
        }, maxMs);

        source.onended = () => {
          window.clearTimeout(timer);
          if (activeBufferSource === source) {
            activeBufferSource = null;
          }
          resolve(myGen === speakGeneration ? 'played' : 'canceled');
        };
        source.start(0);
      } catch {
        resolve('failed');
      }
    });
  } catch {
    return 'failed';
  }
}

export function speak(text: string, options: SpeakOptions = {}): Promise<SpeakResult> {
  const voiceEnabled = options.voiceEnabled ?? true;
  const soundEnabled = options.soundEnabled ?? true;
  const rate = options.rate ?? DEFAULT_AUDIO_SETTINGS.speechRate;
  const fallbackCue = options.fallbackCue;
  const preferClip = options.preferClip ?? true;

  const triggerFallback = () => {
    if (fallbackCue && soundEnabled) {
      playSound(fallbackCue, true);
    }
  };

  if (!voiceEnabled) {
    triggerFallback();
    return Promise.resolve({ spoken: false, reason: 'disabled' });
  }

  enablePlaybackAudioSession();
  const myGen = ++speakGeneration;
  clearPendingSpeakTimer();
  stopClipPlayback();

  const clipId = preferClip ? findVoiceClipId(text) : null;

  return new Promise<SpeakResult>((resolve) => {
    let resolved = false;
    const done = (result: SpeakResult, shouldFallback: boolean) => {
      if (resolved) return;
      resolved = true;
      if (shouldFallback && !result.spoken) {
        triggerFallback();
      }
      resolve(result);
    };

    const runSpeechFallback = () => {
      if (myGen !== speakGeneration) {
        done({ spoken: false, reason: 'canceled' }, false);
        return;
      }
      tryPlayWithSpeechSynthesis(text, rate, myGen, options.timeoutMs, done);
    };

    if (!clipId) {
      runSpeechFallback();
      return;
    }

    const clipUrl = getVoiceClipUrl(clipId);
    const runWebAudioFallback = () => {
      if (myGen !== speakGeneration) {
        done({ spoken: false, reason: 'canceled' }, false);
        return;
      }
      void tryPlayClipViaWebAudio(clipUrl, rate, myGen).then((status) => {
        if (status === 'played') {
          done({ spoken: true, engine: 'clip' }, false);
        } else if (status === 'canceled' || myGen !== speakGeneration) {
          done({ spoken: false, reason: 'canceled' }, false);
        } else {
          runSpeechFallback();
        }
      });
    };

    const el = getSharedClipAudio();
    if (!el) {
      runWebAudioFallback();
      return;
    }

    let clipSettled = false;
    const settleClip = (outcome: 'played' | 'canceled' | 'failed') => {
      if (clipSettled) return;
      clipSettled = true;
      window.clearTimeout(clipTimer);
      if (sharedClipAudio === el) {
        el.onended = null;
        el.onerror = null;
      }
      clipAudioPlaying = false;
      if (outcome === 'played') {
        clipAudioUnlocked = true;
        done({ spoken: true, engine: 'clip' }, false);
      } else if (outcome === 'canceled' || myGen !== speakGeneration) {
        done({ spoken: false, reason: 'canceled' }, false);
      } else {
        runWebAudioFallback();
      }
    };

    const clipTimer = window.setTimeout(() => {
      settleClip('failed');
    }, options.timeoutMs ?? 8000);

    try {
      el.onended = () => settleClip('played');
      el.onerror = () => settleClip('failed');
      el.src = clipUrl;
      el.volume = 1;
      el.playbackRate = Math.max(0.7, Math.min(1.4, rate));
      try {
        el.currentTime = 0;
      } catch {
        // Ignore currentTime before metadata load
      }
      clipAudioPlaying = true;
      const playRes = el.play();
      if (!playRes || typeof playRes.then !== 'function') {
        settleClip('failed');
        return;
      }
      void playRes.catch(() => {
        settleClip('failed');
      });
    } catch {
      settleClip('failed');
    }
  });
}
