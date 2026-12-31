import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  Sparkles,
  Users,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { GameDefinition, ToolTab } from '../../core/types.ts';
import { evaluatePlayerReadiness } from '../../games/registry.ts';

interface GamePreviewScreenProps {
  game: GameDefinition;
  activePlayerCount: number;
  onOpenPlayers: () => void;
  onOpenTool: (tab: ToolTab) => void;
}

export function GamePreviewScreen({
  game,
  activePlayerCount,
  onOpenPlayers,
  onOpenTool,
}: GamePreviewScreenProps) {
  const readiness = evaluatePlayerReadiness(game, activePlayerCount);
  const ReadinessIcon =
    readiness.status === 'optimal'
      ? CheckCircle2
      : readiness.status === 'too_few'
        ? AlertCircle
        : Info;

  const isMafia = game.id === 'mafia';

  return (
    <div className="screen-stack">
      <section className="preview-hero">
        <span className="preview-kicker">
          Предпросмотр темы · {game.stageLabel ?? 'В разработке'}
        </span>
        <h1>{game.title}</h1>
        <p className="screen-subtitle">{game.subtitle}</p>
        <div className="game-card-meta" style={{ marginTop: '0.35rem' }}>
          <span className="game-card-meta-item">
            <Users size={15} aria-hidden="true" />
            <span>
              {game.minPlayers}–{game.recommendedMaxPlayers}+ игроков
            </span>
          </span>
          <span className="game-card-meta-item">
            <Clock size={15} aria-hidden="true" />
            <span>{game.durationLabel}</span>
          </span>
        </div>
      </section>

      <section className="surface-card readiness-box" aria-label="Готовность компании">
        <div className={`readiness-box-head readiness-${readiness.status}`}>
          <ReadinessIcon size={18} aria-hidden="true" />
          <span>{readiness.label}</span>
        </div>
        <p className="screen-subtitle">{readiness.hint}</p>
        {readiness.status === 'too_few' && (
          <button
            type="button"
            id="preview-manage-players-btn"
            className="btn btn-primary btn-compact"
            onClick={onOpenPlayers}
          >
            <Users size={17} aria-hidden="true" />
            <span>Настроить участников</span>
          </button>
        )}
      </section>

      <section className="surface-card" aria-label="Что войдёт в игру">
        <h2 style={{ marginBottom: '0.8rem' }}>Что будет в этой игре</h2>
        <ul className="preview-highlights">
          {game.highlights.map((item) => (
            <li key={item} className="preview-highlight-item">
              <Sparkles size={16} className="preview-highlight-icon" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="surface-subtle" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <p className="screen-subtitle">
          {isMafia
            ? 'Оформление переключилось на тему «Мафии». Сама партия появится на Этапе 3 — а пока можно проверить озвучку фраз ночи (Мафия → Шериф → Доктор), шторку ролей и голосование.'
            : 'Оформление переключилось на тему «Бункера». Сама партия появится на Этапе 4 — а пока можно проверить очередь хода, таймер обсуждения и голосование.'}
        </p>
        <button
          type="button"
          id="preview-open-tool-btn"
          className="btn btn-secondary btn-full"
          onClick={() => onOpenTool(isMafia ? 'voice' : 'turnOrder')}
        >
          {isMafia ? (
            <>
              <Volume2 size={18} aria-hidden="true" />
              <span>Проверить озвучку и шторку</span>
            </>
          ) : (
            <>
              <Wrench size={18} aria-hidden="true" />
              <span>Открыть инструменты стола</span>
            </>
          )}
        </button>
      </section>
    </div>
  );
}
