import { ChevronDown, ChevronUp, Users } from 'lucide-react';
import { useState } from 'react';
import type { Player } from '../../core/types.ts';
import { validateMafiaConfig } from './mafiaEngine.ts';
import type { MafiaConfig, MafiaHostMode, MafiaVariant } from './types.ts';

interface MafiaSetupScreenProps {
  config: MafiaConfig;
  activePlayers: Player[];
  onChange: (next: MafiaConfig) => void;
  onOpenPlayers: () => void;
  onStart: () => void;
}

const TIMER_OPTIONS = [
  { label: 'Выкл', value: 0 },
  { label: '1 мин', value: 60 },
  { label: '2 мин', value: 120 },
  { label: '3 мин', value: 180 },
] as const;

export function MafiaSetupScreen({
  config,
  activePlayers,
  onChange,
  onOpenPlayers,
  onStart,
}: MafiaSetupScreenProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const validation = validateMafiaConfig(config, activePlayers);

  const patch = (partial: Partial<MafiaConfig>) => {
    onChange({ ...config, ...partial });
  };

  const setVariant = (variant: MafiaVariant) => {
    patch({ variant });
  };

  const setHostMode = (hostMode: MafiaHostMode) => {
    patch({
      hostMode,
      liveHostPlayerId: hostMode === 'live' ? config.liveHostPlayerId : null,
    });
  };

  const toggleClassicMafiaCount = () => {
    const next = config.mafiaCount >= validation.maxMafia ? 1 : config.mafiaCount + 1;
    patch({ mafiaCount: Math.max(1, next) });
  };

  const toggleOneNightMafiaCount = () => {
    const next =
      config.oneNightMafiaCount >= validation.maxMafia ? 1 : config.oneNightMafiaCount + 1;
    patch({ oneNightMafiaCount: Math.max(1, next) });
  };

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

      {/* Roles */}
      <section className="surface-card setup-card">
        <div className="section-header">
          <span className="setup-label">Роли</span>
          <span className="setup-counter">
            {config.variant === 'classic'
              ? `Мирных: ${validation.civilianCount}`
              : `+3 в центре · Мирных: ${validation.civilianCount}`}
          </span>
        </div>

        {config.variant === 'classic' ? (
          <div className="quick-chips" style={{ marginTop: 0 }}>
            <button
              type="button"
              id="mafia-role-mafia-count"
              className="chip-btn chip-btn-mafia"
              onClick={toggleClassicMafiaCount}
            >
              Мафия ×{Math.max(1, Math.min(config.mafiaCount, validation.maxMafia))}
            </button>
            <button
              type="button"
              id="mafia-role-sheriff"
              className={`chip-btn ${config.includeSheriff ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeSheriff}
              onClick={() => patch({ includeSheriff: !config.includeSheriff })}
            >
              Шериф
            </button>
            <button
              type="button"
              id="mafia-role-doctor"
              className={`chip-btn ${config.includeDoctor ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeDoctor}
              onClick={() => patch({ includeDoctor: !config.includeDoctor })}
            >
              Доктор
            </button>
            <button
              type="button"
              id="mafia-role-don"
              className={`chip-btn ${config.includeDon ? 'chip-btn-mafia' : ''}`}
              aria-pressed={config.includeDon}
              onClick={() => patch({ includeDon: !config.includeDon })}
            >
              Дон
            </button>
            <button
              type="button"
              id="mafia-role-bodyguard"
              className={`chip-btn ${config.includeBodyguard ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeBodyguard}
              onClick={() => patch({ includeBodyguard: !config.includeBodyguard })}
            >
              Телохранитель
            </button>
          </div>
        ) : (
          <div className="quick-chips" style={{ marginTop: 0 }}>
            <button
              type="button"
              id="mafia-role-on-mafia-count"
              className="chip-btn chip-btn-mafia"
              onClick={toggleOneNightMafiaCount}
            >
              Мафия ×{Math.max(1, Math.min(config.oneNightMafiaCount, validation.maxMafia))}
            </button>
            <button
              type="button"
              id="mafia-role-on-sheriff"
              className={`chip-btn ${config.includeOneNightSheriff ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeOneNightSheriff}
              onClick={() => patch({ includeOneNightSheriff: !config.includeOneNightSheriff })}
            >
              Шериф
            </button>
            <button
              type="button"
              id="mafia-role-on-scout"
              className={`chip-btn ${config.includeScout ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeScout}
              onClick={() => patch({ includeScout: !config.includeScout })}
            >
              Разведчик
            </button>
            <button
              type="button"
              id="mafia-role-on-trickster"
              className={`chip-btn ${config.includeTrickster ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeTrickster}
              onClick={() => patch({ includeTrickster: !config.includeTrickster })}
            >
              Фокусник
            </button>
            <button
              type="button"
              id="mafia-role-on-insomniac"
              className={`chip-btn ${config.includeInsomniac ? 'chip-btn-accent' : ''}`}
              aria-pressed={config.includeInsomniac}
              onClick={() => patch({ includeInsomniac: !config.includeInsomniac })}
            >
              Полуночник
            </button>
          </div>
        )}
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
        onClick={onStart}
      >
        Раздать роли
      </button>
    </div>
  );
}
