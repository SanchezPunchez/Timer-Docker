import type { AppData, TimeEntry } from "../models";
import { createId } from "./id";
import { addDays, getDateKey, getDurationSeconds, setTimeOnDate } from "./time";

export function finishProjectTimer(data: AppData, endTime = new Date()): AppData {
  const timer = data.activeTimer;
  if (!timer) {
    return data;
  }

  const entries = [...data.entries];
  const date = getDateKey(new Date(timer.startTime));
  const runningSince = timer.isPaused ? null : timer.lastStartedAt;

  const appendEntry = (startTime: string, endTime: string, durationSeconds: number) => {
    if (durationSeconds > 0) {
      entries.push({
        id: createId("entry"),
        timerId: timer.timerId,
        title: timer.title.trim(),
        description: timer.description?.trim() || undefined,
        startTime,
        endTime,
        durationSeconds,
        date,
      });
    }
  };

  // Older versions kept completed runs in the active timer as a single elapsed value.
  appendEntry(timer.startTime, runningSince ?? endTime.toISOString(), timer.elapsedBeforePauseSeconds);

  if (runningSince) {
    appendEntry(runningSince, endTime.toISOString(), getDurationSeconds(runningSince, endTime));
  }

  return { ...data, entries, activeTimer: null };
}

export function editProjectInterval(entry: TimeEntry, startValue: string, endValue: string) {
  if (!startValue || !endValue) {
    return null;
  }

  const start = startValue.length === 5 ? `${startValue}:00` : startValue;
  const end = endValue.length === 5 ? `${endValue}:00` : endValue;
  const startTime = start === formatProjectTime(entry.startTime)
    ? entry.startTime
    : setTimeOnDate(entry.date, start);
  let endTime = end === formatProjectTime(entry.endTime)
    ? entry.endTime
    : setTimeOnDate(entry.date, end);

  if (end === "00:00:00" && new Date(endTime) < new Date(startTime)) {
    endTime = setTimeOnDate(addDays(entry.date, 1), end);
  }

  if (startTime === entry.startTime && endTime === entry.endTime) {
    return { startTime, endTime, durationSeconds: entry.durationSeconds };
  }

  const durationSeconds = getDurationSeconds(startTime, new Date(endTime));
  return durationSeconds > 0 ? { startTime, endTime, durationSeconds } : null;
}

export function formatProjectTime(isoDate: string): string {
  const date = new Date(isoDate);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}
