import { CheckCircle2, Eye, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { PassDeviceGuard } from '../../engine/passDevice/PassDeviceGuard.tsx';
import {
  canPlayActionCard,
  canRevealTrait,
  getCurrentRoundSpec,
  getRemainingRevealsForPlayer,
} from './bunkerEngine.ts';
import { ACTION_CARD_DEFS } from './data.ts';
import { TRAIT_LABELS, TRAIT_ORDER } from './types.ts';
import type {
  BunkerGameState,
  BunkerPlayer,
  PlayerActionCard,
  TraitCategory,
} from './types.ts';

interface BunkerDossierModalProps {
  game: BunkerGameState;
  player: BunkerPlayer;
  openNonce: number;
  onRevealTrait: (playerId: string, category: TraitCategory) => void;
  onPlayActionCard: (
    actorId: string,
    cardInstanceId: string,
    options?: { targetPlayerId?: string; targetCategory?: TraitCategory },
  ) => string;
  onClose: () => void;
}

function DossierBody({
  game,
  player,
  onRevealTrait,
  onPlayActionCard,
}: Omit<BunkerDossierModalProps, 'openNonce' | 'onClose'>) {
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [targetPlayerId, setTargetPlayerId] = useState<string>('');
  const [targetCategory, setTargetCategory] = useState<TraitCategory | ''>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const spec = getCurrentRoundSpec(game);
  const remaining = getRemainingRevealsForPlayer(game, player.id);
  const alivePlayers = game.players.filter((p) => p.alive);
  const otherAlivePlayers = alivePlayers.filter((p) => p.id !== player.id);

  const quotaLabel =
    remaining > 0
      ? spec.requireProfession && !player.traits.profession.revealed
        ? `Откройте Профессию · ещё ${remaining}`
        : `Откройте ещё ${remaining}`
      : 'Норма раунда выполнена';

  const openCardPanel = (card: PlayerActionCard) => {
    setFeedback(null);
    if (expandedCardId === card.instanceId) {
      setExpandedCardId(null);
      setTargetPlayerId('');
      setTargetCategory('');
      return;
    }
    setExpandedCardId(card.instanceId);
    setTargetPlayerId('');
    setTargetCategory('');
  };

  const handleConfirmCard = (card: PlayerActionCard) => {
    const def = ACTION_CARD_DEFS[card.type];
    const msg = onPlayActionCard(player.id, card.instanceId, {
      targetPlayerId: def.targetMode !== 'none' ? targetPlayerId || undefined : undefined,
      targetCategory: def.targetMode === 'other_hidden_trait' ? targetCategory || undefined : undefined,
    });
    setFeedback(msg);
    setExpandedCardId(null);
    setTargetPlayerId('');
    setTargetCategory('');
  };

  return (
    <div className="bunker-dossier-body">
      <div className="bunker-dossier-status">
        <span
          id="bunker-dossier-quota"
          className={`meta-pill ${remaining > 0 ? 'bunker-quota-pending' : 'bunker-quota-done'}`}
        >
          {remaining > 0 ? <Eye size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}
          <span>{quotaLabel}</span>
        </span>
      </div>

      {feedback && (
        <div className="bunker-dossier-feedback" id="bunker-dossier-feedback" role="status">
          {feedback}
        </div>
      )}

      {/* 7 traits */}
      <div className="bunker-trait-list">
        {TRAIT_ORDER.map((category) => {
          const trait = player.traits[category];
          const check = canRevealTrait(game, player.id, category);
          const isMustOpen =
            !trait.revealed &&
            spec.requireProfession &&
            !player.traits.profession.revealed &&
            category === 'profession' &&
            remaining > 0;

          return (
            <div
              key={category}
              className={`bunker-trait-row ${trait.revealed ? 'bunker-trait-row-open' : ''} ${isMustOpen ? 'bunker-trait-row-required' : ''}`}
            >
              <div className="bunker-trait-copy">
                <span className="bunker-trait-cat">{TRAIT_LABELS[category]}</span>
                <span className="bunker-trait-val" id={`bunker-trait-val-${category}`}>
                  {trait.value}
                </span>
              </div>

              {trait.revealed ? (
                <span className="bunker-open-tag">Открыто</span>
              ) : (
                <button
                  type="button"
                  id={`bunker-reveal-trait-${category}`}
                  className={`btn btn-compact ${isMustOpen ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={!check.ok}
                  title={check.reason}
                  onClick={() => onRevealTrait(player.id, category)}
                >
                  Открыть
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Action cards */}
      {player.actionCards.length > 0 && (
        <div className="bunker-action-section">
          <div className="bunker-action-head">
            <Sparkles size={15} aria-hidden="true" style={{ color: 'var(--accent)' }} />
            <span className="setup-label">Карты действий</span>
          </div>

          <div className="bunker-action-list">
            {player.actionCards.map((card) => {
              const def = ACTION_CARD_DEFS[card.type];
              const isExpanded = expandedCardId === card.instanceId;
              const baseCheck =
                def.targetMode === 'none'
                  ? canPlayActionCard(game, player.id, card.instanceId)
                  : { ok: !card.used, reason: card.used ? 'Уже использовано' : undefined };

              const targetPool =
                def.targetMode === 'self_or_other' ? alivePlayers : otherAlivePlayers;
              const selectedTarget =
                targetPlayerId ? game.players.find((p) => p.id === targetPlayerId) ?? null : null;
              const hiddenCategoriesForTarget: TraitCategory[] = selectedTarget
                ? TRAIT_ORDER.filter((cat) => !selectedTarget.traits[cat].revealed)
                : [];

              const confirmCheck = canPlayActionCard(
                game,
                player.id,
                card.instanceId,
                def.targetMode !== 'none' ? targetPlayerId || undefined : undefined,
                def.targetMode === 'other_hidden_trait' ? targetCategory || undefined : undefined,
              );

              return (
                <div
                  key={card.instanceId}
                  className={`bunker-action-card ${card.used ? 'bunker-action-card-used' : ''}`}
                >
                  <div className="bunker-action-top">
                    <div className="bunker-trait-copy">
                      <span className="bunker-action-title">{def.title}</span>
                      <span className="role-pick-hint">{def.shortEffect}</span>
                    </div>

                    {card.used ? (
                      <span className="meta-pill">Исп. · Р{card.usedRound}</span>
                    ) : (
                      <button
                        type="button"
                        id={`bunker-card-open-${card.instanceId}`}
                        className="btn btn-compact btn-secondary"
                        disabled={def.targetMode === 'none' && !baseCheck.ok}
                        onClick={() => openCardPanel(card)}
                      >
                        {isExpanded ? 'Отмена' : 'Применить'}
                      </button>
                    )}
                  </div>

                  {!card.used && def.targetMode === 'none' && !baseCheck.ok && baseCheck.reason && (
                    <span className="bunker-inline-hint">{baseCheck.reason}</span>
                  )}

                  {!card.used && isExpanded && (
                    <div className="bunker-card-picker">
                      {def.targetMode !== 'none' && (
                        <div className="quick-chips" style={{ marginTop: 0 }}>
                          {targetPool.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              id={`bunker-card-target-${p.id}`}
                              className={`chip-btn ${targetPlayerId === p.id ? 'chip-btn-accent' : ''}`}
                              aria-pressed={targetPlayerId === p.id}
                              onClick={() => {
                                setTargetPlayerId(p.id);
                                setTargetCategory('');
                              }}
                            >
                              {p.id === player.id ? `${p.name} (я)` : p.name}
                            </button>
                          ))}
                        </div>
                      )}

                      {def.targetMode === 'other_hidden_trait' && selectedTarget && (
                        <div className="quick-chips" style={{ marginTop: 0 }}>
                          {hiddenCategoriesForTarget.length === 0 ? (
                            <span className="bunker-inline-hint">У игрока нет скрытых карт</span>
                          ) : (
                            hiddenCategoriesForTarget.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                id={`bunker-card-cat-${cat}`}
                                className={`chip-btn ${targetCategory === cat ? 'chip-btn-active' : ''}`}
                                aria-pressed={targetCategory === cat}
                                onClick={() => setTargetCategory(cat)}
                              >
                                {TRAIT_LABELS[cat]}
                              </button>
                            ))
                          )}
                        </div>
                      )}

                      {!confirmCheck.ok && def.targetMode !== 'none' && targetPlayerId && confirmCheck.reason && (
                        <span className="bunker-inline-hint">{confirmCheck.reason}</span>
                      )}

                      <button
                        type="button"
                        id={`bunker-card-confirm-${card.instanceId}`}
                        className="btn btn-primary btn-compact btn-full"
                        disabled={!confirmCheck.ok}
                        onClick={() => handleConfirmCard(card)}
                      >
                        Подтвердить
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function BunkerDossierModal({
  game,
  player,
  openNonce,
  onRevealTrait,
  onPlayActionCard,
  onClose,
}: BunkerDossierModalProps) {
  return (
    <div className="screen-stack">
      <PassDeviceGuard
        stepKey={`dossier:${game.round}:${player.id}:${openNonce}`}
        playerName={player.name}
        playerColor={player.color}
        stepBadge={`Раунд ${game.round}`}
        instruction="Личное досье и карты действий."
        revealMode={game.config.revealMode}
        revealLabel={`Я ${player.name} — досье`}
        doneLabel="Скрыть и на стол"
        onComplete={onClose}
        onCancel={onClose}
      >
        {() => (
          <DossierBody
            game={game}
            player={player}
            onRevealTrait={onRevealTrait}
            onPlayActionCard={onPlayActionCard}
          />
        )}
      </PassDeviceGuard>
    </div>
  );
}
