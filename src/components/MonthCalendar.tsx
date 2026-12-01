import { useEffect, useMemo, useRef, useState } from "react";
import type { AppData, DateKey } from "../models";
import {
  addDays,
  formatDuration,
  formatReadableDate,
  getActiveDurationForDate,
  getDateKey,
  getDayTimerWorkSeconds,
} from "../utils/time";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";

interface MonthCalendarProps {
  data: AppData;
  selectedDateKey: DateKey;
  todayKey: DateKey;
  now: number;
  onSelectDate: (dateKey: DateKey) => void;
  onClose: () => void;
}

const monthFormatter = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });
const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

export function MonthCalendar({ data, selectedDateKey, todayKey, now, onSelectDate, onClose }: MonthCalendarProps) {
  const [month, setMonth] = useState(() => new Date(`${selectedDateKey.slice(0, 7)}-01T12:00:00`));
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstDateKey = getDateKey(month);
  const monthKey = firstDateKey.slice(0, 7);
  const endTime = new Date(now);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const days = useMemo(() => {
    const lastDay = new Date(month);
    lastDay.setMonth(lastDay.getMonth() + 1, 0);

    return Array.from({ length: lastDay.getDate() }, (_, offset) => {
      const dateKey = addDays(firstDateKey, offset);
      return { dateKey, label: formatReadableDate(dateKey), day: offset + 1 };
    });
  }, [firstDateKey, month]);
  const dayTimers = useMemo(
    () => new Map(data.dayTimers.map((timer) => [timer.date, timer])),
    [data.dayTimers]
  );
  const projectTotals = useMemo(() => {
    const totals = new Map<DateKey, number>();
    for (const entry of data.entries) {
      if (entry.date.slice(0, 7) === monthKey) {
        totals.set(entry.date, (totals.get(entry.date) ?? 0) + entry.durationSeconds);
      }
    }
    return totals;
  }, [data.entries, monthKey]);

  function changeMonth(offset: number) {
    setMonth((current) => {
      const next = new Date(current);
      next.setMonth(next.getMonth() + offset);
      return next;
    });
  }

  const firstWeekday = (month.getDay() + 6) % 7;
  const activeDateKey = data.activeTimer && getDateKey(new Date(data.activeTimer.startTime));

  return (
    <dialog
      className="month-calendar"
      id="month-calendar"
      aria-labelledby="month-calendar-title"
      ref={dialogRef}
      onClose={onClose}
    >
      <div className="month-calendar-heading">
        <h2 id="month-calendar-title">Monatsübersicht</h2>
        <button className="icon-button" type="button" aria-label="Monatsübersicht schließen"
          onClick={() => dialogRef.current?.close()}>
          <CloseIcon className="icon" />
        </button>
      </div>

      <div className="month-calendar-navigation">
        <button className="icon-button" type="button" aria-label="Vorheriger Monat" onClick={() => changeMonth(-1)}>
          <ChevronLeftIcon className="icon" />
        </button>
        <h3 aria-live="polite">{monthFormatter.format(month)}</h3>
        <button className="icon-button" type="button" aria-label="Nächster Monat"
          disabled={monthKey >= todayKey.slice(0, 7)} onClick={() => changeMonth(1)}>
          <ChevronRightIcon className="icon" />
        </button>
      </div>

      <div className="month-calendar-grid">
        {weekdays.map((day) => <span className="month-calendar-weekday" key={day}>{day}</span>)}
        {Array.from({ length: firstWeekday }, (_, index) => <div key={index} aria-hidden="true" />)}
        {days.map(({ dateKey, label, day }) => {
          const dayTimer = dayTimers.get(dateKey);
          const projectSeconds = projectTotals.get(dateKey);
          const hasTimes = Boolean(dayTimer || projectSeconds !== undefined || dateKey === activeDateKey);
          const workTotal = hasTimes ? formatDuration(getDayTimerWorkSeconds(dayTimer, endTime)) : null;
          const projectTotal = hasTimes
            ? formatDuration((projectSeconds ?? 0) + getActiveDurationForDate(data.activeTimer, dateKey, endTime))
            : null;
          const selected = dateKey === selectedDateKey;

          return (
            <button
              className={`month-calendar-day${selected ? " selected" : ""}`}
              type="button"
              key={dateKey}
              disabled={dateKey > todayKey}
              aria-current={dateKey === todayKey ? "date" : undefined}
              aria-label={`${label}${selected ? ", ausgewählter Tag" : ""}${hasTimes ? `, Tageszeit ${workTotal}, Projektzeit ${projectTotal}` : ""}`}
              onClick={() => {
                onSelectDate(dateKey);
                dialogRef.current?.close();
              }}
            >
              <span className="month-calendar-day-number">{day}</span>
              {hasTimes ? (
                <span className="month-calendar-totals">
                  <span><span className="month-calendar-total-label">Tag</span><strong>{workTotal}</strong></span>
                  <span><span className="month-calendar-total-label">Projekt</span><strong>{projectTotal}</strong></span>
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </dialog>
  );
}
