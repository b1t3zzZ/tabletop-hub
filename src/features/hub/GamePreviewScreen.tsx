import { AlertCircle, CheckCircle2, Clock, Info, Users } from 'lucide-react';
import type { GameDefinition } from '../../core/types.ts';
import { evaluatePlayerReadiness } from '../../games/registry.ts';

interface GamePreviewScreenProps {
  game: GameDefinition;
  activePlayerCount: number;
  onOpenPlayers: () => void;
}

export function GamePreviewScreen({
  game,
  activePlayerCount,
  onOpenPlayers,
}: GamePreviewScreenProps) {
  const readiness = evaluatePlayerReadiness(game, activePlayerCount);
  const ReadinessIcon =
    readiness.status === 'optimal'
      ? CheckCircle2
      : readiness.status === 'too_few'
        ? AlertCircle
        : Info;

  return (
    <div className="screen-stack">
      <section className="preview-hero">
        <span className="preview-kicker">{game.stageLabel ?? 'Скоро'}</span>
        <h1>{game.title}</h1>
        <p className="screen-subtitle">{game.subtitle}</p>
        <div className="game-card-meta" style={{ marginTop: '0.25rem' }}>
          <span className="game-card-meta-item">
            <Users size={15} aria-hidden="true" />
            <span>
              {game.minPlayers}–{game.recommendedMaxPlayers}+
            </span>
          </span>
          <span className="game-card-meta-item">
            <Clock size={15} aria-hidden="true" />
            <span>{game.durationLabel}</span>
          </span>
        </div>
      </section>

      <section className="surface-card readiness-box">
        <div className={`readiness-box-head readiness-${readiness.status}`}>
          <ReadinessIcon size={18} aria-hidden="true" />
          <span>{readiness.label}</span>
        </div>
        {readiness.status === 'too_few' && (
          <button
            type="button"
            id="preview-manage-players-btn"
            className="btn btn-primary btn-compact"
            onClick={onOpenPlayers}
          >
            <Users size={16} aria-hidden="true" />
            <span>Добавить игроков</span>
          </button>
        )}
      </section>

      <section className="surface-card">
        <ul className="preview-highlights">
          {game.highlights.map((item) => (
            <li key={item} className="preview-highlight-item">
              <span className="preview-bullet" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
