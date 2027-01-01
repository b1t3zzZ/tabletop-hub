import { ArrowLeft, MapPin, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Player } from '../../core/types.ts';
import { useAudio } from '../../engine/audioContext.tsx';
import { PassDeviceGuard } from '../../engine/passDevice/PassDeviceGuard.tsx';
import { useSession } from '../../engine/sessionStore.tsx';
import { VotingFlow } from '../../engine/voting/VotingFlow.tsx';
import type { VoteResolution } from '../../engine/voting/votingLogic.ts';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog.tsx';
import { getLocationsByPacks } from './data.ts';
import {
  createSpyGame,
  getDefaultSpyConfig,
  loadRecentSpyLocationIds,
  recordRecentSpyLocationId,
  resolveSpyGuess,
  resolveSpyVote,
  toggleCrossedOutLocation,
} from './spyEngine.ts';
import { SpyGuessScreen } from './SpyGuessScreen.tsx';
import { SpyPlayScreen } from './SpyPlayScreen.tsx';
import { SpyResultsScreen } from './SpyResultsScreen.tsx';
import { SpySetupScreen } from './SpySetupScreen.tsx';
import type { SpyConfig, SpyGameState, SpyPlayerState } from './types.ts';

export const SPY_SESSION_ID = 'spy';

interface SpyGameProps {
  activePlayers: Player[];
  onOpenPlayers: () => void;
  onExit: () => void;
  setHeaderExtra: (node: ReactNode) => void;
}

function isSpyGameState(value: unknown): value is SpyGameState {
  if (!value || typeof value !== 'object') return false;
  const g = value as Record<string, unknown>;
  return (
    typeof g.phase === 'string' &&
    Array.isArray(g.players) &&
    typeof g.location === 'object' &&
    g.location !== null &&
    typeof g.config === 'object' &&
    g.config !== null
  );
}

function getPhaseLabel(game: SpyGameState): string {
  if (game.phase === 'deal') return 'Раздача карт';
  if (game.phase === 'play') return 'Раунд';
  if (game.phase === 'vote') return 'Голосование';
  if (game.phase === 'spy_guess') return 'Последний шанс';
  return 'Итоги';
}

function SpyRoleCardContent({
  player,
  game,
}: {
  player: SpyPlayerState;
  game: SpyGameState;
}) {
  if (player.isSpy) {
    const otherSpies = game.config.spiesKnowEachOther
      ? game.players.filter((p) => p.isSpy && p.id !== player.id)
      : [];
    return (
      <div className="spy-card-reveal spy-card-spy" id="spy-revealed-card">
        <ShieldAlert size={34} aria-hidden="true" style={{ color: '#f2a7ae' }} />
        <span className="role-badge role-badge-mafia">Секретная роль</span>
        <div className="spy-card-title">Вы — Шпион</div>
        <p className="screen-subtitle">
          Слушайте вопросы и постарайтесь понять, где находятся остальные.
        </p>
        {otherSpies.length > 0 && (
          <p className="role-teammate-note">
            Напарник: {otherSpies.map((s) => s.name).join(', ')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="spy-card-reveal" id="spy-revealed-card">
      <MapPin size={32} aria-hidden="true" style={{ color: 'var(--accent)' }} />
      <span className="role-badge role-badge-special">Локация</span>
      <div className="spy-card-title">{game.location.title}</div>
      {game.config.showRoles && player.role && (
        <span className="meta-pill spy-role-pill">Роль: {player.role}</span>
      )}
    </div>
  );
}

export function SpyGame({
  activePlayers,
  onOpenPlayers,
  onExit,
  setHeaderExtra,
}: SpyGameProps) {
  const { settings, setSoundEnabled, setVoiceEnabled, unlockAudio, playCue, stopSpeaking } =
    useAudio();
  const { activeSession, saveSession, clearSession } = useSession();

  const [game, setGame] = useState<SpyGameState | null>(() => {
    if (activeSession?.gameId === SPY_SESSION_ID && isSpyGameState(activeSession.payload)) {
      return activeSession.payload;
    }
    return null;
  });

  const [config, setConfig] = useState<SpyConfig>(() =>
    game?.config ?? getDefaultSpyConfig(activePlayers.length),
  );
  const [peekPlayerId, setPeekPlayerId] = useState<string | null>(null);
  const [peekNonce, setPeekNonce] = useState(0);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);

  // Sync top-bar sound toggle inside Spy
  useEffect(() => {
    const anyOn = settings.soundEnabled || settings.voiceEnabled;
    setHeaderExtra(
      <button
        type="button"
        id="spy-header-audio-btn"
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

  // Autosave active game
  useEffect(() => {
    if (!game) return;
    if (game.phase === 'results') {
      clearSession(SPY_SESSION_ID);
      return;
    }
    saveSession<SpyGameState>({
      gameId: SPY_SESSION_ID,
      gameTitle: 'Шпион',
      theme: 'spy',
      phaseLabel: getPhaseLabel(game),
      playerNames: game.players.map((p) => p.name),
      payload: game,
    });
  }, [game, saveSession, clearSession]);

  const startNewRound = useCallback(
    (targetConfig: SpyConfig) => {
      const poolSize = getLocationsByPacks(targetConfig.enabledPacks).length;
      const recent = loadRecentSpyLocationIds();
      const created = createSpyGame(targetConfig, activePlayers, recent);
      recordRecentSpyLocationId(created.location.id, poolSize);
      setPeekPlayerId(null);
      setGame(created);
    },
    [activePlayers],
  );

  const handleVoteComplete = useCallback((resolution: VoteResolution) => {
    const targetId = resolution.outcome === 'eliminated' ? resolution.eliminatedId : null;
    setGame((prev) => (prev ? resolveSpyVote(prev, targetId) : prev));
  }, []);

  const handleConfirmExit = useCallback(() => {
    setExitDialogOpen(false);
    setPeekPlayerId(null);
    clearSession(SPY_SESSION_ID);
    setGame(null);
  }, [clearSession]);

  const exitDialog = (
    <ConfirmDialog
      open={exitDialogOpen}
      title="Завершить раунд?"
      description="Текущий раунд сбросится. Игроки останутся."
      confirmLabel="Выйти"
      danger
      onCancel={() => setExitDialogOpen(false)}
      onConfirm={handleConfirmExit}
    />
  );

  // SETUP
  if (!game) {
    return (
      <SpySetupScreen
        config={config}
        activePlayers={activePlayers}
        onChange={setConfig}
        onOpenPlayers={onOpenPlayers}
        onStart={() => startNewRound(config)}
      />
    );
  }

  // DEAL CARDS
  if (game.phase === 'deal') {
    const current = game.players[game.dealIndex];
    if (!current) return null;

    return (
      <div className="screen-stack">
        <div className="mafia-title-row">
          <span className="turn-label">Раздача карт</span>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => setExitDialogOpen(true)}
          >
            Выйти
          </button>
        </div>

        <PassDeviceGuard
          stepKey={`spy:deal:${current.id}`}
          playerName={current.name}
          playerColor={current.color}
          stepBadge={`${game.dealIndex + 1} / ${game.players.length}`}
          instruction="Передайте телефон."
          revealMode={game.config.revealMode}
          revealLabel={`Я ${current.name} — карта`}
          doneLabel={
            game.dealIndex + 1 >= game.players.length
              ? 'Скрыть и начать раунд'
              : 'Скрыть и передать'
          }
          onComplete={() => {
            if (game.dealIndex + 1 >= game.players.length) {
              setGame((prev) => (prev ? { ...prev, phase: 'play' } : prev));
            } else {
              setGame((prev) => (prev ? { ...prev, dealIndex: prev.dealIndex + 1 } : prev));
            }
          }}
        >
          {() => <SpyRoleCardContent player={current} game={game} />}
        </PassDeviceGuard>

        {exitDialog}
      </div>
    );
  }

  // PLAY (+ OPTIONAL QUICK PEEK)
  if (game.phase === 'play') {
    const peekPlayer = peekPlayerId
      ? game.players.find((p) => p.id === peekPlayerId) ?? null
      : null;

    if (peekPlayer) {
      return (
        <div className="screen-stack">
          <PassDeviceGuard
            stepKey={`spy:peek:${peekPlayer.id}:${peekNonce}`}
            playerName={peekPlayer.name}
            playerColor={peekPlayer.color}
            stepBadge="Повторный просмотр"
            instruction="Передайте телефон этому игроку."
            revealMode={game.config.revealMode}
            revealLabel={`Я ${peekPlayer.name} — карта`}
            doneLabel="Скрыть и вернуться"
            onComplete={() => setPeekPlayerId(null)}
            onCancel={() => setPeekPlayerId(null)}
          >
            {() => <SpyRoleCardContent player={peekPlayer} game={game} />}
          </PassDeviceGuard>
        </div>
      );
    }

    return (
      <>
        <SpyPlayScreen
          game={game}
          onToggleCrossedOut={(locationId) =>
            setGame((prev) => (prev ? toggleCrossedOutLocation(prev, locationId) : prev))
          }
          onToggleTimerEnabled={(enabled) =>
            setGame((prev) =>
              prev
                ? {
                    ...prev,
                    config: {
                      ...prev.config,
                      timerSeconds: enabled ? 300 : 0,
                    },
                  }
                : prev,
            )
          }
          onPeekPlayer={(playerId) => {
            setPeekNonce((n) => n + 1);
            setPeekPlayerId(playerId);
          }}
          onGoVote={() => setGame((prev) => (prev ? { ...prev, phase: 'vote' } : prev))}
          onGoGuess={() => setGame((prev) => (prev ? { ...prev, phase: 'spy_guess' } : prev))}
          onRequestExit={() => setExitDialogOpen(true)}
        />
        {exitDialog}
      </>
    );
  }

  // VOTE
  if (game.phase === 'vote') {
    const asPlayers: Player[] = game.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      active: true,
      createdAt: 0,
    }));

    return (
      <div className="screen-stack" style={{ gap: '0.75rem' }}>
        <div className="mafia-title-row">
          <button
            type="button"
            id="spy-vote-back-btn"
            className="back-btn"
            onClick={() => setGame((prev) => (prev ? { ...prev, phase: 'play' } : prev))}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>К раунду</span>
          </button>
        </div>

        <VotingFlow
          key="spy-vote"
          title="Кто шпион?"
          candidates={asPlayers.map((player) => ({ player }))}
          voters={asPlayers}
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

  // SPY GUESS
  if (game.phase === 'spy_guess') {
    return (
      <SpyGuessScreen
        game={game}
        onConfirmGuess={(locationId) =>
          setGame((prev) => (prev ? resolveSpyGuess(prev, locationId) : prev))
        }
        onBack={() => setGame((prev) => (prev ? { ...prev, phase: 'play' } : prev))}
      />
    );
  }

  // RESULTS
  return (
    <SpyResultsScreen
      game={game}
      onPlayAgain={() => startNewRound(game.config)}
      onOpenSetup={() => {
        setPeekPlayerId(null);
        clearSession(SPY_SESSION_ID);
        setGame(null);
      }}
      onExit={() => {
        setPeekPlayerId(null);
        clearSession(SPY_SESSION_ID);
        onExit();
      }}
    />
  );
}
