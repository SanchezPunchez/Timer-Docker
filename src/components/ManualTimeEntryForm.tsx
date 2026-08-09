import { useEffect, useId, useState, type FormEvent } from "react";
import type { ManualTimeEntryDraft, TimerTemplate } from "../models";
import { getDurationSeconds, setTimeOnDate } from "../utils/time";
import { PlusIcon } from "./icons";

interface ManualTimeEntryFormProps {
  dateKey: string;
  timers: TimerTemplate[];
  disabled: boolean;
  onAdd: (draft: ManualTimeEntryDraft) => void;
}

export function ManualTimeEntryForm({ dateKey, timers, disabled, onAdd }: ManualTimeEntryFormProps) {
  const projectSuggestionsId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startValue, setStartValue] = useState("");
  const [endValue, setEndValue] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setIsOpen(false);
    setTitle("");
    setDescription("");
    setStartValue("");
    setEndValue("");
    setError("");
  }, [dateKey]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedTitle = title.trim();

    if (!normalizedTitle || !startValue || !endValue) {
      setError("Bitte Bezeichnung, Start und Ende angeben.");
      return;
    }

    const startTime = setTimeOnDate(dateKey, startValue);
    const endTime = setTimeOnDate(dateKey, endValue);

    if (getDurationSeconds(startTime, new Date(endTime)) <= 0) {
      setError("Die Endzeit muss nach der Startzeit liegen.");
      return;
    }

    onAdd({ title: normalizedTitle, description: description.trim() || undefined, startTime, endTime });
    setTitle("");
    setDescription("");
    setStartValue("");
    setEndValue("");
    setError("");
  }

  if (!isOpen) {
    return (
      <button className="button secondary add-time-button" type="button" disabled={disabled} onClick={() => setIsOpen(true)}>
        <PlusIcon className="icon" />
        Zeit nachtragen
      </button>
    );
  }

  return (
    <form className="manual-entry-form" onSubmit={handleSubmit}>
      <label className="manual-project-field">
        Projekt oder Bezeichnung
        <input
          type="text"
          list={projectSuggestionsId}
          value={title}
          placeholder="Projekt wählen oder frei eingeben"
          disabled={disabled}
          onChange={(event) => setTitle(event.target.value)}
        />
        <datalist id={projectSuggestionsId}>
          {timers
            .filter((timer) => timer.title.trim())
            .map((timer) => (
              <option key={timer.id} value={timer.title} />
            ))}
        </datalist>
      </label>

      <label className="manual-description-field">
        Tätigkeit
        <input
          type="text"
          value={description}
          placeholder="Was wurde gemacht?"
          disabled={disabled}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>

      <label>
        Start
        <input type="time" value={startValue} disabled={disabled} onChange={(event) => setStartValue(event.target.value)} />
      </label>

      <label>
        Ende
        <input type="time" value={endValue} disabled={disabled} onChange={(event) => setEndValue(event.target.value)} />
      </label>

      <div className="manual-entry-actions">
        <button className="button ghost" type="button" onClick={() => setIsOpen(false)}>
          Abbrechen
        </button>
        <button className="button primary" type="submit" disabled={disabled}>
          Eintragen
        </button>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
    </form>
  );
}
