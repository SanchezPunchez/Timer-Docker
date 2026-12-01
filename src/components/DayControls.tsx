import type { DateKey } from "../models";
import { formatReadableDate } from "../utils/time";
import { ChevronLeftIcon, ChevronRightIcon, MoonIcon, SunIcon } from "./icons";

interface DayControlsProps {
  dateKey: DateKey;
  isSelectedToday: boolean;
  isDayClosed: boolean;
  canGoNext: boolean;
  isCalendarOpen: boolean;
  theme: "light" | "dark";
  currentTime: string;
  closedAt?: string;
  onPreviousDay: () => void;
  onNextDay: () => void;
  onToday: () => void;
  onOpenCalendar: () => void;
  onCloseDay: () => void;
  onReopenDay: () => void;
  onToggleTheme: () => void;
}

export function DayControls({
  dateKey,
  isSelectedToday,
  isDayClosed,
  canGoNext,
  isCalendarOpen,
  theme,
  currentTime,
  closedAt,
  onPreviousDay,
  onNextDay,
  onToday,
  onOpenCalendar,
  onCloseDay,
  onReopenDay,
  onToggleTheme,
}: DayControlsProps) {
  return (
    <header className="window-header" aria-label="Arbeitszeit Timer">
      <div className="window-title-row">
        <div className="app-title">
          <p className="eyebrow">Arbeitszeit</p>
          <h1>Timer</h1>
        </div>

        <div className="window-actions">
          <time className="current-clock" dateTime={new Date().toISOString()}>
            {currentTime}
          </time>
          <button
            className="icon-button"
            type="button"
            aria-label={theme === "dark" ? "Hellen Modus aktivieren" : "Dunklen Modus aktivieren"}
            title={theme === "dark" ? "Heller Modus" : "Dunkler Modus"}
            onClick={onToggleTheme}
          >
            {theme === "dark" ? <SunIcon className="icon" /> : <MoonIcon className="icon" />}
          </button>
        </div>
      </div>

      <div className="date-toolbar">
        <button className="icon-button" type="button" aria-label="Vorheriger Tag" onClick={onPreviousDay}>
          <ChevronLeftIcon className="icon" />
        </button>

        <div className="selected-date">
          <strong>{isSelectedToday ? "Heute" : "Ausgewählter Tag"}</strong>
          <span>{formatReadableDate(dateKey)}</span>
        </div>

        {!isSelectedToday ? (
          <button className="button secondary compact-button today-button" type="button" onClick={onToday}>
            Heute
          </button>
        ) : null}

        <button
          className="icon-button"
          type="button"
          aria-label="Nächster Tag"
          disabled={!canGoNext}
          onClick={onNextDay}
        >
          <ChevronRightIcon className="icon" />
        </button>

        <button
          className="button secondary compact-button calendar-button"
          type="button"
          aria-haspopup="dialog"
          aria-controls={isCalendarOpen ? "month-calendar" : undefined}
          onClick={onOpenCalendar}
        >
          Monatsübersicht
        </button>

        <div className="day-state-actions">
          {isDayClosed && closedAt ? (
            <span className="status-pill neutral">
              Abgeschlossen {new Date(closedAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
            </span>
          ) : (
            <span className="status-pill open">Tag offen</span>
          )}

          {isDayClosed ? (
            <button className="button secondary compact-button" type="button" onClick={onReopenDay}>
              Wieder öffnen
            </button>
          ) : (
            <button className="button secondary compact-button" type="button" onClick={onCloseDay}>
              Tag abschließen
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
