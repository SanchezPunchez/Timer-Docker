import { useState } from "react";
import type { TimeEntry } from "../models";
import {
  formatClockTime,
  formatDuration,
  formatTimeInput,
  getDurationSeconds,
  setTimeOnDate,
} from "../utils/time";
import { PencilIcon } from "./icons";

interface EntriesListProps {
  entries: TimeEntry[];
  isDayClosed: boolean;
  onUpdateEntry: (entry: TimeEntry) => void;
}

export function EntriesList({ entries, isDayClosed, onUpdateEntry }: EntriesListProps) {
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [startValue, setStartValue] = useState("");
  const [endValue, setEndValue] = useState("");

  function startEditing(entry: TimeEntry) {
    setEditingEntryId(entry.id);
    setStartValue(formatTimeInput(entry.startTime));
    setEndValue(formatTimeInput(entry.endTime));
  }

  function cancelEditing() {
    setEditingEntryId(null);
    setStartValue("");
    setEndValue("");
  }

  function saveEntry(entry: TimeEntry) {
    const startTime = setTimeOnDate(entry.date, startValue);
    const endTime = setTimeOnDate(entry.date, endValue);
    const durationSeconds = getDurationSeconds(startTime, new Date(endTime));

    onUpdateEntry({
      ...entry,
      startTime,
      endTime,
      durationSeconds,
      date: entry.date,
    });

    if (durationSeconds > 0) {
      cancelEditing();
    }
  }

  return (
    <section className="workspace-section entries-section" aria-labelledby="entries-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Einträge des Tages</p>
          <h2 id="entries-title">Zeiteinträge</h2>
        </div>
        <span className="count-badge">{entries.length}</span>
      </div>

      {entries.length > 0 ? (
        <div className="entry-list">
          {entries.map((entry) => {
            const isEditing = editingEntryId === entry.id;

            return (
              <article className={isEditing ? "entry-row editing" : "entry-row"} key={entry.id}>
                {isEditing ? (
                  <div className="entry-edit">
                    <h3>{entry.title}</h3>
                    <div className="time-edit-grid">
                      <label>
                        Start
                        <input type="time" value={startValue} onChange={(event) => setStartValue(event.target.value)} />
                      </label>
                      <label>
                        Ende
                        <input type="time" value={endValue} onChange={(event) => setEndValue(event.target.value)} />
                      </label>
                    </div>
                    <div className="entry-edit-actions">
                      <button className="button secondary" type="button" onClick={cancelEditing}>
                        Abbrechen
                      </button>
                      <button className="button primary" type="button" onClick={() => saveEntry(entry)}>
                        Speichern
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <h3>{entry.title}</h3>
                      <p>
                        {formatClockTime(entry.startTime)} - {formatClockTime(entry.endTime)}
                      </p>
                    </div>
                    <div className="entry-meta">
                      <strong>{formatDuration(entry.durationSeconds)}</strong>
                      <button
                        className="icon-button small-icon-button"
                        type="button"
                        aria-label={`${entry.title} Zeiten bearbeiten`}
                        title="Zeiten bearbeiten"
                        disabled={isDayClosed}
                        onClick={() => startEditing(entry)}
                      >
                        <PencilIcon className="icon" />
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state compact">
          <p>Gestoppte Timer erscheinen hier.</p>
        </div>
      )}
    </section>
  );
}
