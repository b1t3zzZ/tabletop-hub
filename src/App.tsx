import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ThemeProvider, useTheme } from './core/theme.tsx';
import type { AppRoute, GameDefinition } from './core/types.ts';
import { AudioProvider } from './engine/audioContext.tsx';
import { SessionProvider, useSession } from './engine/sessionStore.tsx';
import type { SavedGameSession } from './engine/sessionStore.tsx';
import { GamePreviewScreen } from './features/hub/GamePreviewScreen.tsx';
import { HubScreen } from './features/hub/HubScreen.tsx';
import { PlayersScreen } from './features/players/PlayersScreen.tsx';
import { TurnOrderScreen } from './features/turnOrder/TurnOrderScreen.tsx';
import { BUNKER_GAME } from './games/bunker/meta.ts';
import { BUNKER_SESSION_ID, BunkerGame } from './games/bunker/BunkerGame.tsx';
import { MAFIA_GAME } from './games/mafia/meta.ts';
import { MAFIA_SESSION_ID, MafiaGame } from './games/mafia/MafiaGame.tsx';
import { SPY_GAME } from './games/spy/meta.ts';
import { SPY_SESSION_ID, SpyGame } from './games/spy/SpyGame.tsx';
import { AppShell } from './shared/components/AppShell.tsx';
import { ToastProvider, useToast } from './shared/components/Toast.tsx';
import { PlayersProvider, usePlayers } from './stores/playersStore.tsx';
import { TurnOrderProvider, useTurnOrder } from './stores/turnOrderStore.tsx';

function AppContent() {
  const { setTheme } = useTheme();
  const { activePlayers } = usePlayers();
  const { state: turnState, hasActiveOrder, currentPlayerId } = useTurnOrder();
  const { activeSession, clearSession } = useSession();
  const { showToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('hub');
  const [selectedGame, setSelectedGame] = useState<GameDefinition | null>(null);
  const [headerExtra, setHeaderExtra] = useState<ReactNode>(null);

  useEffect(() => {
    if (route === 'game' && selectedGame) {
      setTheme(selectedGame.theme);
    } else {
      setTheme('hub');
    }
  }, [route, selectedGame, setTheme]);

  const currentTurnPlayer =
    hasActiveOrder && currentPlayerId
      ? activePlayers.find((p) => p.id === currentPlayerId) ?? null
      : null;

  const handleNavigate = useCallback(
    (nextRoute: AppRoute) => {
      setRoute(nextRoute);
      if (nextRoute !== 'game') {
        setSelectedGame(null);
        setHeaderExtra(null);
        setTheme('hub');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [setTheme],
  );

  const handleSelectGame = useCallback(
    (game: GameDefinition) => {
      setSelectedGame(game);
      setTheme(game.theme);
      setRoute('game');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [setTheme],
  );

  const handleResumeSession = useCallback(
    (session: SavedGameSession) => {
      if (session.gameId === MAFIA_SESSION_ID) {
        handleSelectGame(MAFIA_GAME);
        return;
      }
      if (session.gameId === BUNKER_SESSION_ID) {
        handleSelectGame(BUNKER_GAME);
        return;
      }
      if (session.gameId === SPY_SESSION_ID) {
        handleSelectGame(SPY_GAME);
        return;
      }
      handleNavigate('hub');
    },
    [handleSelectGame, handleNavigate],
  );

  const handleDiscardSession = useCallback(() => {
    clearSession();
    showToast('Партия сброшена');
  }, [clearSession, showToast]);

  return (
    <AppShell
      route={route}
      title="Настольный стол"
      activePlayerCount={activePlayers.length}
      headerExtra={route === 'game' ? headerExtra : null}
      onNavigate={handleNavigate}
      onBack={() => handleNavigate('hub')}
    >
      {route === 'hub' && (
        <HubScreen
          activePlayers={activePlayers}
          activeSession={activeSession}
          currentTurnPlayer={currentTurnPlayer}
          currentTurnRound={turnState.round}
          onOpenPlayers={() => handleNavigate('players')}
          onOpenTurnOrder={() => handleNavigate('turnOrder')}
          onResumeSession={handleResumeSession}
          onDiscardSession={handleDiscardSession}
          onSelectGame={handleSelectGame}
        />
      )}

      {route === 'players' && <PlayersScreen />}

      {route === 'turnOrder' && (
        <TurnOrderScreen
          activePlayers={activePlayers}
          onOpenPlayers={() => handleNavigate('players')}
        />
      )}

      {route === 'game' && selectedGame?.id === 'mafia' && (
        <MafiaGame
          activePlayers={activePlayers}
          onOpenPlayers={() => handleNavigate('players')}
          onExit={() => handleNavigate('hub')}
          setHeaderExtra={setHeaderExtra}
        />
      )}

      {route === 'game' && selectedGame?.id === 'bunker' && (
        <BunkerGame
          activePlayers={activePlayers}
          onOpenPlayers={() => handleNavigate('players')}
          onExit={() => handleNavigate('hub')}
          setHeaderExtra={setHeaderExtra}
        />
      )}

      {route === 'game' && selectedGame?.id === 'spy' && (
        <SpyGame
          activePlayers={activePlayers}
          onOpenPlayers={() => handleNavigate('players')}
          onExit={() => handleNavigate('hub')}
          setHeaderExtra={setHeaderExtra}
        />
      )}

      {route === 'game' &&
        selectedGame &&
        selectedGame.id !== 'mafia' &&
        selectedGame.id !== 'bunker' &&
        selectedGame.id !== 'spy' && (
          <GamePreviewScreen
            game={selectedGame}
            activePlayerCount={activePlayers.length}
            onOpenPlayers={() => handleNavigate('players')}
          />
        )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AudioProvider>
        <SessionProvider>
          <ToastProvider>
            <PlayersProvider>
              <TurnOrderProvider>
                <AppContent />
              </TurnOrderProvider>
            </PlayersProvider>
          </ToastProvider>
        </SessionProvider>
      </AudioProvider>
    </ThemeProvider>
  );
}
