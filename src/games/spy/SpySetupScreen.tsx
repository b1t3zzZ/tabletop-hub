import { Check, ChevronDown, ChevronUp, Minus, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Player } from '../../core/types.ts';
import { SPY_LOCATIONS, SPY_PACKS } from './data.ts';
import { validateSpyConfig } from './spyEngine.ts';
import type { SpyConfig, SpyPackId } from './types.ts';

interface SpySetupScreenProps {
  config: SpyConfig;
  activePlayers: Player[];
  onChange: Dispatch<SetStateAction<SpyConfig>>;
  onOpenPlayers: () => void;
  onStart: () => void;
}

const TIMER_OPTIONS = [
  { label: 'Выкл', value: 0 },
  { label: '5 мин', value: 300 },
  { label: '7 мин', value: 420 },
  { label: '10 мин', value: 600 },
] as const;

export function SpySetupScreen({
  config,
  activePlayers,
  onChange,
  onOpenPlayers,
  onStart,
}: SpySetupScreenProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const validation = validateSpyConfig(config, activePlayers);
  const clampedSpies = Math.max(1, Math.min(config.spyCount, validation.maxSpies));

  const patch = (partial: Partial<SpyConfig>) => {
    onChange((prev) => ({ ...prev, ...partial }));
  };

  const togglePack = (packId: SpyPackId) => {
    onChange((prev) => {
      const has = prev.enabledPacks.includes(packId);
      if (has && prev.enabledPacks.length === 1) {
        return prev;
      }
      const nextPacks = has
        ? prev.enabledPacks.filter((id) => id !== packId)
        : [...prev.enabledPacks, packId];
      return { ...prev, enabledPacks: nextPacks };
    });
  };

  return (
    <div className="screen-stack mafia-setup-stack">
      <div className="mafia-title-row">
        <h1>Шпион</h1>
        <button
          type="button"
          id="spy-edit-players-btn"
          className="table-chip"
          onClick={onOpenPlayers}
        >
          <Users size={14} aria-hidden="true" />
          <span>{activePlayers.length}</span>
          <span style={{ color: 'var(--accent)', marginLeft: '0.15rem' }}>Изм.</span>
        </button>
      </div>

      {/* Spies count */}
      <section className="surface-card setup-card">
        <div className="section-header">
          <span className="setup-label">Шпионы</span>
          {activePlayers.length >= 3 && (
            <span className="setup-counter" id="spy-civilian-counter">
              Мирных: {validation.civilianCount}
            </span>
          )}
        </div>

        <div className="bunker-slots-row">
          <div className="role-pick-copy">
            <span className="role-pick-name">
              <span className="role-dot role-dot-mafia" aria-hidden="true" />
              <span>Число шпионов</span>
            </span>
            <span className="role-pick-hint">Не знают секретную локацию</span>
          </div>
          <div className="tally-stepper" role="group" aria-label="Количество шпионов">
            <button
              type="button"
              id="spy-count-minus"
              className="icon-btn tally-btn"
              aria-label="Уменьшить шпионов"
              disabled={clampedSpies <= 1}
              onClick={() => patch({ spyCount: Math.max(1, clampedSpies - 1) })}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className="tally-num" id="spy-count-value">
              {clampedSpies}
            </span>
            <button
              type="button"
              id="spy-count-plus"
              className="icon-btn tally-btn"
              aria-label="Увеличить шпионов"
              disabled={clampedSpies >= validation.maxSpies}
              onClick={() => patch({ spyCount: Math.min(validation.maxSpies, clampedSpies + 1) })}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Location packs */}
      <section className="surface-card setup-card">
        <div className="section-header">
          <span className="setup-label">Наборы локаций</span>
          <span className="setup-counter" id="spy-location-count">
            Локаций: {validation.locationCount}
          </span>
        </div>

        <div className="spy-pack-grid">
          {SPY_PACKS.map((pack) => {
            const active = config.enabledPacks.includes(pack.id);
            const count = SPY_LOCATIONS.filter((l) => l.pack === pack.id).length;
            return (
              <button
                key={pack.id}
                type="button"
                id={`spy-pack-${pack.id}`}
                className={`spy-pack-btn ${active ? 'spy-pack-btn-active' : ''}`}
                aria-pressed={active}
                onClick={() => togglePack(pack.id)}
              >
                <span className="spy-pack-copy">
                  <span className="role-pick-name">{pack.label}</span>
                  <span className="role-pick-hint">{count} шт.</span>
                </span>
                <span
                  className={`role-toggle-check ${active ? 'role-toggle-check-on' : ''}`}
                  aria-hidden="true"
                >
                  {active && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voting & Timer */}
      <section className="surface-card setup-card">
        <span className="setup-label">Голосование</span>
        <div className="direction-toggle-row">
          <button
            type="button"
            id="spy-vote-live"
            className="segmented-btn"
            aria-pressed={config.voteMode === 'live'}
            onClick={() => patch({ voteMode: 'live' })}
          >
            Вживую
          </button>
          <button
            type="button"
            id="spy-vote-secret"
            className="segmented-btn"
            aria-pressed={config.voteMode === 'secret'}
            onClick={() => patch({ voteMode: 'secret' })}
          >
            Тайно
          </button>
        </div>

        <span className="setup-label" style={{ marginTop: '0.3rem' }}>
          Таймер раунда
        </span>
        <div className="timer-option-row">
          {TIMER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              id={`spy-timer-${opt.value}`}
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
          id="spy-more-toggle"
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
              <span>Роли в локации</span>
              <button
                type="button"
                id="spy-toggle-roles"
                className={`toggle-pill ${config.showRoles ? 'toggle-pill-on' : ''}`}
                aria-pressed={config.showRoles}
                onClick={() => onChange((prev) => ({ ...prev, showRoles: !prev.showRoles }))}
              >
                {config.showRoles ? 'Да' : 'Нет'}
              </button>
            </div>

            {clampedSpies > 1 && (
              <div className="compact-switch-row">
                <span>Шпионы знают друг друга</span>
                <button
                  type="button"
                  id="spy-toggle-spies-know"
                  className={`toggle-pill ${config.spiesKnowEachOther ? 'toggle-pill-on' : ''}`}
                  aria-pressed={config.spiesKnowEachOther}
                  onClick={() =>
                    onChange((prev) => ({ ...prev, spiesKnowEachOther: !prev.spiesKnowEachOther }))
                  }
                >
                  {config.spiesKnowEachOther ? 'Да' : 'Нет'}
                </button>
              </div>
            )}

            <div className="compact-switch-row">
              <span>Шторка</span>
              <div className="direction-toggle-row" style={{ width: 'auto' }}>
                <button
                  type="button"
                  id="spy-reveal-tap"
                  className="preset-pill"
                  aria-pressed={config.revealMode === 'tap'}
                  onClick={() => patch({ revealMode: 'tap' })}
                >
                  Нажатие
                </button>
                <button
                  type="button"
                  id="spy-reveal-hold"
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
        <p className="form-error" id="spy-setup-error" role="alert" style={{ textAlign: 'center' }}>
          {validation.error}
        </p>
      )}

      <button
        type="button"
        id="spy-start-btn"
        className="btn btn-primary btn-full mafia-start-cta"
        disabled={!validation.ok}
        onClick={onStart}
      >
        Раздать карты
      </button>
    </div>
  );
}
