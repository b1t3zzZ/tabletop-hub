import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Shield,
  Sparkles,
  TimerOff,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import { GameTimer } from '../../engine/timer/GameTimer.tsx';
import {
  getCurrentRoundSpec,
  getNextPendingPlayerId,
  getRemainingRevealsForPlayer,
} from './bunkerEngine.ts';
import { CONDITION_GROUP_LABELS, TRAIT_LABELS, TRAIT_ORDER } from './types.ts';
import type { BunkerGameState } from './types.ts';

interface BunkerTableScreenProps {
  game: BunkerGameState;
  onOpenDossier: (playerId: string) => void;
  onDismissBanner: () => void;
  onToggleTimerEnabled: (enabled: boolean) => void;
  onAdvanceRound: () => void;
  onStartVote: () => void;
  onRequestExit: () => void;
}

export function BunkerTableScreen({
  game,
  onOpenDossier,
  onDismissBanner,
  onToggleTimerEnabled,
  onAdvanceRound,
  onStartVote,
  onRequestExit,
}: BunkerTableScreenProps) {
  const [scenarioOpen, setScenarioOpen] = useState(true);
  const [logOpen, setLogOpen] = useState(false);

  const spec = getCurrentRoundSpec(game);
  const alivePlayers = game.players.filter((p) => p.alive);
  const exiledPlayers = game.players.filter((p) => !p.alive);
  const nextPendingId = getNextPendingPlayerId(game);
  const nextPendingPlayer = nextPendingId
    ? alivePlayers.find((p) => p.id === nextPendingId) ?? null
    : null;
  const completedCount = alivePlayers.filter(
    (p) => getRemainingRevealsForPlayer(game, p.id) === 0,
  ).length;

  const revealedConditions = game.bunkerCards.filter((c) => c.revealed);

  return (
    <div className="screen-stack bunker-table-stack">
      {/* Compact top bar */}
      <div className="mafia-title-row">
        <div className="bunker-round-heading">
          <span className="turn-label">
            {spec.isOvertime ? 'Доп. раунд' : `Раунд ${game.round}`}
          </span>
          <span className="meta-pill bunker-slots-pill">
            Мест: {game.config.bunkerSlots} / Живы: {alivePlayers.length}
          </span>
        </div>
        <button
          type="button"
          id="bunker-table-exit-btn"
          className="text-link-btn"
          onClick={onRequestExit}
        >
          Выйти
        </button>
      </div>

      {/* Collapsible Scenario + Bunker Conditions */}
      <section className="surface-card bunker-scenario-card">
        <button
          type="button"
          id="bunker-scenario-toggle"
          className="bunker-scenario-head"
          aria-expanded={scenarioOpen}
          onClick={() => setScenarioOpen((prev) => !prev)}
        >
          <div className="bunker-trait-copy">
            <span className="bunker-scenario-title">{game.catastrophe.title}</span>
            <span className="role-pick-hint">
              Срок: {game.catastrophe.duration} · Условия: {revealedConditions.length}/{game.bunkerCards.length}
            </span>
          </div>
          {scenarioOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {scenarioOpen && (
          <div className="bunker-scenario-body">
            <p className="bunker-surface-line">{game.catastrophe.surface}</p>
            <div className="bunker-conditions-grid">
              {revealedConditions.map((card) => (
                <div key={card.id} className="bunker-condition-item">
                  <span className="bunker-condition-group">
                    {CONDITION_GROUP_LABELS[card.group]}
                  </span>
                  <span className="bunker-condition-title">{card.title}</span>
                  <span className="role-pick-hint">{card.detail}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recent Event Banner */}
      {game.lastBanner && (
        <div className="bunker-event-banner" id="bunker-event-banner" role="status">
          <Sparkles size={15} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span className="bunker-event-text">{game.lastBanner}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Скрыть уведомление"
            onClick={onDismissBanner}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Round Action Bar */}
      {nextPendingPlayer ? (
        <section className="surface-card bunker-turn-bar">
          <div className="section-header">
            <span className="setup-label">Открытие карт</span>
            <span className="setup-counter" id="bunker-reveal-progress">
              Готовы: {completedCount}/{alivePlayers.length}
            </span>
          </div>
          <button
            type="button"
            id="bunker-next-dossier-btn"
            className="btn btn-primary btn-full"
            onClick={() => onOpenDossier(nextPendingPlayer.id)}
          >
            <Eye size={18} aria-hidden="true" />
            <span>Ход: {nextPendingPlayer.name} — досье</span>
          </button>
        </section>
      ) : (
        <div className="screen-stack" style={{ gap: '0.7rem' }}>
          {game.config.timerSeconds > 0 ? (
            <GameTimer
              title="Обсуждение"
              variant="compact"
              initialSeconds={game.config.timerSeconds}
              enabled
              onEnabledChange={onToggleTimerEnabled}
              allowDisable
            />
          ) : (
            <div className="surface-subtle bunker-timer-off-row">
              <span className="compact-util-left" style={{ color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 600 }}>
                <TimerOff size={16} aria-hidden="true" />
                <span>Без таймера</span>
              </span>
              <button
                type="button"
                id="bunker-enable-timer-btn"
                className="btn btn-secondary btn-compact"
                onClick={() => onToggleTimerEnabled(true)}
              >
                Включить
              </button>
            </div>
          )}

          {spec.hasVote ? (
            <button
              type="button"
              id="bunker-go-vote-btn"
              className="btn btn-primary btn-full mafia-start-cta"
              onClick={onStartVote}
            >
              Голосование
            </button>
          ) : (
            <button
              type="button"
              id="bunker-next-round-btn"
              className="btn btn-primary btn-full mafia-start-cta"
              onClick={onAdvanceRound}
            >
              Раунд {game.round + 1}
            </button>
          )}
        </div>
      )}

      {/* Alive Players */}
      <section className="bunker-players-list" aria-label="Участники за столом">
        {alivePlayers.map((p) => {
          const remaining = getRemainingRevealsForPlayer(game, p.id);
          const revealedTraits = TRAIT_ORDER.filter((cat) => p.traits[cat].revealed);
          const hiddenCount = TRAIT_ORDER.length - revealedTraits.length;
          const hasUnusedCards = p.actionCards.some((c) => !c.used);
          const isImmune = p.immuneRound === game.round;

          return (
            <article
              key={p.id}
              className={`surface-card bunker-player-card ${isImmune ? 'bunker-player-immune' : ''}`}
              id={`bunker-player-card-${p.id}`}
            >
              <div className="bunker-player-top">
                <span className="vote-option-left">
                  <span
                    className="avatar-circle avatar-circle-md"
                    style={{ backgroundColor: p.color }}
                    aria-hidden="true"
                  >
                    {getInitials(p.name)}
                  </span>
                  <span className="bunker-player-meta">
                    <span className="bunker-player-name">{p.name}</span>
                    <span className="bunker-player-tags">
                      {isImmune && (
                        <span className="immune-tag">
                          <Shield size={11} aria-hidden="true" />
                          <span>Иммунитет</span>
                        </span>
                      )}
                      {remaining > 0 ? (
                        <span className="bunker-mini-tag bunker-mini-pending">
                          Ещё {remaining}
                        </span>
                      ) : (
                        <span className="bunker-mini-tag bunker-mini-done">
                          <CheckCircle2 size={11} aria-hidden="true" />
                          <span>Готов</span>
                        </span>
                      )}
                      {hasUnusedCards && (
                        <span className="bunker-mini-tag">
                          <Sparkles size={11} aria-hidden="true" />
                          <span>{p.actionCards.filter((c) => !c.used).length}</span>
                        </span>
                      )}
                    </span>
                  </span>
                </span>

                <button
                  type="button"
                  id={`bunker-open-dossier-${p.id}`}
                  className="btn btn-secondary btn-compact"
                  onClick={() => onOpenDossier(p.id)}
                >
                  Досье
                </button>
              </div>

              {revealedTraits.length > 0 ? (
                <div className="bunker-revealed-grid">
                  {revealedTraits.map((cat) => (
                    <div key={cat} className="bunker-revealed-line">
                      <span className="bunker-revealed-cat">{TRAIT_LABELS[cat]}:</span>
                      <span className="bunker-revealed-val">{p.traits[cat].value}</span>
                    </div>
                  ))}
                  {hiddenCount > 0 && (
                    <span className="bunker-hidden-counter">Скрыто: {hiddenCount}</span>
                  )}
                </div>
              ) : (
                <span className="bunker-hidden-counter">Все характеристики скрыты</span>
              )}
            </article>
          );
        })}
      </section>

      {/* Exiled Players */}
      {exiledPlayers.length > 0 && (
        <section className="bunker-exiled-section">
          <span className="setup-label">Вне бункера ({exiledPlayers.length})</span>
          <div className="bunker-players-list">
            {exiledPlayers.map((p) => {
              const revealedTraits = TRAIT_ORDER.filter((cat) => p.traits[cat].revealed);
              return (
                <article key={p.id} className="surface-card bunker-player-card bunker-player-exiled">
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
                    <span className="meta-pill">Выбыл · Р{p.exiledRound}</span>
                  </div>
                  {revealedTraits.length > 0 && (
                    <div className="bunker-revealed-grid">
                      {revealedTraits.map((cat) => (
                        <div key={cat} className="bunker-revealed-line">
                          <span className="bunker-revealed-cat">{TRAIT_LABELS[cat]}:</span>
                          <span className="bunker-revealed-val">{p.traits[cat].value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Chronicle */}
      {game.log.length > 0 && (
        <section>
          <button
            type="button"
            id="bunker-log-toggle"
            className="disclosure-btn"
            aria-expanded={logOpen}
            onClick={() => setLogOpen((prev) => !prev)}
          >
            <span>Хроника ({game.log.length})</span>
            {logOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          {logOpen && (
            <div className="surface-card disclosure-body" id="bunker-log-panel">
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
    </div>
  );
}
