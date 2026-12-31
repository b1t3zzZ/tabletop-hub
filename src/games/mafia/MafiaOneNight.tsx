import { Moon, Repeat2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAudio } from '../../engine/audioContext.tsx';
import { PassDeviceGuard } from '../../engine/passDevice/PassDeviceGuard.tsx';
import { useWakeLock } from '../../engine/wakeLock.ts';
import {
  applyOneNightScoutSwap,
  applyOneNightTricksterSwap,
  resolveOneNightSilentSwaps,
} from './mafiaEngine.ts';
import { getRoleMeta } from './roles.ts';
import type { MafiaGameState, MafiaRoleId } from './types.ts';

interface MafiaOneNightProps {
  game: MafiaGameState;
  onComplete: (nextGame: MafiaGameState) => void;
}

type OneNightStep = 'intro' | 'mafia' | 'scout' | 'trickster' | 'sheriff' | 'insomniac';

function buildOneNightSequence(game: MafiaGameState): OneNightStep[] {
  const steps: OneNightStep[] = ['intro', 'mafia'];
  if (game.config.includeScout) steps.push('scout');
  if (game.config.includeTrickster) steps.push('trickster');
  if (game.config.includeOneNightSheriff) steps.push('sheriff');
  if (game.config.includeInsomniac) steps.push('insomniac');
  return steps;
}

const STEP_TITLE: Record<OneNightStep, string> = {
  intro: 'Город засыпает',
  mafia: 'Мафия',
  scout: 'Разведчик',
  trickster: 'Фокусник',
  sheriff: 'Шериф',
  insomniac: 'Полуночник',
};

const WAKE_PHRASE: Record<OneNightStep, string> = {
  intro: 'Город засыпает. Все закрывают глаза.',
  mafia: 'Просыпается Мафия.',
  scout: 'Просыпается Разведчик.',
  trickster: 'Просыпается Фокусник.',
  sheriff: 'Просыпается Шериф.',
  insomniac: 'Просыпается Полуночник.',
};

const SLEEP_PHRASE: Record<Exclude<OneNightStep, 'intro'>, string> = {
  mafia: 'Мафия засыпает.',
  scout: 'Разведчик засыпает.',
  trickster: 'Фокусник засыпает.',
  sheriff: 'Шериф засыпает.',
  insomniac: 'Полуночник засыпает.',
};

export function MafiaOneNight({ game, onComplete }: MafiaOneNightProps) {
  const { speakLine, playCue, unlockAudio } = useAudio();
  useWakeLock(true);

  const [workingGame, setWorkingGame] = useState<MafiaGameState>(game);
  const [stepIdx, setStepIdx] = useState(0);
  const [silentIdx, setSilentIdx] = useState(0);
  const [sleepingBuffer, setSleepingBuffer] = useState(false);

  const [pendingScoutSwap, setPendingScoutSwap] = useState<{ scoutId: string; targetId: string } | null>(null);
  const [pendingTricksterSwap, setPendingTricksterSwap] = useState<{ firstId: string; secondId: string } | null>(null);
  const [pendingTrickster, setPendingTrickster] = useState<string[]>([]);
  const [revealText, setRevealText] = useState<string | null>(null);
  const [sheriffMode, setSheriffMode] = useState<'player' | 'center'>('player');
  const [centerPicked, setCenterPicked] = useState<number[]>([]);

  const bufferRef = useRef<number | null>(null);
  const pendingCompleteRef = useRef<MafiaGameState | null>(null);
  const clearBuffer = useCallback(() => {
    if (bufferRef.current !== null) {
      window.clearTimeout(bufferRef.current);
      bufferRef.current = null;
    }
  }, []);

  useEffect(() => () => clearBuffer(), [clearBuffer]);

  const sequence = useMemo(() => buildOneNightSequence(game), [game]);
  const currentStep = sequence[stepIdx] ?? 'mafia';

  const spokenStepRef = useRef<string | null>(null);

  useEffect(() => {
    if (game.config.hostMode !== 'auto_voice') return;
    if (sleepingBuffer) return;
    const token = `${stepIdx}:${currentStep}`;
    if (spokenStepRef.current === token) return;
    spokenStepRef.current = token;
    void speakLine(WAKE_PHRASE[currentStep], currentStep === 'intro' ? 'night' : 'tap');
  }, [game.config.hostMode, stepIdx, currentStep, sleepingBuffer, speakLine]);

  const advanceStep = (nextState: MafiaGameState = workingGame) => {
    clearBuffer();
    setRevealText(null);
    setPendingTrickster([]);
    setCenterPicked([]);
    setWorkingGame(nextState);

    if (currentStep !== 'intro' && game.config.hostMode === 'auto_voice') {
      void speakLine(SLEEP_PHRASE[currentStep], 'tap');
    }

    if (currentStep === 'intro') {
      setStepIdx((prev) => prev + 1);
      return;
    }

    if (stepIdx + 1 >= sequence.length) {
      if (game.config.hostMode === 'auto_voice') {
        pendingCompleteRef.current = nextState;
        setSleepingBuffer(true);
        bufferRef.current = window.setTimeout(() => {
          const finalState = pendingCompleteRef.current ?? nextState;
          pendingCompleteRef.current = null;
          onComplete(finalState);
        }, 1800);
      } else {
        onComplete(nextState);
      }
      return;
    }

    setSleepingBuffer(true);
    bufferRef.current = window.setTimeout(() => {
      setSleepingBuffer(false);
      setStepIdx((prev) => prev + 1);
    }, 1800);
  };

  // SILENT PASS-AROUND (uses seating order so nobody guesses roles!)
  if (game.config.hostMode === 'auto_silent') {
    const player = workingGame.players[silentIdx];
    if (!player) return null;

    const finishSilent = (
      nextState: MafiaGameState,
      hide: () => void,
      overrideTricksterSwap?: { firstId: string; secondId: string } | null,
    ) => {
      setRevealText(null);
      setPendingTrickster([]);
      setCenterPicked([]);
      hide();

      if (silentIdx + 1 >= workingGame.players.length) {
        const finalState = resolveOneNightSilentSwaps(
          nextState,
          pendingScoutSwap,
          overrideTricksterSwap !== undefined ? overrideTricksterSwap : pendingTricksterSwap,
        );
        onComplete(finalState);
      } else {
        setWorkingGame(nextState);
        setSilentIdx((prev) => prev + 1);
      }
    };

    const role: MafiaRoleId = player.initialRole;
    const otherPlayers = workingGame.players.filter((p) => p.id !== player.id);

    return (
      <div className="screen-stack">
        <span className="turn-label" style={{ textAlign: 'center' }}>
          Одна ночь
        </span>

        <PassDeviceGuard
          stepKey={`on:silent:${player.id}`}
          playerName={player.name}
          playerColor={player.color}
          stepBadge={`${silentIdx + 1} / ${workingGame.players.length}`}
          instruction="Передайте телефон."
          revealMode={game.config.revealMode}
          revealLabel={`Я ${player.name}`}
          hideFooterButton
          onComplete={() => {}}
        >
          {({ hideAndContinue }) => {
            if (role === 'mafia') {
              const teammates = otherPlayers.filter((p) => p.initialRole === 'mafia');
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-mafia">Мафия</span>
                  {teammates.length > 0 ? (
                    <>
                      <p className="screen-subtitle">
                        Напарник: {teammates.map((t) => t.name).join(', ')}
                      </p>
                      <button
                        type="button"
                        id="on-silent-done-btn"
                        className="btn btn-primary btn-full"
                        onClick={() => finishSilent(workingGame, hideAndContinue)}
                      >
                        Понятно
                      </button>
                    </>
                  ) : revealText ? (
                    <div className="inspect-result-box">
                      <span className="inspect-result-label">{revealText}</span>
                      <button
                        type="button"
                        id="on-silent-done-btn"
                        className="btn btn-primary btn-full"
                        onClick={() => finishSilent(workingGame, hideAndContinue)}
                      >
                        Скрыть и передать
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="screen-subtitle">Вы один. Подсмотрите 1 карту в центре:</p>
                      <div className="center-cards-row">
                        {workingGame.centerCards.map((c, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className="center-card-btn"
                            onClick={() => {
                              playCue('reveal');
                              setRevealText(`Центр ${idx + 1}: ${getRoleMeta(c).name}`);
                            }}
                          >
                            Карта {idx + 1}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            }

            if (role === 'scout') {
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-special">Разведчик</span>
                  {revealText ? (
                    <div className="inspect-result-box">
                      <span className="inspect-result-label">{revealText}</span>
                      <button
                        type="button"
                        id="on-silent-done-btn"
                        className="btn btn-primary btn-full"
                        onClick={() => finishSilent(workingGame, hideAndContinue)}
                      >
                        Скрыть и передать
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="screen-subtitle">Обменяйтесь картой:</p>
                      <div className="vote-option-list">
                        {otherPlayers.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            className="vote-option-btn"
                            onClick={() => {
                              playCue('reveal');
                              setPendingScoutSwap({ scoutId: player.id, targetId: t.id });
                              setRevealText(
                                `Вы теперь: ${getRoleMeta(t.initialRole).name}`,
                              );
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

            if (role === 'trickster') {
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-special">Фокусник</span>
                  <p className="screen-subtitle">Поменяйте 2 других игроков:</p>
                  <div className="vote-option-list">
                    {otherPlayers.map((t) => {
                      const picked = pendingTrickster.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`vote-option-btn ${picked ? 'vote-option-selected' : ''}`}
                          onClick={() => {
                            playCue('tap');
                            setPendingTrickster((prev) =>
                              prev.includes(t.id)
                                ? prev.filter((id) => id !== t.id)
                                : prev.length >= 2
                                  ? [prev[1], t.id]
                                  : [...prev, t.id],
                            );
                          }}
                        >
                          <span className="vote-option-name">{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    id="on-silent-done-btn"
                    className="btn btn-primary btn-full"
                    disabled={pendingTrickster.length !== 2}
                    onClick={() => {
                      const nextTricksterSwap = {
                        firstId: pendingTrickster[0],
                        secondId: pendingTrickster[1],
                      };
                      setPendingTricksterSwap(nextTricksterSwap);
                      finishSilent(workingGame, hideAndContinue, nextTricksterSwap);
                    }}
                  >
                    Поменять и скрыть
                  </button>
                </div>
              );
            }

            if (role === 'sheriff') {
              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-sheriff">Шериф</span>
                  {revealText ? (
                    <div className="inspect-result-box">
                      <span className="inspect-result-label">{revealText}</span>
                      <button
                        type="button"
                        id="on-silent-done-btn"
                        className="btn btn-primary btn-full"
                        onClick={() => finishSilent(workingGame, hideAndContinue)}
                      >
                        Скрыть и передать
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="direction-toggle-row">
                        <button
                          type="button"
                          className="segmented-btn"
                          aria-pressed={sheriffMode === 'player'}
                          onClick={() => {
                            setSheriffMode('player');
                            setCenterPicked([]);
                          }}
                        >
                          1 игрок
                        </button>
                        <button
                          type="button"
                          className="segmented-btn"
                          aria-pressed={sheriffMode === 'center'}
                          onClick={() => setSheriffMode('center')}
                        >
                          2 в центре
                        </button>
                      </div>

                      {sheriffMode === 'player' ? (
                        <div className="vote-option-list">
                          {otherPlayers.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              className="vote-option-btn"
                              onClick={() => {
                                playCue('reveal');
                                setRevealText(
                                  `${t.name}: ${getRoleMeta(t.initialRole).name}`,
                                );
                              }}
                            >
                              <span className="vote-option-name">{t.name}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <>
                          <div className="center-cards-row">
                            {workingGame.centerCards.map((_, idx) => (
                              <button
                                key={idx}
                                type="button"
                                className={`center-card-btn ${centerPicked.includes(idx) ? 'center-card-picked' : ''}`}
                                onClick={() =>
                                  setCenterPicked((prev) =>
                                    prev.includes(idx)
                                      ? prev.filter((i) => i !== idx)
                                      : prev.length >= 2
                                        ? [prev[1], idx]
                                        : [...prev, idx],
                                  )
                                }
                              >
                                Карта {idx + 1}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-full"
                            disabled={centerPicked.length !== 2}
                            onClick={() => {
                              playCue('reveal');
                              const text = centerPicked
                                .sort()
                                .map(
                                  (i) =>
                                    `Ц${i + 1}: ${getRoleMeta(workingGame.centerCards[i]).name}`,
                                )
                                .join(' · ');
                              setRevealText(text);
                            }}
                          >
                            Посмотреть
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            }

            if (role === 'insomniac') {
              const previewState = resolveOneNightSilentSwaps(
                workingGame,
                pendingScoutSwap,
                pendingTricksterSwap,
              );
              const currentCard =
                previewState.players.find((p) => p.id === player.id)?.currentRole ??
                player.currentRole;

              return (
                <div className="night-action-sheet">
                  <span className="role-badge role-badge-special">Полуночник</span>
                  <div className="inspect-result-box">
                    <span className="inspect-result-label">
                      Ваша карта: {getRoleMeta(currentCard).name}
                    </span>
                  </div>
                  <button
                    type="button"
                    id="on-silent-done-btn"
                    className="btn btn-primary btn-full"
                    onClick={() => finishSilent(workingGame, hideAndContinue)}
                  >
                    Скрыть и передать
                  </button>
                </div>
              );
            }

            return (
              <div className="night-action-sheet">
                <span className="role-badge role-badge-town">Мирный житель</span>
                <p className="screen-subtitle" style={{ textAlign: 'center' }}>
                  Вы спите этой ночью.
                </p>
                <button
                  type="button"
                  id="on-silent-done-btn"
                  className="btn btn-primary btn-full"
                  onClick={() => finishSilent(workingGame, hideAndContinue)}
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

  // VOICE AUTO-HOST OR LIVE HOST (canonical wake order)
  if (sleepingBuffer) {
    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card">
          <Moon size={36} style={{ color: 'var(--accent)' }} />
          <h1>Закройте глаза</h1>
          <button
            type="button"
            id="on-buffer-skip-btn"
            className="btn btn-secondary btn-compact"
            onClick={() => {
              clearBuffer();
              const finalState = pendingCompleteRef.current;
              if (finalState) {
                pendingCompleteRef.current = null;
                onComplete(finalState);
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
          <span className="turn-label">Одна ночь</span>
          <h1>Город засыпает</h1>
          {game.config.hostMode === 'auto_voice' && (
            <button
              type="button"
              id="on-repeat-btn"
              className="btn btn-ghost btn-compact"
              onClick={() => {
                void speakLine(WAKE_PHRASE.intro, 'night');
              }}
            >
              <Repeat2 size={15} aria-hidden="true" />
              <span>Повторить</span>
            </button>
          )}
          <button
            type="button"
            id="on-begin-btn"
            className="btn btn-primary btn-full"
            onClick={() => {
              unlockAudio();
              advanceStep();
            }}
          >
            Начать ночь
          </button>
        </section>
      </div>
    );
  }

  const mafiaPlayers = workingGame.players.filter((p) => p.initialRole === 'mafia');
  const scoutPlayer = workingGame.players.find((p) => p.initialRole === 'scout');
  const tricksterPlayer = workingGame.players.find((p) => p.initialRole === 'trickster');
  const sheriffPlayer = workingGame.players.find((p) => p.initialRole === 'sheriff');
  const insomniacPlayer = workingGame.players.find((p) => p.initialRole === 'insomniac');

  return (
    <div className="screen-stack">
      <section className="surface-card night-voice-card" style={{ gap: '0.85rem' }}>
        <div className="mafia-title-row" style={{ width: '100%' }}>
          <div>
            <span className="turn-label">Одна ночь</span>
            <h1>{STEP_TITLE[currentStep]}</h1>
          </div>
          {game.config.hostMode === 'auto_voice' && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Повторить фразу"
              onClick={() => void speakLine(WAKE_PHRASE[currentStep], 'tap')}
            >
              <Repeat2 size={18} />
            </button>
          )}
        </div>

        {currentStep === 'mafia' && (
          <div className="night-action-sheet">
            {mafiaPlayers.length === 1 && !revealText && (
              <div className="center-cards-row">
                {workingGame.centerCards.map((c, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="center-card-btn"
                    onClick={() => setRevealText(`Центр ${idx + 1}: ${getRoleMeta(c).name}`)}
                  >
                    Карта {idx + 1}
                  </button>
                ))}
              </div>
            )}
            {revealText && (
              <div className="inspect-result-box">
                <span className="inspect-result-label">{revealText}</span>
              </div>
            )}
            {mafiaPlayers.length !== 1 && (
              <p className="screen-subtitle">Мафия знакомится глазами.</p>
            )}
            <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
              Засыпает
            </button>
          </div>
        )}

        {currentStep === 'scout' && (
          <div className="night-action-sheet">
            {!scoutPlayer ? (
              <>
                <p className="screen-subtitle">Роль в центре.</p>
                <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
                  Далее
                </button>
              </>
            ) : revealText ? (
              <>
                <div className="inspect-result-box">
                  <span className="inspect-result-label">{revealText}</span>
                </div>
                <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
                  Засыпает
                </button>
              </>
            ) : (
              <div className="vote-option-list">
                {workingGame.players
                  .filter((p) => p.id !== scoutPlayer.id)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="vote-option-btn"
                      onClick={() => {
                        const swapped = applyOneNightScoutSwap(workingGame, scoutPlayer.id, t.id);
                        setWorkingGame(swapped.state);
                        setRevealText(
                          `Новая карта: ${swapped.newRole ? getRoleMeta(swapped.newRole).name : ''}`,
                        );
                      }}
                    >
                      <span className="vote-option-name">{t.name}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        {currentStep === 'trickster' && (
          <div className="night-action-sheet">
            {!tricksterPlayer ? (
              <>
                <p className="screen-subtitle">Роль в центре.</p>
                <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
                  Далее
                </button>
              </>
            ) : (
              <>
                <div className="vote-option-list">
                  {workingGame.players
                    .filter((p) => p.id !== tricksterPlayer.id)
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`vote-option-btn ${pendingTrickster.includes(t.id) ? 'vote-option-selected' : ''}`}
                        onClick={() =>
                          setPendingTrickster((prev) =>
                            prev.includes(t.id)
                              ? prev.filter((id) => id !== t.id)
                              : prev.length >= 2
                                ? [prev[1], t.id]
                                : [...prev, t.id],
                          )
                        }
                      >
                        <span className="vote-option-name">{t.name}</span>
                      </button>
                    ))}
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={pendingTrickster.length !== 2}
                  onClick={() => {
                    const swapped = applyOneNightTricksterSwap(
                      workingGame,
                      pendingTrickster[0],
                      pendingTrickster[1],
                    );
                    advanceStep(swapped);
                  }}
                >
                  Поменять и спать
                </button>
              </>
            )}
          </div>
        )}

        {currentStep === 'sheriff' && (
          <div className="night-action-sheet">
            {!sheriffPlayer ? (
              <>
                <p className="screen-subtitle">Роль в центре.</p>
                <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
                  Далее
                </button>
              </>
            ) : revealText ? (
              <>
                <div className="inspect-result-box">
                  <span className="inspect-result-label">{revealText}</span>
                </div>
                <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
                  Засыпает
                </button>
              </>
            ) : (
              <>
                <div className="direction-toggle-row">
                  <button
                    type="button"
                    className="segmented-btn"
                    aria-pressed={sheriffMode === 'player'}
                    onClick={() => {
                      setSheriffMode('player');
                      setCenterPicked([]);
                    }}
                  >
                    1 игрок
                  </button>
                  <button
                    type="button"
                    className="segmented-btn"
                    aria-pressed={sheriffMode === 'center'}
                    onClick={() => setSheriffMode('center')}
                  >
                    2 в центре
                  </button>
                </div>

                {sheriffMode === 'player' ? (
                  <div className="vote-option-list">
                    {workingGame.players
                      .filter((p) => p.id !== sheriffPlayer.id)
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className="vote-option-btn"
                          onClick={() =>
                            setRevealText(`${t.name}: ${getRoleMeta(t.currentRole).name}`)
                          }
                        >
                          <span className="vote-option-name">{t.name}</span>
                        </button>
                      ))}
                  </div>
                ) : (
                  <>
                    <div className="center-cards-row">
                      {workingGame.centerCards.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className={`center-card-btn ${centerPicked.includes(idx) ? 'center-card-picked' : ''}`}
                          onClick={() =>
                            setCenterPicked((prev) =>
                              prev.includes(idx)
                                ? prev.filter((i) => i !== idx)
                                : prev.length >= 2
                                  ? [prev[1], idx]
                                  : [...prev, idx],
                            )
                          }
                        >
                          Карта {idx + 1}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      disabled={centerPicked.length !== 2}
                      onClick={() =>
                        setRevealText(
                          centerPicked
                            .sort()
                            .map(
                              (i) =>
                                `Ц${i + 1}: ${getRoleMeta(workingGame.centerCards[i]).name}`,
                            )
                            .join(' · '),
                        )
                      }
                    >
                      Посмотреть
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {currentStep === 'insomniac' && (
          <div className="night-action-sheet">
            <div className="inspect-result-box">
              <span className="inspect-result-label">
                {insomniacPlayer
                  ? `Ваша карта: ${getRoleMeta(insomniacPlayer.currentRole).name}`
                  : 'Роль в центре.'}
              </span>
            </div>
            <button type="button" className="btn btn-primary btn-full" onClick={() => advanceStep()}>
              Засыпает
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
