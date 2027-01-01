import { MapPin, RotateCcw, Trophy } from 'lucide-react';
import { getInitials } from '../../core/storage.ts';
import { getPackLabel, SPY_LOCATIONS } from './data.ts';
import type { SpyGameState } from './types.ts';

interface SpyResultsScreenProps {
  game: SpyGameState;
  onPlayAgain: () => void;
  onOpenSetup: () => void;
  onExit: () => void;
}

export function SpyResultsScreen({
  game,
  onPlayAgain,
  onOpenSetup,
  onExit,
}: SpyResultsScreenProps) {
  const guessedLoc = game.spyGuessedLocationId
    ? SPY_LOCATIONS.find((l) => l.id === game.spyGuessedLocationId) ?? null
    : null;
  const wrongGuess =
    guessedLoc && guessedLoc.id !== game.location.id ? guessedLoc.title : null;

  return (
    <div className="screen-stack">
      <section className="surface-card mafia-victory-card" id="spy-victory-card">
        <Trophy size={38} aria-hidden="true" style={{ color: 'var(--accent)' }} />
        <h1 id="spy-winner-title">
          {game.winner === 'town'
            ? 'Победа мирных'
            : game.config.spyCount > 1
              ? 'Победа шпионов'
              : 'Победа шпиона'}
        </h1>
        <p className="screen-subtitle">{game.winnerReason}</p>
      </section>

      <section className="surface-card spy-location-hero" id="spy-secret-location-reveal">
        <div className="section-header" style={{ width: '100%' }}>
          <span className="setup-label">Секретная локация</span>
          <span className="meta-pill">{getPackLabel(game.location.pack)}</span>
        </div>
        <div className="spy-location-hero-name">
          <MapPin size={22} aria-hidden="true" style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span>{game.location.title}</span>
        </div>
        {wrongGuess && (
          <span className="role-pick-hint">Шпион назвал: {wrongGuess}</span>
        )}
      </section>

      <section className="surface-card setup-card">
        <span className="setup-label">Игроки</span>
        <div className="results-roles-list">
          {game.players.map((p) => (
            <div key={p.id} className="host-role-row">
              <span className="vote-option-left">
                <span
                  className="avatar-circle"
                  style={{ backgroundColor: p.color }}
                  aria-hidden="true"
                >
                  {getInitials(p.name)}
                </span>
                <span style={{ fontWeight: 700 }}>{p.name}</span>
              </span>
              {p.isSpy ? (
                <span className="role-badge role-badge-mafia">Шпион</span>
              ) : (
                <span className="role-badge role-badge-special">
                  {p.role ?? 'Мирный'}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="turn-controls">
        <button
          type="button"
          id="spy-play-again-btn"
          className="btn btn-primary btn-full"
          onClick={onPlayAgain}
        >
          <RotateCcw size={18} aria-hidden="true" />
          <span>Сыграть ещё раз</span>
        </button>
        <div className="timer-secondary-row">
          <button
            type="button"
            id="spy-back-setup-btn"
            className="btn btn-secondary btn-compact"
            onClick={onOpenSetup}
          >
            Настройки
          </button>
          <button
            type="button"
            id="spy-exit-hub-btn"
            className="btn btn-ghost btn-compact"
            onClick={onExit}
          >
            В игры
          </button>
        </div>
      </div>
    </div>
  );
}
