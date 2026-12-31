import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  isSpeechSupported,
  loadAudioSettings,
  playSound,
  saveAudioSettings,
  speak,
  stopSpeaking,
} from './audio.ts';
import type { AudioSettings, SoundCue, SpeakResult } from './audio.ts';

interface AudioContextValue {
  settings: AudioSettings;
  speechSupported: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  setSpeechRate: (rate: number) => void;
  playCue: (cue: SoundCue) => boolean;
  speakLine: (text: string, fallbackCue?: SoundCue) => Promise<SpeakResult>;
  stopSpeaking: () => void;
}

const AudioEngineContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const speechSupported = useMemo(() => isSpeechSupported(), []);

  useEffect(() => {
    saveAudioSettings(settings);
  }, [settings]);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSettings((prev) => ({ ...prev, soundEnabled: enabled }));
  }, []);

  const setVoiceEnabled = useCallback((enabled: boolean) => {
    if (!enabled) stopSpeaking();
    setSettings((prev) => ({ ...prev, voiceEnabled: enabled }));
  }, []);

  const setSpeechRate = useCallback((rate: number) => {
    const clamped = Math.max(0.7, Math.min(1.4, Math.round(rate * 100) / 100));
    setSettings((prev) => ({ ...prev, speechRate: clamped }));
  }, []);

  const playCue = useCallback(
    (cue: SoundCue) => playSound(cue, settings.soundEnabled),
    [settings.soundEnabled],
  );

  const speakLine = useCallback(
    (text: string, fallbackCue?: SoundCue) =>
      speak(text, {
        rate: settings.speechRate,
        voiceEnabled: settings.voiceEnabled,
        soundEnabled: settings.soundEnabled,
        fallbackCue,
      }),
    [settings.speechRate, settings.voiceEnabled, settings.soundEnabled],
  );

  const value = useMemo<AudioContextValue>(
    () => ({
      settings,
      speechSupported,
      setSoundEnabled,
      setVoiceEnabled,
      setSpeechRate,
      playCue,
      speakLine,
      stopSpeaking,
    }),
    [
      settings,
      speechSupported,
      setSoundEnabled,
      setVoiceEnabled,
      setSpeechRate,
      playCue,
      speakLine,
    ],
  );

  return <AudioEngineContext.Provider value={value}>{children}</AudioEngineContext.Provider>;
}

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioEngineContext);
  if (!ctx) {
    throw new Error('useAudio must be used inside AudioProvider');
  }
  return ctx;
}
