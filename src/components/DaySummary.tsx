import { useEffect, useMemo, useState } from "react";
import type { ActiveTimer, ManualTimeEntryDraft, ProjectEntryDraft, TimeEntry, TimerTemplate } from "../models";
import { formatClockTime, formatDuration, formatTimeInput, getDurationSeconds, setTimeOnDate } from "../utils/time";
import { CloseIcon, PauseIcon, PencilIcon, PlayIcon, SaveIcon, StopIcon, TrashIcon } from "./icons";
import { ManualTimeEntryForm } from "./ManualTimeEntryForm";

interface DaySummaryProps {
  dateKey: string;
  timers: TimerTemplate[];
  entries: TimeEntry[];
  totalsByTimer: Record<string, number>;
  totalSeconds: number;
  canAddTime: boolean;
  canEditTime: boolean;
  canStartTimers: boolean;
  activeTimer?: ActiveTimer | null;
  addTimeHint?: string;
  onAddTime: (draft: ManualTimeEntryDraft) => void;
  onUpdateEntry: (timerId: string, draft: ProjectEntryDraft) => void;
  onDeleteEntry: (timerId: string) => void;
  onStartTimer: (timerId: string, title: string, description: string) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onStopTimer: () => void;
}

export function DaySummary({
  dateKey,
  timers,
  entries,
  totalsByTimer,
  totalSeconds,
  canAddTime,
  canEditTime,
  canStartTimers,
  activeTimer,
  addTimeHint,
  onAddTime,
  onUpdateEntry,
  onDeleteEntry,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onStopTimer,
}: DaySummaryProps) {
  const [editingTimerId, setEditingTimerId] = useState<string | null>(null);
  const [titleValue, setTitleValue] = useState("");
  const [descriptionValue, setDescriptionValue] = useState("");
  const [startValue, setStartValue] = useState("");
  const [endValue, setEndValue] = useState("");
  const [editError, setEditError] = useState("");

  const timerRows = useMemo(() => {
    const currentTitles = new Map(timers.map((timer) => [timer.id, timer.title]));
    const timerIds = new Set(Object.keys(totalsByTimer));

    if (activeTimer) {
      timerIds.add(activeTimer.timerId);
    }

    return Array.from(timerIds)
      .map((timerId) => {
        const matchingEntries = entries.filter((entry) => entry.timerId === timerId);
        const isActive = activeTimer?.timerId === timerId;
        const startTimes = matchingEntries.map((entry) => entry.startTime);
        const endTimes = matchingEntries.map((entry) => entry.endTime);
        const descriptions = matchingEntries
          .map((entry) => entry.description?.trim())
          .filter((description): description is string => Boolean(description));

        if (isActive) {
          startTimes.push(activeTimer.startTime);
        }

        const sortedStartTimes = startTimes.sort();
        const sortedEndTimes = endTimes.sort();
        const startTime = sortedStartTimes[0] ?? new Date().toISOString();
        const endTime = sortedEndTimes[sortedEndTimes.length - 1] ?? startTime;
        const storedTitle = matchingEntries.find((entry) => entry.title.trim())?.title;
        const latestDescription = descriptions[descriptions.length - 1] ?? "";

        return {
          timerId,
          title: isActive ? activeTimer.title : currentTitles.get(timerId) || storedTitle || "Timer",
          description: isActive ? activeTimer.description ?? latestDescription : latestDescription,
          seconds: totalsByTimer[timerId] ?? 0,
          startTime,
          endTime,
          isActive,
          isPaused: Boolean(isActive && activeTimer.isPaused),
        };
      })
      .filter((row) => row.seconds > 0 || row.isActive)
      .sort((left, right) => {
        if (left.isActive !== right.isActive) {
          return left.isActive ? -1 : 1;
        }

        return new Date(right.startTime).getTime() - new Date(left.startTime).getTime();
      });
  }, [activeTimer, entries, timers, totalsByTimer]);

  useEffect(() => {
    setEditingTimerId(null);
    setEditError("");
  }, [dateKey]);

  function startEditing(row: (typeof timerRows)[number]) {
    setEditingTimerId(row.timerId);
    setTitleValue(row.title);
    setDescriptionValue(row.description);
    setStartValue(formatTimeInput(row.startTime));
    setEndValue(formatTimeInput(row.endTime));
    setEditError("");
  }

  function cancelEditing() {
    setEditingTimerId(null);
    setEditError("");
  }

  function saveEntry(row: (typeof timerRows)[number]) {
    const title = titleValue.trim();

    if (!title) {
      setEditError("Bitte einen Namen für den Timer eingeben.");
      return;
    }

    const startTime = row.isActive ? row.startTime : setTimeOnDate(dateKey, startValue);
    const endTime = row.isActive ? row.endTime : setTimeOnDate(dateKey, endValue);

    if (!row.isActive && (!startValue || !endValue || getDurationSeconds(startTime, new Date(endTime)) <= 0)) {
      setEditError("Bitte gültige Start- und Endzeiten eingeben.");
      return;
    }

    onUpdateEntry(row.timerId, {
      title,
      description: descriptionValue.trim() || undefined,
      startTime,
      endTime,
    });
    cancelEditing();
  }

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
          {timerRows.map((row) => {
            const isEditing = editingTimerId === row.timerId;

            return (
              <article className={`project-entry-row${row.isActive ? " active" : ""}${isEditing ? " editing" : ""}`} key={row.timerId}>
                {isEditing ? (
                  <div className="project-entry-edit">
                    <label>
                      Name
                      <input
                        type="text"
                        value={titleValue}
                        disabled={row.isActive}
                        onChange={(event) => setTitleValue(event.target.value)}
                      />
                    </label>
                    <label className="wide-field">
                      Beschreibung / Notizen
                      <textarea
                        rows={2}
                        value={descriptionValue}
                        onChange={(event) => setDescriptionValue(event.target.value)}
                      />
                    </label>
                    <div className="entry-time-fields">
                      <label>
                        Start
                        <input
                          type="time"
                          value={startValue}
                          disabled={row.isActive}
                          onChange={(event) => setStartValue(event.target.value)}
                        />
                      </label>
                      <label>
                        Ende
                        <input
                          type="time"
                          value={endValue}
                          disabled={row.isActive}
                          onChange={(event) => setEndValue(event.target.value)}
                        />
                      </label>
                    </div>
                    <div className="edit-actions">
                      <button className="icon-button small-icon-button" type="button" title="Speichern" onClick={() => saveEntry(row)}>
                        <SaveIcon className="icon" />
                      </button>
                      <button className="icon-button small-icon-button" type="button" title="Abbrechen" onClick={cancelEditing}>
                        <CloseIcon className="icon" />
                      </button>
                    </div>
                    {editError ? <p className="form-error wide-field">{editError}</p> : null}
                  </div>
                ) : (
                  <>
                    <div className="project-entry-copy">
                      <div className="entry-title-line">
                        <strong>{row.title}</strong>
                        <span>
                          {formatClockTime(row.startTime)} – {row.isActive ? (row.isPaused ? "pausiert" : "läuft") : formatClockTime(row.endTime)}
                        </span>
                      </div>
                      {row.description ? <p>{row.description}</p> : <p className="muted">Keine Beschreibung</p>}
                    </div>

                    <div className="project-entry-controls">
                      <strong className="entry-duration">{formatDuration(row.seconds)}</strong>
                      <div className="row-actions">
                        {row.isActive ? (
                          <>
                            {row.isPaused ? (
                              <button className="button primary compact-button" type="button" disabled={!canStartTimers} onClick={onResumeTimer}>
                                <PlayIcon className="button-icon" />
                                Fortsetzen
                              </button>
                            ) : (
                              <button className="button secondary compact-button" type="button" disabled={!canStartTimers} onClick={onPauseTimer}>
                                <PauseIcon className="button-icon" />
                                Pause
                              </button>
                            )}
                            <button className="button secondary compact-button" type="button" disabled={!canStartTimers} onClick={onStopTimer}>
                              <StopIcon className="button-icon" />
                              Stoppen
                            </button>
                          </>
                        ) : (
                          <button
                            className="button primary compact-button"
                            type="button"
                            disabled={!canStartTimers}
                            onClick={() => onStartTimer(row.timerId, row.title, row.description)}
                          >
                            <PlayIcon className="button-icon" />
                            Starten
                          </button>
                        )}
                        <button
                          className="icon-button small-icon-button"
                          type="button"
                          aria-label={`${row.title} bearbeiten`}
                          title="Bearbeiten"
                          disabled={!canEditTime}
                          onClick={() => startEditing(row)}
                        >
                          <PencilIcon className="icon" />
                        </button>
                        <button
                          className="icon-button small-icon-button danger-text"
                          type="button"
                          aria-label={`${row.title} löschen`}
                          title={row.isActive ? "Laufenden Timer zuerst stoppen" : "Löschen"}
                          disabled={!canEditTime || row.isActive}
                          onClick={() => onDeleteEntry(row.timerId)}
                        >
                          <TrashIcon className="icon" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </article>
            );
          })}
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
