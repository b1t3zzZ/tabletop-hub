import { ArrowLeft, ShieldAlert, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { getInitials } from '../../core/storage.ts';
import type { Player } from '../../core/types.ts';
import { useAudio } from '../../engine/audioContext.tsx';
import { useSession } from '../../engine/sessionStore.tsx';
import { VotingFlow } from '../../engine/voting/VotingFlow.tsx';
import type { VoteResolution } from '../../engine/voting/votingLogic.ts';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog.tsx';
import { BunkerDossierModal } from './BunkerDossierModal.tsx';
import {
  advanceAfterNoVoteRound,
  advanceAfterVerdict,
  createBunkerGame,
  getDefaultBunkerConfig,
  getVotingParticipants,
  playActionCard,
  resolveBunkerVote,
  revealPlayerTrait,
} from './bunkerEngine.ts';
import { BunkerResultsScreen } from './BunkerResultsScreen.tsx';
import { BunkerSetupScreen } from './BunkerSetupScreen.tsx';
import { BunkerTableScreen } from './BunkerTableScreen.tsx';
import { CONDITION_GROUP_LABELS } from './types.ts';
import type { BunkerConfig, BunkerGameState, TraitCategory } from './types.ts';

export const BUNKER_SESSION_ID = 'bunker';

interface BunkerGameProps {
  activePlayers: Player[];
  onOpenPlayers: () => void;
  onExit: () => void;
  setHeaderExtra: (node: ReactNode) => void;
}

function isBunkerGameState(value: unknown): value is BunkerGameState {
  if (!value || typeof value !== 'object') return false;
  const g = value as Record<string, unknown>;
  return (
    typeof g.phase === 'string' &&
    typeof g.round === 'number' &&
    Array.isArray(g.players) &&
    Array.isArray(g.bunkerCards) &&
    typeof g.catastrophe === 'object' &&
    g.catastrophe !== null &&
    typeof g.config === 'object' &&
    g.config !== null
  );
}

function getPhaseLabel(game: BunkerGameState): string {
  if (game.phase === 'briefing') return 'Катастрофа';
  if (game.phase === 'table') return `Раунд ${game.round}`;
  if (game.phase === 'vote') return `Голосование · Р${game.round}`;
  if (game.phase === 'verdict') return `Итог · Р${game.round}`;
  return 'Финал';
}

export function BunkerGame({
  activePlayers,
  onOpenPlayers,
  onExit,
  setHeaderExtra,
}: BunkerGameProps) {
  const { settings, setSoundEnabled, setVoiceEnabled, unlockAudio, playCue, stopSpeaking } =
    useAudio();
  const { activeSession, saveSession, clearSession } = useSession();

  const [game, setGame] = useState<BunkerGameState | null>(() => {
    if (activeSession?.gameId === BUNKER_SESSION_ID && isBunkerGameState(activeSession.payload)) {
      return activeSession.payload;
    }
    return null;
  });

  const [config, setConfig] = useState<BunkerConfig>(() =>
    game?.config ?? getDefaultBunkerConfig(activePlayers.length),
  );
  const [openDossierPlayerId, setOpenDossierPlayerId] = useState<string | null>(null);
  const [dossierNonce, setDossierNonce] = useState(0);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);

  // Keep slot recommendation valid while on setup screen if roster changes
  const normalizedConfig = useMemo<BunkerConfig>(() => {
    if (activePlayers.length < 3) return config;
    const maxSlots = activePlayers.length - 1;
    if (config.bunkerSlots > maxSlots) {
      return { ...config, bunkerSlots: maxSlots };
    }
    if (config.bunkerSlots < 1) {
      return { ...config, bunkerSlots: 1 };
    }
    return config;
  }, [config, activePlayers.length]);

  // Top-bar sound toggle inside Bunker
  useEffect(() => {
    const anyOn = settings.soundEnabled || settings.voiceEnabled;
    setHeaderExtra(
      <button
        type="button"
        id="bunker-header-audio-btn"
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
      clearSession(BUNKER_SESSION_ID);
      return;
    }
    saveSession<BunkerGameState>({
      gameId: BUNKER_SESSION_ID,
      gameTitle: 'Бункер',
      theme: 'bunker',
      phaseLabel: getPhaseLabel(game),
      playerNames: game.players.map((p) => p.name),
      payload: game,
    });
  }, [game, saveSession, clearSession]);

  const handleStart = useCallback(() => {
    const created = createBunkerGame(normalizedConfig, activePlayers);
    setOpenDossierPlayerId(null);
    setGame(created);
  }, [normalizedConfig, activePlayers]);

  const handleOpenDossier = useCallback((playerId: string) => {
    setDossierNonce((n) => n + 1);
    setOpenDossierPlayerId(playerId);
  }, []);

  const handleRevealTrait = useCallback((playerId: string, category: TraitCategory) => {
    setGame((prev) => (prev ? revealPlayerTrait(prev, playerId, category) : prev));
  }, []);

  const handlePlayActionCard = useCallback(
    (
      actorId: string,
      cardInstanceId: string,
      options?: { targetPlayerId?: string; targetCategory?: TraitCategory },
    ): string => {
      if (!game) return '';
      const result = playActionCard(game, actorId, cardInstanceId, options);
      setGame(result.state);
      return result.message;
    },
    [game],
  );

  const handleVoteComplete = useCallback((resolution: VoteResolution) => {
    const eliminatedId = resolution.outcome === 'eliminated' ? resolution.eliminatedId : null;
    setGame((prev) => (prev ? resolveBunkerVote(prev, eliminatedId) : prev));
  }, []);

  const handleConfirmExit = useCallback(() => {
    setExitDialogOpen(false);
    setOpenDossierPlayerId(null);
    clearSession(BUNKER_SESSION_ID);
    setGame(null);
  }, [clearSession]);

  const exitDialog = (
    <ConfirmDialog
      open={exitDialogOpen}
      title="Завершить партию?"
      description="Текущая партия сбросится. Игроки останутся."
      confirmLabel="Выйти"
      danger
      onCancel={() => setExitDialogOpen(false)}
      onConfirm={handleConfirmExit}
    />
  );

  // SETUP SCREEN
  if (!game) {
    return (
      <BunkerSetupScreen
        config={normalizedConfig}
        activePlayers={activePlayers}
        onChange={setConfig}
        onOpenPlayers={onOpenPlayers}
        onStart={handleStart}
      />
    );
  }

  // BRIEFING (Catastrophe + 1st Bunker Card)
  if (game.phase === 'briefing') {
    const firstCondition = game.bunkerCards[0];
    return (
      <div className="screen-stack">
        <div className="mafia-title-row">
          <span className="turn-label">Катастрофа</span>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => setExitDialogOpen(true)}
          >
            Выйти
          </button>
        </div>

        <section className="surface-card bunker-briefing-card" id="bunker-briefing-card">
          <ShieldAlert size={36} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <h1 id="bunker-catastrophe-title">{game.catastrophe.title}</h1>
          <div className="bunker-briefing-pills">
            <span className="meta-pill">Срок: {game.catastrophe.duration}</span>
            <span className="meta-pill">
              Мест: {game.config.bunkerSlots} из {game.players.length}
            </span>
          </div>
          <p className="bunker-briefing-surface">{game.catastrophe.surface}</p>
          <p className="screen-subtitle">{game.catastrophe.summary}</p>
        </section>

        {firstCondition && (
          <section className="surface-card setup-card">
            <span className="setup-label">
              {CONDITION_GROUP_LABELS[firstCondition.group]} · 1 из {game.bunkerCards.length}
            </span>
            <div className="bunker-condition-title">{firstCondition.title}</div>
            <p className="screen-subtitle">{firstCondition.detail}</p>
          </section>
        )}

        <button
          type="button"
          id="bunker-begin-table-btn"
          className="btn btn-primary btn-full mafia-start-cta"
          onClick={() => setGame((prev) => (prev ? { ...prev, phase: 'table' } : prev))}
        >
          К столу · Раунд 1
        </button>

        {exitDialog}
      </div>
    );
  }

  // TABLE + PRIVATE DOSSIER OVERLAY
  if (game.phase === 'table') {
    const dossierPlayer = openDossierPlayerId
      ? game.players.find((p) => p.id === openDossierPlayerId && p.alive) ?? null
      : null;

    if (dossierPlayer) {
      return (
        <BunkerDossierModal
          game={game}
          player={dossierPlayer}
          openNonce={dossierNonce}
          onRevealTrait={handleRevealTrait}
          onPlayActionCard={handlePlayActionCard}
          onClose={() => setOpenDossierPlayerId(null)}
        />
      );
    }

    return (
      <>
        <BunkerTableScreen
          game={game}
          onOpenDossier={handleOpenDossier}
          onDismissBanner={() =>
            setGame((prev) => (prev ? { ...prev, lastBanner: null } : prev))
          }
          onToggleTimerEnabled={(enabled) =>
            setGame((prev) =>
              prev
                ? {
                    ...prev,
                    config: {
                      ...prev.config,
                      timerSeconds: enabled ? 120 : 0,
                    },
                  }
                : prev,
            )
          }
          onAdvanceRound={() =>
            setGame((prev) => (prev ? advanceAfterNoVoteRound(prev) : prev))
          }
          onStartVote={() =>
            setGame((prev) => (prev ? { ...prev, phase: 'vote' } : prev))
          }
          onRequestExit={() => setExitDialogOpen(true)}
        />
        {exitDialog}
      </>
    );
  }

  // VOTING
  if (game.phase === 'vote') {
    const participants = getVotingParticipants(game);
    return (
      <div className="screen-stack" style={{ gap: '0.75rem' }}>
        <div className="mafia-title-row">
          <button
            type="button"
            id="bunker-vote-back-btn"
            className="back-btn"
            onClick={() => setGame((prev) => (prev ? { ...prev, phase: 'table' } : prev))}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>К столу</span>
          </button>
          {participants.isJuryFinal && (
            <span className="meta-pill bunker-jury-pill" id="bunker-jury-badge">
              Финал: голосуют все
            </span>
          )}
        </div>

        <VotingFlow
          key={`vote:${game.round}`}
          title={`Голосование · раунд ${game.round}`}
          candidates={participants.candidates}
          voters={participants.voters}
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

  // VERDICT
  if (game.phase === 'verdict') {
    const eliminated = game.lastVerdict?.eliminatedId
      ? game.players.find((p) => p.id === game.lastVerdict?.eliminatedId) ?? null
      : null;
    const aliveCount = game.players.filter((p) => p.alive).length;
    const isEnding = aliveCount <= game.config.bunkerSlots;

    return (
      <div className="screen-stack">
        <section className="surface-card night-voice-card" id="bunker-verdict-card">
          <ShieldCheck size={40} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <span className="turn-label">Итог раунда {game.round}</span>
          {eliminated ? (
            <>
              <span
                className="avatar-circle avatar-circle-xl"
                style={{ backgroundColor: eliminated.color }}
                aria-hidden="true"
              >
                {getInitials(eliminated.name)}
              </span>
              <h1 id="bunker-verdict-title">Выбывает {eliminated.name}</h1>
              <p className="screen-subtitle">
                В игре осталось: {aliveCount} · мест: {game.config.bunkerSlots}
              </p>
            </>
          ) : (
            <>
              <h1 id="bunker-verdict-title">Никто не выбыл</h1>
              <p className="screen-subtitle">Впереди дополнительный раунд.</p>
            </>
          )}

          <button
            type="button"
            id="bunker-after-verdict-btn"
            className="btn btn-primary btn-full"
            onClick={() => setGame((prev) => (prev ? advanceAfterVerdict(prev) : prev))}
          >
            {isEnding ? 'Итоги бункера' : `Раунд ${game.round + 1}`}
          </button>
        </section>
      </div>
    );
  }

  // RESULTS FINALE
  return (
    <BunkerResultsScreen
      game={game}
      onPlayAgain={() => {
        setOpenDossierPlayerId(null);
        setGame(createBunkerGame(game.config, activePlayers));
      }}
      onOpenSetup={() => {
        setOpenDossierPlayerId(null);
        clearSession(BUNKER_SESSION_ID);
        setGame(null);
      }}
      onExit={() => {
        setOpenDossierPlayerId(null);
        clearSession(BUNKER_SESSION_ID);
        onExit();
      }}
    />
  );
}
