import { ArrowLeft, Dices, Gamepad2, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTheme } from '../../core/theme.tsx';
import type { AppRoute } from '../../core/types.ts';
import { PwaUpdateBanner } from './PwaUpdateBanner.tsx';

interface AppShellProps {
  route: AppRoute;
  title: string;
  activePlayerCount: number;
  headerExtra?: ReactNode;
  onNavigate: (route: AppRoute) => void;
  onBack?: () => void;
  children: ReactNode;
}

export function AppShell({
  route,
  title,
  activePlayerCount,
  headerExtra,
  onNavigate,
  onBack,
  children,
}: AppShellProps) {
  const { largeText, toggleLargeText } = useTheme();
  const isSubScreen = route === 'game' || route === 'turnOrder';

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
              <span>Игры</span>
            </button>
          ) : (
            <>
              <span className="brand-mark" aria-hidden="true">
                <Dices size={18} />
              </span>
              <span className="top-bar-title">
                <span className="brand-title-full">{title}</span>
                <span className="brand-title-short">Стол</span>
              </span>
            </>
          )}
        </div>

        <div className="top-bar-actions">
          {headerExtra}
          {!isSubScreen && (
            <button
              type="button"
              id="header-players-chip"
              className={`table-chip ${activePlayerCount === 0 ? 'table-chip-empty' : ''}`}
              onClick={() => onNavigate('players')}
              aria-label={`Игроков за столом: ${activePlayerCount}`}
            >
              <Users size={15} aria-hidden="true" />
              <span>{activePlayerCount}</span>
            </button>
          )}
          <button
            type="button"
            id="header-text-size-toggle"
            className="text-size-btn"
            aria-pressed={largeText}
            aria-label={largeText ? 'Обычный шрифт' : 'Крупный шрифт'}
            title={largeText ? 'Обычный шрифт' : 'Крупный шрифт'}
            onClick={toggleLargeText}
          >
            Аа
          </button>
        </div>
      </header>

      <PwaUpdateBanner />

      <main className={`main-content ${isSubScreen ? 'no-bottom-nav' : ''}`}>
        {children}
      </main>

      {!isSubScreen && (
        <nav className="bottom-nav bottom-nav-two" aria-label="Навигация">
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
            <span>Игроки</span>
          </button>
        </nav>
      )}
    </div>
  );
}
