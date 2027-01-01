import { ChevronDown, ChevronUp, Compass, Eye, TimerOff, Vote } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getInitials } from '../../core/storage.ts';
import { GameTimer } from '../../engine/timer/GameTimer.tsx';
import { SPY_LOCATIONS } from './data.ts';
import type { SpyGameState } from './types.ts';

interface SpyPlayScreenProps {
  game: SpyGameState;
  onToggleCrossedOut: (locationId: string) => void;
  onToggleTimerEnabled: (enabled: boolean) => void;
  onPeekPlayer: (playerId: string) => void;
  onGoVote: () => void;
  onGoGuess: () => void;
  onRequestExit: () => void;
}

export function SpyPlayScreen({
  game,
  onToggleCrossedOut,
  onToggleTimerEnabled,
  onPeekPlayer,
  onGoVote,
  onGoGuess,
  onRequestExit,
}: SpyPlayScreenProps) {
  const [locationsOpen, setLocationsOpen] = useState(false);
  const [peekOpen, setPeekOpen] = useState(false);

  const firstPlayer =
    game.players.find((p) => p.id === game.firstPlayerId) ?? game.players[0] ?? null;

  const activeLocations = useMemo(() => {
    const ids = new Set(game.activeLocationIds);
    return SPY_LOCATIONS.filter((loc) => ids.has(loc.id)).sort((a, b) =>
      a.title.localeCompare(b.title, 'ru'),
    );
  }, [game.activeLocationIds]);

  const crossedSet = useMemo(
    () => new Set(game.crossedOutLocationIds),
    [game.crossedOutLocationIds],
  );

  return (
    <div className="screen-stack bunker-table-stack">
      <div className="mafia-title-row">
        <span className="turn-label">Раунд</span>
        <button
          type="button"
          id="spy-play-exit-btn"
          className="text-link-btn"
          onClick={onRequestExit}
        >
          Выйти
        </button>
      </div>

      {/* First questioner */}
      {firstPlayer && (
        <div className="surface-card spy-starter-bar" id="spy-starter-bar">
          <span
            className="avatar-circle avatar-circle-md"
            style={{ backgroundColor: firstPlayer.color }}
            aria-hidden="true"
          >
            {getInitials(firstPlayer.name)}
          </span>
          <div className="role-pick-copy">
            <span className="role-pick-hint">Первым спрашивает</span>
            <span className="spy-starter-name">{firstPlayer.name}</span>
          </div>
          <span className="meta-pill">Шпионов: {game.config.spyCount}</span>
        </div>
      )}

      {/* Timer */}
      {game.config.timerSeconds > 0 ? (
        <GameTimer
          title="Таймер"
          variant="compact"
          initialSeconds={game.config.timerSeconds}
          enabled
          onEnabledChange={onToggleTimerEnabled}
          allowDisable
        />
      ) : (
        <div className="surface-subtle bunker-timer-off-row">
          <span
            className="compact-util-left"
            style={{ color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: 600 }}
          >
            <TimerOff size={16} aria-hidden="true" />
            <span>Без таймера</span>
          </span>
          <button
            type="button"
            id="spy-enable-timer-btn"
            className="btn btn-secondary btn-compact"
            onClick={() => onToggleTimerEnabled(true)}
          >
            Включить
          </button>
        </div>
      )}

      {/* Main actions */}
      <div className="spy-main-actions">
        <button
          type="button"
          id="spy-go-vote-btn"
          className="btn btn-primary btn-full mafia-start-cta"
          onClick={onGoVote}
        >
          <Vote size={18} aria-hidden="true" />
          <span>Голосование за шпиона</span>
        </button>
        <button
          type="button"
          id="spy-go-guess-btn"
          className="btn btn-secondary btn-full"
          onClick={onGoGuess}
        >
          <Compass size={18} aria-hidden="true" />
          <span>Шпион называет локацию</span>
        </button>
      </div>

      {/* Reference locations scratchpad */}
      <section>
        <button
          type="button"
          id="spy-locations-toggle"
          className="disclosure-btn"
          aria-expanded={locationsOpen}
          onClick={() => setLocationsOpen((prev) => !prev)}
        >
          <span>
            {crossedSet.size > 0
              ? `Список локаций (${activeLocations.length - crossedSet.size}/${activeLocations.length})`
              : `Список локаций (${activeLocations.length})`}
          </span>
          {locationsOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {locationsOpen && (
          <div className="surface-card disclosure-body">
            <span className="role-pick-hint">Нажмите на локацию, чтобы зачеркнуть</span>
            <div className="spy-loc-grid">
              {activeLocations.map((loc) => {
                const crossed = crossedSet.has(loc.id);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    id={`spy-ref-loc-${loc.id}`}
                    aria-pressed={crossed}
                    className={`spy-loc-chip ${crossed ? 'spy-loc-crossed' : ''}`}
                    onClick={() => onToggleCrossedOut(loc.id)}
                  >
                    {loc.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Forgot card peek */}
      <section>
        <button
          type="button"
          id="spy-peek-toggle"
          className="disclosure-btn"
          aria-expanded={peekOpen}
          onClick={() => setPeekOpen((prev) => !prev)}
        >
          <span className="compact-util-left">
            <Eye size={17} aria-hidden="true" style={{ color: 'var(--accent)' }} />
            <span>Забыли карту?</span>
          </span>
          {peekOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {peekOpen && (
          <div className="surface-card disclosure-body">
            <div className="quick-chips" style={{ marginTop: 0 }}>
              {game.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  id={`spy-peek-player-${p.id}`}
                  className="chip-btn"
                  onClick={() => onPeekPlayer(p.id)}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
