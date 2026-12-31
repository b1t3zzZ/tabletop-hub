import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Dices,
  Info,
  Play,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { checkForAppUpdate } from '../../core/pwa.ts';
import { getInitials } from '../../core/storage.ts';
import type { GameDefinition, Player } from '../../core/types.ts';
import { APP_VERSION } from '../../core/version.ts';
import type { SavedGameSession } from '../../engine/sessionStore.tsx';
import { evaluatePlayerReadiness, GAME_REGISTRY } from '../../games/registry.ts';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog.tsx';
import { useToast } from '../../shared/components/Toast.tsx';

interface HubScreenProps {
  activePlayers: Player[];
  activeSession: SavedGameSession | null;
  currentTurnPlayer: Player | null;
  currentTurnRound: number;
  onOpenPlayers: () => void;
  onOpenTurnOrder: () => void;
  onResumeSession: (session: SavedGameSession) => void;
  onDiscardSession: () => void;
  onSelectGame: (game: GameDefinition) => void;
}

export function HubScreen({
  activePlayers,
  activeSession,
  currentTurnPlayer,
  currentTurnRound,
  onOpenPlayers,
  onOpenTurnOrder,
  onResumeSession,
  onDiscardSession,
  onSelectGame,
}: HubScreenProps) {
  const { showToast } = useToast();
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const result = await checkForAppUpdate();
    setCheckingUpdate(false);

    if (result === 'updating') {
      showToast('Загружаем обновление…', { durationMs: 4000 });
    } else if (result === 'up_to_date') {
      showToast(`Актуальная версия ${APP_VERSION}`);
    } else {
      showToast('Проверка доступна в браузере');
    }
  };

  return (
    <div className="screen-stack hub-stack">
      <h1 className="hub-heading">Игры</h1>

      {activeSession && (
        <section
          className="surface-card session-resume-compact"
          id="hub-resume-session-card"
          aria-label="Незавершённая партия"
        >
          <div className="session-resume-copy">
            <span className="turn-shortcut-eyebrow">
              {activeSession.gameTitle} · {activeSession.phaseLabel}
            </span>
          </div>
          <div className="session-resume-actions">
            <button
              type="button"
              id="hub-resume-session-btn"
              className="btn btn-primary btn-compact"
              onClick={() => onResumeSession(activeSession)}
            >
              <Play size={15} aria-hidden="true" />
              <span>Продолжить</span>
            </button>
            <button
              type="button"
              id="hub-discard-session-btn"
              className="icon-btn icon-btn-danger"
              aria-label="Сбросить партию"
              title="Сбросить"
              onClick={() => setConfirmDiscardOpen(true)}
            >
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      <button
        type="button"
        id="hub-edit-players-btn"
        className="surface-card compact-roster-bar"
        onClick={onOpenPlayers}
        aria-label={`Игроки: ${activePlayers.length}. Изменить`}
      >
        <div className="compact-roster-left">
          <span className="compact-roster-label">Игроки ({activePlayers.length})</span>
          {activePlayers.length > 0 ? (
            <div className="avatar-row compact-avatar-row">
              {activePlayers.slice(0, 6).map((player) => (
                <span
                  key={player.id}
                  className="avatar-circle"
                  style={{ backgroundColor: player.color }}
                  title={player.name}
                  aria-hidden="true"
                >
                  {getInitials(player.name)}
                </span>
              ))}
              {activePlayers.length > 6 && (
                <span className="avatar-overflow">+{activePlayers.length - 6}</span>
              )}
            </div>
          ) : (
            <span className="compact-roster-empty">Добавить</span>
          )}
        </div>
        <ArrowRight size={17} aria-hidden="true" style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
      </button>

      <section className="games-list" aria-label="Список игр">
        {GAME_REGISTRY.map((game) => {
          const readiness = evaluatePlayerReadiness(game, activePlayers.length);
          const ReadinessIcon =
            readiness.status === 'optimal'
              ? CheckCircle2
              : readiness.status === 'too_few'
                ? AlertCircle
                : Info;

          return (
            <button
              key={game.id}
              type="button"
              id={`game-card-${game.id}`}
              className={`game-card game-card-${game.id}`}
              onClick={() => onSelectGame(game)}
            >
              <div className="game-card-top">
                <div className="game-card-title-group">
                  <span className="game-card-title">{game.title}</span>
                  <span className="game-card-subtitle">{game.subtitle}</span>
                </div>
                {game.stageLabel && (
                  <span className="game-stage-tag">{game.stageLabel}</span>
                )}
              </div>

              <div className="game-card-meta">
                <span className="game-card-meta-item">
                  <Users size={14} aria-hidden="true" />
                  <span>
                    {game.minPlayers}–{game.recommendedMaxPlayers}+
                  </span>
                </span>
                <span className="game-card-meta-item">
                  <Clock size={14} aria-hidden="true" />
                  <span>{game.durationLabel}</span>
                </span>
              </div>

              <div className="game-card-foot">
                <span className={`readiness-text readiness-${readiness.status}`}>
                  <ReadinessIcon size={15} aria-hidden="true" />
                  <span>{readiness.label}</span>
                </span>
                <span className="game-card-arrow">
                  <span>{game.status === 'ready' ? 'Играть' : 'Открыть'}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </span>
              </div>
            </button>
          );
        })}
      </section>

      <button
        type="button"
        id="hub-turn-order-btn"
        className="surface-subtle compact-util-row"
        onClick={onOpenTurnOrder}
      >
        <span className="compact-util-left">
          <Dices size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <span className="compact-util-title">Жеребьёвка хода</span>
        </span>
        <span className="compact-util-meta">
          {currentTurnPlayer
            ? `${currentTurnPlayer.name} · Р${currentTurnRound}`
            : 'Кто первый'}
        </span>
      </button>

      <footer className="quiet-footer">
        <span id="app-version-label">v{APP_VERSION}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          id="check-update-btn"
          className="quiet-link-btn"
          disabled={checkingUpdate}
          onClick={() => void handleCheckUpdate()}
        >
          <RefreshCw size={12} aria-hidden="true" />
          <span>{checkingUpdate ? 'Проверка…' : 'Обновить'}</span>
        </button>
      </footer>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Сбросить партию?"
        description={`«${activeSession?.gameTitle ?? ''}» закроется. Игроки останутся.`}
        confirmLabel="Сбросить"
        danger
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onDiscardSession();
        }}
      />
    </div>
  );
}
