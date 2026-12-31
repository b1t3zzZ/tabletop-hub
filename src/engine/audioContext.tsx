import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  getVoiceStatus,
  installAutoAudioUnlock,
  isSpeechSupported,
  loadAudioSettings,
  playSound,
  saveAudioSettings,
  speak,
  stopSpeaking,
  subscribeVoiceChanges,
  unlockAudio,
} from './audio.ts';
import type { AudioSettings, SoundCue, SpeakResult, VoiceStatus } from './audio.ts';

interface AudioContextValue {
  settings: AudioSettings;
  speechSupported: boolean;
  voiceStatus: VoiceStatus;
  setSoundEnabled: (enabled: boolean) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  setSpeechRate: (rate: number) => void;
  playCue: (cue: SoundCue) => boolean;
  speakLine: (text: string, fallbackCue?: SoundCue) => Promise<SpeakResult>;
  unlockAudio: () => void;
  testVoice: () => Promise<SpeakResult>;
  stopSpeaking: () => void;
}

const AudioEngineContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const speechSupported = useMemo(() => isSpeechSupported(), []);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>(() => getVoiceStatus());

  useEffect(() => {
    saveAudioSettings(settings);
  }, [settings]);

  useEffect(() => {
    return installAutoAudioUnlock();
  }, []);

  useEffect(() => {
    return subscribeVoiceChanges(() => {
      setVoiceStatus(getVoiceStatus());
    });
  }, []);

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

  const testVoice = useCallback((): Promise<SpeakResult> => {
    setSettings((prev) =>
      prev.soundEnabled && prev.voiceEnabled
        ? prev
        : { ...prev, soundEnabled: true, voiceEnabled: true },
    );
    return speak('Город засыпает. Голосовой ведущий готов.', {
      rate: settings.speechRate,
      voiceEnabled: true,
      soundEnabled: true,
      fallbackCue: 'night',
    });
  }, [settings.speechRate]);

  const value = useMemo<AudioContextValue>(
    () => ({
      settings,
      speechSupported,
      voiceStatus,
      setSoundEnabled,
      setVoiceEnabled,
      setSpeechRate,
      playCue,
      speakLine,
      unlockAudio,
      testVoice,
      stopSpeaking,
    }),
    [
      settings,
      speechSupported,
      voiceStatus,
      setSoundEnabled,
      setVoiceEnabled,
      setSpeechRate,
      playCue,
      speakLine,
      testVoice,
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
