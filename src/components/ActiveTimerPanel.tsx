import type { ActiveTimer } from "../models";
import { formatDuration, getActiveDurationSeconds } from "../utils/time";
import { PauseIcon, PlayIcon, StopIcon } from "./icons";

interface ActiveTimerPanelProps {
  activeTimer: ActiveTimer | null;
  isDayClosed: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export function ActiveTimerPanel({
  activeTimer,
  isDayClosed,
  onPause,
  onResume,
  onStop,
}: ActiveTimerPanelProps) {
  return (
    <section className="workspace-section active-panel" aria-labelledby="active-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Aktiver Timer</p>
          <h2 id="active-title">Jetzt laufend</h2>
        </div>
      </div>

      {activeTimer ? (
        <div className="active-content">
          <div>
            <p className="active-label">{activeTimer.title}</p>
            <p className="active-time">{formatDuration(getActiveDurationSeconds(activeTimer))}</p>
            <p className="muted">
              {activeTimer.isPaused ? "Pausiert" : "Läuft"} seit{" "}
              {new Date(activeTimer.startTime).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <div className="active-actions">
            {activeTimer.isPaused ? (
              <button className="button success" type="button" onClick={onResume} disabled={isDayClosed}>
                <PlayIcon className="button-icon" />
                Weiter
              </button>
            ) : (
              <button className="button secondary" type="button" onClick={onPause} disabled={isDayClosed}>
                <PauseIcon className="button-icon" />
                Pause
              </button>
            )}
            <button className="button danger" type="button" onClick={onStop} disabled={isDayClosed}>
              <StopIcon className="button-icon" />
              Stoppen
            </button>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <p>Kein Timer läuft gerade.</p>
          <span>Starte eine Vorlage, um einen Zeiteintrag zu erfassen.</span>
        </div>
      )}
    </section>
  );
}
