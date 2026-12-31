import {
  ListOrdered,
  Shield,
  Square,
  Timer,
  Users,
  Volume2,
  VolumeX,
  Vote,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import type { Player, ToolTab } from '../../core/types.ts';
import { useAudio } from '../../engine/audioContext.tsx';
import type { SoundCue } from '../../engine/audio.ts';
import { PassDeviceGuard } from '../../engine/passDevice/PassDeviceGuard.tsx';
import type { RevealMode } from '../../engine/passDevice/PassDeviceGuard.tsx';
import { useSession } from '../../engine/sessionStore.tsx';
import { GameTimer } from '../../engine/timer/GameTimer.tsx';
import { VotingFlow } from '../../engine/voting/VotingFlow.tsx';
import type { VotingSnapshot } from '../../engine/voting/VotingFlow.tsx';
import { TurnOrderScreen } from '../turnOrder/TurnOrderScreen.tsx';

interface ToolsScreenProps {
  activeTab: ToolTab;
  onSelectTab: (tab: ToolTab) => void;
  activePlayers: Player[];
  onOpenPlayers: () => void;
}

const VOICE_SAMPLES: { id: string; label: string; text: string; cue: SoundCue }[] = [
  {
    id: 'sleep',
    label: 'Город засыпает',
    text: 'Город засыпает. Все закрывают глаза.',
    cue: 'night',
  },
  {
    id: 'mafia',
    label: 'Мафия',
    text: 'Просыпается Мафия и делает свой выбор.',
    cue: 'tap',
  },
  {
    id: 'sheriff',
    label: 'Шериф',
    text: 'Просыпается Шериф и выбирает, кого проверить.',
    cue: 'tap',
  },
  {
    id: 'doctor',
    label: 'Доктор',
    text: 'Просыпается Доктор и выбирает, кого вылечить.',
    cue: 'tap',
  },
  {
    id: 'morning',
    label: 'Город просыпается',
    text: 'Наступает утро. Город просыпается.',
    cue: 'morning',
  },
];

const SPEECH_RATES = [
  { label: '0.85×', value: 0.85 },
  { label: '0.95×', value: 0.95 },
  { label: '1.1×', value: 1.1 },
] as const;

export const TOOLS_VOTING_SESSION_ID = 'tools_voting';

function isVotingSnapshot(value: unknown): value is VotingSnapshot {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    (v.mode === 'live' || v.mode === 'secret') &&
    (v.liveSubMode === 'direct' || v.liveSubMode === 'tally') &&
    typeof v.round === 'number' &&
    Array.isArray(v.candidateIds) &&
    Array.isArray(v.ballots) &&
    typeof v.stepIndex === 'number' &&
    (v.phase === 'voting' || v.phase === 'results')
  );
}

interface StoredVotingPayload {
  snapshot: VotingSnapshot;
  immuneIds: string[];
}

function parseStoredVoting(payload: unknown): StoredVotingPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  if (!isVotingSnapshot(p.snapshot)) return null;
  const immuneIds = Array.isArray(p.immuneIds)
    ? p.immuneIds.filter((id): id is string => typeof id === 'string')
    : [];
  return { snapshot: p.snapshot, immuneIds };
}

export function ToolsScreen({
  activeTab,
  onSelectTab,
  activePlayers,
  onOpenPlayers,
}: ToolsScreenProps) {
  const {
    settings,
    speechSupported,
    setSoundEnabled,
    setVoiceEnabled,
    setSpeechRate,
    playCue,
    speakLine,
    stopSpeaking,
  } = useAudio();
  const { activeSession, saveSession, clearSession } = useSession();

  const [timerEnabled, setTimerEnabled] = useState(true);
  const [demoRevealMode, setDemoRevealMode] = useState<RevealMode>('tap');
  const [demoStep, setDemoStep] = useState(1);

  const savedVoting = useMemo(() => {
    if (activeSession?.gameId !== TOOLS_VOTING_SESSION_ID) return null;
    return parseStoredVoting(activeSession.payload);
  }, [activeSession]);

  const [immuneIds, setImmuneIds] = useState<string[]>(() => savedVoting?.immuneIds ?? []);
  const [immunityOpen, setImmunityOpen] = useState(false);
  const [votingKey, setVotingKey] = useState(0);

  const toggleImmune = (playerId: string) => {
    setImmuneIds((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId],
    );
  };

  const immuneNames = useMemo(
    () => activePlayers.filter((p) => immuneIds.includes(p.id)).map((p) => p.name),
    [activePlayers, immuneIds],
  );

  const candidates = useMemo(
    () =>
      activePlayers.map((player) => ({
        player,
        immune: immuneIds.includes(player.id),
        immuneReason: 'Иммунитет',
      })),
    [activePlayers, immuneIds],
  );

  const handleVotingStateChange = useCallback(
    (snapshot: VotingSnapshot | null) => {
      if (!snapshot) {
        clearSession(TOOLS_VOTING_SESSION_ID);
        return;
      }

      const hasProgress =
        snapshot.ballots.length > 0 ||
        snapshot.round > 1 ||
        snapshot.phase === 'results' ||
        snapshot.directSelectedId !== undefined ||
        Object.values(snapshot.liveCounts).some((n) => n > 0) ||
        snapshot.liveAbstainCount > 0;

      if (!hasProgress) {
        clearSession(TOOLS_VOTING_SESSION_ID);
        return;
      }

      const totalVoters = activePlayers.length;
      const phaseLabel =
        snapshot.phase === 'results'
          ? 'Итоги голосования'
          : snapshot.mode === 'secret'
            ? `Тайное · голос ${Math.min(snapshot.stepIndex + 1, totalVoters)} из ${totalVoters}`
            : `Живое · раунд ${snapshot.round}`;

      saveSession<StoredVotingPayload>({
        gameId: TOOLS_VOTING_SESSION_ID,
        gameTitle: 'Голосование',
        theme: 'hub',
        phaseLabel,
        playerNames: activePlayers.map((p) => p.name),
        payload: { snapshot, immuneIds },
      });
    },
    [activePlayers, immuneIds, saveSession, clearSession],
  );

  const handleVotingComplete = useCallback(() => {
    clearSession(TOOLS_VOTING_SESSION_ID);
    setVotingKey((prev) => prev + 1);
  }, [clearSession]);

  return (
    <div className="screen-stack">
      <section className="screen-intro">
        <h1>Инструменты стола</h1>
        <p className="screen-subtitle">
          Общие модули для «Мафии», «Бункера» и обычных карточных партий.
        </p>
      </section>

      <div className="tools-tabs" role="tablist" aria-label="Разделы инструментов">
        <button
          type="button"
          id="tool-tab-turnOrder"
          role="tab"
          aria-selected={activeTab === 'turnOrder'}
          className="tools-tab-btn"
          onClick={() => onSelectTab('turnOrder')}
        >
          <ListOrdered size={17} aria-hidden="true" />
          <span>Очередь</span>
        </button>
        <button
          type="button"
          id="tool-tab-timer"
          role="tab"
          aria-selected={activeTab === 'timer'}
          className="tools-tab-btn"
          onClick={() => onSelectTab('timer')}
        >
          <Timer size={17} aria-hidden="true" />
          <span>Таймер</span>
        </button>
        <button
          type="button"
          id="tool-tab-voting"
          role="tab"
          aria-selected={activeTab === 'voting'}
          className="tools-tab-btn"
          onClick={() => onSelectTab('voting')}
        >
          <Vote size={17} aria-hidden="true" />
          <span>Голосование</span>
        </button>
        <button
          type="button"
          id="tool-tab-voice"
          role="tab"
          aria-selected={activeTab === 'voice'}
          className="tools-tab-btn"
          onClick={() => onSelectTab('voice')}
        >
          <Volume2 size={17} aria-hidden="true" />
          <span>Звук и шторка</span>
        </button>
      </div>

      {activeTab === 'turnOrder' && (
        <TurnOrderScreen activePlayers={activePlayers} onOpenPlayers={onOpenPlayers} embedded />
      )}

      {activeTab === 'timer' && (
        <GameTimer
          title="Таймер"
          initialSeconds={60}
          enabled={timerEnabled}
          onEnabledChange={setTimerEnabled}
          allowDisable
        />
      )}

      {activeTab === 'voting' &&
        (activePlayers.length < 2 ? (
          <section className="surface-card empty-state" aria-label="Недостаточно участников">
            <div className="empty-state-icon" aria-hidden="true">
              <Vote size={26} />
            </div>
            <h2>Нужно минимум 2 участника</h2>
            <p className="screen-subtitle">
              Добавьте участников за стол, чтобы проверить живое и тайное голосование с ничьими и иммунитетом.
            </p>
            <button
              type="button"
              id="voting-go-players-btn"
              className="btn btn-primary"
              onClick={onOpenPlayers}
            >
              <Users size={18} aria-hidden="true" />
              <span>Перейти к участникам</span>
            </button>
          </section>
        ) : (
          <div className="screen-stack" style={{ gap: '0.75rem' }}>
            <section className="surface-subtle immunity-bar" aria-label="Иммунитет для проверки">
              <button
                type="button"
                id="immunity-disclosure-btn"
                className="immunity-disclosure-btn"
                aria-expanded={immunityOpen}
                onClick={() => setImmunityOpen((prev) => !prev)}
              >
                <span className="immunity-bar-head">
                  <Shield size={15} aria-hidden="true" style={{ color: 'var(--accent)' }} />
                  <span>
                    {immuneNames.length > 0
                      ? `Иммунитет: ${immuneNames.join(', ')}`
                      : 'Иммунитет (по желанию)'}
                  </span>
                </span>
                <span className="text-link-btn" style={{ minHeight: 'auto', padding: '0 0.25rem' }}>
                  {immunityOpen ? 'Скрыть' : 'Изменить'}
                </span>
              </button>
              {immunityOpen && (
                <div className="quick-chips" style={{ marginTop: '0.2rem' }}>
                  {activePlayers.map((player) => {
                    const isImmune = immuneIds.includes(player.id);
                    return (
                      <button
                        key={player.id}
                        type="button"
                        id={`immunity-toggle-${player.id}`}
                        aria-pressed={isImmune}
                        className={`chip-btn ${isImmune ? 'chip-btn-active' : ''}`}
                        onClick={() => toggleImmune(player.id)}
                      >
                        <Shield size={13} aria-hidden="true" />
                        <span>{player.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <VotingFlow
              key={votingKey}
              title="Голосование стола"
              candidates={candidates}
              voters={activePlayers}
              initialMode="secret"
              allowModeSwitch
              allowReset
              persistedState={savedVoting?.snapshot ?? null}
              onStateChange={handleVotingStateChange}
              onComplete={handleVotingComplete}
              completeLabel="Завершить и очистить"
            />
          </div>
        ))}

      {activeTab === 'voice' && (
        <div className="screen-stack" style={{ gap: '1rem' }}>
          <section className="surface-card audio-settings-card" aria-label="Настройки звука и речи">
            <h2>Звук и голосовой ведущий</h2>
            <p className="screen-subtitle">
              Эти настройки сразу используются в таймере, шторке, голосовании и будущих играх.
            </p>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-title">Звуковые сигналы</span>
                <span className="setting-hint">Мягкие сигналы таймера, шторки и ночи</span>
              </div>
              <button
                type="button"
                id="toggle-sound-btn"
                aria-pressed={settings.soundEnabled}
                className={`toggle-pill ${settings.soundEnabled ? 'toggle-pill-on' : ''}`}
                onClick={() => {
                  const next = !settings.soundEnabled;
                  setSoundEnabled(next);
                  if (next) playCue('tap');
                }}
              >
                {settings.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                <span>{settings.soundEnabled ? 'Вкл' : 'Выкл'}</span>
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-copy">
                <span className="setting-title">Озвучка ведущего</span>
                <span className="setting-hint">
                  {speechSupported
                    ? 'Встроенный голос браузера (без интернета)'
                    : 'Браузер не поддерживает речь — будут звуковые сигналы'}
                </span>
              </div>
              <button
                type="button"
                id="toggle-voice-btn"
                aria-pressed={settings.voiceEnabled}
                className={`toggle-pill ${settings.voiceEnabled ? 'toggle-pill-on' : ''}`}
                onClick={() => setVoiceEnabled(!settings.voiceEnabled)}
              >
                <span>{settings.voiceEnabled ? 'Вкл' : 'Выкл'}</span>
              </button>
            </div>

            <div className="setting-stack">
              <span className="setting-title">Скорость речи</span>
              <div className="direction-toggle-row">
                {SPEECH_RATES.map((rate) => (
                  <button
                    key={rate.value}
                    type="button"
                    id={`speech-rate-${String(rate.value).replace('.', '_')}`}
                    className="segmented-btn"
                    aria-pressed={Math.abs(settings.speechRate - rate.value) < 0.01}
                    onClick={() => setSpeechRate(rate.value)}
                  >
                    {rate.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-stack">
              <div className="section-header">
                <span className="setting-title">Проверка фраз ночи («Мафия»)</span>
                <button
                  type="button"
                  id="voice-stop-btn"
                  className="text-link-btn"
                  onClick={stopSpeaking}
                >
                  <Square size={12} aria-hidden="true" style={{ marginRight: '0.25rem' }} />
                  Стоп
                </button>
              </div>
              <div className="voice-sample-grid">
                {VOICE_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    id={`voice-sample-${sample.id}`}
                    className="btn btn-secondary btn-compact"
                    onClick={() => {
                      void speakLine(sample.text, sample.cue);
                    }}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="surface-card audio-settings-card" aria-label="Проверка шторки передачи телефона">
            <div className="section-header">
              <h2>Шторка от подглядывания</h2>
              <span className="meta-pill">Демо</span>
            </div>
            <p className="screen-subtitle">
              Выберите, как удобнее открывать секретную роль на телефоне: обычным нажатием или коротким удержанием.
            </p>
            <div className="direction-toggle-row">
              <button
                type="button"
                id="demo-reveal-tap-btn"
                className="segmented-btn"
                aria-pressed={demoRevealMode === 'tap'}
                onClick={() => setDemoRevealMode('tap')}
              >
                Нажатием
              </button>
              <button
                type="button"
                id="demo-reveal-hold-btn"
                className="segmented-btn"
                aria-pressed={demoRevealMode === 'hold'}
                onClick={() => setDemoRevealMode('hold')}
              >
                Удержанием
              </button>
            </div>
          </section>

          <PassDeviceGuard
            stepKey={`demo:${demoStep}:${demoRevealMode}`}
            playerName={activePlayers[demoStep % Math.max(1, activePlayers.length)]?.name ?? 'Алексей'}
            playerColor={activePlayers[demoStep % Math.max(1, activePlayers.length)]?.color ?? '#C9A45C'}
            stepBadge={`Пример ${demoStep}`}
            revealMode={demoRevealMode}
            doneLabel="Скрыть и передать дальше"
            onComplete={() => setDemoStep((prev) => prev + 1)}
          >
            {() => (
              <div className="demo-secret-card" id="demo-secret-content">
                <span className="turn-label">Секретная карточка</span>
                <p className="demo-secret-role">Вы — Шериф</p>
                <p className="screen-subtitle">
                  Каждую ночь вы просыпаетесь после Мафии и проверяете одного игрока. Пока шторка закрыта, этот текст отсутствует на экране.
                </p>
              </div>
            )}
          </PassDeviceGuard>
        </div>
      )}
    </div>
  );
}
