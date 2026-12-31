import { ChevronDown, ChevronUp, Eye, EyeOff, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import { CONDITION_GROUP_LABELS, TRAIT_LABELS, TRAIT_ORDER } from './types.ts';
import type { BunkerGameState } from './types.ts';

interface BunkerResultsScreenProps {
  game: BunkerGameState;
  onPlayAgain: () => void;
  onOpenSetup: () => void;
  onExit: () => void;
}

export function BunkerResultsScreen({
  game,
  onPlayAgain,
  onOpenSetup,
  onExit,
}: BunkerResultsScreenProps) {
  const [revealExiled, setRevealExiled] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const survivors = game.players.filter((p) => p.alive);
  const exiled = game.players.filter((p) => !p.alive);

  return (
    <div className="screen-stack">
      <section className="surface-card mafia-victory-card" id="bunker-victory-card">
        <ShieldCheck size={40} aria-hidden="true" style={{ color: 'var(--accent)' }} />
        <h1 id="bunker-winner-title">Бункер закрыт</h1>
        <p className="screen-subtitle">
          В бункере: {survivors.length} из {game.players.length} · {game.catastrophe.title} ({game.catastrophe.duration})
        </p>
      </section>

      {/* Survivors */}
      <section className="bunker-exiled-section">
        <span className="setup-label">Прошли в бункер ({survivors.length})</span>
        <div className="bunker-players-list">
          {survivors.map((p) => (
            <article key={p.id} className="surface-card bunker-player-card bunker-survivor-card">
              <div className="bunker-player-top">
                <span className="vote-option-left">
                  <span
                    className="avatar-circle avatar-circle-md"
                    style={{ backgroundColor: p.color }}
                    aria-hidden="true"
                  >
                    {getInitials(p.name)}
                  </span>
                  <span className="bunker-player-name">{p.name}</span>
                </span>
                <span className="bunker-open-tag">В бункере</span>
              </div>
              <div className="bunker-revealed-grid">
                {TRAIT_ORDER.map((cat) => {
                  const trait = p.traits[cat];
                  return (
                    <div key={cat} className="bunker-revealed-line">
                      <span className="bunker-revealed-cat">{TRAIT_LABELS[cat]}:</span>
                      <span className="bunker-revealed-val">
                        {trait.value}
                        {!trait.revealed && <span className="bunker-secret-pill">Секрет</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Exiled */}
      {exiled.length > 0 && (
        <section className="bunker-exiled-section">
          <div className="section-header">
            <span className="setup-label">Остались снаружи ({exiled.length})</span>
            <button
              type="button"
              id="bunker-reveal-exiled-btn"
              className="btn btn-secondary btn-compact"
              onClick={() => setRevealExiled((prev) => !prev)}
            >
              {revealExiled ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              <span>{revealExiled ? 'Скрыть секреты' : 'Открыть секреты выбывших'}</span>
            </button>
          </div>
          <div className="bunker-players-list">
            {exiled.map((p) => {
              const shownCats = revealExiled
                ? TRAIT_ORDER
                : TRAIT_ORDER.filter((cat) => p.traits[cat].revealed);
              return (
                <article key={p.id} className="surface-card bunker-player-card">
                  <div className="bunker-player-top">
                    <span className="vote-option-left">
                      <span
                        className="avatar-circle"
                        style={{ backgroundColor: p.color }}
                        aria-hidden="true"
                      >
                        {getInitials(p.name)}
                      </span>
                      <span className="bunker-player-name">{p.name}</span>
                    </span>
                    <span className="meta-pill">Р{p.exiledRound}</span>
                  </div>
                  {shownCats.length > 0 ? (
                    <div className="bunker-revealed-grid">
                      {shownCats.map((cat) => {
                        const trait = p.traits[cat];
                        return (
                          <div key={cat} className="bunker-revealed-line">
                            <span className="bunker-revealed-cat">{TRAIT_LABELS[cat]}:</span>
                            <span className="bunker-revealed-val">
                              {trait.value}
                              {!trait.revealed && <span className="bunker-secret-pill">Секрет</span>}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="bunker-hidden-counter">Ни одной карты не было открыто</span>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* All bunker conditions */}
      <section className="surface-card setup-card">
        <span className="setup-label">Условия бункера</span>
        <div className="bunker-conditions-grid">
          {game.bunkerCards.map((card) => (
            <div key={card.id} className="bunker-condition-item">
              <div className="section-header">
                <span className="bunker-condition-group">
                  {CONDITION_GROUP_LABELS[card.group]}
                </span>
                {!card.revealed && <span className="bunker-secret-pill">Не открыто</span>}
              </div>
              <span className="bunker-condition-title">{card.title}</span>
              <span className="role-pick-hint">{card.detail}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Chronicle */}
      {game.log.length > 0 && (
        <section>
          <button
            type="button"
            id="bunker-results-log-toggle"
            className="disclosure-btn"
            aria-expanded={logOpen}
            onClick={() => setLogOpen((prev) => !prev)}
          >
            <span>Хроника ({game.log.length})</span>
            {logOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          {logOpen && (
            <div className="surface-card disclosure-body">
              {game.log.map((item) => (
                <div key={item.id} className="chronicle-row">
                  <span className="chronicle-label">{item.label}</span>
                  <span className="chronicle-detail">{item.detail}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="turn-controls">
        <button
          type="button"
          id="bunker-play-again-btn"
          className="btn btn-primary btn-full"
          onClick={onPlayAgain}
        >
          <RotateCcw size={18} aria-hidden="true" />
          <span>Сыграть ещё раз</span>
        </button>
        <div className="timer-secondary-row">
          <button
            type="button"
            id="bunker-back-setup-btn"
            className="btn btn-secondary btn-compact"
            onClick={onOpenSetup}
          >
            Настройки
          </button>
          <button
            type="button"
            id="bunker-exit-hub-btn"
            className="btn btn-ghost btn-compact"
            onClick={onExit}
          >
            В игры
          </button>
        </div>
      </div>
    </div>
  );
}
