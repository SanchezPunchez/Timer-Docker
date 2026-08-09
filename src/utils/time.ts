import type { ActiveTimer, DateKey, DayTimer, TimeEntry } from "../models";

export function getDateKey(date = new Date()): DateKey {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function getDurationSeconds(startTime: string, endTime = new Date()): number {
  const start = new Date(startTime).getTime();
  const end = endTime.getTime();

  return Math.max(0, Math.round((end - start) / 1000));
}

export function getActiveDurationSeconds(activeTimer: ActiveTimer, endTime = new Date()): number {
  if (activeTimer.isPaused || !activeTimer.lastStartedAt) {
    return activeTimer.elapsedBeforePauseSeconds;
  }

  return activeTimer.elapsedBeforePauseSeconds + getDurationSeconds(activeTimer.lastStartedAt, endTime);
}

export function getDayTimerWorkSeconds(dayTimer: DayTimer | null | undefined, endTime = new Date()): number {
  if (!dayTimer) {
    return 0;
  }

  if (!dayTimer.isRunning || dayTimer.isPaused || !dayTimer.lastStartedAt) {
    return dayTimer.elapsedWorkSeconds;
  }

  return dayTimer.elapsedWorkSeconds + getDurationSeconds(dayTimer.lastStartedAt, endTime);
}

export function getDayTimerPauseSeconds(dayTimer: DayTimer | null | undefined, endTime = new Date()): number {
  if (!dayTimer) {
    return 0;
  }

  if (!dayTimer.isRunning || !dayTimer.isPaused || !dayTimer.pauseStartedAt) {
    return dayTimer.elapsedPauseSeconds;
  }

  return dayTimer.elapsedPauseSeconds + getDurationSeconds(dayTimer.pauseStartedAt, endTime);
}

export function formatDuration(totalSeconds: number): string {
  const normalizedSeconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(normalizedSeconds / 3600);
  const minutes = Math.floor((normalizedSeconds % 3600) / 60);
  const seconds = normalizedSeconds % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatClockTime(isoDate: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoDate));
}

export function formatTimeInput(isoDate: string): string {
  const date = new Date(isoDate);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

export function setTimeOnDate(dateKey: DateKey, timeValue: string): string {
  const [hours = "0", minutes = "0"] = timeValue.split(":");
  const date = new Date(`${dateKey}T00:00:00`);
  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toISOString();
}

export function addDays(dateKey: DateKey, days: number): DateKey {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() + days);

  return getDateKey(date);
}

export function formatReadableDate(dateKey: DateKey): string {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${dateKey}T12:00:00`));
}

export function getEntriesForDate(entries: TimeEntry[], dateKey: DateKey): TimeEntry[] {
  return entries
    .filter((entry) => entry.date === dateKey)
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
}

export function getActiveDurationForDate(activeTimer: ActiveTimer | null, dateKey: DateKey): number {
  if (!activeTimer || getDateKey(new Date(activeTimer.startTime)) !== dateKey) {
    return 0;
  }

  return getActiveDurationSeconds(activeTimer);
}

export function sumEntries(entries: TimeEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.durationSeconds, 0);
}

export function sumEntriesByTimer(entries: TimeEntry[]): Record<string, number> {
  return entries.reduce<Record<string, number>>((sums, entry) => {
    sums[entry.timerId] = (sums[entry.timerId] ?? 0) + entry.durationSeconds;
    return sums;
  }, {});
}
