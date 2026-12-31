import { Pause, Play, Plus, RotateCcw, Timer, TimerOff } from 'lucide-react';
import { useCallback } from 'react';
import { useAudio } from '../audioContext.tsx';
import { useWakeLock } from '../wakeLock.ts';
import { formatSeconds, useCountdown } from './useCountdown.ts';

export const TIMER_PRESETS = [
  { label: '30 с', seconds: 30 },
  { label: '1 мин', seconds: 60 },
  { label: '2 мин', seconds: 120 },
  { label: '3 мин', seconds: 180 },
  { label: '5 мин', seconds: 300 },
] as const;

interface GameTimerProps {
  initialSeconds?: number;
  title?: string;
  enabled: boolean;
  onEnabledChange?: (next: boolean) => void;
  allowDisable?: boolean;
  variant?: 'full' | 'compact';
  announceOnFinish?: boolean;
  onComplete?: () => void;
  onFinishEarly?: () => void;
  finishEarlyLabel?: string;
}

export function GameTimer({
  initialSeconds = 60,
  title = 'Таймер обсуждения',
  enabled,
  onEnabledChange,
  allowDisable = true,
  variant = 'full',
  announceOnFinish = true,
  onComplete,
  onFinishEarly,
  finishEarlyLabel = 'Завершить обсуждение',
}: GameTimerProps) {
  const { playCue, speakLine } = useAudio();

  const handleWarn = useCallback(() => {
    playCue('timer_warn');
  }, [playCue]);

  const handleDone = useCallback(() => {
    if (announceOnFinish) {
      void speakLine('Время вышло.', 'timer_done');
    } else {
      playCue('timer_done');
    }
    onComplete?.();
  }, [announceOnFinish, speakLine, playCue, onComplete]);

  const timer = useCountdown({
    initialSeconds,
    onWarn: handleWarn,
    onComplete: handleDone,
  });

  useWakeLock(enabled && timer.status === 'running');

  const isWarning =
    timer.status === 'running' &&
    timer.remainingSeconds <= 10 &&
    timer.remainingSeconds > 0;
  const isFinished = timer.status === 'finished';

  const radius = variant === 'compact' ? 38 : 66;
  const stroke = variant === 'compact' ? 5 : 7;
  const svgSize = (radius + stroke) * 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - timer.progress);

  if (!enabled) {
    return (
      <section className="surface-card timer-disabled-card" id="game-timer-disabled">
        <div className="timer-header-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <TimerOff size={18} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
            <h2>Без таймера</h2>
          </div>
          {allowDisable && onEnabledChange && (
            <button
              type="button"
              id="timer-toggle-enabled-btn"
              className="btn btn-secondary btn-compact"
              onClick={() => onEnabledChange(true)}
            >
              Включить таймер
            </button>
          )}
        </div>
        <p className="screen-subtitle">
          Обсуждение идёт без ограничения по времени — можно спокойно доспорить и перейти дальше.
        </p>
        {onFinishEarly && (
          <button
            type="button"
            id="timer-finish-early-btn"
            className="btn btn-primary btn-full"
            onClick={onFinishEarly}
          >
            {finishEarlyLabel}
          </button>
        )}
      </section>
    );
  }

  return (
    <section
      className={`surface-card timer-card ${variant === 'compact' ? 'timer-compact' : ''} ${isWarning ? 'timer-warning' : ''} ${isFinished ? 'timer-finished' : ''}`}
      id="game-timer-card"
      aria-label={title}
    >
      <div className="timer-header-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
          <Timer size={18} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <h2>{title}</h2>
        </div>
        {allowDisable && onEnabledChange && (
          <button
            type="button"
            id="timer-toggle-enabled-btn"
            className="text-link-btn"
            onClick={() => {
              timer.pause();
              onEnabledChange(false);
            }}
          >
            Без таймера
          </button>
        )}
      </div>

      <div className="timer-ring-wrap">
        <svg
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          className="timer-svg"
          aria-hidden="true"
        >
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
          />
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke={isFinished ? 'var(--danger)' : isWarning ? 'var(--warning)' : 'var(--accent)'}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="timer-progress-circle"
          />
        </svg>

        <div className="timer-readout-center" aria-live={isFinished ? 'assertive' : 'off'}>
          <span className="timer-digits" id="timer-digits">
            {formatSeconds(timer.remainingSeconds)}
          </span>
          <span className="timer-status-text" id="timer-status-text">
            {isFinished
              ? 'Время вышло'
              : timer.status === 'running'
                ? isWarning
                  ? 'Осталось мало'
                  : 'Идёт отсчёт'
                : timer.status === 'paused'
                  ? 'Пауза'
                  : 'Готов'}
          </span>
        </div>
      </div>

      {timer.status === 'idle' && (
        <>
          <div className="timer-presets" role="group" aria-label="Быстрый выбор времени">
            {TIMER_PRESETS.map((preset) => (
              <button
                key={preset.seconds}
                type="button"
                id={`timer-preset-${preset.seconds}`}
                className="preset-pill"
                aria-pressed={timer.totalSeconds === preset.seconds}
                onClick={() => timer.setDuration(preset.seconds)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="timer-fine-row">
            <button
              type="button"
              id="timer-minus-15-btn"
              className="btn btn-ghost btn-compact"
              onClick={() => timer.addSeconds(-15)}
              disabled={timer.remainingSeconds <= 15}
            >
              −15 с
            </button>
            <button
              type="button"
              id="timer-plus-15-btn"
              className="btn btn-ghost btn-compact"
              onClick={() => timer.addSeconds(15)}
            >
              +15 с
            </button>
          </div>
        </>
      )}

      <div className="timer-controls">
        <button
          type="button"
          id="timer-start-pause-btn"
          className="btn btn-primary btn-full"
          onClick={() => {
            playCue('tap');
            timer.toggle();
          }}
        >
          {timer.status === 'running' ? (
            <>
              <Pause size={19} aria-hidden="true" />
              <span>Пауза</span>
            </>
          ) : (
            <>
              <Play size={19} aria-hidden="true" />
              <span>
                {timer.status === 'paused'
                  ? 'Продолжить'
                  : isFinished
                    ? 'Запустить снова'
                    : 'Старт'}
              </span>
            </>
          )}
        </button>

        <div className="timer-secondary-row">
          <button
            type="button"
            id="timer-add-30-btn"
            className="btn btn-secondary btn-compact"
            onClick={() => {
              playCue('tick');
              timer.addSeconds(30);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>30 сек</span>
          </button>
          <button
            type="button"
            id="timer-reset-btn"
            className="btn btn-ghost btn-compact"
            onClick={() => timer.reset()}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Сброс</span>
          </button>
        </div>

        {onFinishEarly && (
          <button
            type="button"
            id="timer-finish-early-btn"
            className="btn btn-ghost btn-full btn-compact"
            onClick={onFinishEarly}
          >
            {finishEarlyLabel}
          </button>
        )}
      </div>
    </section>
  );
}
