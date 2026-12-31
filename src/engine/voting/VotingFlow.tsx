import {
  CheckCircle2,
  Hand,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Users,
  Vote,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import { useAudio } from '../audioContext.tsx';
import { PassDeviceGuard } from '../passDevice/PassDeviceGuard.tsx';
import type { RevealMode } from '../passDevice/PassDeviceGuard.tsx';
import { tallyVotes } from './votingLogic.ts';
import type { BallotRecord, VoteCandidate, VoteMode, VoteResolution } from './votingLogic.ts';

export type LiveSubMode = 'direct' | 'tally';

export interface VotingSnapshot {
  mode: VoteMode;
  liveSubMode: LiveSubMode;
  round: number;
  candidateIds: string[];
  ballots: BallotRecord[];
  stepIndex: number;
  liveCounts: Record<string, number>;
  liveAbstainCount: number;
  directSelectedId: string | null | undefined;
  phase: 'voting' | 'results';
}

interface VotingFlowProps {
  title?: string;
  candidates: VoteCandidate[];
  voters: Player[];
  initialMode?: VoteMode;
  allowModeSwitch?: boolean;
  allowSelfVote?: boolean;
  allowAbstain?: boolean;
  allowReset?: boolean;
  revealMode?: RevealMode;
  persistedState?: VotingSnapshot | null;
  onStateChange?: (snapshot: VotingSnapshot | null) => void;
  onComplete?: (resolution: VoteResolution) => void;
  completeLabel?: string;
}

function createInitialSnapshot(
  candidates: VoteCandidate[],
  mode: VoteMode,
): VotingSnapshot {
  return {
    mode,
    liveSubMode: 'direct',
    round: 1,
    candidateIds: candidates.map((c) => c.player.id),
    ballots: [],
    stepIndex: 0,
    liveCounts: {},
    liveAbstainCount: 0,
    directSelectedId: undefined,
    phase: 'voting',
  };
}

export function VotingFlow({
  title = 'Голосование',
  candidates,
  voters,
  initialMode = 'secret',
  allowModeSwitch = true,
  allowSelfVote = false,
  allowAbstain = true,
  allowReset = true,
  revealMode = 'tap',
  persistedState,
  onStateChange,
  onComplete,
  completeLabel = 'Подтвердить итог',
}: VotingFlowProps) {
  const { playCue } = useAudio();

  const [snapshot, setSnapshot] = useState<VotingSnapshot>(() => {
    if (persistedState && persistedState.candidateIds.length > 0) {
      return persistedState;
    }
    return createInitialSnapshot(candidates, initialMode);
  });

  const [selectedSecretTarget, setSelectedSecretTarget] = useState<string | null | undefined>(
    undefined,
  );

  // Sync outward whenever snapshot updates (autosave)
  useEffect(() => {
    onStateChange?.(snapshot);
  }, [snapshot, onStateChange]);

  const activeCandidates = useMemo(() => {
    const allowedSet = new Set(snapshot.candidateIds);
    const filtered = candidates.filter((c) => allowedSet.has(c.player.id));
    return filtered.length > 0 ? filtered : candidates;
  }, [candidates, snapshot.candidateIds]);

  const activeVoters = useMemo(() => voters, [voters]);

  const effectivePhase =
    snapshot.mode === 'secret' &&
    snapshot.phase === 'voting' &&
    snapshot.stepIndex >= activeVoters.length
      ? snapshot.ballots.length > 0
        ? 'results'
        : 'voting'
      : snapshot.phase;

  const safeStepIndex =
    activeVoters.length > 0 ? Math.min(snapshot.stepIndex, activeVoters.length - 1) : 0;

  const currentVoter =
    snapshot.mode === 'secret' ? activeVoters[safeStepIndex] ?? null : null;

  const resolvedBallots = useMemo<BallotRecord[]>(() => {
    if (snapshot.mode === 'secret') {
      return snapshot.ballots;
    }
    if (snapshot.liveSubMode === 'direct') {
      if (!snapshot.directSelectedId) return [];
      return [{ voterId: 'table', targetId: snapshot.directSelectedId }];
    }
    // Live +/- tally mode
    const synthesized: BallotRecord[] = [];
    let idx = 0;
    for (const c of activeCandidates) {
      const count = snapshot.liveCounts[c.player.id] ?? 0;
      for (let i = 0; i < count; i += 1) {
        idx += 1;
        synthesized.push({ voterId: `hand_${idx}`, targetId: c.player.id });
      }
    }
    for (let i = 0; i < snapshot.liveAbstainCount; i += 1) {
      idx += 1;
      synthesized.push({ voterId: `abstain_${idx}`, targetId: null });
    }
    return synthesized;
  }, [
    snapshot.mode,
    snapshot.ballots,
    snapshot.liveSubMode,
    snapshot.directSelectedId,
    snapshot.liveCounts,
    snapshot.liveAbstainCount,
    activeCandidates,
  ]);

  const resolution = useMemo(
    () =>
      tallyVotes(activeCandidates, resolvedBallots, {
        mode: snapshot.mode,
        round: snapshot.round,
      }),
    [activeCandidates, resolvedBallots, snapshot.mode, snapshot.round],
  );

  const switchMode = (nextMode: VoteMode) => {
    if (nextMode === snapshot.mode) return;
    setSelectedSecretTarget(undefined);
    setSnapshot((prev) => ({
      ...prev,
      mode: nextMode,
      ballots: [],
      stepIndex: 0,
      liveCounts: {},
      liveAbstainCount: 0,
      directSelectedId: undefined,
      phase: 'voting',
    }));
  };

  const resetVoting = () => {
    setSelectedSecretTarget(undefined);
    setSnapshot(createInitialSnapshot(candidates, snapshot.mode));
  };

  const startRunoff = (tiedIds: string[]) => {
    setSelectedSecretTarget(undefined);
    playCue('tap');
    setSnapshot({
      mode: snapshot.mode,
      liveSubMode: snapshot.liveSubMode,
      round: snapshot.round + 1,
      candidateIds: tiedIds,
      ballots: [],
      stepIndex: 0,
      liveCounts: {},
      liveAbstainCount: 0,
      directSelectedId: undefined,
      phase: 'voting',
    });
  };

  const finishNoElimination = () => {
    playCue('vote_cast');
    const finalNoElim: VoteResolution = {
      ...resolution,
      outcome: 'no_elimination',
      eliminatedId: null,
      tiedIds: [],
    };
    if (onComplete) {
      onComplete(finalNoElim);
    } else {
      setSnapshot((prev) => ({
        ...prev,
        directSelectedId: null,
        liveCounts: {},
        ballots: activeVoters.map((v) => ({ voterId: v.id, targetId: null })),
        phase: 'results',
      }));
    }
  };

  const commitSecretVote = (hideAndContinue: () => void) => {
    if (!currentVoter || selectedSecretTarget === undefined) return;
    playCue('vote_cast');
    const nextBallots = [
      ...snapshot.ballots.filter((b) => b.voterId !== currentVoter.id),
      { voterId: currentVoter.id, targetId: selectedSecretTarget },
    ];
    const nextIndex = snapshot.stepIndex + 1;
    setSelectedSecretTarget(undefined);

    if (nextIndex >= activeVoters.length) {
      setSnapshot((prev) => ({
        ...prev,
        ballots: nextBallots,
        stepIndex: nextIndex,
        phase: 'results',
      }));
    } else {
      setSnapshot((prev) => ({
        ...prev,
        ballots: nextBallots,
        stepIndex: nextIndex,
      }));
    }
    hideAndContinue();
  };

  const adjustLiveCount = (playerId: string, delta: number) => {
    playCue('tap');
    setSnapshot((prev) => {
      const nextCount = Math.max(0, (prev.liveCounts[playerId] ?? 0) + delta);
      return {
        ...prev,
        liveCounts: {
          ...prev.liveCounts,
          [playerId]: nextCount,
        },
      };
    });
  };

  // RESULTS PHASE
  if (effectivePhase === 'results') {
    const eliminatedPlayer = resolution.eliminatedId
      ? activeCandidates.find((c) => c.player.id === resolution.eliminatedId)?.player ?? null
      : null;
    const maxVotes = Math.max(1, ...resolution.tally.map((item) => item.votes));

    return (
      <section className="surface-card vote-results-card" id="vote-results-panel" aria-live="polite">
        <div className="vote-head-row">
          <span className="meta-pill">
            {snapshot.round > 1 ? `Переголосование · раунд ${snapshot.round}` : 'Итоги голосования'}
          </span>
          <span className="meta-pill">
            {snapshot.mode === 'secret' ? 'Тайное' : 'Живое'}
          </span>
        </div>

        {resolution.outcome === 'eliminated' && eliminatedPlayer && (
          <div className="vote-outcome-hero">
            <span
              className="avatar-circle avatar-circle-xl"
              style={{ backgroundColor: eliminatedPlayer.color }}
              aria-hidden="true"
            >
              {getInitials(eliminatedPlayer.name)}
            </span>
            <span className="turn-label">Решение стола</span>
            <h2 className="vote-outcome-title" id="vote-outcome-text">
              Выбывает {eliminatedPlayer.name}
            </h2>
          </div>
        )}

        {resolution.outcome === 'tie' && (
          <div className="vote-outcome-hero">
            <span className="turn-label" style={{ color: 'var(--warning)' }}>
              Ничья!
            </span>
            <h2 className="vote-outcome-title" id="vote-outcome-text">
              Голоса разделились поровну
            </h2>
            <p className="screen-subtitle">
              Можно провести переголосование только среди лидеров или оставить всех в игре.
            </p>
          </div>
        )}

        {resolution.outcome === 'no_elimination' && (
          <div className="vote-outcome-hero">
            <CheckCircle2 size={36} aria-hidden="true" style={{ color: 'var(--positive)' }} />
            <h2 className="vote-outcome-title" id="vote-outcome-text">
              Никто не выбывает
            </h2>
            <p className="screen-subtitle">
              В этом раунде стол решил никого не исключать.
            </p>
          </div>
        )}

        {!(snapshot.mode === 'live' && snapshot.liveSubMode === 'direct') && (
          <div className="vote-bars" id="vote-tally-bars">
            {resolution.tally.map((item) => {
              const isLeader =
                (resolution.outcome === 'eliminated' && item.player.id === resolution.eliminatedId) ||
                (resolution.outcome === 'tie' && resolution.tiedIds.includes(item.player.id));
              return (
                <div
                  key={item.player.id}
                  className={`vote-bar-row ${isLeader ? 'vote-bar-row-leader' : ''}`}
                >
                  <div className="vote-bar-top">
                    <span className="vote-bar-name">
                      <span
                        className="avatar-dot"
                        style={{ backgroundColor: item.player.color }}
                        aria-hidden="true"
                      />
                      <span>{item.player.name}</span>
                      {item.immune && (
                        <span className="immune-tag">
                          <Shield size={12} aria-hidden="true" />
                          <span>Иммунитет</span>
                        </span>
                      )}
                    </span>
                    <span className="vote-bar-count">{item.votes}</span>
                  </div>
                  <div className="vote-bar-track">
                    <div
                      className="vote-bar-fill"
                      style={{
                        width: `${item.votes > 0 ? Math.max(8, Math.round((item.votes / maxVotes) * 100)) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {resolution.abstainedCount > 0 && (
              <p className="screen-subtitle" style={{ fontSize: '0.82rem' }}>
                Воздержались: {resolution.abstainedCount}
              </p>
            )}
          </div>
        )}

        <div className="vote-result-actions">
          {resolution.outcome === 'tie' ? (
            <>
              <button
                type="button"
                id="vote-runoff-btn"
                className="btn btn-primary btn-full"
                onClick={() => startRunoff(resolution.tiedIds)}
              >
                <RotateCcw size={18} aria-hidden="true" />
                <span>Переголосовать среди лидеров</span>
              </button>
              <button
                type="button"
                id="vote-skip-tie-btn"
                className="btn btn-secondary btn-full"
                onClick={finishNoElimination}
              >
                Никто не выбывает
              </button>
            </>
          ) : (
            onComplete && (
              <button
                type="button"
                id="vote-confirm-outcome-btn"
                className="btn btn-primary btn-full"
                onClick={() => onComplete(resolution)}
              >
                {completeLabel}
              </button>
            )
          )}

          {allowReset && (
            <button
              type="button"
              id="vote-new-btn"
              className="btn btn-ghost btn-full"
              onClick={resetVoting}
            >
              Новое голосование
            </button>
          )}
        </div>
      </section>
    );
  }

  const modeSwitcher = allowModeSwitch && snapshot.round === 1 && snapshot.ballots.length === 0 && (
    <div className="direction-toggle-row" role="group" aria-label="Формат голосования">
      <button
        type="button"
        id="vote-mode-live-btn"
        className="segmented-btn"
        aria-pressed={snapshot.mode === 'live'}
        onClick={() => switchMode('live')}
      >
        <Hand size={16} aria-hidden="true" />
        <span>Вживую</span>
      </button>
      <button
        type="button"
        id="vote-mode-secret-btn"
        className="segmented-btn"
        aria-pressed={snapshot.mode === 'secret'}
        onClick={() => switchMode('secret')}
      >
        <Lock size={16} aria-hidden="true" />
        <span>Тайно в телефоне</span>
      </button>
    </div>
  );

  // SECRET VOTING MODE
  if (snapshot.mode === 'secret') {
    if (!currentVoter) {
      return null;
    }

    const selectable = activeCandidates.filter(
      (c) => allowSelfVote || c.player.id !== currentVoter.id,
    );

    return (
      <div className="screen-stack" style={{ gap: '0.85rem' }}>
        {modeSwitcher && (
          <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div className="vote-head-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Vote size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
                <h2>{title}</h2>
              </div>
              {snapshot.round > 1 && (
                <span className="meta-pill">Раунд {snapshot.round}</span>
              )}
            </div>
            {modeSwitcher}
          </section>
        )}

        <PassDeviceGuard
          stepKey={`vote:${snapshot.round}:${currentVoter.id}`}
          playerName={currentVoter.name}
          playerColor={currentVoter.color}
          stepBadge={`Голос ${safeStepIndex + 1} из ${activeVoters.length}`}
          instruction={
            snapshot.round > 1
              ? 'Переголосование среди лидеров. Выберите кандидата тайно.'
              : 'Выберите, против кого голосуете, затем передайте телефон дальше.'
          }
          revealMode={revealMode}
          revealLabel={`Я ${currentVoter.name} — голосовать`}
          hideFooterButton
          onComplete={() => {}}
        >
          {({ hideAndContinue }) => (
            <div className="vote-secret-sheet">
              <p className="screen-subtitle">
                {snapshot.round > 1
                  ? 'Переголосование: выберите одного из лидеров'
                  : 'Кого хотите выставить на выбывание?'}
              </p>

              <div className="vote-option-list" role="radiogroup" aria-label="Кандидаты">
                {selectable.map((c) => {
                  const isSelected = selectedSecretTarget === c.player.id;
                  return (
                    <button
                      key={c.player.id}
                      type="button"
                      id={`vote-candidate-${c.player.id}`}
                      role="radio"
                      aria-checked={isSelected}
                      disabled={c.immune}
                      className={`vote-option-btn ${isSelected ? 'vote-option-selected' : ''} ${c.immune ? 'vote-option-immune' : ''}`}
                      onClick={() => setSelectedSecretTarget(c.player.id)}
                    >
                      <span className="vote-option-left">
                        <span
                          className="avatar-circle avatar-circle-md"
                          style={{ backgroundColor: c.player.color }}
                          aria-hidden="true"
                        >
                          {getInitials(c.player.name)}
                        </span>
                        <span className="vote-option-name">{c.player.name}</span>
                      </span>
                      {c.immune && (
                        <span className="immune-tag">
                          <Shield size={13} aria-hidden="true" />
                          <span>{c.immuneReason ?? 'Иммунитет'}</span>
                        </span>
                      )}
                    </button>
                  );
                })}

                {allowAbstain && (
                  <button
                    type="button"
                    id="vote-abstain-btn"
                    role="radio"
                    aria-checked={selectedSecretTarget === null}
                    className={`vote-option-btn vote-option-abstain ${selectedSecretTarget === null ? 'vote-option-selected' : ''}`}
                    onClick={() => setSelectedSecretTarget(null)}
                  >
                    <span>Воздержаться</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                id="vote-submit-secret-btn"
                className="btn btn-primary btn-full"
                disabled={selectedSecretTarget === undefined}
                onClick={() => commitSecretVote(hideAndContinue)}
              >
                {snapshot.stepIndex + 1 >= activeVoters.length
                  ? 'Подтвердить и показать итоги'
                  : 'Подтвердить голос и скрыть'}
              </button>
            </div>
          )}
        </PassDeviceGuard>

        {allowReset && snapshot.ballots.length > 0 && (
          <button
            type="button"
            id="vote-abort-reset-btn"
            className="btn btn-ghost btn-compact"
            onClick={resetVoting}
          >
            Сбросить текущее голосование
          </button>
        )}
      </div>
    );
  }

  // LIVE VOTING MODE
  return (
    <section className="surface-card vote-live-card" id="vote-live-panel">
      <div className="vote-head-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Users size={18} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <h2>{title}</h2>
        </div>
        {snapshot.round > 1 && <span className="meta-pill">Переголосование · {snapshot.round}</span>}
      </div>

      {modeSwitcher}

      <div className="live-submode-row" role="group" aria-label="Способ подсчёта вживую">
        <button
          type="button"
          id="vote-live-direct-btn"
          className={`preset-pill ${snapshot.liveSubMode === 'direct' ? 'preset-pill-active' : ''}`}
          aria-pressed={snapshot.liveSubMode === 'direct'}
          onClick={() =>
            setSnapshot((prev) => ({
              ...prev,
              liveSubMode: 'direct',
              directSelectedId: undefined,
            }))
          }
        >
          Сразу выбрать
        </button>
        <button
          type="button"
          id="vote-live-tally-btn"
          className={`preset-pill ${snapshot.liveSubMode === 'tally' ? 'preset-pill-active' : ''}`}
          aria-pressed={snapshot.liveSubMode === 'tally'}
          onClick={() =>
            setSnapshot((prev) => ({
              ...prev,
              liveSubMode: 'tally',
            }))
          }
        >
          Счётчик рук (+/−)
        </button>
      </div>

      {snapshot.liveSubMode === 'direct' ? (
        <div className="vote-secret-sheet">
          <p className="screen-subtitle">
            Поднимите руки за столом и нажмите, кто выбывает по общему решению.
          </p>
          <div className="vote-option-list">
            {activeCandidates.map((c) => {
              const isSelected = snapshot.directSelectedId === c.player.id;
              return (
                <button
                  key={c.player.id}
                  type="button"
                  id={`vote-live-candidate-${c.player.id}`}
                  disabled={c.immune}
                  className={`vote-option-btn ${isSelected ? 'vote-option-selected' : ''} ${c.immune ? 'vote-option-immune' : ''}`}
                  onClick={() =>
                    setSnapshot((prev) => ({
                      ...prev,
                      directSelectedId: c.player.id,
                    }))
                  }
                >
                  <span className="vote-option-left">
                    <span
                      className="avatar-circle avatar-circle-md"
                      style={{ backgroundColor: c.player.color }}
                      aria-hidden="true"
                    >
                      {getInitials(c.player.name)}
                    </span>
                    <span className="vote-option-name">{c.player.name}</span>
                  </span>
                  {c.immune && (
                    <span className="immune-tag">
                      <Shield size={13} aria-hidden="true" />
                      <span>{c.immuneReason ?? 'Иммунитет'}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            id="vote-live-confirm-btn"
            className="btn btn-primary btn-full"
            disabled={!snapshot.directSelectedId}
            onClick={() => {
              playCue('vote_cast');
              setSnapshot((prev) => ({ ...prev, phase: 'results' }));
            }}
          >
            Показать итог
          </button>
          <button
            type="button"
            id="vote-live-none-btn"
            className="btn btn-secondary btn-full"
            onClick={finishNoElimination}
          >
            Никто не выбывает
          </button>
        </div>
      ) : (
        <div className="vote-secret-sheet">
          <p className="screen-subtitle">
            Отмечайте количество поднятых рук за каждого игрока — ничью приложение определит само.
          </p>
          <div className="vote-tally-list">
            {activeCandidates.map((c) => {
              const count = snapshot.liveCounts[c.player.id] ?? 0;
              return (
                <div
                  key={c.player.id}
                  className={`tally-row ${c.immune ? 'vote-option-immune' : ''}`}
                >
                  <span className="vote-option-left">
                    <span
                      className="avatar-circle avatar-circle-md"
                      style={{ backgroundColor: c.player.color }}
                      aria-hidden="true"
                    >
                      {getInitials(c.player.name)}
                    </span>
                    <span className="vote-option-name">{c.player.name}</span>
                  </span>

                  {c.immune ? (
                    <span className="immune-tag">
                      <Shield size={13} aria-hidden="true" />
                      <span>Иммунитет</span>
                    </span>
                  ) : (
                    <div className="tally-stepper">
                      <button
                        type="button"
                        className="icon-btn tally-btn"
                        disabled={count === 0}
                        aria-label={`Минус голос для ${c.player.name}`}
                        onClick={() => adjustLiveCount(c.player.id, -1)}
                      >
                        <Minus size={17} aria-hidden="true" />
                      </button>
                      <span className="tally-num" id={`tally-count-${c.player.id}`}>
                        {count}
                      </span>
                      <button
                        type="button"
                        className="icon-btn tally-btn"
                        aria-label={`Плюс голос для ${c.player.name}`}
                        onClick={() => adjustLiveCount(c.player.id, 1)}
                      >
                        <Plus size={17} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {allowAbstain && (
              <div className="tally-row tally-row-muted">
                <span className="vote-option-name">Воздержались</span>
                <div className="tally-stepper">
                  <button
                    type="button"
                    className="icon-btn tally-btn"
                    disabled={snapshot.liveAbstainCount === 0}
                    aria-label="Минус воздержавшийся"
                    onClick={() =>
                      setSnapshot((prev) => ({
                        ...prev,
                        liveAbstainCount: Math.max(0, prev.liveAbstainCount - 1),
                      }))
                    }
                  >
                    <Minus size={17} aria-hidden="true" />
                  </button>
                  <span className="tally-num">{snapshot.liveAbstainCount}</span>
                  <button
                    type="button"
                    className="icon-btn tally-btn"
                    aria-label="Плюс воздержавшийся"
                    onClick={() =>
                      setSnapshot((prev) => ({
                        ...prev,
                        liveAbstainCount: prev.liveAbstainCount + 1,
                      }))
                    }
                  >
                    <Plus size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            id="vote-tally-finish-btn"
            className="btn btn-primary btn-full"
            onClick={() => {
              playCue('vote_cast');
              setSnapshot((prev) => ({ ...prev, phase: 'results' }));
            }}
          >
            Подвести итоги
          </button>
        </div>
      )}
    </section>
  );
}
