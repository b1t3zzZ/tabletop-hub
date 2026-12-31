import { useEffect, useState } from 'react';
import { ThemeProvider, useTheme } from './core/theme.tsx';
import type { AppRoute, GameDefinition } from './core/types.ts';
import { GamePreviewScreen } from './features/hub/GamePreviewScreen.tsx';
import { HubScreen } from './features/hub/HubScreen.tsx';
import { PlayersScreen } from './features/players/PlayersScreen.tsx';
import { TurnOrderScreen } from './features/turnOrder/TurnOrderScreen.tsx';
import { AppShell } from './shared/components/AppShell.tsx';
import { ToastProvider } from './shared/components/Toast.tsx';
import { PlayersProvider, usePlayers } from './stores/playersStore.tsx';
import { TurnOrderProvider, useTurnOrder } from './stores/turnOrderStore.tsx';

function AppContent() {
  const { setTheme } = useTheme();
  const { activePlayers } = usePlayers();
  const { state: turnState, hasActiveOrder, currentPlayerId } = useTurnOrder();

  const [route, setRoute] = useState<AppRoute>('hub');
  const [selectedGame, setSelectedGame] = useState<GameDefinition | null>(null);

  useEffect(() => {
    if (route === 'gamePreview' && selectedGame) {
      setTheme(selectedGame.theme);
    } else {
      setTheme('hub');
    }
  }, [route, selectedGame, setTheme]);

  const currentTurnPlayer =
    hasActiveOrder && currentPlayerId
      ? activePlayers.find((p) => p.id === currentPlayerId) ?? null
      : null;

  const handleNavigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (nextRoute !== 'gamePreview') {
      setSelectedGame(null);
      setTheme('hub');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectGame = (game: GameDefinition) => {
    setSelectedGame(game);
    setTheme(game.theme);
    setRoute('gamePreview');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <AppShell
      route={route}
      title="Настольный стол"
      activePlayerCount={activePlayers.length}
      hasActiveTurnOrder={hasActiveOrder}
      onNavigate={handleNavigate}
      onBack={() => handleNavigate('hub')}
    >
      {route === 'hub' && (
        <HubScreen
          activePlayers={activePlayers}
          currentTurnPlayer={currentTurnPlayer}
          currentTurnRound={turnState.round}
          onOpenPlayers={() => handleNavigate('players')}
          onOpenTurnOrder={() => handleNavigate('turnOrder')}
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

      {route === 'gamePreview' && selectedGame && (
        <GamePreviewScreen
          game={selectedGame}
          activePlayerCount={activePlayers.length}
          onOpenPlayers={() => handleNavigate('players')}
          onOpenTurnOrder={() => handleNavigate('turnOrder')}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <PlayersProvider>
          <TurnOrderProvider>
            <AppContent />
          </TurnOrderProvider>
        </PlayersProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
