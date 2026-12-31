import { useEffect, useState } from 'react';
import { ThemeProvider, useTheme } from './core/theme.tsx';
import type { AppRoute, GameDefinition, ToolTab } from './core/types.ts';
import { AudioProvider } from './engine/audioContext.tsx';
import { SessionProvider, useSession } from './engine/sessionStore.tsx';
import type { SavedGameSession } from './engine/sessionStore.tsx';
import { GamePreviewScreen } from './features/hub/GamePreviewScreen.tsx';
import { HubScreen } from './features/hub/HubScreen.tsx';
import { PlayersScreen } from './features/players/PlayersScreen.tsx';
import { TOOLS_VOTING_SESSION_ID, ToolsScreen } from './features/tools/ToolsScreen.tsx';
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
  const [activeToolTab, setActiveToolTab] = useState<ToolTab>('turnOrder');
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

  const handleNavigate = (nextRoute: AppRoute, toolTab?: ToolTab) => {
    if (toolTab) {
      setActiveToolTab(toolTab);
    }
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

  const handleResumeSession = (session: SavedGameSession) => {
    if (session.gameId === TOOLS_VOTING_SESSION_ID) {
      handleNavigate('tools', 'voting');
      return;
    }
    handleNavigate('tools', 'turnOrder');
  };

  const handleDiscardSession = () => {
    clearSession();
    showToast('Сохранённая партия сброшена');
  };

  return (
    <AppShell
      route={route}
      title="Настольный стол"
      activePlayerCount={activePlayers.length}
      hasToolsBadge={hasActiveOrder || activeSession !== null}
      onNavigate={(r) => handleNavigate(r)}
      onBack={() => handleNavigate('hub')}
    >
      {route === 'hub' && (
        <HubScreen
          activePlayers={activePlayers}
          activeSession={activeSession}
          currentTurnPlayer={currentTurnPlayer}
          currentTurnRound={turnState.round}
          onOpenPlayers={() => handleNavigate('players')}
          onOpenTurnOrder={() => handleNavigate('tools', 'turnOrder')}
          onResumeSession={handleResumeSession}
          onDiscardSession={handleDiscardSession}
          onSelectGame={handleSelectGame}
        />
      )}

      {route === 'players' && <PlayersScreen />}

      {route === 'tools' && (
        <ToolsScreen
          activeTab={activeToolTab}
          onSelectTab={setActiveToolTab}
          activePlayers={activePlayers}
          onOpenPlayers={() => handleNavigate('players')}
        />
      )}

      {route === 'gamePreview' && selectedGame && (
        <GamePreviewScreen
          game={selectedGame}
          activePlayerCount={activePlayers.length}
          onOpenPlayers={() => handleNavigate('players')}
          onOpenTool={(tab) => handleNavigate('tools', tab)}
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
