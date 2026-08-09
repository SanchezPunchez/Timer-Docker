import { useState, type FormEvent } from "react";
import type { ActiveTimer, TimerDraft, TimerTemplate } from "../models";
import { PencilIcon, PlayIcon, PlusIcon, TrashIcon } from "./icons";
import { TimerForm } from "./TimerForm";

interface TimerTemplatesProps {
  timers: TimerTemplate[];
  activeTimer: ActiveTimer | null;
  isDayClosed: boolean;
  canStartTimers: boolean;
  editingTimer: TimerTemplate | null;
  onSave: (draft: TimerDraft) => void;
  onAddTimer: () => void;
  onEdit: (timer: TimerTemplate) => void;
  onCancelEdit: () => void;
  onDelete: (timerId: string) => void;
  onStart: (timer: TimerTemplate) => void;
  onStartNewTimer: (title: string) => void;
}

export function TimerTemplates({
  timers,
  activeTimer,
  isDayClosed,
  canStartTimers,
  editingTimer,
  onSave,
  onAddTimer,
  onEdit,
  onCancelEdit,
  onDelete,
  onStart,
  onStartNewTimer,
}: TimerTemplatesProps) {
  const [newTimerTitle, setNewTimerTitle] = useState("");
  const [startError, setStartError] = useState("");

  function handleQuickStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTimerTitle.trim();

    if (!title) {
      setStartError("Bitte einen Namen für den Timer eingeben.");
      return;
    }

    onStartNewTimer(title);
    setNewTimerTitle("");
    setStartError("");
  }

  return (
    <section className="workspace-section shortcut-section" aria-labelledby="shortcuts-title">
      <div className="section-heading compact-heading">
        <div>
          <h3 id="shortcuts-title">Shortcuts</h3>
          <p className="muted">Ein Klick startet den Timer sofort.</p>
        </div>
        <button
          className="icon-button"
          type="button"
          aria-label="Shortcut hinzufügen"
          title="Shortcut hinzufügen"
          disabled={isDayClosed || Boolean(editingTimer)}
          onClick={onAddTimer}
        >
          <PlusIcon className="icon" />
        </button>
      </div>

      <div className="shortcut-list">
        {timers.length > 0 ? (
          timers.map((timer) => {
            const timerTitle = timer.title.trim() || "Neuer Shortcut";
            const isEditing = editingTimer?.id === timer.id;
            const isActive = Boolean(
              activeTimer &&
                (activeTimer.timerId === timer.id ||
                  activeTimer.title.trim().toLocaleLowerCase("de") === timer.title.trim().toLocaleLowerCase("de"))
            );

            return (
              <article className={`shortcut-row${isEditing ? " editing" : ""}`} key={timer.id}>
                {isEditing ? (
                  <TimerForm
                    editingTimer={editingTimer}
                    disabled={isDayClosed}
                    onSave={onSave}
                    onCancelEdit={onCancelEdit}
                  />
                ) : (
                  <>
                    <div className="shortcut-copy">
                      <strong>{timerTitle}</strong>
                      {timer.description ? <span>{timer.description}</span> : null}
                    </div>
                    <div className="row-actions">
                      <button
                        className="button primary compact-button"
                        type="button"
                        disabled={!canStartTimers || !timer.title.trim() || isActive}
                        onClick={() => onStart(timer)}
                      >
                        <PlayIcon className="button-icon" />
                        {isActive ? "Aktiv" : "Starten"}
                      </button>
                      <button
                        className="icon-button small-icon-button"
                        type="button"
                        aria-label={`${timerTitle} bearbeiten`}
                        title="Bearbeiten"
                        disabled={isDayClosed}
                        onClick={() => onEdit(timer)}
                      >
                        <PencilIcon className="icon" />
                      </button>
                      <button
                        className="icon-button small-icon-button danger-text"
                        type="button"
                        aria-label={`${timerTitle} löschen`}
                        title="Löschen"
                        disabled={isDayClosed || isActive}
                        onClick={() => onDelete(timer.id)}
                      >
                        <TrashIcon className="icon" />
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })
        ) : (
          <div className="empty-state compact">
            <p>Noch keine Shortcuts angelegt.</p>
          </div>
        )}
      </div>

      <form className="quick-timer-form" onSubmit={handleQuickStart}>
        <label htmlFor="new-timer-title">Neuen Timer starten</label>
        <div className="quick-timer-controls">
          <input
            id="new-timer-title"
            type="text"
            value={newTimerTitle}
            placeholder="Name des Timers"
            disabled={!canStartTimers}
            onChange={(event) => {
              setNewTimerTitle(event.target.value);
              setStartError("");
            }}
          />
          <button className="button primary" type="submit" disabled={!canStartTimers}>
            <PlayIcon className="button-icon" />
            Timer starten
          </button>
        </div>
        {startError ? <p className="form-error">{startError}</p> : null}
      </form>
    </section>
  );
}
