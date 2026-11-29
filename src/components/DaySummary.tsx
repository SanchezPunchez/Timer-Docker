import { useMemo, useState } from "react";
import type { ActiveTimer, ManualTimeEntryDraft, ProjectEntryDraft, TimeEntry, TimerTemplate } from "../models";
import { editProjectInterval, formatProjectTime } from "../utils/projectTime";
import { formatDuration, getDateKey, getDurationSeconds, sumEntries } from "../utils/time";
import { CloseIcon, PencilIcon, PlayIcon, SaveIcon, StopIcon, TrashIcon } from "./icons";
import { ManualTimeEntryForm } from "./ManualTimeEntryForm";

interface DaySummaryProps {
  dateKey: string;
  timers: TimerTemplate[];
  entries: TimeEntry[];
  activeSeconds: number;
  totalSeconds: number;
  canAddTime: boolean;
  canEditTime: boolean;
  canStartTimers: boolean;
  activeTimer?: ActiveTimer | null;
  addTimeHint?: string;
  onAddTime: (draft: ManualTimeEntryDraft) => void;
  onUpdateEntry: (entryId: string, draft: ProjectEntryDraft) => void;
  onDeleteEntry: (entryId: string) => void;
  onRenameProject: (timerId: string, title: string) => void;
  onUpdateActiveNote: (startTime: string, description: string) => void;
  onStartTimer: (timerId: string, title: string, description: string) => void;
  onStopTimer: () => void;
}

function EditActions({ onCancel, disabled }: { onCancel: () => void; disabled?: boolean }) {
  return (
    <div className="row-actions">
      <button className="icon-button small-icon-button" type="submit" aria-label="Speichern" title="Speichern" disabled={disabled}>
        <SaveIcon className="icon" />
      </button>
      <button className="icon-button small-icon-button" type="button" aria-label="Abbrechen" title="Abbrechen" onClick={onCancel}>
        <CloseIcon className="icon" />
      </button>
    </div>
  );
}

function ProjectIntervalRow({ entry, canEdit, onSave, onDelete }: {
  entry: TimeEntry;
  canEdit: boolean;
  onSave: DaySummaryProps["onUpdateEntry"];
  onDelete: DaySummaryProps["onDeleteEntry"];
}) {
  const [draft, setDraft] = useState<{ start: string; end: string; description: string } | null>(null);
  const [error, setError] = useState("");
  const start = formatProjectTime(entry.startTime);
  const end = formatProjectTime(entry.endTime);
  const endsOnAnotherDay = getDateKey(new Date(entry.endTime)) !== entry.date;
  const storedDurationDiffers = getDurationSeconds(entry.startTime, new Date(entry.endTime)) !== entry.durationSeconds;
  const intervalLabel = `${start} – ${end}${endsOnAnotherDay ? " (Folgetag)" : ""}`;

  if (canEdit && draft) {
    return (
      <li className="project-interval">
        <form className="project-interval-edit" onSubmit={(event) => {
          event.preventDefault();
          const interval = editProjectInterval(entry, draft.start, draft.end);
          if (!interval) {
            setError("Das Ende muss nach dem Start liegen.");
            return;
          }

          onSave(entry.id, { ...interval, description: draft.description.trim() || undefined });
          setDraft(null);
        }}>
          <div className="entry-time-fields">
            <label>
              Start
              <input type="time" step="1" required value={draft.start}
                onChange={(event) => setDraft({ ...draft, start: event.target.value })} />
            </label>
            <label>
              Ende
              <input type="time" step="1" required value={draft.end}
                onChange={(event) => setDraft({ ...draft, end: event.target.value })} />
            </label>
          </div>
          <label>
            Notiz
            <textarea rows={2} value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </label>
          <EditActions onCancel={() => setDraft(null)} />
          {storedDurationDiffers ? (
            <p className="project-interval-note muted">Sammelzeit aus früherer Version. Beim Ändern der Uhrzeiten wird die Dauer neu berechnet.</p>
          ) : null}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
        </form>
      </li>
    );
  }

  return (
    <li className="project-interval">
      <div className="project-interval-times">
        <span>{intervalLabel}</span>
        <strong className="entry-duration">{formatDuration(entry.durationSeconds)}</strong>
        {canEdit ? (
          <div className="row-actions">
            <button className="icon-button small-icon-button" type="button"
              aria-label={`Zeitabschnitt ${intervalLabel} bearbeiten`} title="Zeitabschnitt bearbeiten"
              onClick={() => {
                setDraft({ start, end, description: entry.description ?? "" });
                setError("");
              }}>
              <PencilIcon className="icon" />
            </button>
            <button className="icon-button small-icon-button danger-text" type="button"
              aria-label={`Zeitabschnitt ${intervalLabel} löschen`} title="Zeitabschnitt löschen"
              onClick={() => onDelete(entry.id)}>
              <TrashIcon className="icon" />
            </button>
          </div>
        ) : null}
      </div>
      {storedDurationDiffers ? <p className="project-interval-note muted">Sammelzeit aus früherer Version</p> : null}
      {entry.description ? <p className="project-interval-note muted">{entry.description}</p> : null}
    </li>
  );
}

function RunningIntervalRow({ timer, seconds, canEdit, onSave }: {
  timer: ActiveTimer;
  seconds: number;
  canEdit: boolean;
  onSave: DaySummaryProps["onUpdateActiveNote"];
}) {
  const [description, setDescription] = useState<string | null>(null);

  return (
    <li className="project-interval">
      <div className="project-interval-times">
        <span>{formatProjectTime(timer.startTime)} – läuft</span>
        <strong className="entry-duration">{formatDuration(seconds)}</strong>
        {canEdit && description === null ? (
          <button className="icon-button small-icon-button" type="button"
            aria-label="Notiz zum laufenden Abschnitt bearbeiten" title="Notiz bearbeiten"
            onClick={() => setDescription(timer.description ?? "")}>
            <PencilIcon className="icon" />
          </button>
        ) : null}
      </div>
      {canEdit && description !== null ? (
        <form className="project-interval-edit" onSubmit={(event) => {
          event.preventDefault();
          onSave(timer.startTime, description);
          setDescription(null);
        }}>
          <label>
            Notiz
            <textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <EditActions onCancel={() => setDescription(null)} />
        </form>
      ) : timer.description ? <p className="project-interval-note muted">{timer.description}</p> : null}
    </li>
  );
}

export function DaySummary({
  dateKey, timers, entries, activeSeconds, totalSeconds, canAddTime, canEditTime, canStartTimers,
  activeTimer, addTimeHint, onAddTime, onUpdateEntry, onDeleteEntry, onRenameProject,
  onUpdateActiveNote, onStartTimer, onStopTimer,
}: DaySummaryProps) {
  const [rename, setRename] = useState<{ timerId: string; title: string } | null>(null);
  const timerRows = useMemo(() => {
    // App supplies entries newest first, so each group's first entry provides its latest metadata.
    const groups = new Map<string, TimeEntry[]>();
    for (const entry of entries) {
      const group = groups.get(entry.timerId);
      if (group) {
        group.push(entry);
      } else {
        groups.set(entry.timerId, [entry]);
      }
    }

    const timerIds = [...groups.keys()].filter((timerId) => timerId !== activeTimer?.timerId);
    if (activeTimer) {
      timerIds.unshift(activeTimer.timerId);
    }

    return timerIds.map((timerId) => {
      const intervals = groups.get(timerId) ?? [];
      const running = activeTimer?.timerId === timerId ? activeTimer : null;
      const title = running?.title || intervals[0]?.title || timers.find((timer) => timer.id === timerId)?.title || "Timer";
      const description = intervals[0]?.description ?? "";
      const completedSeconds = sumEntries(intervals);
      return { timerId, running, title, description, completedSeconds, intervals: intervals.reverse() };
    });
  }, [activeTimer, entries, timers]);

  return (
    <section className="workspace-section project-day-section" aria-labelledby="day-projects-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Projekt-Timer</p>
          <h2 id="day-projects-title">Timer des Tages</h2>
        </div>
        <div className="day-project-total">
          <span>Gesamt</span>
          <strong>{formatDuration(totalSeconds)}</strong>
        </div>
      </div>

      {timerRows.length > 0 ? (
        <div className="project-entry-list">
          {timerRows.map(({ timerId, running, title, description, completedSeconds, intervals }) => (
            <article className={`project-entry-row${running ? " active" : ""}`} key={timerId}>
              <div className="project-entry-heading">
                {canEditTime && rename?.timerId === timerId ? (
                  <form className="project-rename-form" onSubmit={(event) => {
                    event.preventDefault();
                    if (rename.title.trim()) {
                      onRenameProject(timerId, rename.title.trim());
                      setRename(null);
                    }
                  }}>
                    <input type="text" aria-label="Timername" required value={rename.title}
                      onChange={(event) => setRename({ timerId, title: event.target.value })} />
                    <EditActions onCancel={() => setRename(null)} disabled={!rename.title.trim()} />
                  </form>
                ) : (
                  <div className="project-entry-title">
                    <h3>{title}</h3>
                    {canEditTime ? (
                      <button className="icon-button small-icon-button" type="button"
                        aria-label={`${title} umbenennen`} title="Timer umbenennen"
                        onClick={() => setRename({ timerId, title })}>
                        <PencilIcon className="icon" />
                      </button>
                    ) : null}
                  </div>
                )}
                <div className="project-entry-actions">
                  <strong className="entry-duration project-entry-total">
                    {formatDuration(completedSeconds + (running ? activeSeconds : 0))}
                  </strong>
                  {running ? (
                    <button className="button secondary compact-button" type="button" disabled={!canStartTimers} onClick={onStopTimer}>
                      <StopIcon className="button-icon" />
                      Stoppen
                    </button>
                  ) : (
                    <button className="button primary compact-button" type="button" disabled={!canStartTimers}
                      onClick={() => onStartTimer(timerId, title, description)}>
                      <PlayIcon className="button-icon" />
                      Starten
                    </button>
                  )}
                </div>
              </div>
              <ol className="project-interval-list" aria-label={`Zeiten für ${title}`}>
                {intervals.map((entry) => (
                  <ProjectIntervalRow key={entry.id} entry={entry} canEdit={canEditTime}
                    onSave={onUpdateEntry} onDelete={onDeleteEntry} />
                ))}
                {running ? (
                  <RunningIntervalRow key={running.startTime} timer={running} seconds={activeSeconds}
                    canEdit={canStartTimers} onSave={onUpdateActiveNote} />
                ) : null}
              </ol>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state compact">
          <p>Noch keine Timer für diesen Tag.</p>
        </div>
      )}

      <ManualTimeEntryForm dateKey={dateKey} timers={timers} disabled={!canAddTime} onAdd={onAddTime} />
      {addTimeHint ? <p className="summary-hint">{addTimeHint}</p> : null}
    </section>
  );
}
