import { ArrowLeft, Compass } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SPY_LOCATIONS } from './data.ts';
import type { SpyGameState } from './types.ts';

interface SpyGuessScreenProps {
  game: SpyGameState;
  onConfirmGuess: (locationId: string | null) => void;
  onBack: () => void;
}

export function SpyGuessScreen({ game, onConfirmGuess, onBack }: SpyGuessScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const caughtSpy = game.caughtSpyId
    ? game.players.find((p) => p.id === game.caughtSpyId) ?? null
    : null;

  const activeLocations = useMemo(() => {
    const ids = new Set(game.activeLocationIds);
    return SPY_LOCATIONS.filter((loc) => ids.has(loc.id)).sort((a, b) =>
      a.title.localeCompare(b.title, 'ru'),
    );
  }, [game.activeLocationIds]);

  const selectedLocation = selectedId
    ? activeLocations.find((loc) => loc.id === selectedId) ?? null
    : null;

  return (
    <div className="screen-stack spy-guess-stack">
      <div className="mafia-title-row">
        {caughtSpy ? (
          <span className="meta-pill bunker-jury-pill" id="spy-last-chance-badge">
            Последний шанс
          </span>
        ) : (
          <button
            type="button"
            id="spy-guess-back-btn"
            className="back-btn"
            onClick={onBack}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>К раунду</span>
          </button>
        )}

        <button
          type="button"
          id="spy-guess-surrender-btn"
          className="text-link-btn"
          onClick={() => onConfirmGuess(null)}
        >
          Сдаться
        </button>
      </div>

      <section className="surface-card setup-card">
        <div className="night-card-head">
          <Compass size={19} aria-hidden="true" style={{ color: 'var(--accent)' }} />
          <h1 id="spy-guess-heading" style={{ fontSize: '1.25rem' }}>
            {caughtSpy
              ? `Шпион ${caughtSpy.name} угадывает локацию`
              : 'Какая это локация?'}
          </h1>
        </div>

        <div className="spy-loc-grid">
          {activeLocations.map((loc) => {
            const selected = selectedId === loc.id;
            return (
              <button
                key={loc.id}
                type="button"
                id={`spy-guess-loc-${loc.id}`}
                aria-pressed={selected}
                className={`spy-loc-chip ${selected ? 'spy-loc-selected' : ''}`}
                onClick={() => setSelectedId(loc.id)}
              >
                {loc.title}
              </button>
            );
          })}
        </div>
      </section>

      <div className="spy-sticky-confirm">
        <button
          type="button"
          id="spy-guess-confirm-btn"
          className="btn btn-primary btn-full mafia-start-cta"
          disabled={!selectedId}
          onClick={() => {
            if (selectedId) onConfirmGuess(selectedId);
          }}
        >
          {selectedLocation ? `Назвать: ${selectedLocation.title}` : 'Выберите локацию'}
        </button>
      </div>
    </div>
  );
}
