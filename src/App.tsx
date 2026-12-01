import { useEffect, useMemo, useRef, useState } from "react";
import { DayControls } from "./components/DayControls";
import { DayNotesPanel } from "./components/DayNotesPanel";
import { DaySummary } from "./components/DaySummary";
import { DayTimerPanel } from "./components/DayTimerPanel";
import { MonthCalendar } from "./components/MonthCalendar";
import { TimerTemplates } from "./components/TimerTemplates";
import type {
  AppData,
  DayTimer,
  DayTimerSegment,
  DayTimerSegmentDraft,
  ManualTimeEntryDraft,
  ProjectEntryDraft,
  TimerDraft,
  TimerTemplate,
} from "./models";
import { emptyAppData, loadAppData, loadCachedAppData, saveAppData } from "./storage";
import { createId } from "./utils/id";
import { finishProjectTimer } from "./utils/projectTime";
import {
  getActiveDurationForDate,
  addDays,
  getDateKey,
  getDayTimerPauseSeconds,
  getDayTimerWorkSeconds,
  getDurationSeconds,
  getEntriesForDate,
  sumEntries,
} from "./utils/time";

const THEME_STORAGE_KEY = "arbeitszeit-timer-theme";
type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") {
    return "light";
  }

  const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);

  if (storedTheme === "light" || storedTheme === "dark") {
    return storedTheme;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function App() {
  const [data, setData] = useState<AppData>(() => {
    if (typeof localStorage === "undefined") {
      return emptyAppData;
    }

    return loadCachedAppData();
  });
  const [editingTimer, setEditingTimer] = useState<TimerTemplate | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState(() => getDateKey());
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [hasLoadedBackendData, setHasLoadedBackendData] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());
  const lastKnownDateKey = useRef(getDateKey());

  const todayKey = getDateKey();
  const isSelectedToday = selectedDateKey === todayKey;
  const closedDay = data.closedDays.find((day) => day.date === selectedDateKey);
  const selectedDayTimer = data.dayTimers.find((timer) => timer.date === selectedDateKey) ?? null;
  const selectedDayNote = data.dayNotes.find((note) => note.date === selectedDateKey) ?? null;
  const isDayClosed = Boolean(closedDay);
  const canRunTimers = isSelectedToday && !isDayClosed;

  useEffect(() => {
    let isCancelled = false;

    loadAppData().then((loadedData) => {
      if (!isCancelled) {
        const currentDateKey = getDateKey();
        const rolledData = rollTimersForwardToDate(loadedData, currentDateKey);
        setData(rolledData.activeTimer?.isPaused ? finishProjectTimer(rolledData) : rolledData);
        lastKnownDateKey.current = currentDateKey;
        setHasLoadedBackendData(true);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hasLoadedBackendData) {
      void saveAppData(data);
    }
  }, [data, hasLoadedBackendData]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);

    const themeColor = theme === "dark" ? "#111827" : "#f4f6f8";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
  }, [theme]);

  useEffect(() => {
    const currentDateKey = getDateKey(new Date(now));
    const previousDateKey = lastKnownDateKey.current;

    if (currentDateKey === previousDateKey) {
      return;
    }

    setData((current) => rollTimersForwardToDate(current, currentDateKey));
    setSelectedDateKey((current) => (current === previousDateKey ? currentDateKey : current));
    lastKnownDateKey.current = currentDateKey;
  }, [now]);

  const selectedEntries = useMemo(
    () => getEntriesForDate(data.entries, selectedDateKey),
    [data.entries, selectedDateKey]
  );
  const activeSecondsForSelectedDay = useMemo(
    () => getActiveDurationForDate(data.activeTimer, selectedDateKey, new Date(now)),
    [data.activeTimer, selectedDateKey, now]
  );
  const totalSecondsForSelectedDay = useMemo(
    () => sumEntries(selectedEntries) + activeSecondsForSelectedDay,
    [activeSecondsForSelectedDay, selectedEntries]
  );

  function updateDayTimer(currentData: AppData, nextTimer: DayTimer): AppData {
    const existingTimer = currentData.dayTimers.some((timer) => timer.date === nextTimer.date);

    return {
      ...currentData,
      dayTimers: existingTimer
        ? currentData.dayTimers.map((timer) => (timer.date === nextTimer.date ? nextTimer : timer))
        : [...currentData.dayTimers, nextTimer],
    };
  }

  function updateDayTimerSegments(
    dayTimer: DayTimer,
    segments: DayTimerSegment[],
    elapsedWorkSeconds: number,
    elapsedPauseSeconds: number
  ): DayTimer {
    const possibleStarts = [
      ...segments.map((segment) => segment.startTime),
      dayTimer.lastStartedAt,
      dayTimer.pauseStartedAt,
    ].filter((value): value is string => Boolean(value));
    const sortedEnds = segments.map((segment) => segment.endTime).sort();

    return {
      ...dayTimer,
      segments,
      startTime: possibleStarts.sort()[0] ?? null,
      endTime: dayTimer.isRunning ? null : sortedEnds[sortedEnds.length - 1] ?? null,
      elapsedWorkSeconds: Math.max(0, elapsedWorkSeconds),
      elapsedPauseSeconds: Math.max(0, elapsedPauseSeconds),
      updatedAt: new Date().toISOString(),
    };
  }

  function appendDayTimerSegment(
    dayTimer: DayTimer,
    type: "work" | "pause",
    startTime: string | null,
    endTime: Date
  ): DayTimer {
    if (!startTime) {
      return dayTimer;
    }

    const durationSeconds = getDurationSeconds(startTime, endTime);

    if (durationSeconds <= 0) {
      return dayTimer;
    }

    return {
      ...dayTimer,
      segments: [
        ...dayTimer.segments,
        {
          id: createId("day-segment"),
          type,
          startTime,
          endTime: endTime.toISOString(),
          durationSeconds,
        },
      ],
    };
  }

  function persistRunningDayTimer(currentData: AppData, endTime = new Date()): AppData {
    const dayTimer = currentData.dayTimers.find((timer) => timer.date === todayKey);

    if (!dayTimer?.isRunning) {
      return currentData;
    }

    const endIso = endTime.toISOString();
    const timerWithFinalSegment = appendDayTimerSegment(
      dayTimer,
      dayTimer.isPaused ? "pause" : "work",
      dayTimer.isPaused ? dayTimer.pauseStartedAt : dayTimer.lastStartedAt,
      endTime
    );

    return updateDayTimer(currentData, {
      ...timerWithFinalSegment,
      endTime: endIso,
      elapsedWorkSeconds: getDayTimerWorkSeconds(dayTimer, endTime),
      elapsedPauseSeconds: getDayTimerPauseSeconds(dayTimer, endTime),
      lastStartedAt: null,
      pauseStartedAt: null,
      isRunning: false,
      isPaused: false,
      updatedAt: endIso,
    });
  }

  function getRolloverStartDate(currentData: AppData): string | null {
    const activeTimerDate = currentData.activeTimer
      ? getDateKey(new Date(currentData.activeTimer.startTime))
      : null;
    const runningDayTimerDate = currentData.dayTimers
      .filter((timer) => timer.isRunning)
      .map((timer) => timer.date)
      .sort()[0];

    if (activeTimerDate && runningDayTimerDate) {
      return activeTimerDate < runningDayTimerDate ? activeTimerDate : runningDayTimerDate;
    }

    return activeTimerDate ?? runningDayTimerDate ?? null;
  }

  function rollTimersForwardOneDay(currentData: AppData, nextDateKey: string): AppData {
    const boundary = new Date(`${nextDateKey}T00:00:00`);
    const boundaryIso = boundary.toISOString();
    const previousDateKey = addDays(nextDateKey, -1);
    let nextData = currentData;

    if (nextData.activeTimer && getDateKey(new Date(nextData.activeTimer.startTime)) < nextDateKey) {
      nextData = finishProjectTimer(nextData, boundary);
    }

    const previousDayTimer = nextData.dayTimers.find((timer) => timer.date === previousDateKey);

    if (!previousDayTimer?.isRunning) {
      return nextData;
    }

    const timerWithFinalSegment = appendDayTimerSegment(
      previousDayTimer,
      previousDayTimer.isPaused ? "pause" : "work",
      previousDayTimer.isPaused ? previousDayTimer.pauseStartedAt : previousDayTimer.lastStartedAt,
      boundary
    );

    nextData = updateDayTimer(nextData, {
      ...timerWithFinalSegment,
      endTime: boundaryIso,
      elapsedWorkSeconds: getDayTimerWorkSeconds(previousDayTimer, boundary),
      elapsedPauseSeconds: getDayTimerPauseSeconds(previousDayTimer, boundary),
      lastStartedAt: null,
      pauseStartedAt: null,
      isRunning: false,
      isPaused: false,
      updatedAt: boundaryIso,
    });

    return updateDayTimer(nextData, {
      date: nextDateKey,
      startTime: boundaryIso,
      endTime: null,
      elapsedWorkSeconds: 0,
      elapsedPauseSeconds: 0,
      segments: [],
      lastStartedAt: previousDayTimer.isPaused ? null : boundaryIso,
      pauseStartedAt: previousDayTimer.isPaused ? boundaryIso : null,
      isRunning: true,
      isPaused: previousDayTimer.isPaused,
      updatedAt: boundaryIso,
    });
  }

  function rollTimersForwardToDate(currentData: AppData, targetDateKey: string): AppData {
    let nextData = currentData;
    let rolloverDateKey = getRolloverStartDate(nextData);
    let guard = 0;

    while (rolloverDateKey && rolloverDateKey < targetDateKey && guard < 370) {
      nextData = rollTimersForwardOneDay(nextData, addDays(rolloverDateKey, 1));
      rolloverDateKey = getRolloverStartDate(nextData);
      guard += 1;
    }

    return nextData;
  }

  function ensureDayTimerIsRunning(currentData: AppData, startTime = new Date()): AppData {
    const existingTimer = currentData.dayTimers.find((timer) => timer.date === todayKey);
    const nowIso = startTime.toISOString();

    if (existingTimer?.isRunning && !existingTimer.isPaused) {
      return currentData;
    }

    if (existingTimer) {
      const timerWithPauseSegment =
        existingTimer.isRunning && existingTimer.isPaused
          ? appendDayTimerSegment(existingTimer, "pause", existingTimer.pauseStartedAt, startTime)
          : existingTimer;

      return updateDayTimer(currentData, {
        ...timerWithPauseSegment,
        startTime: timerWithPauseSegment.startTime ?? nowIso,
        endTime: null,
        elapsedPauseSeconds: getDayTimerPauseSeconds(timerWithPauseSegment, startTime),
        lastStartedAt: nowIso,
        pauseStartedAt: null,
        isRunning: true,
        isPaused: false,
        updatedAt: nowIso,
      });
    }

    return updateDayTimer(currentData, {
      date: todayKey,
      startTime: nowIso,
      endTime: null,
      elapsedWorkSeconds: 0,
      elapsedPauseSeconds: 0,
      segments: [],
      lastStartedAt: nowIso,
      pauseStartedAt: null,
      isRunning: true,
      isPaused: false,
      updatedAt: nowIso,
    });
  }

  function handleSaveTimer(draft: TimerDraft) {
    if (isDayClosed || !editingTimer) {
      return;
    }

    setData((current) => {
      const nowIso = new Date().toISOString();

      return {
        ...current,
        activeTimer:
          current.activeTimer?.timerId === editingTimer.id
            ? { ...current.activeTimer, title: draft.title, description: draft.description }
            : current.activeTimer,
        entries: current.entries.map((entry) =>
          entry.timerId === editingTimer.id ? { ...entry, title: draft.title } : entry
        ),
        timers: current.timers.map((timer) =>
          timer.id === editingTimer.id
            ? {
                ...timer,
                title: draft.title,
                description: draft.description,
                updatedAt: nowIso,
              }
            : timer
        ),
      };
    });
    setEditingTimer(null);
  }

  function handleAddTimer() {
    if (isDayClosed || editingTimer) {
      return;
    }

    const nowIso = new Date().toISOString();
    const newTimer: TimerTemplate = {
      id: createId("timer"),
      title: "",
      description: "",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setData((current) => ({ ...current, timers: [...current.timers, newTimer] }));
    setEditingTimer(newTimer);
  }

  function handleCancelTimerEdit() {
    if (editingTimer && !editingTimer.title.trim()) {
      setData((current) => ({
        ...current,
        timers: current.timers.filter((timer) => timer.id !== editingTimer.id),
      }));
    }

    setEditingTimer(null);
  }

  function handleDeleteTimer(timerId: string) {
    const timer = data.timers.find((item) => item.id === timerId);
    if (
      isDayClosed ||
      data.activeTimer?.timerId === timerId ||
      (timer && data.activeTimer?.title.trim().toLocaleLowerCase("de") === timer.title.trim().toLocaleLowerCase("de"))
    ) {
      return;
    }

    const confirmed = window.confirm(`Timer "${timer?.title ?? "ohne Titel"}" wirklich löschen? Bestehende Einträge bleiben erhalten.`);

    if (!confirmed) {
      return;
    }

    setData((current) => ({
      ...current,
      timers: current.timers.filter((item) => item.id !== timerId),
    }));

    if (editingTimer?.id === timerId) {
      setEditingTimer(null);
    }
  }

  function handleStartTimer(timer: TimerTemplate) {
    if (!canRunTimers) {
      return;
    }

    setData((current) => {
      const startTime = new Date();
      const nowIso = startTime.toISOString();
      const normalizedTitle = timer.title.trim();
      const titleKey = normalizedTitle.toLocaleLowerCase("de");

      if (current.activeTimer?.title.trim().toLocaleLowerCase("de") === titleKey) {
        return current;
      }

      const existingEntry = current.entries.find(
        (entry) => entry.date === todayKey && entry.title.trim().toLocaleLowerCase("de") === titleKey
      );
      const stoppedData = ensureDayTimerIsRunning(finishProjectTimer(current, startTime), startTime);

      return {
        ...stoppedData,
        activeTimer: {
          timerId: existingEntry?.timerId ?? timer.id,
          title: normalizedTitle,
          description: timer.description?.trim() || existingEntry?.description,
          startTime: nowIso,
          elapsedBeforePauseSeconds: 0,
          lastStartedAt: nowIso,
          isPaused: false,
        },
      };
    });
  }

  function handleStartNewTimer(title: string) {
    const titleKey = title.trim().toLocaleLowerCase("de");
    const matchingTimer = data.timers.find(
      (timer) => timer.title.trim().toLocaleLowerCase("de") === titleKey
    );
    const matchingEntry = data.entries.find(
      (entry) => entry.title.trim().toLocaleLowerCase("de") === titleKey
    );
    const nowIso = new Date().toISOString();

    handleStartTimer(
      matchingTimer ?? {
        id: matchingEntry?.timerId ?? createId("project"),
        title: title.trim(),
        description: matchingEntry?.description,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
    );
  }

  function handleStartEntryTimer(timerId: string, title: string, description: string) {
    const nowIso = new Date().toISOString();
    handleStartTimer({
      id: timerId,
      title,
      description: description || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  function handleStopTimer() {
    if (!canRunTimers) {
      return;
    }

    setData((current) => finishProjectTimer(current));
  }

  function handleStartDayTimer() {
    if (!canRunTimers) {
      return;
    }

    setData((current) => {
      return ensureDayTimerIsRunning(current);
    });
  }

  function handlePauseDayTimer() {
    if (!canRunTimers) {
      return;
    }

    setData((current) => {
      const dayTimer = current.dayTimers.find((timer) => timer.date === todayKey);

      if (!dayTimer?.isRunning || dayTimer.isPaused) {
        return current;
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const timerWithWorkSegment = appendDayTimerSegment(dayTimer, "work", dayTimer.lastStartedAt, now);

      const pausedDayData = updateDayTimer(current, {
        ...timerWithWorkSegment,
        elapsedWorkSeconds: getDayTimerWorkSeconds(dayTimer, now),
        lastStartedAt: null,
        pauseStartedAt: nowIso,
        isPaused: true,
        updatedAt: nowIso,
      });

      return finishProjectTimer(pausedDayData, now);
    });
  }

  function handleResumeDayTimer() {
    if (!canRunTimers) {
      return;
    }

    setData((current) => {
      const dayTimer = current.dayTimers.find((timer) => timer.date === todayKey);

      if (!dayTimer?.isRunning || !dayTimer.isPaused) {
        return current;
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const timerWithPauseSegment = appendDayTimerSegment(dayTimer, "pause", dayTimer.pauseStartedAt, now);

      return updateDayTimer(current, {
        ...timerWithPauseSegment,
        elapsedPauseSeconds: getDayTimerPauseSeconds(dayTimer, now),
        lastStartedAt: nowIso,
        pauseStartedAt: null,
        isPaused: false,
        updatedAt: nowIso,
      });
    });
  }

  function handleStopDayTimer() {
    if (!canRunTimers) {
      return;
    }

    setData((current) => {
      const endTime = new Date();
      return persistRunningDayTimer(finishProjectTimer(current, endTime), endTime);
    });
  }

  function handleSetDayWorkSeconds(seconds: number) {
    if (isDayClosed || selectedDateKey > todayKey) {
      return;
    }

    setData((current) => {
      const existingTimer = current.dayTimers.find((timer) => timer.date === selectedDateKey);
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const baseTimer: DayTimer = existingTimer ?? {
        date: selectedDateKey,
        startTime: null,
        endTime: null,
        elapsedWorkSeconds: 0,
        elapsedPauseSeconds: 0,
        segments: [],
        lastStartedAt: null,
        pauseStartedAt: null,
        isRunning: false,
        isPaused: false,
        updatedAt: nowIso,
      };
      const timerWithClosedWork =
        baseTimer.isRunning && !baseTimer.isPaused
          ? appendDayTimerSegment(baseTimer, "work", baseTimer.lastStartedAt, nowDate)
          : baseTimer;

      return updateDayTimer(current, {
        ...timerWithClosedWork,
        elapsedWorkSeconds: Math.max(0, seconds),
        lastStartedAt: timerWithClosedWork.isRunning && !timerWithClosedWork.isPaused ? nowIso : timerWithClosedWork.lastStartedAt,
        updatedAt: nowIso,
      });
    });
  }

  function handleUpdateDayTimerSegment(updatedSegment: DayTimerSegment) {
    if (isDayClosed) {
      return;
    }

    setData((current) => {
      const dayTimer = current.dayTimers.find((timer) => timer.date === selectedDateKey);

      if (!dayTimer?.segments.some((segment) => segment.id === updatedSegment.id)) {
        return current;
      }

      const segments = dayTimer.segments.map((segment) =>
        segment.id === updatedSegment.id ? updatedSegment : segment
      );
      const previousSegment = dayTimer.segments.find((segment) => segment.id === updatedSegment.id)!;
      const durationDelta = updatedSegment.durationSeconds - previousSegment.durationSeconds;
      return updateDayTimer(
        current,
        updateDayTimerSegments(
          dayTimer,
          segments,
          dayTimer.elapsedWorkSeconds + (updatedSegment.type === "work" ? durationDelta : 0),
          dayTimer.elapsedPauseSeconds + (updatedSegment.type === "pause" ? durationDelta : 0)
        )
      );
    });
  }

  function handleAddDayTimerSegment(draft: DayTimerSegmentDraft) {
    if (isDayClosed || selectedDateKey > todayKey) {
      return;
    }

    setData((current) => {
      const segment: DayTimerSegment = { ...draft, id: createId("day-segment") };
      const existingTimer = current.dayTimers.find((timer) => timer.date === selectedDateKey);
      const baseTimer: DayTimer = existingTimer ?? {
        date: selectedDateKey,
        startTime: null,
        endTime: null,
        elapsedWorkSeconds: 0,
        elapsedPauseSeconds: 0,
        segments: [],
        lastStartedAt: null,
        pauseStartedAt: null,
        isRunning: false,
        isPaused: false,
        updatedAt: new Date().toISOString(),
      };

      return updateDayTimer(
        current,
        updateDayTimerSegments(
          baseTimer,
          [...baseTimer.segments, segment],
          baseTimer.elapsedWorkSeconds + (segment.type === "work" ? segment.durationSeconds : 0),
          baseTimer.elapsedPauseSeconds + (segment.type === "pause" ? segment.durationSeconds : 0)
        )
      );
    });
  }

  function handleDeleteDayTimerSegment(segmentId: string) {
    if (isDayClosed || !window.confirm("Diesen Verlaufseintrag wirklich löschen?")) {
      return;
    }

    setData((current) => {
      const dayTimer = current.dayTimers.find((timer) => timer.date === selectedDateKey);

      if (!dayTimer?.segments.some((segment) => segment.id === segmentId)) {
        return current;
      }

      const deletedSegment = dayTimer.segments.find((segment) => segment.id === segmentId)!;
      const segments = dayTimer.segments.filter((segment) => segment.id !== segmentId);
      return updateDayTimer(
        current,
        updateDayTimerSegments(
          dayTimer,
          segments,
          dayTimer.elapsedWorkSeconds - (deletedSegment.type === "work" ? deletedSegment.durationSeconds : 0),
          dayTimer.elapsedPauseSeconds - (deletedSegment.type === "pause" ? deletedSegment.durationSeconds : 0)
        )
      );
    });
  }

  function handleSaveDayNote(content: string) {
    if (isDayClosed || selectedDateKey > todayKey) {
      return;
    }

    setData((current) => {
      const normalizedContent = content.trim();
      const notesForOtherDays = current.dayNotes.filter((note) => note.date !== selectedDateKey);

      if (!normalizedContent) {
        return { ...current, dayNotes: notesForOtherDays };
      }

      return {
        ...current,
        dayNotes: [
          ...notesForOtherDays,
          {
            date: selectedDateKey,
            content: normalizedContent,
            updatedAt: new Date().toISOString(),
          },
        ],
      };
    });
  }

  function handleAddManualTime(draft: ManualTimeEntryDraft) {
    if (isDayClosed || selectedDateKey > todayKey) {
      return;
    }

    const durationSeconds = getDurationSeconds(draft.startTime, new Date(draft.endTime));

    if (durationSeconds <= 0) {
      return;
    }

    setData((current) => {
      const normalizedTitle = draft.title.trim();
      const normalizedTitleKey = normalizedTitle.toLocaleLowerCase("de");
      const matchingDayEntry = current.entries.find(
        (entry) =>
          entry.date === selectedDateKey &&
          entry.title.trim().toLocaleLowerCase("de") === normalizedTitleKey
      );
      const matchingTimer = current.timers.find(
        (timer) => timer.title.trim().toLocaleLowerCase("de") === normalizedTitleKey
      );
      const matchingEntry = current.entries.find(
        (entry) => entry.title.trim().toLocaleLowerCase("de") === normalizedTitleKey
      );
      const matchingActiveTimer =
        current.activeTimer?.title.trim().toLocaleLowerCase("de") === normalizedTitleKey &&
        getDateKey(new Date(current.activeTimer.startTime)) === selectedDateKey
          ? current.activeTimer
          : null;

      return {
        ...current,
        entries: [
          ...current.entries,
          {
            id: createId("entry"),
            timerId:
              matchingDayEntry?.timerId ?? matchingActiveTimer?.timerId ?? matchingTimer?.id ??
              matchingEntry?.timerId ?? createId("manual-project"),
            title: matchingTimer?.title.trim() || normalizedTitle,
            description: draft.description?.trim() || undefined,
            startTime: draft.startTime,
            endTime: draft.endTime,
            durationSeconds,
            date: selectedDateKey,
          },
        ],
      };
    });
  }

  function handleUpdateProjectEntry(entryId: string, draft: ProjectEntryDraft) {
    if (isDayClosed || selectedDateKey > todayKey) {
      return;
    }

    setData((current) => ({
      ...current,
      entries: current.entries.map((entry) =>
        entry.date === selectedDateKey && entry.id === entryId ? { ...entry, ...draft } : entry
      ),
    }));
  }

  function handleDeleteProjectEntry(entryId: string) {
    if (
      isDayClosed ||
      selectedDateKey > todayKey ||
      !window.confirm("Diesen Zeitabschnitt wirklich löschen?")
    ) {
      return;
    }

    setData((current) => ({
      ...current,
      entries: current.entries.filter(
        (entry) => entry.date !== selectedDateKey || entry.id !== entryId
      ),
    }));
  }

  function handleRenameProject(timerId: string, title: string) {
    if (isDayClosed || selectedDateKey > todayKey || !title.trim()) {
      return;
    }

    setData((current) => {
      const activeTimer = current.activeTimer;
      const activeOnDay = activeTimer && getDateKey(new Date(activeTimer.startTime)) === selectedDateKey;
      const titleKey = title.trim().toLocaleLowerCase("de");
      const matchingEntry = current.entries.find((entry) =>
        entry.date === selectedDateKey && entry.timerId !== timerId &&
        entry.title.trim().toLocaleLowerCase("de") === titleKey
      );
      const activeMatchesTitle = activeOnDay && activeTimer.title.trim().toLocaleLowerCase("de") === titleKey;
      const nextTimerId = (activeMatchesTitle ? activeTimer.timerId : matchingEntry?.timerId) ?? timerId;

      return {
        ...current,
        entries: current.entries.map((entry) =>
          entry.date === selectedDateKey && entry.timerId === timerId
            ? { ...entry, title, timerId: nextTimerId }
            : entry
        ),
        activeTimer: activeOnDay && activeTimer.timerId === timerId
          ? { ...activeTimer, title, timerId: nextTimerId }
          : activeTimer,
      };
    });
  }

  function handleUpdateActiveProjectNote(startTime: string, description: string) {
    if (!canRunTimers) {
      return;
    }

    setData((current) => current.activeTimer?.startTime === startTime
      ? { ...current, activeTimer: { ...current.activeTimer, description: description.trim() || undefined } }
      : current
    );
  }

  function handleCloseDay() {
    if (isDayClosed) {
      return;
    }

    const hasRunningTimer = Boolean(isSelectedToday && (data.activeTimer || selectedDayTimer?.isRunning));
    const shouldClose = hasRunningTimer
      ? window.confirm("Es läuft oder pausiert noch ein Timer. Soll er gestoppt und der Tag danach abgeschlossen werden?")
      : true;

    if (!shouldClose) {
      return;
    }

    setData((current) => {
      const endTime = new Date();
      const stoppedData = isSelectedToday
        ? persistRunningDayTimer(finishProjectTimer(current, endTime), endTime)
        : current;

      return {
        ...stoppedData,
        closedDays: [
          ...stoppedData.closedDays.filter((day) => day.date !== selectedDateKey),
          {
            date: selectedDateKey,
            closedAt: new Date().toISOString(),
          },
        ],
      };
    });
    setEditingTimer(null);
  }

  function handleReopenDay() {
    setData((current) => ({
      ...current,
      closedDays: current.closedDays.filter((day) => day.date !== selectedDateKey),
    }));
  }

  function handleToggleTheme() {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }

  return (
    <main className="app-shell">
      <section className="app-card" aria-label="Arbeitszeit Timer">
        <DayControls
          dateKey={selectedDateKey}
          isSelectedToday={isSelectedToday}
          isDayClosed={isDayClosed}
          canGoNext={selectedDateKey < todayKey}
          isCalendarOpen={isCalendarOpen}
          theme={theme}
          currentTime={new Date(now).toLocaleTimeString("de-DE", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
          closedAt={closedDay?.closedAt}
          onPreviousDay={() => setSelectedDateKey((current) => addDays(current, -1))}
          onNextDay={() => setSelectedDateKey((current) => addDays(current, 1))}
          onToday={() => setSelectedDateKey(todayKey)}
          onOpenCalendar={() => setIsCalendarOpen(true)}
          onCloseDay={handleCloseDay}
          onReopenDay={handleReopenDay}
          onToggleTheme={handleToggleTheme}
        />

        {isCalendarOpen ? (
          <MonthCalendar
            data={data}
            selectedDateKey={selectedDateKey}
            todayKey={todayKey}
            now={now}
            onSelectDate={setSelectedDateKey}
            onClose={() => setIsCalendarOpen(false)}
          />
        ) : null}

        <div className="timer-workspace">
          <div className="general-timer-column">
            <DayTimerPanel
              dateKey={selectedDateKey}
              dayTimer={selectedDayTimer}
              isDayClosed={!canRunTimers}
              canEditHistory={!isDayClosed && selectedDateKey <= todayKey}
              onStart={handleStartDayTimer}
              onPause={handlePauseDayTimer}
              onResume={handleResumeDayTimer}
              onStop={handleStopDayTimer}
              onSetWorkSeconds={handleSetDayWorkSeconds}
              onUpdateSegment={handleUpdateDayTimerSegment}
              onAddSegment={handleAddDayTimerSegment}
              onDeleteSegment={handleDeleteDayTimerSegment}
            />
            <DayNotesPanel
              dateKey={selectedDateKey}
              content={selectedDayNote?.content ?? ""}
              canEdit={!isDayClosed && selectedDateKey <= todayKey}
              onSave={handleSaveDayNote}
            />
          </div>

          <div className="project-timer-column">
            <TimerTemplates
              timers={data.timers}
              activeTimer={isSelectedToday ? data.activeTimer : null}
              isDayClosed={isDayClosed}
              canStartTimers={canRunTimers}
              editingTimer={editingTimer}
              onSave={handleSaveTimer}
              onAddTimer={handleAddTimer}
              onEdit={setEditingTimer}
              onCancelEdit={handleCancelTimerEdit}
              onDelete={handleDeleteTimer}
              onStart={handleStartTimer}
              onStartNewTimer={handleStartNewTimer}
            />
            <DaySummary
              key={`${selectedDateKey}:${isDayClosed}`}
              dateKey={selectedDateKey}
              timers={data.timers}
              entries={selectedEntries}
              activeSeconds={activeSecondsForSelectedDay}
              totalSeconds={totalSecondsForSelectedDay}
              canAddTime={!isDayClosed && selectedDateKey <= todayKey}
              canEditTime={!isDayClosed && selectedDateKey <= todayKey}
              canStartTimers={canRunTimers}
              activeTimer={isSelectedToday ? data.activeTimer : null}
              addTimeHint={
                isDayClosed
                  ? "Zum Nachtragen den Tag wieder öffnen."
                  : selectedDateKey > todayKey
                    ? "Nachträge sind nur bis zum heutigen Tag möglich."
                    : undefined
              }
              onAddTime={handleAddManualTime}
              onUpdateEntry={handleUpdateProjectEntry}
              onDeleteEntry={handleDeleteProjectEntry}
              onRenameProject={handleRenameProject}
              onUpdateActiveNote={handleUpdateActiveProjectNote}
              onStartTimer={handleStartEntryTimer}
              onStopTimer={handleStopTimer}
            />
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
