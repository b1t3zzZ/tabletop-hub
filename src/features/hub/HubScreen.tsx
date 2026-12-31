import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { checkForAppUpdate } from '../../core/pwa.ts';
import { getInitials } from '../../core/storage.ts';
import type { GameDefinition, Player } from '../../core/types.ts';
import { APP_STAGE_LABEL, APP_VERSION } from '../../core/version.ts';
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
      showToast(`Установлена последняя версия ${APP_VERSION}`);
    } else {
      showToast('Обновление проверяется в браузере');
    }
  };

  return (
    <div className="screen-stack">
      <section className="screen-intro">
        <h1>Вечерний стол</h1>
        <p className="screen-subtitle">
          Один телефон для всей компании — без интернета, рекламы и лишней суеты.
        </p>
      </section>

      {activeSession && (
        <section className="surface-card session-resume-card" id="hub-resume-session-card" aria-label="Незавершённая партия">
          <div className="session-resume-copy">
            <span className="turn-shortcut-eyebrow">Незавершённая партия</span>
            <h2 className="session-resume-title">{activeSession.gameTitle}</h2>
            <p className="screen-subtitle" style={{ fontSize: '0.84rem' }}>
              {activeSession.phaseLabel}
            </p>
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
              aria-label="Сбросить незавершённую партию"
              title="Сбросить"
              onClick={() => setConfirmDiscardOpen(true)}
            >
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      <section className="surface-card company-strip" aria-label="Участники за столом">
        <div className="company-strip-head">
          <span className="company-strip-label">
            За столом сегодня · {activePlayers.length}
          </span>
          <button
            type="button"
            id="hub-edit-players-btn"
            className="text-link-btn"
            onClick={onOpenPlayers}
          >
            {activePlayers.length > 0 ? 'Изменить' : 'Добавить'}
          </button>
        </div>

        {activePlayers.length === 0 ? (
          <p className="screen-subtitle">
            Добавьте имена участников, чтобы сразу проверять готовность игр и запускать инструменты стола.
          </p>
        ) : (
          <div className="avatar-row">
            {activePlayers.map((player) => (
              <span key={player.id} className="avatar-pill">
                <span
                  className="avatar-circle"
                  style={{ backgroundColor: player.color }}
                  aria-hidden="true"
                >
                  {getInitials(player.name)}
                </span>
                <span className="avatar-pill-name">{player.name}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {currentTurnPlayer && (
        <button
          type="button"
          id="hub-turn-shortcut"
          className="turn-shortcut"
          onClick={onOpenTurnOrder}
        >
          <div className="turn-shortcut-copy">
            <span className="turn-shortcut-eyebrow">
              Активная очередь · Раунд {currentTurnRound}
            </span>
            <span className="turn-shortcut-name">
              Сейчас ходит: {currentTurnPlayer.name}
            </span>
          </div>
          <ArrowRight size={20} aria-hidden="true" />
        </button>
      )}

      <section className="games-list" aria-label="Выбор игры">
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

              <p className="game-card-desc">{game.description}</p>

              <div className="game-card-meta">
                <span className="game-card-meta-item">
                  <Users size={15} aria-hidden="true" />
                  <span>
                    {game.minPlayers}–{game.recommendedMaxPlayers}+ чел.
                  </span>
                </span>
                <span className="game-card-meta-item">
                  <Clock size={15} aria-hidden="true" />
                  <span>{game.durationLabel}</span>
                </span>
              </div>

              <div className="game-card-foot">
                <span className={`readiness-text readiness-${readiness.status}`}>
                  <ReadinessIcon size={16} aria-hidden="true" />
                  <span>{readiness.label}</span>
                </span>
                <span className="game-card-arrow">
                  <span>Открыть</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
              </div>
            </button>
          );
        })}
      </section>

      <section className="surface-subtle future-games-note" aria-label="Планы развития">
        <Sparkles size={18} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0, marginTop: '0.1rem' }} />
        <p>
          Платформа модульная: после «Мафии» и «Бункера» сюда легко добавятся «Шпион»,
          «Фальшивый художник», «Контакт» и другие семейные игры.
        </p>
      </section>

      <div className="version-footer">
        <p className="app-version-note" id="app-version-label">
          Версия {APP_VERSION} · {APP_STAGE_LABEL} · Работает оффлайн
        </p>
        <button
          type="button"
          id="check-update-btn"
          className="version-check-btn"
          disabled={checkingUpdate}
          onClick={() => void handleCheckUpdate()}
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{checkingUpdate ? 'Проверяем…' : 'Проверить обновление'}</span>
        </button>
      </div>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Сбросить сохранённую партию?"
        description={`Прогресс «${activeSession?.gameTitle ?? ''}» будет очищен. Участники и компании останутся на месте.`}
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
