import { FormEvent, useEffect, useState } from "react";
import type { TimerDraft, TimerTemplate } from "../models";

const emptyDraft: TimerDraft = {
  title: "",
  description: "",
};

interface TimerFormProps {
  editingTimer: TimerTemplate | null;
  disabled: boolean;
  onSave: (draft: TimerDraft) => void;
  onCancelEdit: () => void;
}

export function TimerForm({ editingTimer, disabled, onSave, onCancelEdit }: TimerFormProps) {
  const [draft, setDraft] = useState<TimerDraft>(emptyDraft);

  useEffect(() => {
    if (editingTimer) {
      setDraft({
        title: editingTimer.title,
        description: editingTimer.description ?? "",
      });
    } else {
      setDraft(emptyDraft);
    }
  }, [editingTimer]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const title = draft.title.trim();
    const description = draft.description?.trim();

    if (!title || disabled) {
      return;
    }

    onSave({ title, description });
    setDraft(emptyDraft);
  }

  return (
    <form className="timer-form" onSubmit={handleSubmit}>
      <label>
        Titel
        <input
          type="text"
          value={draft.title}
          placeholder="z. B. Kundenprojekt"
          disabled={disabled}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
        />
      </label>
      <label>
        Beschreibung
        <textarea
          value={draft.description}
          placeholder="Optional"
          rows={2}
          disabled={disabled}
          onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
        />
      </label>
      <div className="form-actions">
        {editingTimer ? (
          <button className="button secondary" type="button" onClick={onCancelEdit}>
            Abbrechen
          </button>
        ) : null}
        <button className="button primary" type="submit" disabled={disabled || !draft.title.trim()}>
          Speichern
        </button>
      </div>
    </form>
  );
}
