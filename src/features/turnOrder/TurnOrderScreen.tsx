import {
  ArrowLeft,
  ArrowRight,
  Dices,
  Hand,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipForward,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog.tsx';
import { useToast } from '../../shared/components/Toast.tsx';
import { useTurnOrder } from '../../stores/turnOrderStore.tsx';

interface TurnOrderScreenProps {
  activePlayers: Player[];
  onOpenPlayers: () => void;
  embedded?: boolean;
}

export function TurnOrderScreen({
  activePlayers,
  onOpenPlayers,
  embedded = false,
}: TurnOrderScreenProps) {
  const Heading = embedded ? 'h2' : 'h1';
  const {
    state,
    hasActiveOrder,
    currentPlayerId,
    nextPlayerId,
    untrackedActiveIds,
    drawRandomStart,
    drawFullShuffle,
    setManualStart,
    nextTurn,
    prevTurn,
    jumpToPlayer,
    toggleDirection,
    setDirection,
    toggleSkipPlayer,
    appendMissingPlayers,
    resetTurnOrder,
  } = useTurnOrder();
  const { showToast } = useToast();

  const [isSpinning, setIsSpinning] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const spinTimerRef = useRef<number | null>(null);
  const activeIdsRef = useRef<string[]>([]);

  const activeIds = useMemo(() => activePlayers.map((p) => p.id), [activePlayers]);
  useEffect(() => {
    activeIdsRef.current = activeIds;
  }, [activeIds]);

  const spinningNow = isSpinning && activePlayers.length >= 2;

  const playerMap = useMemo(
    () => new Map(activePlayers.map((p) => [p.id, p])),
    [activePlayers],
  );

  const clearSpin = useCallback(() => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearSpin(), [clearSpin]);

  useEffect(() => {
    if (activePlayers.length < 2) {
      clearSpin();
    }
  }, [activePlayers.length, clearSpin]);

  const finishSpinNow = useCallback(() => {
    clearSpin();
    setIsSpinning(false);
    const ids = activeIdsRef.current;
    if (ids.length >= 2) {
      const winnerId = drawRandomStart(ids, state.direction);
      const winner = winnerId ? playerMap.get(winnerId) : undefined;
      if (winner) {
        showToast(`Первым ходит ${winner.name}`);
      }
    }
  }, [clearSpin, drawRandomStart, state.direction, playerMap, showToast]);

  const startRoulette = () => {
    if (activeIds.length < 2) return;
    clearSpin();
    setIsSpinning(true);

    const totalSteps = 10 + Math.floor(Math.random() * activeIds.length);
    let step = 0;

    const tick = () => {
      setHighlightIndex((prev) => (prev + 1) % Math.max(1, activeIdsRef.current.length));
      step += 1;
      if (step >= totalSteps) {
        finishSpinNow();
        return;
      }
      const progress = step / totalSteps;
      const delay = 60 + Math.round(progress * progress * 150);
      spinTimerRef.current = window.setTimeout(tick, delay);
    };

    spinTimerRef.current = window.setTimeout(tick, 60);
  };

  const handleFullShuffle = () => {
    if (activeIds.length < 2) return;
    const firstId = drawFullShuffle(activeIds, state.direction);
    const first = firstId ? playerMap.get(firstId) : undefined;
    if (first) {
      showToast(`Очередь перемешана. Начинает ${first.name}`);
    }
  };

  const handleManualStart = (playerId: string) => {
    setManualStart(activeIds, playerId, state.direction);
    const p = playerMap.get(playerId);
    if (p) {
      showToast(`Старт с игрока ${p.name}`);
    }
  };

  if (activePlayers.length < 2) {
    return (
      <div className="screen-stack">
        <section className="screen-intro">
          <Heading>Определитель хода</Heading>
          <p className="screen-subtitle">
            Пригодится для «Бункера», «Дурака» или «Верю — не верю» — а в «Мафии» роли просыпаются по очереди (Мафия → Шериф → Доктор).
          </p>
        </section>

        <section className="surface-card empty-state" aria-label="Недостаточно участников">
          <div className="empty-state-icon" aria-hidden="true">
            <Dices size={26} />
          </div>
          <h2>Нужно минимум 2 участника</h2>
          <p className="screen-subtitle">
            Сейчас за столом {activePlayers.length}. Добавьте игроков, и здесь появится честная
            жеребьёвка первого хода.
          </p>
          <button
            type="button"
            id="turn-go-players-btn"
            className="btn btn-primary"
            onClick={onOpenPlayers}
          >
            <Users size={18} aria-hidden="true" />
            <span>Перейти к участникам</span>
          </button>
        </section>
      </div>
    );
  }

  if (spinningNow) {
    return (
      <div className="screen-stack">
        <section className="screen-intro">
          <Heading>Выбираем первого…</Heading>
          <p className="screen-subtitle">Секундочку, крутим жребий по кругу.</p>
        </section>

        <section className="surface-card roulette-panel" aria-live="polite">
          <div className="roulette-track">
            {activePlayers.map((player, idx) => (
              <span
                key={player.id}
                className={`roulette-slot ${idx === highlightIndex % activePlayers.length ? 'roulette-slot-active' : ''}`}
              >
                <span
                  className="avatar-circle"
                  style={{ backgroundColor: player.color }}
                  aria-hidden="true"
                >
                  {getInitials(player.name)}
                </span>
                <span>{player.name}</span>
              </span>
            ))}
          </div>

          <button
            type="button"
            id="roulette-skip-btn"
            className="btn btn-secondary btn-compact"
            onClick={finishSpinNow}
          >
            Сразу показать
          </button>
        </section>
      </div>
    );
  }

  if (!hasActiveOrder) {
    return (
      <div className="screen-stack">
        <section className="screen-intro">
          <Heading>Определитель хода</Heading>
          <p className="screen-subtitle">
            Выберите направление и способ жеребьёвки для {activePlayers.length} участников за столом.
          </p>
        </section>

        <section className="surface-card mode-actions" aria-label="Направление хода">
          <h2>Направление по кругу</h2>
          <div className="direction-toggle-row">
            <button
              type="button"
              id="dir-clockwise-btn"
              className="segmented-btn"
              aria-pressed={state.direction === 'clockwise'}
              onClick={() => setDirection('clockwise')}
            >
              <RotateCw size={16} aria-hidden="true" />
              <span>По часовой</span>
            </button>
            <button
              type="button"
              id="dir-counterclockwise-btn"
              className="segmented-btn"
              aria-pressed={state.direction === 'counterclockwise'}
              onClick={() => setDirection('counterclockwise')}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Против часовой</span>
            </button>
          </div>

          <button
            type="button"
            id="draw-random-start-btn"
            className="btn btn-primary btn-full"
            onClick={startRoulette}
          >
            <Dices size={19} aria-hidden="true" />
            <span>Случайный первый (по кругу)</span>
          </button>

          <button
            type="button"
            id="draw-full-shuffle-btn"
            className="btn btn-secondary btn-full"
            onClick={handleFullShuffle}
          >
            <Shuffle size={18} aria-hidden="true" />
            <span>Перемешать всех</span>
          </button>
        </section>

        <section className="surface-card mode-actions" aria-label="Выбрать первого вручную">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Hand size={17} aria-hidden="true" style={{ color: 'var(--accent)' }} />
            <h2>Выбрать первого вручную</h2>
          </div>
          <div className="manual-grid">
            {activePlayers.map((player) => (
              <button
                key={player.id}
                type="button"
                id={`manual-start-${player.id}`}
                className="manual-chip"
                onClick={() => handleManualStart(player.id)}
              >
                <span
                  className="avatar-circle"
                  style={{ backgroundColor: player.color }}
                  aria-hidden="true"
                >
                  {getInitials(player.name)}
                </span>
                <span>{player.name}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const currentPlayer = currentPlayerId ? playerMap.get(currentPlayerId) ?? null : null;
  const nextPlayer = nextPlayerId ? playerMap.get(nextPlayerId) ?? null : null;
  const skippedSet = new Set(state.skippedIds);
  const currentIsSkipped = currentPlayer ? skippedSet.has(currentPlayer.id) : false;

  return (
    <div className="screen-stack">
      <section className="screen-intro">
        <Heading>Очередь хода</Heading>
        <p className="screen-subtitle">
          Нажмите на любого игрока в списке ниже, чтобы перейти к нему или отметить пропуск хода.
        </p>
      </section>

      {untrackedActiveIds.length > 0 && (
        <section className="sync-banner" id="turn-sync-banner" role="status">
          <p className="sync-banner-text">
            Состав стола изменился: добавились новые участники ({untrackedActiveIds.length}).
            Добавить их в конец текущей очереди или провести новую жеребьёвку?
          </p>
          <div className="sync-banner-actions">
            <button
              type="button"
              id="sync-append-btn"
              className="btn btn-primary btn-compact"
              onClick={() => {
                appendMissingPlayers(activeIds);
                showToast('Новые участники добавлены в конец очереди');
              }}
            >
              Добавить в конец
            </button>
            <button
              type="button"
              id="sync-redraw-btn"
              className="btn btn-secondary btn-compact"
              onClick={resetTurnOrder}
            >
              Пережеребить
            </button>
          </div>
        </section>
      )}

      {currentPlayer && (
        <section className="surface-card turn-hero" aria-live="polite">
          <div className="turn-meta-bar">
            <span className="meta-pill" id="turn-round-pill">
              Раунд {state.round}
            </span>
            <span className="meta-pill" id="turn-direction-pill">
              {state.direction === 'clockwise' ? (
                <>
                  <RotateCw size={13} aria-hidden="true" />
                  <span>По часовой</span>
                </>
              ) : (
                <>
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Против часовой</span>
                </>
              )}
            </span>
          </div>

          <span
            className="avatar-circle avatar-circle-xl"
            style={{ backgroundColor: currentPlayer.color, marginTop: '0.35rem' }}
            aria-hidden="true"
          >
            {getInitials(currentPlayer.name)}
          </span>

          <span className="turn-label">Сейчас ходит</span>
          <div className="turn-player-name" id="current-turn-name">
            {currentPlayer.name}
          </div>

          {nextPlayer && nextPlayer.id !== currentPlayer.id && (
            <p className="turn-next-line" id="next-turn-preview">
              Следующий: <strong>{nextPlayer.name}</strong>
            </p>
          )}
        </section>
      )}

      <section className="turn-controls" aria-label="Управление ходом">
        <button
          type="button"
          id="turn-next-btn"
          className="btn btn-primary btn-full"
          style={{ minHeight: '3.4rem', fontSize: '1.02rem' }}
          onClick={nextTurn}
        >
          <span>Следующий ход</span>
          <ArrowRight size={20} aria-hidden="true" />
        </button>

        <div className="turn-secondary-row">
          <button
            type="button"
            id="turn-prev-btn"
            className="turn-secondary-btn"
            onClick={prevTurn}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Назад</span>
          </button>
          <button
            type="button"
            id="turn-skip-current-btn"
            className="turn-secondary-btn"
            onClick={() => {
              if (!currentPlayer) return;
              toggleSkipPlayer(currentPlayer.id);
              showToast(`${currentPlayer.name} пропускает круг`);
            }}
          >
            <SkipForward size={18} aria-hidden="true" />
            <span>{currentIsSkipped ? 'Вернуть' : 'Пропустить'}</span>
          </button>
          <button
            type="button"
            id="turn-reverse-btn"
            className="turn-secondary-btn"
            onClick={() => {
              toggleDirection();
              showToast(
                state.direction === 'clockwise'
                  ? 'Теперь против часовой'
                  : 'Теперь по часовой',
              );
            }}
          >
            <RefreshCw size={18} aria-hidden="true" />
            <span>Развернуть</span>
          </button>
        </div>
      </section>

      <section aria-label="Полный порядок очереди" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        <div className="section-header">
          <h2 className="section-title">Порядок за столом</h2>
          <button
            type="button"
            id="turn-reset-btn"
            className="text-link-btn"
            onClick={() => setConfirmResetOpen(true)}
          >
            Новая жеребьёвка
          </button>
        </div>

        <div className="player-list" id="turn-queue-list">
          {state.orderIds.map((pid, idx) => {
            const p = playerMap.get(pid);
            if (!p) return null;
            const isCurrent = idx === state.currentIndex;
            const isSkipped = skippedSet.has(pid);

            return (
              <div
                key={pid}
                id={`queue-item-${pid}`}
                className={`queue-item ${isCurrent ? 'queue-item-current' : ''} ${isSkipped ? 'queue-item-skipped' : ''}`}
              >
                <span className="seat-number">{idx + 1}</span>
                <button
                  type="button"
                  className="queue-select-btn"
                  aria-label={`Передать ход игроку ${p.name}`}
                  onClick={() => {
                    if (!isCurrent) {
                      jumpToPlayer(pid);
                      showToast(`Ход передан игроку ${p.name}`);
                    }
                  }}
                >
                  <span
                    className="avatar-circle avatar-circle-md"
                    style={{ backgroundColor: p.color }}
                    aria-hidden="true"
                  >
                    {getInitials(p.name)}
                  </span>
                  <span className="queue-item-name">{p.name}</span>
                  {isCurrent && <span className="queue-item-badge">Ходит</span>}
                </button>
                <button
                  type="button"
                  className="queue-skip-btn"
                  aria-pressed={isSkipped}
                  aria-label={isSkipped ? `Вернуть ${p.name} в очередь` : `Пропустить ${p.name}`}
                  onClick={() => toggleSkipPlayer(pid)}
                >
                  {isSkipped ? 'Вернуть' : 'Проп.'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Начать новую жеребьёвку?"
        description="Текущая очередь и номер раунда сбросятся, чтобы выбрать нового первого игрока."
        confirmLabel="Сбросить"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          resetTurnOrder();
          showToast('Жеребьёвка сброшена');
        }}
      />
    </div>
  );
}
