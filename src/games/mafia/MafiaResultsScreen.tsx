import { ChevronDown, ChevronUp, RotateCcw, Trophy } from 'lucide-react';
import { useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import { getRoleMeta } from './roles.ts';
import type { MafiaGameState } from './types.ts';

interface MafiaResultsScreenProps {
  game: MafiaGameState;
  onPlayAgain: () => void;
  onOpenSetup: () => void;
  onExit: () => void;
}

export function MafiaResultsScreen({
  game,
  onPlayAgain,
  onOpenSetup,
  onExit,
}: MafiaResultsScreenProps) {
  const [logOpen, setLogOpen] = useState(false);

  const title =
    game.winner === 'town'
      ? 'Победа города'
      : game.winner === 'town_no_mafia'
        ? 'Победа! Мафии не было'
        : 'Победа мафии';

  return (
    <div className="screen-stack">
      <section className="surface-card mafia-victory-card" id="mafia-victory-card">
        <Trophy size={38} aria-hidden="true" style={{ color: 'var(--accent)' }} />
        <h1 id="mafia-winner-title">{title}</h1>
        <p className="screen-subtitle">{game.winnerReason}</p>
      </section>

      <section className="surface-card setup-card">
        <span className="setup-label">Роли</span>
        <div className="results-roles-list">
          {game.players.map((p) => {
            const initialMeta = getRoleMeta(p.initialRole);
            const currentMeta = getRoleMeta(p.currentRole);
            const swapped = p.initialRole !== p.currentRole;

            return (
              <div key={p.id} className="host-role-row">
                <span className="vote-option-left">
                  <span
                    className="avatar-circle"
                    style={{ backgroundColor: p.color }}
                    aria-hidden="true"
                  >
                    {getInitials(p.name)}
                  </span>
                  <span style={{ fontWeight: 700 }}>{p.name}</span>
                </span>
                <span className={`role-badge role-badge-${currentMeta.accent}`}>
                  {swapped ? `${initialMeta.name} → ${currentMeta.name}` : currentMeta.name}
                </span>
              </div>
            );
          })}
        </div>

        {game.centerCards.length > 0 && (
          <div className="center-reveal-strip" id="mafia-center-reveal">
            <span className="setup-label">Центр</span>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {game.centerCards.map((c, idx) => (
                <span key={idx} className={`role-badge role-badge-${getRoleMeta(c).accent}`}>
                  {getRoleMeta(c).name}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {game.log.length > 0 && (
        <section>
          <button
            type="button"
            id="mafia-log-toggle"
            className="disclosure-btn"
            aria-expanded={logOpen}
            onClick={() => setLogOpen((prev) => !prev)}
          >
            <span>Хроника ({game.log.length})</span>
            {logOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          {logOpen && (
            <div className="surface-card disclosure-body" id="mafia-log-panel">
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
          id="mafia-play-again-btn"
          className="btn btn-primary btn-full"
          onClick={onPlayAgain}
        >
          <RotateCcw size={18} />
          <span>Сыграть ещё раз</span>
        </button>
        <div className="timer-secondary-row">
          <button
            type="button"
            id="mafia-back-setup-btn"
            className="btn btn-secondary btn-compact"
            onClick={onOpenSetup}
          >
            Настройки
          </button>
          <button
            type="button"
            id="mafia-exit-hub-btn"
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
