import { useEffect, useState } from "react";

interface DayNotesPanelProps {
  dateKey: string;
  content: string;
  canEdit: boolean;
  onSave: (content: string) => void;
}

export function DayNotesPanel({ dateKey, content, canEdit, onSave }: DayNotesPanelProps) {
  const [draft, setDraft] = useState(content);
  const isDirty = draft !== content;

  useEffect(() => {
    setDraft(content);
  }, [content, dateKey]);

  function saveNotes() {
    if (!canEdit || !isDirty) {
      return;
    }

    onSave(draft);
  }

  return (
    <section className="workspace-section day-notes-panel" aria-labelledby="day-notes-title">
      <div className="section-heading day-notes-heading">
        <div>
          <p className="eyebrow">Tagesnotizen</p>
          <h2 id="day-notes-title">Notizen</h2>
        </div>
        <span className={isDirty ? "note-status unsaved" : "note-status"}>
          {isDirty ? "Nicht gespeichert" : content ? "Gespeichert" : "Leer"}
        </span>
      </div>

      <label className="day-notes-field" htmlFor="day-notes-textarea">
        Notizen für den ausgewählten Tag
        <textarea
          id="day-notes-textarea"
          rows={7}
          value={draft}
          disabled={!canEdit}
          placeholder="Besprechungen, offene Punkte oder sonstige Notizen …"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
              event.preventDefault();
              saveNotes();
            }
          }}
        />
      </label>

      <div className="day-notes-actions">
        {!canEdit ? <span className="muted">Zum Bearbeiten den Tag wieder öffnen.</span> : <span />}
        <button className="button primary" type="button" disabled={!canEdit || !isDirty} onClick={saveNotes}>
          Notizen speichern
        </button>
      </div>
    </section>
  );
}
