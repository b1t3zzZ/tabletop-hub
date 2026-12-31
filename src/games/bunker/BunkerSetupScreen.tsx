import { ChevronDown, ChevronUp, Minus, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Player } from '../../core/types.ts';
import { validateBunkerConfig } from './bunkerEngine.ts';
import type { BunkerConfig } from './types.ts';

interface BunkerSetupScreenProps {
  config: BunkerConfig;
  activePlayers: Player[];
  onChange: Dispatch<SetStateAction<BunkerConfig>>;
  onOpenPlayers: () => void;
  onStart: () => void;
}

const TIMER_OPTIONS = [
  { label: 'Выкл', value: 0 },
  { label: '1 мин', value: 60 },
  { label: '2 мин', value: 120 },
  { label: '3 мин', value: 180 },
] as const;

const ACTION_CARD_OPTIONS: readonly { label: string; value: 0 | 1 | 2 }[] = [
  { label: 'Выкл', value: 0 },
  { label: 'По 1', value: 1 },
  { label: 'По 2', value: 2 },
];

export function BunkerSetupScreen({
  config,
  activePlayers,
  onChange,
  onOpenPlayers,
  onStart,
}: BunkerSetupScreenProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const validation = validateBunkerConfig(config, activePlayers);
  const maxSlots = Math.max(1, activePlayers.length - 1);
  const displayedSlots =
    activePlayers.length >= 2 ? Math.max(1, Math.min(config.bunkerSlots, maxSlots)) : config.bunkerSlots;

  const patch = (partial: Partial<BunkerConfig>) => {
    onChange((prev) => ({ ...prev, ...partial }));
  };

  return (
    <div className="screen-stack mafia-setup-stack">
      <div className="mafia-title-row">
        <h1>Бункер</h1>
        <button
          type="button"
          id="bunker-edit-players-btn"
          className="table-chip"
          onClick={onOpenPlayers}
        >
          <Users size={14} aria-hidden="true" />
          <span>{activePlayers.length}</span>
          <span style={{ color: 'var(--accent)', marginLeft: '0.15rem' }}>Изм.</span>
        </button>
      </div>

      {/* Bunker slots */}
      <section className="surface-card setup-card">
        <div className="section-header">
          <span className="setup-label">Места в бункере</span>
          {validation.ok && (
            <span className="setup-counter" id="bunker-plan-summary">
              Выбывает: {validation.exilesNeeded} · Раундов: {validation.plannedRounds}
            </span>
          )}
        </div>

        <div className="bunker-slots-row">
          <div className="role-pick-copy">
            <span className="role-pick-name">Выживут в убежище</span>
            <span className="role-pick-hint">Остальные останутся снаружи</span>
          </div>
          <div className="tally-stepper" role="group" aria-label="Количество мест">
            <button
              type="button"
              id="bunker-slots-minus"
              className="icon-btn tally-btn"
              aria-label="Уменьшить места"
              disabled={activePlayers.length < 3 || displayedSlots <= 1}
              onClick={() => patch({ bunkerSlots: Math.max(1, displayedSlots - 1) })}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className="tally-num" id="bunker-slots-value">
              {displayedSlots}
            </span>
            <button
              type="button"
              id="bunker-slots-plus"
              className="icon-btn tally-btn"
              aria-label="Увеличить места"
              disabled={activePlayers.length < 3 || displayedSlots >= maxSlots}
              onClick={() => patch({ bunkerSlots: Math.min(maxSlots, displayedSlots + 1) })}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Action cards */}
      <section className="surface-card setup-card">
        <span className="setup-label">Карты действий</span>
        <div className="direction-toggle-row three-col">
          {ACTION_CARD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              id={`bunker-cards-${opt.value}`}
              className="segmented-btn"
              aria-pressed={config.actionCardsPerPlayer === opt.value}
              onClick={() => patch({ actionCardsPerPlayer: opt.value })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Voting & Timer */}
      <section className="surface-card setup-card">
        <span className="setup-label">Голосование</span>
        <div className="direction-toggle-row">
          <button
            type="button"
            id="bunker-vote-live"
            className="segmented-btn"
            aria-pressed={config.voteMode === 'live'}
            onClick={() => patch({ voteMode: 'live' })}
          >
            Вживую
          </button>
          <button
            type="button"
            id="bunker-vote-secret"
            className="segmented-btn"
            aria-pressed={config.voteMode === 'secret'}
            onClick={() => patch({ voteMode: 'secret' })}
          >
            Тайно
          </button>
        </div>

        <span className="setup-label" style={{ marginTop: '0.3rem' }}>
          Таймер обсуждения
        </span>
        <div className="timer-option-row">
          {TIMER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              id={`bunker-timer-${opt.value}`}
              className="segmented-btn"
              aria-pressed={config.timerSeconds === opt.value}
              onClick={() => patch({ timerSeconds: opt.value })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Extra options */}
      <section>
        <button
          type="button"
          id="bunker-more-toggle"
          className="disclosure-btn"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((prev) => !prev)}
        >
          <span>Ещё настройки</span>
          {moreOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {moreOpen && (
          <div className="surface-card disclosure-body setup-card">
            <div className="compact-switch-row">
              <span>Раунд 1 без изгнания</span>
              <button
                type="button"
                id="bunker-first-round-safe-btn"
                className={`toggle-pill ${config.firstRoundNoExile ? 'toggle-pill-on' : ''}`}
                aria-pressed={config.firstRoundNoExile}
                onClick={() => patch({ firstRoundNoExile: !config.firstRoundNoExile })}
              >
                {config.firstRoundNoExile ? 'Да' : 'Нет'}
              </button>
            </div>

            <div className="compact-switch-row">
              <span>Шторка</span>
              <div className="direction-toggle-row" style={{ width: 'auto' }}>
                <button
                  type="button"
                  id="bunker-reveal-tap"
                  className="preset-pill"
                  aria-pressed={config.revealMode === 'tap'}
                  onClick={() => patch({ revealMode: 'tap' })}
                >
                  Нажатие
                </button>
                <button
                  type="button"
                  id="bunker-reveal-hold"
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
        <p className="form-error" id="bunker-setup-error" role="alert" style={{ textAlign: 'center' }}>
          {validation.error}
        </p>
      )}

      <button
        type="button"
        id="bunker-start-btn"
        className="btn btn-primary btn-full mafia-start-cta"
        disabled={!validation.ok}
        onClick={onStart}
      >
        Начать партию
      </button>
    </div>
  );
}
