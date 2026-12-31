import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Shuffle,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { getInitials } from '../../core/storage.ts';
import type { PlayerGroup } from '../../core/types.ts';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog.tsx';
import { useToast } from '../../shared/components/Toast.tsx';
import {
  FAMILY_QUICK_NAMES,
  MAX_GROUP_NAME_LENGTH,
  MAX_PLAYER_NAME_LENGTH,
  usePlayers,
} from '../../stores/playersStore.tsx';

export function PlayersScreen() {
  const {
    players,
    activePlayers,
    inactivePlayers,
    groups,
    addPlayer,
    renamePlayer,
    togglePlayerActive,
    movePlayer,
    shuffleActiveSeating,
    deletePlayer,
    restorePlayer,
    saveGroup,
    loadGroup,
    deleteGroup,
  } = usePlayers();
  const { showToast } = useToast();

  const [nameInput, setNameInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [groupsOpen, setGroupsOpen] = useState(false);
  const [groupInput, setGroupInput] = useState('');
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<PlayerGroup | null>(null);

  const existingLowerNames = new Set(
    players.map((p) => p.name.toLocaleLowerCase('ru')),
  );
  const suggestedQuickNames = FAMILY_QUICK_NAMES.filter(
    (name) => !existingLowerNames.has(name.toLocaleLowerCase('ru')),
  );

  const handleAddSubmit = (event: FormEvent) => {
    event.preventDefault();
    const res = addPlayer(nameInput);
    if (!res.ok) {
      setFormError(res.error ?? 'Не удалось добавить участника.');
      return;
    }
    setNameInput('');
    setFormError(null);
  };

  const handleQuickAdd = (name: string) => {
    const res = addPlayer(name);
    if (!res.ok) {
      setFormError(res.error ?? null);
      return;
    }
    setFormError(null);
  };

  const startEditing = (id: string, currentName: string) => {
    setEditingId(id);
    setEditValue(currentName);
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditValue('');
    setEditError(null);
  };

  const saveEdit = (id: string) => {
    const res = renamePlayer(id, editValue);
    if (!res.ok) {
      setEditError(res.error ?? 'Ошибка сохранения.');
      return;
    }
    cancelEditing();
  };

  const handleDeletePlayer = (id: string) => {
    if (editingId === id) cancelEditing();
    const snapshot = deletePlayer(id);
    if (!snapshot) return;
    showToast(`«${snapshot.player.name}» удалён`, {
      actionLabel: 'Отменить',
      durationMs: 5000,
      onAction: () => restorePlayer(snapshot),
    });
  };

  const handleSaveGroup = (event: FormEvent) => {
    event.preventDefault();
    const res = saveGroup(groupInput);
    if (!res.ok) {
      setGroupError(res.error ?? 'Не удалось сохранить компанию.');
      return;
    }
    setGroupInput('');
    setGroupError(null);
    showToast(`Компания «${res.data?.name ?? ''}» сохранена`);
  };

  const handleLoadGroup = (group: PlayerGroup) => {
    const res = loadGroup(group.id);
    if (!res.ok) {
      setGroupError(res.error ?? 'Не удалось загрузить компанию.');
      return;
    }
    setGroupError(null);
    showToast(`За столом компания «${group.name}»`);
  };

  return (
    <div className="screen-stack">
      <section className="screen-intro">
        <h1>Участники</h1>
        <p className="screen-subtitle">
          Список хранится только на этом телефоне. Порядок сверху вниз соответствует посадке по кругу.
        </p>
      </section>

      <section className="surface-card" aria-label="Добавить участника">
        <form onSubmit={handleAddSubmit} noValidate>
          <label htmlFor="player-name-input" className="sr-only">
            Имя участника
          </label>
          <div className="input-row">
            <input
              id="player-name-input"
              type="text"
              className="text-input"
              placeholder="Имя (например, Аня)"
              value={nameInput}
              maxLength={MAX_PLAYER_NAME_LENGTH + 4}
              autoComplete="off"
              onChange={(e) => {
                setNameInput(e.target.value);
                if (formError) setFormError(null);
              }}
            />
            <button
              type="submit"
              id="add-player-btn"
              className="btn btn-primary"
              aria-label="Добавить участника"
            >
              <Plus size={19} aria-hidden="true" />
              <span>Добавить</span>
            </button>
          </div>
          {(formError || nameInput.trim().length >= 16) && (
            <div className="form-hint-row">
              {formError && (
                <span id="player-form-error" className="form-error" role="alert">
                  {formError}
                </span>
              )}
              {nameInput.trim().length >= 16 && (
                <span className="form-counter">
                  {nameInput.replace(/\s+/g, ' ').trim().length}/{MAX_PLAYER_NAME_LENGTH}
                </span>
              )}
            </div>
          )}
        </form>

        {suggestedQuickNames.length > 0 && players.length < 8 && (
          <div className="quick-chips" aria-label="Быстрое добавление">
            {suggestedQuickNames.map((name) => (
              <button
                key={name}
                type="button"
                id={`quick-add-${name}`}
                className="chip-btn"
                onClick={() => handleQuickAdd(name)}
              >
                <Plus size={13} aria-hidden="true" />
                <span>{name}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {players.length === 0 ? (
        <section className="surface-card empty-state" aria-label="Пустой список">
          <div className="empty-state-icon" aria-hidden="true">
            <Users size={26} />
          </div>
          <h2>Пока никого нет за столом</h2>
          <p className="screen-subtitle">
            Введите имена вручную или нажмите на быстрые кнопки выше — для «Мафии» и «Бункера»
            нужно минимум 3 участника.
          </p>
        </section>
      ) : (
        <>
          <section aria-label="Участники за столом сегодня" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div className="section-header">
              <h2 className="section-title">
                За столом сегодня{' '}
                <span className="section-count">({activePlayers.length})</span>
              </h2>
              {activePlayers.length >= 2 && (
                <button
                  type="button"
                  id="shuffle-seating-btn"
                  className="btn btn-ghost btn-compact"
                  onClick={() => {
                    shuffleActiveSeating();
                    showToast('Посадка перемешана');
                  }}
                >
                  <Shuffle size={15} aria-hidden="true" />
                  <span>Перемешать</span>
                </button>
              )}
            </div>

            {activePlayers.length === 0 ? (
              <div className="surface-subtle">
                <p className="screen-subtitle">
                  Никто не отмечен за столом. Добавьте новых или верните участников из запаса ниже.
                </p>
              </div>
            ) : (
              <div className="player-list" id="active-players-list">
                {activePlayers.map((player, index) => {
                  const isEditing = editingId === player.id;
                  return (
                    <div
                      key={player.id}
                      id={`player-row-${player.id}`}
                      className="player-row"
                    >
                      <div className="player-row-top">
                        <span className="seat-number" aria-label={`Место ${index + 1}`}>
                          {index + 1}
                        </span>

                        {isEditing ? (
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <form
                              className="rename-inline"
                              onSubmit={(e) => {
                                e.preventDefault();
                                saveEdit(player.id);
                              }}
                            >
                              <input
                                id={`rename-input-${player.id}`}
                                type="text"
                                className="rename-input"
                                value={editValue}
                                maxLength={MAX_PLAYER_NAME_LENGTH + 4}
                                autoFocus
                                aria-label="Новое имя"
                                onChange={(e) => {
                                  setEditValue(e.target.value);
                                  if (editError) setEditError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') cancelEditing();
                                }}
                              />
                              <button
                                type="submit"
                                className="icon-btn"
                                aria-label="Сохранить имя"
                                style={{ color: 'var(--positive)' }}
                              >
                                <Check size={18} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label="Отменить переименование"
                                onClick={cancelEditing}
                              >
                                <X size={18} aria-hidden="true" />
                              </button>
                            </form>
                            {editError && (
                              <span
                                className="form-error"
                                style={{ fontSize: '0.78rem', display: 'block', marginTop: '0.2rem' }}
                                role="alert"
                              >
                                {editError}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="player-identity">
                            <span
                              className="avatar-circle avatar-circle-md"
                              style={{ backgroundColor: player.color }}
                              aria-hidden="true"
                            >
                              {getInitials(player.name)}
                            </span>
                            <span className="player-name">{player.name}</span>
                          </div>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="player-row-actions">
                          <div className="player-action-group">
                            <button
                              type="button"
                              className="icon-btn"
                              disabled={index === 0}
                              aria-label={`Поднять ${player.name} выше`}
                              title="Выше"
                              onClick={() => movePlayer(player.id, 'up')}
                            >
                              <ArrowUp size={18} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              disabled={index === activePlayers.length - 1}
                              aria-label={`Опустить ${player.name} ниже`}
                              title="Ниже"
                              onClick={() => movePlayer(player.id, 'down')}
                            >
                              <ArrowDown size={18} aria-hidden="true" />
                            </button>
                          </div>

                          <div className="player-action-group">
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`Переименовать ${player.name}`}
                              title="Переименовать"
                              onClick={() => startEditing(player.id, player.name)}
                            >
                              <Pencil size={17} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`Убрать ${player.name} в запас`}
                              title="В запас"
                              onClick={() => togglePlayerActive(player.id)}
                            >
                              <UserMinus size={18} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn-danger"
                              aria-label={`Удалить ${player.name}`}
                              title="Удалить"
                              onClick={() => handleDeletePlayer(player.id)}
                            >
                              <Trash2 size={17} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {inactivePlayers.length > 0 && (
            <section aria-label="Участники в запасе" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <h2 className="section-title">
                В запасе <span className="section-count">({inactivePlayers.length})</span>
              </h2>
              <div className="player-list" id="inactive-players-list">
                {inactivePlayers.map((player) => (
                  <div
                    key={player.id}
                    id={`player-row-${player.id}`}
                    className="player-row player-row-inactive"
                  >
                    <div className="player-row-top">
                      <div className="player-identity">
                        <span
                          className="avatar-circle avatar-circle-md"
                          style={{ backgroundColor: player.color }}
                          aria-hidden="true"
                        >
                          {getInitials(player.name)}
                        </span>
                        <span className="player-name">{player.name}</span>
                      </div>
                    </div>
                    <div className="player-row-actions player-row-actions-inactive">
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        aria-label={`Посадить ${player.name} за стол`}
                        onClick={() => togglePlayerActive(player.id)}
                      >
                        <UserPlus size={15} aria-hidden="true" />
                        <span>За стол</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={`Удалить ${player.name}`}
                        title="Удалить"
                        onClick={() => handleDeletePlayer(player.id)}
                      >
                        <Trash2 size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <section aria-label="Сохранённые компании">
        <button
          type="button"
          id="toggle-groups-btn"
          className="disclosure-btn"
          aria-expanded={groupsOpen}
          onClick={() => setGroupsOpen((prev) => !prev)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bookmark size={17} aria-hidden="true" style={{ color: 'var(--accent)' }} />
            <span>Сохранённые компании ({groups.length})</span>
          </span>
          {groupsOpen ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </button>

        {groupsOpen && (
          <div className="surface-card disclosure-body" id="groups-panel">
            <form onSubmit={handleSaveGroup} noValidate>
              <label htmlFor="group-name-input" className="sr-only">
                Название компании
              </label>
              <div className="input-row">
                <input
                  id="group-name-input"
                  type="text"
                  className="text-input"
                  placeholder="Например: Семья"
                  value={groupInput}
                  maxLength={MAX_GROUP_NAME_LENGTH + 4}
                  onChange={(e) => {
                    setGroupInput(e.target.value);
                    if (groupError) setGroupError(null);
                  }}
                />
                <button
                  type="submit"
                  id="save-group-btn"
                  className="btn btn-secondary"
                  disabled={activePlayers.length === 0}
                >
                  Сохранить
                </button>
              </div>
              {groupError && (
                <div className="form-hint-row">
                  <span id="group-form-error" className="form-error" role="alert">
                    {groupError}
                  </span>
                </div>
              )}
            </form>

            {groups.length === 0 ? (
              <p className="screen-subtitle">
                Сохраните текущий состав стола, чтобы в следующий раз собрать его одним нажатием.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {groups.map((group) => {
                  const validCount = group.playerIds.filter((pid) =>
                    players.some((p) => p.id === pid),
                  ).length;
                  return (
                    <div key={group.id} className="group-row" id={`group-row-${group.id}`}>
                      <div className="group-info">
                        <div className="group-name">{group.name}</div>
                        <div className="group-meta">Участников: {validCount}</div>
                      </div>
                      <div className="group-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-compact"
                          onClick={() => handleLoadGroup(group)}
                        >
                          За стол
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          aria-label={`Удалить компанию ${group.name}`}
                          onClick={() => setGroupToDelete(group)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={groupToDelete !== null}
        title="Удалить компанию?"
        description={`Пресет «${groupToDelete?.name ?? ''}» будет удалён. Сами участники останутся в списке.`}
        confirmLabel="Удалить"
        danger
        onCancel={() => setGroupToDelete(null)}
        onConfirm={() => {
          if (groupToDelete) {
            deleteGroup(groupToDelete.id);
            showToast(`Компания «${groupToDelete.name}» удалена`);
          }
          setGroupToDelete(null);
        }}
      />
    </div>
  );
}
