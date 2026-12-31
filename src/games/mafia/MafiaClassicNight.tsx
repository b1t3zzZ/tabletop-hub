import { Eye, EyeOff, Moon, Repeat2, Shield, Stethoscope, Target } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import { useAudio } from '../../engine/audioContext.tsx';
import { PassDeviceGuard } from '../../engine/passDevice/PassDeviceGuard.tsx';
import { useWakeLock } from '../../engine/wakeLock.ts';
import { getDonCheckResult, getSheriffCheckResult } from './mafiaEngine.ts';
import { getRoleMeta, isMafiaTeamRole } from './roles.ts';
import type { ClassicNightActions, MafiaGameState } from './types.ts';

interface MafiaClassicNightProps {
  game: MafiaGameState;
  onComplete: (actions: ClassicNightActions) => void;
}

type NightStepRole = 'intro' | 'mafia' | 'don' | 'sheriff' | 'doctor' | 'bodyguard';

const EMPTY_ACTIONS: ClassicNightActions = {
  mafiaTargetId: null,
  donCheckId: null,
  sheriffCheckId: null,
  doctorHealId: null,
  bodyguardProtectId: null,
};

function getClassicSequence(game: MafiaGameState): NightStepRole[] {
  const steps: NightStepRole[] = ['intro', 'mafia'];
  if (game.config.includeDon) steps.push('don');
  if (game.config.includeSheriff) steps.push('sheriff');
  if (game.config.includeDoctor) steps.push('doctor');
  if (game.config.includeBodyguard) steps.push('bodyguard');
  return steps;
}

function getStepLabel(role: NightStepRole): string {
  if (role === 'intro') return 'Город засыпает';
  if (role === 'mafia') return 'Мафия';
  if (role === 'don') return 'Дон Мафии';
  if (role === 'sheriff') return 'Шериф';
  if (role === 'doctor') return 'Доктор';
  return 'Телохранитель';
}

function getWakePhrase(role: NightStepRole): string {
  if (role === 'intro') return 'Город засыпает. Все закрывают глаза.';
  if (role === 'mafia') return 'Просыпается Мафия. Выберите цель.';
  if (role === 'don') return 'Просыпается Дон. Кого проверить на Шерифа?';
  if (role === 'sheriff') return 'Просыпается Шериф. Кого проверить?';
  if (role === 'doctor') return 'Просыпается Доктор. Кого вылечить?';
  return 'Просыпается Телохранитель. Кого защитить?';
}

function getSleepPhrase(role: NightStepRole): string {
  if (role === 'mafia') return 'Мафия засыпает.';
  if (role === 'don') return 'Дон засыпает.';
  if (role === 'sheriff') return 'Шериф засыпает.';
  if (role === 'doctor') return 'Доктор засыпает.';
  return 'Телохранитель засыпает.';
}

export function MafiaClassicNight({ game, onComplete }: MafiaClassicNightProps) {
  const { speakLine, playCue, unlockAudio } = useAudio();
  const alivePlayers = useMemo(() => game.players.filter((p) => p.alive), [game.players]);

  const [actions, setActions] = useState<ClassicNightActions>(EMPTY_ACTIONS);
  const [stepIdx, setStepIdx] = useState(0);
  const [showRolesToHost, setShowRolesToHost] = useState(false);
  const [sleepingBuffer, setSleepingBuffer] = useState(false);
  const [silentIdx, setSilentIdx] = useState(0);
  const [checkResult, setCheckResult] = useState<string | null>(null);
  const bufferTimerRef = useRef<number | null>(null);
  const pendingCompleteRef = useRef<ClassicNightActions | null>(null);

  useWakeLock(true);

  const clearBuffer = useCallback(() => {
    if (bufferTimerRef.current !== null) {
      window.clearTimeout(bufferTimerRef.current);
      bufferTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearBuffer(), [clearBuffer]);

  const sequence = useMemo(() => getClassicSequence(game), [game]);
  const currentStep = sequence[stepIdx] ?? 'mafia';

  const isRoleAlive = useCallback(
    (role: NightStepRole) => {
      if (role === 'intro') return true;
      if (role === 'mafia') return alivePlayers.some((p) => isMafiaTeamRole(p.currentRole));
      return alivePlayers.some((p) => p.currentRole === role);
    },
    [alivePlayers],
  );

  const actionsRef = useRef<ClassicNightActions>(actions);
  const spokenStepRef = useRef<string | null>(null);

  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  const advanceVoiceStep = useCallback(
    (nextActions: ClassicNightActions) => {
      clearBuffer();
      setCheckResult(null);
      setActions(nextActions);

      if (currentStep !== 'intro') {
        void speakLine(getSleepPhrase(currentStep), 'tap');
      }

      if (currentStep === 'intro') {
        setStepIdx((prev) => prev + 1);
        return;
      }

      // Brief buffer so sleep phrase finishes and players close eyes cleanly
      setSleepingBuffer(true);
      if (stepIdx + 1 >= sequence.length) {
        pendingCompleteRef.current = nextActions;
        bufferTimerRef.current = window.setTimeout(() => {
          const finalActions = pendingCompleteRef.current ?? nextActions;
          pendingCompleteRef.current = null;
          onComplete(finalActions);
        }, 1800);
        return;
      }

      bufferTimerRef.current = window.setTimeout(() => {
        setSleepingBuffer(false);
        setStepIdx((prev) => prev + 1);
      }, 2200);
    },
    [clearBuffer, currentStep, onComplete, sequence.length, speakLine, stepIdx],
  );

  // Voice auto-host announcements on step change (once per step)
  useEffect(() => {
    if (game.config.hostMode !== 'auto_voice') return;
    if (sleepingBuffer) return;

    const stepToken = `${game.round}:${stepIdx}:${currentStep}`;
    if (spokenStepRef.current === stepToken) return;
    spokenStepRef.current = stepToken;

    const aliveNow = isRoleAlive(currentStep);
    if (currentStep === 'intro') {
      void speakLine(getWakePhrase('intro'), 'night');
      return;
    }

    if (!aliveNow) {
      // Decoy pause so players can't deduce which special role died, without clipping wake phrase
      let cancelled = false;
      void speakLine(getWakePhrase(currentStep), 'tap').then(() => {
        if (cancelled) return;
        bufferTimerRef.current = window.setTimeout(() => {
          if (cancelled) return;
          advanceVoiceStep(actionsRef.current);
        }, 1000);
      });
      return () => {
        cancelled = true;
        clearBuffer();
      };
    }

    void speakLine(getWakePhrase(currentStep), 'tap');
  }, [
    game.config.hostMode,
    game.round,
    currentStep,
    sleepingBuffer,
    isRoleAlive,
    speakLine,
    stepIdx,
    advanceVoiceStep,
    clearBuffer,
  ]);

  // LIVE HOST CONSOLE
  if (game.config.hostMode === 'live') {
    const sheriffTarget = actions.sheriffCheckId
      ? game.players.find((p) => p.id === actions.sheriffCheckId)
      : null;
    const donTarget = actions.donCheckId
      ? game.players.find((p) => p.id === actions.donCheckId)
      : null;

    return (
      <div className="screen-stack">
        <div className="mafia-title-row">
          <div>
            <span className="turn-label">Ночь {game.round}</span>
            <h1>Пульт ведущего</h1>
          </div>
          <button
            type="button"
            id="host-toggle-roles-btn"
            className="btn btn-secondary btn-compact"
            onClick={() => setShowRolesToHost((prev) => !prev)}
          >
            {showRolesToHost ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{showRolesToHost ? 'Скрыть' : 'Роли'}</span>
          </button>
        </div>

        {showRolesToHost && (
          <section className="surface-subtle host-roles-list" id="host-roles-panel">
            {game.players.map((p) => (
              <div key={p.id} className={`host-role-row ${!p.alive ? 'host-role-dead' : ''}`}>
                <span>{p.name}</span>
                <span className={`role-badge role-badge-${getRoleMeta(p.currentRole).accent}`}>
                  {getRoleMeta(p.currentRole).name}
                </span>
              </div>
            ))}
          </section>
        )}

        {/* Mafia */}
        <section className="surface-card night-console-card">
          <div className="night-card-head">
            <Target size={17} style={{ color: '#e2888f' }} />
            <h2>Мафия</h2>
          </div>
          <div className="quick-chips" style={{ marginTop: 0 }}>
            {alivePlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                id={`host-mafia-${p.id}`}
                className={`chip-btn ${actions.mafiaTargetId === p.id ? 'chip-btn-mafia' : ''}`}
                onClick={() => setActions((prev) => ({ ...prev, mafiaTargetId: p.id }))}
              >
                {p.name}
              </button>
            ))}
          </div>
        </section>

        {/* Don */}
        {game.config.includeDon && isRoleAlive('don') && (
          <section className="surface-card night-console-card">
            <div className="night-card-head">
              <Moon size={17} style={{ color: '#e2888f' }} />
              <h2>Дон</h2>
            </div>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {alivePlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  id={`host-don-${p.id}`}
                  className={`chip-btn ${actions.donCheckId === p.id ? 'chip-btn-accent' : ''}`}
                  onClick={() => setActions((prev) => ({ ...prev, donCheckId: p.id }))}
                >
                  {p.name}
                </button>
              ))}
            </div>
            {donTarget && (
              <p className="host-hint" id="host-don-result">
                {getDonCheckResult(donTarget.currentRole) === 'sheriff'
                  ? 'Покажите Дону: ШЕРИФ'
                  : 'Покажите Дону: НЕ ШЕРИФ'}
              </p>
            )}
          </section>
        )}

        {/* Sheriff */}
        {game.config.includeSheriff && isRoleAlive('sheriff') && (
          <section className="surface-card night-console-card">
            <div className="night-card-head">
              <Shield size={17} style={{ color: 'var(--accent)' }} />
              <h2>Шериф</h2>
            </div>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {alivePlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  id={`host-sheriff-${p.id}`}
                  className={`chip-btn ${actions.sheriffCheckId === p.id ? 'chip-btn-accent' : ''}`}
                  onClick={() => setActions((prev) => ({ ...prev, sheriffCheckId: p.id }))}
                >
                  {p.name}
                </button>
              ))}
            </div>
            {sheriffTarget && (
              <p className="host-hint" id="host-sheriff-result">
                {getSheriffCheckResult(sheriffTarget.currentRole) === 'mafia'
                  ? 'Покажите Шерифу: МАФИЯ'
                  : 'Покажите Шерифу: МИРНЫЙ'}
              </p>
            )}
          </section>
        )}

        {/* Doctor */}
        {game.config.includeDoctor && isRoleAlive('doctor') && (
          <section className="surface-card night-console-card">
            <div className="night-card-head">
              <Stethoscope size={17} style={{ color: 'var(--positive)' }} />
              <h2>Доктор</h2>
            </div>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {alivePlayers.map((p) => {
                const blockedYesterday = game.lastDoctorTargetId === p.id;
                const blockedSelf = !game.config.doctorCanHealSelf && p.currentRole === 'doctor';
                const disabled = blockedYesterday || blockedSelf;
                return (
                  <button
                    key={p.id}
                    type="button"
                    id={`host-doctor-${p.id}`}
                    disabled={disabled}
                    className={`chip-btn ${actions.doctorHealId === p.id ? 'chip-btn-accent' : ''}`}
                    onClick={() => setActions((prev) => ({ ...prev, doctorHealId: p.id }))}
                  >
                    {p.name}
                    {blockedYesterday ? ' (вчера)' : ''}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Bodyguard */}
        {game.config.includeBodyguard && isRoleAlive('bodyguard') && (
          <section className="surface-card night-console-card">
            <div className="night-card-head">
              <Shield size={17} style={{ color: 'var(--positive)' }} />
              <h2>Телохранитель</h2>
            </div>
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {alivePlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  id={`host-guard-${p.id}`}
                  className={`chip-btn ${actions.bodyguardProtectId === p.id ? 'chip-btn-accent' : ''}`}
                  onClick={() =>
                    setActions((prev) => ({ ...prev, bodyguardProtectId: p.id }))
                  }
                >
                  {p.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <button
          type="button"
          id="host-finish-night-btn"
          className="btn btn-primary btn-full"
          disabled={!actions.mafiaTargetId}
          onClick={() => onComplete(actions)}
        >
          К утру
        </button>
      </div>
    );
  }

  // SILENT PASS-AROUND NIGHT
  if (game.config.hostMode === 'auto_silent') {
    const currentPlayer = alivePlayers[silentIdx];
    if (!currentPlayer) return null;

    const finishSilentTurn = (nextActions: ClassicNightActions, hide: () => void) => {
      setCheckResult(null);
      setActions(nextActions);
      hide();
      if (silentIdx + 1 >= alivePlayers.length) {
        onComplete(nextActions);
      } else {
        setSilentIdx((prev) => prev + 1);
      }
    };

    const role = currentPlayer.currentRole;

    return (
      <div className="screen-stack">
        <span className="turn-label" style={{ textAlign: 'center' }}>
          Ночь {game.round}
        </span>

        <PassDeviceGuard
          stepKey={`mafia:silent:${game.round}:${currentPlayer.id}`}
          playerName={currentPlayer.name}
          playerColor={currentPlayer.color}
          stepBadge={`${silentIdx + 1} / ${alivePlayers.length}`}
          instruction="Передайте телефон."
          revealMode={game.config.revealMode}
          revealLabel={`Я ${currentPlayer.name}`}
          hideFooterButton
          onComplete={() => {}}
        >
          {({ hideAndContinue }) => {
            if (isMafiaTeamRole(role)) {
              const teammates = alivePlayers.filter(
                (p) => isMafiaTeamRole(p.currentRole) && p.id !== currentPlayer.id,
              );
              const targets = alivePlayers.filter((p) => !isMafiaTeamRole(p.currentRole));
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-mafia">
                    {getRoleMeta(role).name}
                  </span>
                  {teammates.length > 0 && (
                    <p className="screen-subtitle">
                      Напарник: {teammates.map((t) => t.name).join(', ')}
                    </p>
                  )}
                  <p className="screen-subtitle">
                    {actions.mafiaTargetId
                      ? `Выбранная цель: ${alivePlayers.find((p) => p.id === actions.mafiaTargetId)?.name ?? ''}`
                      : 'Выберите цель:'}
                  </p>
                  <div className="vote-option-list">
                    {targets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        id={`silent-target-${t.id}`}
                        className={`vote-option-btn ${actions.mafiaTargetId === t.id ? 'vote-option-selected' : ''}`}
                        onClick={() => {
                          playCue('tap');
                          setActions((prev) => ({ ...prev, mafiaTargetId: t.id }));
                        }}
                      >
                        <span className="vote-option-left">
                          <span
                            className="avatar-circle avatar-circle-md"
                            style={{ backgroundColor: t.color }}
                          >
                            {getInitials(t.name)}
                          </span>
                          <span className="vote-option-name">{t.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    id="silent-done-btn"
                    className="btn btn-primary btn-full"
                    disabled={!actions.mafiaTargetId}
                    onClick={() => finishSilentTurn(actions, hideAndContinue)}
                  >
                    Скрыть и передать
                  </button>
                </div>
              );
            }

            if (role === 'sheriff') {
              const targets = alivePlayers.filter((p) => p.id !== currentPlayer.id);
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-sheriff">Шериф</span>
                  {checkResult ? (
                    <div className="inspect-result-box" id="sheriff-inspect-result">
                      <span className="inspect-result-label">{checkResult}</span>
                      <button
                        type="button"
                        id="silent-done-btn"
                        className="btn btn-primary btn-full"
                        onClick={() => finishSilentTurn(actions, hideAndContinue)}
                      >
                        Скрыть и передать
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="screen-subtitle">Кого проверить?</p>
                      <div className="vote-option-list">
                        {targets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            id={`silent-check-${t.id}`}
                            className="vote-option-btn"
                            onClick={() => {
                              playCue('reveal');
                              const isMaf = getSheriffCheckResult(t.currentRole) === 'mafia';
                              setActions((prev) => ({ ...prev, sheriffCheckId: t.id }));
                              setCheckResult(`${t.name}: ${isMaf ? 'МАФИЯ' : 'МИРНЫЙ'}`);
                            }}
                          >
                            <span className="vote-option-name">{t.name}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            }

            if (role === 'doctor') {
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-doctor">Доктор</span>
                  <p className="screen-subtitle">Кого вылечить?</p>
                  <div className="vote-option-list">
                    {alivePlayers.map((t) => {
                      const blocked =
                        game.lastDoctorTargetId === t.id ||
                        (!game.config.doctorCanHealSelf && t.id === currentPlayer.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={blocked}
                          className={`vote-option-btn ${actions.doctorHealId === t.id ? 'vote-option-selected' : ''} ${blocked ? 'vote-option-immune' : ''}`}
                          onClick={() => {
                            playCue('tap');
                            setActions((prev) => ({ ...prev, doctorHealId: t.id }));
                          }}
                        >
                          <span className="vote-option-name">
                            {t.name}
                            {game.lastDoctorTargetId === t.id ? ' (вчера)' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    id="silent-done-btn"
                    className="btn btn-primary btn-full"
                    disabled={!actions.doctorHealId}
                    onClick={() => finishSilentTurn(actions, hideAndContinue)}
                  >
                    Скрыть и передать
                  </button>
                </div>
              );
            }

            if (role === 'bodyguard') {
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-doctor">Телохранитель</span>
                  <p className="screen-subtitle">Кого защитить?</p>
                  <div className="vote-option-list">
                    {alivePlayers.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`vote-option-btn ${actions.bodyguardProtectId === t.id ? 'vote-option-selected' : ''}`}
                        onClick={() => {
                          playCue('tap');
                          setActions((prev) => ({ ...prev, bodyguardProtectId: t.id }));
                        }}
                      >
                        <span className="vote-option-name">{t.name}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    id="silent-done-btn"
                    className="btn btn-primary btn-full"
                    disabled={!actions.bodyguardProtectId}
                    onClick={() => finishSilentTurn(actions, hideAndContinue)}
                  >
                    Скрыть и передать
                  </button>
                </div>
              );
            }

            // Civilian decoy screen
            return (
              <div className="night-action-sheet">
                <span className="role-badge role-badge-town">Мирный житель</span>
                <p className="screen-subtitle" style={{ textAlign: 'center' }}>
                  Вы спите этой ночью.
                </p>
                <button
                  type="button"
                  id="silent-done-btn"
                  className="btn btn-primary btn-full"
                  onClick={() => finishSilentTurn(actions, hideAndContinue)}
                >
                  Продолжить сон
                </button>
              </div>
            );
          }}
        </PassDeviceGuard>
      </div>
    );
  }

  // VOICE AUTO-HOST NIGHT
  if (sleepingBuffer) {
    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card">
          <Moon size={36} style={{ color: 'var(--accent)' }} />
          <h1>Закройте глаза</h1>
          <button
            type="button"
            id="voice-buffer-skip-btn"
            className="btn btn-secondary btn-compact"
            onClick={() => {
              clearBuffer();
              const finalActions = pendingCompleteRef.current;
              if (finalActions) {
                pendingCompleteRef.current = null;
                onComplete(finalActions);
                return;
              }
              setSleepingBuffer(false);
              setStepIdx((prev) => prev + 1);
            }}
          >
            Далее
          </button>
        </section>
      </div>
    );
  }

  if (currentStep === 'intro') {
    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card">
          <Moon size={42} style={{ color: 'var(--accent)' }} />
          <span className="turn-label">Ночь {game.round}</span>
          <h1>Город засыпает</h1>
          <button
            type="button"
            id="voice-repeat-btn"
            className="btn btn-ghost btn-compact"
            onClick={() => {
              void speakLine(getWakePhrase('intro'), 'night');
            }}
          >
            <Repeat2 size={15} />
            <span>Повторить</span>
          </button>
          <button
            type="button"
            id="voice-night-begin-btn"
            className="btn btn-primary btn-full"
            onClick={() => {
              unlockAudio();
              advanceVoiceStep(actions);
            }}
          >
            Начать ночь
          </button>
        </section>
      </div>
    );
  }

  const aliveForStep = isRoleAlive(currentStep);

  if (!aliveForStep) {
    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card">
          <span className="turn-label">Ночь {game.round}</span>
          <h1>{getStepLabel(currentStep)}</h1>
          <p className="screen-subtitle">Пауза…</p>
          <button
            type="button"
            id="voice-decoy-skip-btn"
            className="btn btn-secondary btn-compact"
            onClick={() => advanceVoiceStep(actions)}
          >
            Далее
          </button>
        </section>
      </div>
    );
  }

  const handleVoicePick = (playerId: string) => {
    const target = alivePlayers.find((p) => p.id === playerId);
    if (!target) return;

    if (currentStep === 'mafia') {
      playCue('tap');
      setActions((prev) => ({ ...prev, mafiaTargetId: playerId }));
      return;
    }
    if (currentStep === 'don') {
      playCue('reveal');
      setActions((prev) => ({ ...prev, donCheckId: playerId }));
      setCheckResult(
        `${target.name}: ${getDonCheckResult(target.currentRole) === 'sheriff' ? 'ШЕРИФ' : 'НЕ ШЕРИФ'}`,
      );
      return;
    }
    if (currentStep === 'sheriff') {
      playCue('reveal');
      setActions((prev) => ({ ...prev, sheriffCheckId: playerId }));
      setCheckResult(
        `${target.name}: ${getSheriffCheckResult(target.currentRole) === 'mafia' ? 'МАФИЯ' : 'МИРНЫЙ'}`,
      );
      return;
    }
    if (currentStep === 'doctor') {
      playCue('tap');
      setActions((prev) => ({ ...prev, doctorHealId: playerId }));
      return;
    }
    if (currentStep === 'bodyguard') {
      playCue('tap');
      setActions((prev) => ({ ...prev, bodyguardProtectId: playerId }));
    }
  };

  const selectedId =
    currentStep === 'mafia'
      ? actions.mafiaTargetId
      : currentStep === 'don'
        ? actions.donCheckId
        : currentStep === 'sheriff'
          ? actions.sheriffCheckId
          : currentStep === 'doctor'
            ? actions.doctorHealId
            : actions.bodyguardProtectId;

  const selectablePlayers = alivePlayers.filter((p) => {
    if (currentStep === 'mafia') return !isMafiaTeamRole(p.currentRole);
    if (currentStep === 'sheriff') return p.currentRole !== 'sheriff';
    if (currentStep === 'don') return p.currentRole !== 'don';
    return true;
  });

  return (
    <div className="screen-stack">
      <section className="surface-card night-voice-card" style={{ gap: '0.85rem' }}>
        <div className="mafia-title-row" style={{ width: '100%' }}>
          <div>
            <span className="turn-label">Ночь {game.round}</span>
            <h1>{getStepLabel(currentStep)}</h1>
          </div>
          <button
            type="button"
            id="voice-repeat-btn"
            className="icon-btn"
            aria-label="Повторить фразу"
            onClick={() => void speakLine(getWakePhrase(currentStep), 'tap')}
          >
            <Repeat2 size={18} />
          </button>
        </div>

        {checkResult ? (
          <div className="inspect-result-box" id="voice-inspect-result">
            <span className="inspect-result-label">{checkResult}</span>
            <button
              type="button"
              id="voice-next-role-btn"
              className="btn btn-primary btn-full"
              onClick={() => advanceVoiceStep(actions)}
            >
              Засыпает
            </button>
          </div>
        ) : (
          <>
            <div className="vote-option-list" style={{ width: '100%' }}>
              {selectablePlayers.map((p) => {
                const blockedDoctor =
                  currentStep === 'doctor' &&
                  (game.lastDoctorTargetId === p.id ||
                    (!game.config.doctorCanHealSelf && p.currentRole === 'doctor'));
                return (
                  <button
                    key={p.id}
                    type="button"
                    id={`voice-pick-${p.id}`}
                    disabled={blockedDoctor}
                    className={`vote-option-btn ${selectedId === p.id ? 'vote-option-selected' : ''} ${blockedDoctor ? 'vote-option-immune' : ''}`}
                    onClick={() => handleVoicePick(p.id)}
                  >
                    <span className="vote-option-left">
                      <span
                        className="avatar-circle avatar-circle-md"
                        style={{ backgroundColor: p.color }}
                      >
                        {getInitials(p.name)}
                      </span>
                      <span className="vote-option-name">
                        {p.name}
                        {currentStep === 'doctor' && game.lastDoctorTargetId === p.id
                          ? ' (вчера)'
                          : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              id="voice-next-role-btn"
              className="btn btn-primary btn-full"
              disabled={!selectedId}
              onClick={() => advanceVoiceStep(actions)}
            >
              Засыпает
            </button>
          </>
        )}
      </section>
    </div>
  );
}
