import type { ActiveTimer, AppData, DayTimer } from "./models";

const STORAGE_KEY = "arbeitszeit-timer-data-v1";
const API_DATA_URL = "/api/data";

export const emptyAppData: AppData = {
  timers: [],
  entries: [],
  closedDays: [],
  dayTimers: [],
  dayNotes: [],
  activeTimer: null,
};

function normalizeActiveTimer(activeTimer: Partial<ActiveTimer> | null | undefined): ActiveTimer | null {
  if (!activeTimer?.timerId || !activeTimer.title || !activeTimer.startTime) {
    return null;
  }

  return {
    timerId: activeTimer.timerId,
    title: activeTimer.title,
    description: typeof activeTimer.description === "string" ? activeTimer.description : undefined,
    startTime: activeTimer.startTime,
    elapsedBeforePauseSeconds: activeTimer.elapsedBeforePauseSeconds ?? 0,
    lastStartedAt:
      typeof activeTimer.lastStartedAt === "string"
        ? activeTimer.lastStartedAt
        : activeTimer.isPaused
          ? null
          : activeTimer.startTime,
    isPaused: activeTimer.isPaused ?? false,
  };
}

function normalizeDayTimers(dayTimers: unknown): DayTimer[] {
  if (!Array.isArray(dayTimers)) {
    return [];
  }

  return dayTimers
    .filter((timer): timer is Partial<DayTimer> => typeof timer === "object" && timer !== null)
    .filter((timer) => typeof timer.date === "string")
    .map((timer) => ({
      date: timer.date ?? "",
      startTime: typeof timer.startTime === "string" ? timer.startTime : null,
      endTime: typeof timer.endTime === "string" ? timer.endTime : null,
      elapsedWorkSeconds: timer.elapsedWorkSeconds ?? 0,
      elapsedPauseSeconds: timer.elapsedPauseSeconds ?? 0,
      segments: Array.isArray(timer.segments) ? timer.segments : [],
      lastStartedAt: typeof timer.lastStartedAt === "string" ? timer.lastStartedAt : null,
      pauseStartedAt: typeof timer.pauseStartedAt === "string" ? timer.pauseStartedAt : null,
      isRunning: timer.isRunning ?? false,
      isPaused: timer.isPaused ?? false,
      updatedAt: typeof timer.updatedAt === "string" ? timer.updatedAt : new Date().toISOString(),
    }));
}

function normalizeDayNotes(dayNotes: unknown): AppData["dayNotes"] {
  if (!Array.isArray(dayNotes)) {
    return [];
  }

  return dayNotes
    .filter(
      (note): note is Partial<AppData["dayNotes"][number]> =>
        typeof note === "object" && note !== null
    )
    .filter((note) => typeof note.date === "string" && typeof note.content === "string")
    .map((note) => ({
      date: note.date ?? "",
      content: note.content ?? "",
      updatedAt: typeof note.updatedAt === "string" ? note.updatedAt : new Date().toISOString(),
    }));
}

export function normalizeAppData(data: Partial<AppData>): AppData {
  return {
    timers: Array.isArray(data.timers) ? data.timers : [],
    entries: Array.isArray(data.entries) ? data.entries : [],
    closedDays: Array.isArray(data.closedDays) ? data.closedDays : [],
    dayTimers: normalizeDayTimers(data.dayTimers),
    dayNotes: normalizeDayNotes(data.dayNotes),
    activeTimer: normalizeActiveTimer(data.activeTimer),
  };
}

export function loadCachedAppData(): AppData {
  const raw = localStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return emptyAppData;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<AppData>;
    return normalizeAppData(parsed);
  } catch {
    return emptyAppData;
  }
}

function cacheAppData(data: AppData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function hasStoredData(data: AppData): boolean {
  return (
    data.timers.length > 0 ||
    data.entries.length > 0 ||
    data.closedDays.length > 0 ||
    data.dayTimers.length > 0 ||
    data.dayNotes.length > 0 ||
    data.activeTimer !== null
  );
}

export async function loadAppData(): Promise<AppData> {
  const cachedData = loadCachedAppData();

  try {
    const response = await fetch(API_DATA_URL, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Backend antwortet mit ${response.status}`);
    }

    const data = normalizeAppData((await response.json()) as Partial<AppData>);

    if (!hasStoredData(data) && hasStoredData(cachedData)) {
      await saveAppData(cachedData);
      return cachedData;
    }

    cacheAppData(data);
    return data;
  } catch (error) {
    console.warn("Backend nicht erreichbar, nutze lokalen Cache.", error);
    return cachedData;
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  cacheAppData(data);

  try {
    const response = await fetch(API_DATA_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error(`Backend antwortet mit ${response.status}`);
    }
  } catch (error) {
    console.warn("Backend konnte Daten nicht speichern. Lokaler Cache wurde aktualisiert.", error);
  }
}
