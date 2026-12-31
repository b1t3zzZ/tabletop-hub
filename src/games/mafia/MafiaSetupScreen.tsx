import { Check, ChevronDown, ChevronUp, Minus, Plus, Users, Volume2 } from 'lucide-react';
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Player } from '../../core/types.ts';
import { useAudio } from '../../engine/audioContext.tsx';
import { validateMafiaConfig } from './mafiaEngine.ts';
import type { MafiaConfig, MafiaHostMode, MafiaVariant } from './types.ts';

interface MafiaSetupScreenProps {
  config: MafiaConfig;
  activePlayers: Player[];
  onChange: Dispatch<SetStateAction<MafiaConfig>>;
  onOpenPlayers: () => void;
  onStart: () => void;
}

const TIMER_OPTIONS = [
  { label: 'Выкл', value: 0 },
  { label: '1 мин', value: 60 },
  { label: '2 мин', value: 120 },
  { label: '3 мин', value: 180 },
] as const;

const VOICE_RATES = [0.85, 0.95, 1.1] as const;

interface RoleToggleItem {
  id: string;
  name: string;
  hint: string;
  active: boolean;
  mafiaTeam?: boolean;
  onToggle: () => void;
}

export function MafiaSetupScreen({
  config,
  activePlayers,
  onChange,
  onOpenPlayers,
  onStart,
}: MafiaSetupScreenProps) {
  const { settings, setSpeechRate, testVoice, unlockAudio } = useAudio();
  const [moreOpen, setMoreOpen] = useState(false);
  const [voiceCheckState, setVoiceCheckState] = useState<'idle' | 'speaking' | 'ok' | 'fallback'>(
    'idle',
  );
  const validation = validateMafiaConfig(config, activePlayers);

  const cycleSpeechRate = () => {
    const idx = VOICE_RATES.findIndex((r) => Math.abs(r - settings.speechRate) < 0.03);
    const next = VOICE_RATES[(idx + 1) % VOICE_RATES.length];
    setSpeechRate(next);
  };

  const handleTestVoice = () => {
    setVoiceCheckState('speaking');
    void testVoice().then((res) => {
      if (res.spoken) {
        setVoiceCheckState('ok');
      } else if (res.reason === 'canceled') {
        setVoiceCheckState('idle');
      } else {
        setVoiceCheckState('fallback');
      }
    });
  };

  const patch = (partial: Partial<MafiaConfig>) => {
    onChange((prev) => ({ ...prev, ...partial }));
  };

  const setVariant = (variant: MafiaVariant) => {
    patch({ variant });
  };

  const setHostMode = (hostMode: MafiaHostMode) => {
    onChange((prev) => ({
      ...prev,
      hostMode,
      liveHostPlayerId: hostMode === 'live' ? prev.liveHostPlayerId : null,
    }));
  };

  const classicMafiaCount = Math.max(1, Math.min(config.mafiaCount, validation.maxMafia));
  const oneNightMafiaCount = Math.max(1, Math.min(config.oneNightMafiaCount, validation.maxMafia));
  const currentMafiaCount =
    config.variant === 'classic' ? classicMafiaCount : oneNightMafiaCount;

  const setMafiaCount = (next: number) => {
    const clamped = Math.max(1, Math.min(next, validation.maxMafia));
    if (config.variant === 'classic') {
      patch({ mafiaCount: clamped });
    } else {
      patch({ oneNightMafiaCount: clamped });
    }
  };

  const roleToggles: RoleToggleItem[] =
    config.variant === 'classic'
      ? [
          {
            id: 'mafia-role-sheriff',
            name: 'Шериф',
            hint: 'Проверяет игрока ночью',
            active: config.includeSheriff,
            onToggle: () => onChange((prev) => ({ ...prev, includeSheriff: !prev.includeSheriff })),
          },
          {
            id: 'mafia-role-doctor',
            name: 'Доктор',
            hint: 'Лечит одного игрока',
            active: config.includeDoctor,
            onToggle: () => onChange((prev) => ({ ...prev, includeDoctor: !prev.includeDoctor })),
          },
          {
            id: 'mafia-role-don',
            name: 'Дон Мафии',
            hint: 'Глава мафии · ищет Шерифа',
            active: config.includeDon,
            mafiaTeam: true,
            onToggle: () => onChange((prev) => ({ ...prev, includeDon: !prev.includeDon })),
          },
          {
            id: 'mafia-role-bodyguard',
            name: 'Телохранитель',
            hint: 'Защищает цель от атаки',
            active: config.includeBodyguard,
            onToggle: () =>
              onChange((prev) => ({ ...prev, includeBodyguard: !prev.includeBodyguard })),
          },
        ]
      : [
          {
            id: 'mafia-role-on-sheriff',
            name: 'Шериф',
            hint: 'Смотрит 1 игрока или 2 в центре',
            active: config.includeOneNightSheriff,
            onToggle: () =>
              onChange((prev) => ({
                ...prev,
                includeOneNightSheriff: !prev.includeOneNightSheriff,
              })),
          },
          {
            id: 'mafia-role-on-scout',
            name: 'Разведчик',
            hint: 'Меняется картой с игроком',
            active: config.includeScout,
            onToggle: () => onChange((prev) => ({ ...prev, includeScout: !prev.includeScout })),
          },
          {
            id: 'mafia-role-on-trickster',
            name: 'Фокусник',
            hint: 'Меняет карты двух игроков',
            active: config.includeTrickster,
            onToggle: () =>
              onChange((prev) => ({ ...prev, includeTrickster: !prev.includeTrickster })),
          },
          {
            id: 'mafia-role-on-insomniac',
            name: 'Полуночник',
            hint: 'Смотрит свою карту в конце',
            active: config.includeInsomniac,
            onToggle: () =>
              onChange((prev) => ({ ...prev, includeInsomniac: !prev.includeInsomniac })),
          },
        ];

  return (
    <div className="screen-stack mafia-setup-stack">
      <div className="mafia-title-row">
        <h1>Мафия</h1>
        <button
          type="button"
          id="mafia-edit-players-btn"
          className="table-chip"
          onClick={onOpenPlayers}
        >
          <Users size={14} aria-hidden="true" />
          <span>{activePlayers.length}</span>
          <span style={{ color: 'var(--accent)', marginLeft: '0.15rem' }}>Изм.</span>
        </button>
      </div>

      {/* Format */}
      <section className="surface-card setup-card">
        <span className="setup-label">Формат</span>
        <div className="direction-toggle-row">
          <button
            type="button"
            id="mafia-variant-classic"
            className="segmented-btn"
            aria-pressed={config.variant === 'classic'}
            onClick={() => setVariant('classic')}
          >
            Классика
          </button>
          <button
            type="button"
            id="mafia-variant-one-night"
            className="segmented-btn"
            aria-pressed={config.variant === 'one_night'}
            onClick={() => setVariant('one_night')}
          >
            Одна ночь
          </button>
        </div>
      </section>

      {/* Host mode */}
      <section className="surface-card setup-card">
        <span className="setup-label">Ведущий</span>
        <div className="direction-toggle-row three-col">
          <button
            type="button"
            id="mafia-host-auto-voice"
            className="segmented-btn"
            aria-pressed={config.hostMode === 'auto_voice'}
            onClick={() => setHostMode('auto_voice')}
          >
            Авто · голос
          </button>
          <button
            type="button"
            id="mafia-host-auto-silent"
            className="segmented-btn"
            aria-pressed={config.hostMode === 'auto_silent'}
            onClick={() => setHostMode('auto_silent')}
          >
            Авто · тихий
          </button>
          <button
            type="button"
            id="mafia-host-live"
            className="segmented-btn"
            aria-pressed={config.hostMode === 'live'}
            onClick={() => setHostMode('live')}
          >
            Живой
          </button>
        </div>

        {config.hostMode === 'auto_voice' && (
          <div className="voice-check-wrap">
            <div className="voice-check-row">
              <button
                type="button"
                id="mafia-test-voice-btn"
                className="btn btn-secondary btn-compact"
                onClick={handleTestVoice}
              >
                <Volume2 size={15} aria-hidden="true" />
                <span>Проверить голос</span>
              </button>
              <button
                type="button"
                id="mafia-voice-rate-btn"
                className="preset-pill"
                onClick={cycleSpeechRate}
              >
                Темп {settings.speechRate.toFixed(2).replace(/\.?0+$/, '')}×
              </button>
            </div>
            {voiceCheckState !== 'idle' && (
              <span className="voice-status-note" id="mafia-voice-status" role="status">
                {voiceCheckState === 'speaking'
                  ? 'Говорит…'
                  : voiceCheckState === 'ok'
                    ? 'Голос работает'
                    : 'Нет голоса в браузере — будут звуковые сигналы'}
              </span>
            )}
          </div>
        )}

        {config.hostMode === 'live' && activePlayers.length > 0 && (
          <div className="quick-chips" style={{ marginTop: '0.2rem' }} aria-label="Кто ведёт">
            <button
              type="button"
              id="mafia-live-host-external"
              className={`chip-btn ${config.liveHostPlayerId === null ? 'chip-btn-active' : ''}`}
              aria-pressed={config.liveHostPlayerId === null}
              onClick={() => patch({ liveHostPlayerId: null })}
            >
              Вне списка
            </button>
            {activePlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip-btn ${config.liveHostPlayerId === p.id ? 'chip-btn-active' : ''}`}
                aria-pressed={config.liveHostPlayerId === p.id}
                onClick={() => patch({ liveHostPlayerId: p.id })}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Role Deck Picker */}
      <section className="surface-card setup-card">
        <div className="section-header">
          <span className="setup-label">Выбор ролей</span>
          <span className="setup-counter" id="mafia-deck-counter">
            {config.variant === 'classic'
              ? `Карт: ${validation.playingCount}`
              : `${validation.playingCount} + 3 в центре`}
          </span>
        </div>

        <div className="mafia-role-list">
          {/* Mafia count stepper row */}
          <div className="role-pick-stepper-row">
            <div className="role-pick-copy">
              <span className="role-pick-name">
                <span className="role-dot role-dot-mafia" aria-hidden="true" />
                <span>Мафия</span>
              </span>
              <span className="role-pick-hint">
                {config.variant === 'classic'
                  ? config.includeDon
                    ? 'Включая Дона · ночью выбирают цель'
                    : 'Ночью выбирает цель'
                  : 'Команда мафии'}
              </span>
            </div>

            <div className="tally-stepper" role="group" aria-label="Количество мафии">
              <button
                type="button"
                id={
                  config.variant === 'classic'
                    ? 'mafia-role-mafia-minus'
                    : 'mafia-role-on-mafia-minus'
                }
                className="icon-btn tally-btn"
                aria-label="Уменьшить мафию"
                disabled={currentMafiaCount <= 1}
                onClick={() => setMafiaCount(currentMafiaCount - 1)}
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <span
                className="tally-num"
                id={
                  config.variant === 'classic'
                    ? 'mafia-role-mafia-count'
                    : 'mafia-role-on-mafia-count'
                }
              >
                {currentMafiaCount}
              </span>
              <button
                type="button"
                id={
                  config.variant === 'classic'
                    ? 'mafia-role-mafia-plus'
                    : 'mafia-role-on-mafia-plus'
                }
                className="icon-btn tally-btn"
                aria-label="Увеличить мафию"
                disabled={currentMafiaCount >= validation.maxMafia}
                onClick={() => setMafiaCount(currentMafiaCount + 1)}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Interactive toggle rows */}
          {roleToggles.map((role) => (
            <button
              key={role.id}
              type="button"
              id={role.id}
              className={`role-pick-row ${role.active ? (role.mafiaTeam ? 'role-pick-row-mafia' : 'role-pick-row-active') : ''}`}
              aria-pressed={role.active}
              onClick={role.onToggle}
            >
              <span className="role-pick-copy">
                <span className="role-pick-name">{role.name}</span>
                <span className="role-pick-hint">{role.hint}</span>
              </span>
              <span
                className={`role-toggle-check ${role.active ? (role.mafiaTeam ? 'role-toggle-check-mafia' : 'role-toggle-check-on') : ''}`}
                aria-hidden="true"
              >
                {role.active && <Check size={14} strokeWidth={3} />}
              </span>
            </button>
          ))}

          {/* Auto-filled civilians summary row */}
          <div className="role-pick-summary-row">
            <div className="role-pick-copy">
              <span className="role-pick-name">Мирный житель</span>
              <span className="role-pick-hint">Остальные карты в колоде</span>
            </div>
            <span className="role-count-pill" id="mafia-civilian-count">
              ×{validation.civilianCount}
            </span>
          </div>
        </div>
      </section>

      {/* Voting & Timer */}
      <section className="surface-card setup-card">
        <span className="setup-label">Голосование</span>
        <div className="direction-toggle-row">
          <button
            type="button"
            id="mafia-vote-live"
            className="segmented-btn"
            aria-pressed={config.voteMode === 'live'}
            onClick={() => patch({ voteMode: 'live' })}
          >
            Вживую
          </button>
          <button
            type="button"
            id="mafia-vote-secret"
            className="segmented-btn"
            aria-pressed={config.voteMode === 'secret'}
            onClick={() => patch({ voteMode: 'secret' })}
          >
            Тайно
          </button>
        </div>

        <span className="setup-label" style={{ marginTop: '0.3rem' }}>
          Таймер дня
        </span>
        <div className="timer-option-row">
          {TIMER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              id={`mafia-timer-${opt.value}`}
              className="segmented-btn"
              aria-pressed={config.timerSeconds === opt.value}
              onClick={() => patch({ timerSeconds: opt.value })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Collapsible extra options */}
      <section>
        <button
          type="button"
          id="mafia-more-toggle"
          className="disclosure-btn"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((prev) => !prev)}
        >
          <span>Ещё настройки</span>
          {moreOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {moreOpen && (
          <div className="surface-card disclosure-body setup-card">
            {config.variant === 'classic' && (
              <>
                <div className="compact-switch-row">
                  <span>Доктор лечит себя</span>
                  <button
                    type="button"
                    className={`toggle-pill ${config.doctorCanHealSelf ? 'toggle-pill-on' : ''}`}
                    aria-pressed={config.doctorCanHealSelf}
                    onClick={() => patch({ doctorCanHealSelf: !config.doctorCanHealSelf })}
                  >
                    {config.doctorCanHealSelf ? 'Да' : 'Нет'}
                  </button>
                </div>
                <div className="compact-switch-row">
                  <span>Открывать роль выбывшего</span>
                  <button
                    type="button"
                    className={`toggle-pill ${config.revealRoleOnElimination ? 'toggle-pill-on' : ''}`}
                    aria-pressed={config.revealRoleOnElimination}
                    onClick={() =>
                      patch({ revealRoleOnElimination: !config.revealRoleOnElimination })
                    }
                  >
                    {config.revealRoleOnElimination ? 'Да' : 'Нет'}
                  </button>
                </div>
              </>
            )}

            <div className="compact-switch-row">
              <span>Шторка</span>
              <div className="direction-toggle-row" style={{ width: 'auto' }}>
                <button
                  type="button"
                  className="preset-pill"
                  aria-pressed={config.revealMode === 'tap'}
                  onClick={() => patch({ revealMode: 'tap' })}
                >
                  Нажатие
                </button>
                <button
                  type="button"
                  className="preset-pill"
                  aria-pressed={config.revealMode === 'hold'}
                  onClick={() => patch({ revealMode: 'hold' })}
                >
                  Удержание
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {!validation.ok && (
        <p className="form-error" id="mafia-setup-error" role="alert" style={{ textAlign: 'center' }}>
          {validation.error}
        </p>
      )}

      <button
        type="button"
        id="mafia-start-btn"
        className="btn btn-primary btn-full mafia-start-cta"
        disabled={!validation.ok}
        onClick={() => {
          unlockAudio();
          onStart();
        }}
      >
        Раздать роли
      </button>
    </div>
  );
}
