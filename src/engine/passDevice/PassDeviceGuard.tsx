import { Eye, EyeOff, Lock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { getInitials } from '../../core/storage.ts';
import { useAudio } from '../audioContext.tsx';

export type RevealMode = 'tap' | 'hold';

const HOLD_DURATION_MS = 450;

export interface PassDeviceGuardProps {
  stepKey: string;
  playerName: string;
  playerColor?: string;
  stepBadge?: string;
  instruction?: string;
  subtitle?: string;
  revealMode?: RevealMode;
  revealLabel?: string;
  doneLabel?: string;
  hideFooterButton?: boolean;
  onReveal?: () => void;
  onComplete: () => void;
  onCancel?: () => void;
  children: (controls: { hideAndContinue: () => void }) => ReactNode;
}

export function PassDeviceGuard({
  stepKey,
  playerName,
  playerColor = '#D98245',
  stepBadge,
  instruction = 'Передайте телефон этому участнику. Экран скрыт от остальных.',
  subtitle,
  revealMode = 'tap',
  revealLabel,
  doneLabel = 'Скрыть и передать дальше',
  hideFooterButton = false,
  onReveal,
  onComplete,
  onCancel,
  children,
}: PassDeviceGuardProps) {
  const { playCue } = useAudio();
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);

  const holdStartRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const holdTimeoutRef = useRef<number | null>(null);

  const isRevealed = revealedKey === stepKey;

  const cancelHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
    setHoldProgress(0);
  }, []);

  useEffect(() => () => cancelHold(), [cancelHold]);

  useEffect(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
  }, [stepKey]);

  const revealNow = useCallback(() => {
    cancelHold();
    setRevealedKey(stepKey);
    playCue('reveal');
    onReveal?.();
  }, [cancelHold, stepKey, playCue, onReveal]);

  const hideAndContinue = useCallback(() => {
    cancelHold();
    setRevealedKey(null);
    playCue('tap');
    onComplete();
  }, [cancelHold, playCue, onComplete]);

  const startHold = () => {
    if (isRevealed) return;
    cancelHold();
    holdStartRef.current = Date.now();

    const animate = () => {
      if (holdStartRef.current === null) return;
      const elapsed = Date.now() - holdStartRef.current;
      const ratio = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(ratio);
      if (ratio < 1) {
        holdRafRef.current = window.requestAnimationFrame(animate);
      }
    };

    holdRafRef.current = window.requestAnimationFrame(animate);
    holdTimeoutRef.current = window.setTimeout(() => {
      revealNow();
    }, HOLD_DURATION_MS);
  };

  const handleHoldKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      revealNow();
    }
  };

  if (!isRevealed) {
    const buttonText =
      revealLabel ??
      (revealMode === 'hold'
        ? `Удерживайте — я ${playerName}`
        : `Я ${playerName} — открыть`);

    return (
      <section
        className="surface-card curtain-card"
        id="pass-device-curtain"
        aria-label={`Передайте телефон игроку ${playerName}`}
      >
        <div className="curtain-top-row">
          <span className="meta-pill curtain-lock-pill">
            <Lock size={13} aria-hidden="true" />
            <span>Экран скрыт</span>
          </span>
          {stepBadge && <span className="meta-pill">{stepBadge}</span>}
        </div>

        <div className="curtain-target">
          <span
            className="avatar-circle avatar-circle-xl"
            style={{ backgroundColor: playerColor }}
            aria-hidden="true"
          >
            {getInitials(playerName)}
          </span>
          <span className="turn-label">Передайте телефон</span>
          <div className="curtain-player-name" id="curtain-player-name">
            {playerName}
          </div>
          <p className="screen-subtitle curtain-instruction">{instruction}</p>
          {subtitle && <p className="curtain-subtitle-note">{subtitle}</p>}
        </div>

        <div className="curtain-actions">
          {revealMode === 'hold' ? (
            <button
              type="button"
              id="curtain-reveal-btn"
              className="btn btn-primary btn-full curtain-hold-btn"
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={handleHoldKeyDown}
            >
              <span
                className="curtain-hold-fill"
                style={{ width: `${Math.round(holdProgress * 100)}%` }}
                aria-hidden="true"
              />
              <span className="curtain-hold-label">
                <Eye size={19} aria-hidden="true" />
                <span>{buttonText}</span>
              </span>
            </button>
          ) : (
            <button
              type="button"
              id="curtain-reveal-btn"
              className="btn btn-primary btn-full"
              onClick={revealNow}
            >
              <Eye size={19} aria-hidden="true" />
              <span>{buttonText}</span>
            </button>
          )}

          {revealMode === 'hold' && (
            <span className="curtain-hold-hint">
              Нажмите и удерживайте кнопку полсекунды
            </span>
          )}

          {onCancel && (
            <button
              type="button"
              id="curtain-cancel-btn"
              className="btn btn-ghost btn-compact"
              onClick={onCancel}
            >
              Отменить
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      className="surface-card curtain-revealed"
      id="pass-device-revealed"
      aria-label={`Личный экран для ${playerName}`}
    >
      <div className="curtain-revealed-head">
        <span className="meta-pill curtain-owner-pill">
          <span
            className="avatar-dot"
            style={{ backgroundColor: playerColor }}
            aria-hidden="true"
          />
          <span>Только для: {playerName}</span>
        </span>
        {stepBadge && <span className="meta-pill">{stepBadge}</span>}
      </div>

      <div className="curtain-revealed-body">{children({ hideAndContinue })}</div>

      {!hideFooterButton && (
        <button
          type="button"
          id="curtain-hide-btn"
          className="btn btn-secondary btn-full"
          onClick={hideAndContinue}
        >
          <EyeOff size={18} aria-hidden="true" />
          <span>{doneLabel}</span>
        </button>
      )}
    </section>
  );
}
