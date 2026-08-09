import { useEffect, useState } from "react";
import type { DayTimer, DayTimerSegment, DayTimerSegmentDraft } from "../models";
import {
  formatClockTime,
  formatDuration,
  formatTimeInput,
  getDayTimerPauseSeconds,
  getDayTimerWorkSeconds,
  getDurationSeconds,
  setTimeOnDate,
} from "../utils/time";
import { CloseIcon, PauseIcon, PencilIcon, PlayIcon, PlusIcon, SaveIcon, StopIcon, TrashIcon } from "./icons";

interface DayTimerPanelProps {
  dateKey: string;
  dayTimer: DayTimer | null;
  isDayClosed: boolean;
  canEditHistory: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSetWorkSeconds: (seconds: number) => void;
  onUpdateSegment: (segment: DayTimerSegment) => void;
  onAddSegment: (segment: DayTimerSegmentDraft) => void;
  onDeleteSegment: (segmentId: string) => void;
}

export function DayTimerPanel({
  dateKey,
  dayTimer,
  isDayClosed,
  canEditHistory,
  onStart,
  onPause,
  onResume,
  onStop,
  onSetWorkSeconds,
  onUpdateSegment,
  onAddSegment,
  onDeleteSegment,
}: DayTimerPanelProps) {
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
  const [startValue, setStartValue] = useState("");
  const [endValue, setEndValue] = useState("");
  const [editError, setEditError] = useState("");
  const [isAddingSegment, setIsAddingSegment] = useState(false);
  const [newSegmentType, setNewSegmentType] = useState<"work" | "pause">("work");
  const [newStartValue, setNewStartValue] = useState("");
  const [newEndValue, setNewEndValue] = useState("");
  const [addError, setAddError] = useState("");
  const [isEditingWork, setIsEditingWork] = useState(false);
  const [workValue, setWorkValue] = useState("00:00:00");
  const [workError, setWorkError] = useState("");
  const hasStarted = Boolean(dayTimer?.startTime);
  const workSeconds = getDayTimerWorkSeconds(dayTimer);
  const pauseSeconds = getDayTimerPauseSeconds(dayTimer);
  const statusText = !dayTimer?.isRunning ? "Nicht laufend" : dayTimer.isPaused ? "Pause" : "Läuft";
  const historyItems = [
    ...(dayTimer?.segments ?? []),
    ...(dayTimer?.isRunning && dayTimer.isPaused && dayTimer.pauseStartedAt
      ? [
          {
            id: "current-pause",
            type: "pause" as const,
            startTime: dayTimer.pauseStartedAt,
            endTime: null,
            durationSeconds: getDurationSeconds(dayTimer.pauseStartedAt),
          },
        ]
      : []),
    ...(dayTimer?.isRunning && !dayTimer.isPaused && dayTimer.lastStartedAt
      ? [
          {
            id: "current-work",
            type: "work" as const,
            startTime: dayTimer.lastStartedAt,
            endTime: null,
            durationSeconds: getDurationSeconds(dayTimer.lastStartedAt),
          },
        ]
      : []),
  ].sort((left, right) => new Date(left.startTime).getTime() - new Date(right.startTime).getTime());

  useEffect(() => {
    setEditingSegmentId(null);
    setEditError("");
    setIsAddingSegment(false);
    setNewSegmentType("work");
    setNewStartValue("");
    setNewEndValue("");
    setAddError("");
    setIsEditingWork(false);
    setWorkError("");
  }, [dateKey]);

  function beginWorkEdit() {
    setWorkValue(formatDuration(workSeconds));
    setWorkError("");
    setIsEditingWork(true);
  }

  function saveWorkEdit() {
    const parts = workValue.trim().split(":");
    const [hoursText, minutesText, secondsText = "0"] = parts;
    const hours = Number(hoursText);
    const minutes = Number(minutesText);
    const seconds = Number(secondsText);

    if (
      parts.length < 2 ||
      parts.length > 3 ||
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      !Number.isInteger(seconds) ||
      hours < 0 ||
      minutes < 0 ||
      minutes > 59 ||
      seconds < 0 ||
      seconds > 59
    ) {
      setWorkError("Bitte die Dauer als HH:MM oder HH:MM:SS eingeben.");
      return;
    }

    onSetWorkSeconds(hours * 3600 + minutes * 60 + seconds);
    setIsEditingWork(false);
    setWorkError("");
  }

  function createSegmentDraft(
    type: "work" | "pause",
    segmentStartValue: string,
    segmentEndValue: string
  ): DayTimerSegmentDraft | null {
    if (!segmentStartValue || !segmentEndValue) {
      return null;
    }

    const startTime = setTimeOnDate(dateKey, segmentStartValue);
    let endTime = setTimeOnDate(dateKey, segmentEndValue);

    if (new Date(endTime).getTime() <= new Date(startTime).getTime()) {
      const nextDayEnd = new Date(endTime);
      nextDayEnd.setDate(nextDayEnd.getDate() + 1);
      endTime = nextDayEnd.toISOString();
    }

    return {
      type,
      startTime,
      endTime,
      durationSeconds: getDurationSeconds(startTime, new Date(endTime)),
    };
  }

  function startEditing(segment: DayTimerSegment) {
    setEditingSegmentId(segment.id);
    setStartValue(formatTimeInput(segment.startTime));
    setEndValue(formatTimeInput(segment.endTime));
    setEditError("");
  }

  function cancelEditing() {
    setEditingSegmentId(null);
    setEditError("");
  }

  function saveSegment(segment: DayTimerSegment) {
    if (!dayTimer || !startValue || !endValue) {
      setEditError("Bitte Start und Ende angeben.");
      return;
    }

    const draft = createSegmentDraft(segment.type, startValue, endValue);

    if (!draft || draft.durationSeconds <= 0) {
      setEditError("Die Endzeit muss nach der Startzeit liegen.");
      return;
    }

    onUpdateSegment({ ...segment, ...draft });
    cancelEditing();
  }

  function saveNewSegment() {
    const draft = createSegmentDraft(newSegmentType, newStartValue, newEndValue);

    if (!draft || draft.durationSeconds <= 0) {
      setAddError("Bitte gültige Start- und Endzeiten angeben.");
      return;
    }

    onAddSegment(draft);
    setNewStartValue("");
    setNewEndValue("");
    setAddError("");
    setIsAddingSegment(false);
  }

  return (
    <section className="workspace-section day-timer-panel" aria-labelledby="day-timer-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Tageszeit</p>
          <h2 id="day-timer-title">Arbeitstag</h2>
        </div>
        <span className={dayTimer?.isRunning ? "status-pill open" : "status-pill neutral"}>{statusText}</span>
      </div>

      <div className="day-timer-metrics">
        <div className="metric-block primary-metric">
          <span>Arbeitszeit</span>
          {isEditingWork ? (
            <div className="duration-edit">
              <input
                type="text"
                inputMode="numeric"
                aria-label="Arbeitszeit als Dauer"
                value={workValue}
                onChange={(event) => setWorkValue(event.target.value)}
              />
              <button className="icon-button small-icon-button" type="button" title="Speichern" onClick={saveWorkEdit}>
                <SaveIcon className="icon" />
              </button>
              <button
                className="icon-button small-icon-button"
                type="button"
                title="Abbrechen"
                onClick={() => setIsEditingWork(false)}
              >
                <CloseIcon className="icon" />
              </button>
            </div>
          ) : (
            <div className="metric-value-row">
              <strong>{formatDuration(workSeconds)}</strong>
              <button
                className="icon-button small-icon-button"
                type="button"
                aria-label="Arbeitszeit bearbeiten"
                title="Arbeitszeit bearbeiten"
                disabled={!canEditHistory}
                onClick={beginWorkEdit}
              >
                <PencilIcon className="icon" />
              </button>
            </div>
          )}
        </div>
        <div className="metric-block">
          <span>Pause</span>
          <strong>{formatDuration(pauseSeconds)}</strong>
        </div>
      </div>
      {workError ? <p className="form-error">{workError}</p> : null}

      {dayTimer?.startTime ? (
        <p className="muted">
          Start {formatClockTime(dayTimer.startTime)}
          {dayTimer.endTime ? `, Ende ${formatClockTime(dayTimer.endTime)}` : ""}
        </p>
      ) : (
        <p className="muted">Noch nicht gestartet.</p>
      )}

      <div className="day-timer-actions">
        {!dayTimer?.isRunning ? (
          <button className="button success" type="button" onClick={onStart} disabled={isDayClosed}>
            <PlayIcon className="button-icon" />
            {hasStarted ? "Fortsetzen" : "Start"}
          </button>
        ) : dayTimer.isPaused ? (
          <button className="button success" type="button" onClick={onResume} disabled={isDayClosed}>
            <PlayIcon className="button-icon" />
            Fortsetzen
          </button>
        ) : (
          <button className="button secondary" type="button" onClick={onPause} disabled={isDayClosed}>
            <PauseIcon className="button-icon" />
            Pause
          </button>
        )}

        <button className="button danger" type="button" onClick={onStop} disabled={isDayClosed || !dayTimer?.isRunning}>
          <StopIcon className="button-icon" />
          Beenden
        </button>
      </div>

      <div className="day-timer-history">
        <div className="history-heading">
          <div>
            <h3>Verlauf</h3>
            <span className="muted">{historyItems.length} Abschnitte</span>
          </div>
          <button
            className="icon-button small-icon-button"
            type="button"
            aria-label="Tageszeit nachtragen"
            title="Zeit nachtragen"
            disabled={!canEditHistory}
            onClick={() => setIsAddingSegment((current) => !current)}
          >
            <PlusIcon className="icon" />
          </button>
        </div>

        {isAddingSegment ? (
          <div className="day-segment-form inset-card">
            <strong>Tageszeit nachtragen</strong>
            <label>
              Art
              <select
                value={newSegmentType}
                onChange={(event) => setNewSegmentType(event.target.value as "work" | "pause")}
              >
                <option value="work">Arbeit</option>
                <option value="pause">Pause</option>
              </select>
            </label>
            <label>
              Start
              <input type="time" value={newStartValue} onChange={(event) => setNewStartValue(event.target.value)} />
            </label>
            <label>
              Ende
              <input type="time" value={newEndValue} onChange={(event) => setNewEndValue(event.target.value)} />
            </label>
            <div className="day-segment-form-actions">
              <button className="button ghost" type="button" onClick={() => setIsAddingSegment(false)}>
                Abbrechen
              </button>
              <button className="button primary" type="button" onClick={saveNewSegment}>
                Eintragen
              </button>
            </div>
            {addError ? <p className="form-error">{addError}</p> : null}
          </div>
        ) : null}

        {historyItems.length > 0 ? (
          <div className="timer-history-list">
            {historyItems.map((item) => {
              const savedSegment = item.endTime ? (item as DayTimerSegment) : null;
              const isEditing = editingSegmentId === item.id;

              return (
                <div className={isEditing ? "timer-history-row editing" : "timer-history-row"} key={item.id}>
                  <span className={item.type === "pause" ? "history-type pause" : "history-type work"}>
                    {item.type === "pause" ? "Pause" : "Arbeit"}
                  </span>

                  {isEditing && savedSegment ? (
                    <div className="history-time-edit">
                      <input
                        type="time"
                        aria-label="Startzeit"
                        value={startValue}
                        onChange={(event) => setStartValue(event.target.value)}
                      />
                      <span>-</span>
                      <input
                        type="time"
                        aria-label="Endzeit"
                        value={endValue}
                        onChange={(event) => setEndValue(event.target.value)}
                      />
                    </div>
                  ) : (
                    <span>
                      {formatClockTime(item.startTime)} - {item.endTime ? formatClockTime(item.endTime) : "läuft"}
                    </span>
                  )}

                  <div className="history-row-end">
                    <strong>{formatDuration(item.durationSeconds)}</strong>
                    {isEditing && savedSegment ? (
                      <>
                        <button
                          className="icon-button small-icon-button"
                          type="button"
                          aria-label="Änderung speichern"
                          title="Speichern"
                          onClick={() => saveSegment(savedSegment)}
                        >
                          <SaveIcon className="icon" />
                        </button>
                        <button
                          className="icon-button small-icon-button"
                          type="button"
                          aria-label="Bearbeitung abbrechen"
                          title="Abbrechen"
                          onClick={cancelEditing}
                        >
                          <CloseIcon className="icon" />
                        </button>
                      </>
                    ) : savedSegment ? (
                      <>
                        <button
                          className="icon-button small-icon-button"
                          type="button"
                          aria-label="Verlaufseintrag bearbeiten"
                          title="Bearbeiten"
                          disabled={!canEditHistory}
                          onClick={() => startEditing(savedSegment)}
                        >
                          <PencilIcon className="icon" />
                        </button>
                        <button
                          className="icon-button small-icon-button danger-text"
                          type="button"
                          aria-label="Verlaufseintrag löschen"
                          title="Löschen"
                          disabled={!canEditHistory}
                          onClick={() => onDeleteSegment(savedSegment.id)}
                        >
                          <TrashIcon className="icon" />
                        </button>
                      </>
                    ) : null}
                  </div>

                  {isEditing && editError ? <p className="form-error history-edit-error">{editError}</p> : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state compact">
            <p>Noch kein Verlauf für diesen Tag.</p>
          </div>
        )}
      </div>
    </section>
  );
}
