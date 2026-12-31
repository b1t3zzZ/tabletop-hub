import { Moon, Repeat2, Sun, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { getInitials } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import { useAudio } from '../../engine/audioContext.tsx';
import { PassDeviceGuard } from '../../engine/passDevice/PassDeviceGuard.tsx';
import { useSession } from '../../engine/sessionStore.tsx';
import { GameTimer } from '../../engine/timer/GameTimer.tsx';
import { VotingFlow } from '../../engine/voting/VotingFlow.tsx';
import type { VoteResolution } from '../../engine/voting/votingLogic.ts';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog.tsx';
import { MafiaClassicNight } from './MafiaClassicNight.tsx';
import {
  createMafiaGame,
  getDefaultMafiaConfig,
  resolveClassicDayElimination,
  resolveClassicNight,
  resolveOneNightVote,
  startNextClassicNight,
} from './mafiaEngine.ts';
import { MafiaOneNight } from './MafiaOneNight.tsx';
import { MafiaResultsScreen } from './MafiaResultsScreen.tsx';
import { getRoleMeta } from './roles.ts';
import { MafiaSetupScreen } from './MafiaSetupScreen.tsx';
import type { ClassicNightActions, MafiaConfig, MafiaGameState } from './types.ts';

export const MAFIA_SESSION_ID = 'mafia';

interface MafiaGameProps {
  activePlayers: Player[];
  onOpenPlayers: () => void;
  onExit: () => void;
  setHeaderExtra: (node: ReactNode) => void;
}

function isMafiaGameState(value: unknown): value is MafiaGameState {
  if (!value || typeof value !== 'object') return false;
  const g = value as Record<string, unknown>;
  return (
    typeof g.phase === 'string' &&
    typeof g.round === 'number' &&
    Array.isArray(g.players) &&
    typeof g.config === 'object' &&
    g.config !== null
  );
}

function getPhaseLabel(game: MafiaGameState): string {
  if (game.phase === 'deal') return 'Раздача ролей';
  if (game.phase === 'night')
    return game.config.variant === 'one_night' ? 'Одна ночь' : `Ночь ${game.round}`;
  if (game.phase === 'morning') return `Утро ${game.round}`;
  if (game.phase === 'day_discuss') return `День ${game.round}`;
  if (game.phase === 'day_vote') return `Голосование ${game.round}`;
  if (game.phase === 'day_verdict') return `Итог дня ${game.round}`;
  return 'Итоги';
}

export function MafiaGame({
  activePlayers,
  onOpenPlayers,
  onExit,
  setHeaderExtra,
}: MafiaGameProps) {
  const { settings, setSoundEnabled, setVoiceEnabled, speakLine, unlockAudio, playCue, stopSpeaking } =
    useAudio();
  const { activeSession, saveSession, clearSession } = useSession();

  const [game, setGame] = useState<MafiaGameState | null>(() => {
    if (activeSession?.gameId === MAFIA_SESSION_ID && isMafiaGameState(activeSession.payload)) {
      return activeSession.payload;
    }
    return null;
  });

  const [config, setConfig] = useState<MafiaConfig>(() =>
    game?.config ?? getDefaultMafiaConfig(activePlayers.length),
  );
  const [exitDialogOpen, setExitDialogOpen] = useState(false);

  // Sync top-bar sound/voice toggle inside Mafia
  useEffect(() => {
    const anyOn = settings.soundEnabled || settings.voiceEnabled;
    setHeaderExtra(
      <button
        type="button"
        id="mafia-header-audio-btn"
        className="text-size-btn"
        aria-pressed={anyOn}
        aria-label={anyOn ? 'Выключить звук' : 'Включить звук'}
        title={anyOn ? 'Звук вкл' : 'Звук выкл'}
        onClick={() => {
          const next = !anyOn;
          if (next) {
            unlockAudio();
            playCue('tap');
          } else {
            stopSpeaking();
          }
          setSoundEnabled(next);
          setVoiceEnabled(next);
        }}
      >
        {anyOn ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
      </button>,
    );
    return () => setHeaderExtra(null);
  }, [
    settings.soundEnabled,
    settings.voiceEnabled,
    setSoundEnabled,
    setVoiceEnabled,
    setHeaderExtra,
    unlockAudio,
    playCue,
    stopSpeaking,
  ]);

  // Autosave active match (clear when game_over or setup)
  useEffect(() => {
    if (!game) {
      return;
    }
    if (game.phase === 'game_over') {
      clearSession(MAFIA_SESSION_ID);
      return;
    }
    saveSession<MafiaGameState>({
      gameId: MAFIA_SESSION_ID,
      gameTitle: 'Мафия',
      theme: 'mafia',
      phaseLabel: getPhaseLabel(game),
      playerNames: game.players.map((p) => p.name),
      payload: game,
    });
  }, [game, saveSession, clearSession]);

  const aliveAsPlayers = useMemo<Player[]>(
    () =>
      game
        ? game.players
            .filter((p) => p.alive)
            .map((p) => ({
              id: p.id,
              name: p.name,
              color: p.color,
              active: true,
              createdAt: 0,
            }))
        : [],
    [game],
  );

  const handleStart = useCallback(() => {
    const created = createMafiaGame(config, activePlayers);
    setGame(created);
  }, [config, activePlayers]);

  const handleClassicNightDone = useCallback(
    (actions: ClassicNightActions) => {
      if (!game) return;
      const next = resolveClassicNight(game, actions);
      setGame(next);
      if (next.phase === 'morning' && game.config.hostMode === 'auto_voice') {
        const killed = next.lastMorningSummary?.killedId
          ? next.players.find((p) => p.id === next.lastMorningSummary?.killedId)
          : null;
        void speakLine(
          killed
            ? `Наступает утро. Город потерял игрока ${killed.name}.`
            : 'Наступает утро. Этой ночью все выжили.',
          'morning',
        );
      }
    },
    [game, speakLine],
  );

  const handleOneNightDone = useCallback((nextGame: MafiaGameState) => {
    if (nextGame.config.hostMode === 'auto_voice') {
      void speakLine('Наступает утро. Все открывают глаза.', 'morning');
    }
    setGame({
      ...nextGame,
      phase: 'day_discuss',
    });
  }, [speakLine]);

  const handleVoteComplete = useCallback((resolution: VoteResolution) => {
    setGame((prev) => {
      if (!prev) return prev;
      const targetId =
        resolution.outcome === 'eliminated' ? resolution.eliminatedId : null;
      if (prev.config.variant === 'one_night') {
        return resolveOneNightVote(prev, targetId);
      }
      return resolveClassicDayElimination(prev, targetId);
    });
  }, []);

  // SETUP SCREEN
  if (!game) {
    return (
      <MafiaSetupScreen
        config={config}
        activePlayers={activePlayers}
        onChange={setConfig}
        onOpenPlayers={onOpenPlayers}
        onStart={handleStart}
      />
    );
  }

  // DEAL ROLES (PassDeviceGuard)
  if (game.phase === 'deal') {
    const current = game.players[game.dealIndex];
    if (!current) return null;
    const roleMeta = getRoleMeta(current.initialRole);
    const MafiaTeammates =
      game.config.variant === 'classic' &&
      (current.initialRole === 'mafia' || current.initialRole === 'don')
        ? game.players.filter(
            (p) =>
              p.id !== current.id &&
              (p.initialRole === 'mafia' || p.initialRole === 'don'),
          )
        : [];

    return (
      <div className="screen-stack">
        <div className="mafia-title-row">
          <span className="turn-label">Раздача ролей</span>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => setExitDialogOpen(true)}
          >
            Выйти
          </button>
        </div>

        <PassDeviceGuard
          stepKey={`deal:${current.id}`}
          playerName={current.name}
          playerColor={current.color}
          stepBadge={`${game.dealIndex + 1} / ${game.players.length}`}
          instruction="Передайте телефон."
          revealMode={game.config.revealMode}
          revealLabel={`Я ${current.name} — роль`}
          doneLabel={
            game.dealIndex + 1 >= game.players.length ? 'Скрыть и начать ночь' : 'Скрыть и передать'
          }
          onComplete={() => {
            if (game.dealIndex + 1 >= game.players.length) {
              unlockAudio();
              setGame((prev) => (prev ? { ...prev, phase: 'night' } : prev));
            } else {
              setGame((prev) => (prev ? { ...prev, dealIndex: prev.dealIndex + 1 } : prev));
            }
          }}
        >
          {() => (
            <div className="role-reveal-card" id="mafia-role-reveal-card">
              <span className={`role-badge role-badge-${roleMeta.accent}`}>Ваша роль</span>
              <div className="role-reveal-name" id="mafia-revealed-role-name">
                {roleMeta.name}
              </div>
              <p className="screen-subtitle">{roleMeta.shortHint}</p>
              {MafiaTeammates.length > 0 && (
                <p className="role-teammate-note">
                  В команде: {MafiaTeammates.map((t) => t.name).join(', ')}
                </p>
              )}
            </div>
          )}
        </PassDeviceGuard>

        <ConfirmDialog
          open={exitDialogOpen}
          title="Завершить раздачу?"
          description="Текущая партия сбросится."
          confirmLabel="Выйти"
          danger
          onCancel={() => setExitDialogOpen(false)}
          onConfirm={() => {
            setExitDialogOpen(false);
            clearSession(MAFIA_SESSION_ID);
            setGame(null);
          }}
        />
      </div>
    );
  }

  // NIGHT PHASE
  if (game.phase === 'night') {
    if (game.config.variant === 'one_night') {
      return <MafiaOneNight game={game} onComplete={handleOneNightDone} />;
    }
    return <MafiaClassicNight game={game} onComplete={handleClassicNightDone} />;
  }

  // MORNING SUMMARY (Classic)
  if (game.phase === 'morning') {
    const killed = game.lastMorningSummary?.killedId
      ? game.players.find((p) => p.id === game.lastMorningSummary?.killedId) ?? null
      : null;
    const morningLine = killed
      ? `Наступает утро. Город потерял игрока ${killed.name}.`
      : 'Наступает утро. Этой ночью все выжили.';

    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card" id="mafia-morning-card">
          <Sun size={42} style={{ color: 'var(--accent)' }} />
          <span className="turn-label">Утро {game.round}</span>
          {killed ? (
            <>
              <span
                className="avatar-circle avatar-circle-xl"
                style={{ backgroundColor: killed.color }}
              >
                {getInitials(killed.name)}
              </span>
              <h1 id="mafia-morning-result">Выбывает {killed.name}</h1>
              {game.config.revealRoleOnElimination && (
                <span className={`role-badge role-badge-${getRoleMeta(killed.currentRole).accent}`}>
                  {getRoleMeta(killed.currentRole).name}
                </span>
              )}
            </>
          ) : (
            <>
              <h1 id="mafia-morning-result">Все живы</h1>
              {game.lastMorningSummary?.saved && (
                <p className="screen-subtitle">Защита спасла цель этой ночью.</p>
              )}
            </>
          )}

          {game.config.hostMode === 'auto_voice' && (
            <button
              type="button"
              id="mafia-morning-repeat-btn"
              className="btn btn-ghost btn-compact"
              onClick={() => {
                void speakLine(morningLine, 'morning');
              }}
            >
              <Repeat2 size={15} aria-hidden="true" />
              <span>Повторить</span>
            </button>
          )}

          <button
            type="button"
            id="mafia-to-day-btn"
            className="btn btn-primary btn-full"
            onClick={() => setGame((prev) => (prev ? { ...prev, phase: 'day_discuss' } : prev))}
          >
            К обсуждению
          </button>
        </section>
      </div>
    );
  }

  // DAY DISCUSSION
  if (game.phase === 'day_discuss') {
    return (
      <div className="screen-stack">
        <div className="mafia-title-row">
          <div>
            <span className="turn-label">
              {game.config.variant === 'one_night' ? 'Обсуждение' : `День ${game.round}`}
            </span>
            <h1>Кто мафия?</h1>
          </div>
          <span className="meta-pill">Живы: {aliveAsPlayers.length}</span>
        </div>

        <div className="avatar-row">
          {aliveAsPlayers.map((p) => (
            <span key={p.id} className="avatar-pill">
              <span
                className="avatar-circle"
                style={{ backgroundColor: p.color }}
                aria-hidden="true"
              >
                {getInitials(p.name)}
              </span>
              <span className="avatar-pill-name">{p.name}</span>
            </span>
          ))}
        </div>

        <GameTimer
          title="Таймер"
          initialSeconds={game.config.timerSeconds > 0 ? game.config.timerSeconds : 120}
          enabled={game.config.timerSeconds > 0}
          onEnabledChange={(next) =>
            setGame((prev) =>
              prev
                ? {
                    ...prev,
                    config: {
                      ...prev.config,
                      timerSeconds: next ? 120 : 0,
                    },
                  }
                : prev,
            )
          }
          allowDisable
        />

        <button
          type="button"
          id="mafia-go-vote-btn"
          className="btn btn-primary btn-full"
          onClick={() => setGame((prev) => (prev ? { ...prev, phase: 'day_vote' } : prev))}
        >
          Голосование
        </button>
      </div>
    );
  }

  // DAY VOTING
  if (game.phase === 'day_vote') {
    return (
      <div className="screen-stack">
        <VotingFlow
          title={game.config.variant === 'one_night' ? 'Финальный голос' : `Голос · день ${game.round}`}
          candidates={aliveAsPlayers.map((player) => ({ player }))}
          voters={aliveAsPlayers}
          initialMode={game.config.voteMode}
          allowModeSwitch
          allowReset={false}
          revealMode={game.config.revealMode}
          onComplete={handleVoteComplete}
          completeLabel="Дальше"
        />
      </div>
    );
  }

  // DAY VERDICT (Classic non-terminal)
  if (game.phase === 'day_verdict') {
    const eliminated = game.lastDayVerdict?.eliminatedId
      ? game.players.find((p) => p.id === game.lastDayVerdict?.eliminatedId) ?? null
      : null;

    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card" id="mafia-verdict-card">
          <Moon size={38} style={{ color: 'var(--accent)' }} />
          <span className="turn-label">Итог дня {game.round}</span>
          {eliminated ? (
            <>
              <h1>Выбывает {eliminated.name}</h1>
              {game.config.revealRoleOnElimination && game.lastDayVerdict?.role && (
                <span className={`role-badge role-badge-${getRoleMeta(game.lastDayVerdict.role).accent}`}>
                  {getRoleMeta(game.lastDayVerdict.role).name}
                </span>
              )}
            </>
          ) : (
            <h1>Никто не выбыл</h1>
          )}

          <button
            type="button"
            id="mafia-next-night-btn"
            className="btn btn-primary btn-full"
            onClick={() => setGame((prev) => (prev ? startNextClassicNight(prev) : prev))}
          >
            Ночь {game.round + 1}
          </button>
        </section>
      </div>
    );
  }

  // GAME OVER
  return (
    <MafiaResultsScreen
      game={game}
      onPlayAgain={() => setGame(createMafiaGame(game.config, activePlayers))}
      onOpenSetup={() => {
        clearSession(MAFIA_SESSION_ID);
        setGame(null);
      }}
      onExit={() => {
        clearSession(MAFIA_SESSION_ID);
        onExit();
      }}
    />
  );
}
