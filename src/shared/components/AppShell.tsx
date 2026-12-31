import { ArrowLeft, Dices, Gamepad2, ListOrdered, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTheme } from '../../core/theme.tsx';
import type { AppRoute } from '../../core/types.ts';

interface AppShellProps {
  route: AppRoute;
  title: string;
  activePlayerCount: number;
  hasActiveTurnOrder: boolean;
  onNavigate: (route: AppRoute) => void;
  onBack?: () => void;
  children: ReactNode;
}

export function AppShell({
  route,
  title,
  activePlayerCount,
  hasActiveTurnOrder,
  onNavigate,
  onBack,
  children,
}: AppShellProps) {
  const { largeText, toggleLargeText } = useTheme();
  const isSubScreen = route === 'gamePreview';

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-brand">
          {isSubScreen && onBack ? (
            <button
              type="button"
              id="header-back-btn"
              className="back-btn"
              onClick={onBack}
            >
              <ArrowLeft size={17} aria-hidden="true" />
              <span>В лобби</span>
            </button>
          ) : (
            <>
              <span className="brand-mark" aria-hidden="true">
                <Dices size={18} />
              </span>
              <span className="top-bar-title">{title}</span>
            </>
          )}
        </div>

        <div className="top-bar-actions">
          <button
            type="button"
            id="header-players-chip"
            className={`table-chip ${activePlayerCount === 0 ? 'table-chip-empty' : ''}`}
            onClick={() => onNavigate('players')}
            aria-label={`За столом ${activePlayerCount} участников. Открыть список`}
          >
            <Users size={15} aria-hidden="true" />
            <span>{activePlayerCount > 0 ? `${activePlayerCount} за столом` : 'Добавить'}</span>
          </button>
          <button
            type="button"
            id="header-text-size-toggle"
            className="text-size-btn"
            aria-pressed={largeText}
            aria-label={largeText ? 'Обычный размер шрифта' : 'Крупный размер шрифта'}
            title={largeText ? 'Обычный шрифт' : 'Крупный шрифт'}
            onClick={toggleLargeText}
          >
            Аа
          </button>
        </div>
      </header>

      <main className={`main-content ${isSubScreen ? 'no-bottom-nav' : ''}`}>
        {children}
      </main>

      {!isSubScreen && (
        <nav className="bottom-nav" aria-label="Основная навигация">
          <button
            type="button"
            id="nav-hub"
            className="nav-item"
            aria-current={route === 'hub' ? 'page' : undefined}
            onClick={() => onNavigate('hub')}
          >
            <Gamepad2 size={21} aria-hidden="true" />
            <span>Игры</span>
          </button>
          <button
            type="button"
            id="nav-players"
            className="nav-item"
            aria-current={route === 'players' ? 'page' : undefined}
            onClick={() => onNavigate('players')}
          >
            <Users size={21} aria-hidden="true" />
            <span>Участники</span>
          </button>
          <button
            type="button"
            id="nav-turn-order"
            className="nav-item"
            aria-current={route === 'turnOrder' ? 'page' : undefined}
            onClick={() => onNavigate('turnOrder')}
          >
            <ListOrdered size={21} aria-hidden="true" />
            <span>Очередь</span>
            {hasActiveTurnOrder && <span className="nav-item-dot" aria-hidden="true" />}
          </button>
        </nav>
      )}
    </div>
  );
}
