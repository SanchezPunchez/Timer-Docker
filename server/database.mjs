import Database from "better-sqlite3";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

const emptyAppData = {
  timers: [],
  entries: [],
  closedDays: [],
  dayTimers: [],
  dayNotes: [],
  activeTimer: null,
};

function optionalString(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function requiredString(value) {
  return typeof value === "string" ? value : "";
}

function nonNegativeInteger(value) {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function normalizeAppData(data) {
  if (!data || typeof data !== "object") {
    return emptyAppData;
  }

  const timers = Array.isArray(data.timers)
    ? data.timers
        .filter((timer) => timer && typeof timer === "object" && typeof timer.id === "string")
        .map((timer) => ({
          id: timer.id,
          title: requiredString(timer.title),
          description: optionalString(timer.description),
          createdAt: requiredString(timer.createdAt),
          updatedAt: requiredString(timer.updatedAt),
        }))
    : [];

  const entries = Array.isArray(data.entries)
    ? data.entries
        .filter((entry) => entry && typeof entry === "object" && typeof entry.id === "string")
        .map((entry) => ({
          id: entry.id,
          timerId: requiredString(entry.timerId),
          title: requiredString(entry.title),
          description: optionalString(entry.description),
          startTime: requiredString(entry.startTime),
          endTime: requiredString(entry.endTime),
          durationSeconds: nonNegativeInteger(entry.durationSeconds),
          date: requiredString(entry.date),
        }))
    : [];

  const closedDays = Array.isArray(data.closedDays)
    ? data.closedDays
        .filter((day) => day && typeof day === "object" && typeof day.date === "string")
        .map((day) => ({
          date: day.date,
          closedAt: requiredString(day.closedAt),
        }))
    : [];

  const dayTimers = Array.isArray(data.dayTimers)
    ? data.dayTimers
        .filter((timer) => timer && typeof timer === "object" && typeof timer.date === "string")
        .map((timer) => ({
          date: timer.date,
          startTime: optionalString(timer.startTime),
          endTime: optionalString(timer.endTime),
          elapsedWorkSeconds: nonNegativeInteger(timer.elapsedWorkSeconds),
          elapsedPauseSeconds: nonNegativeInteger(timer.elapsedPauseSeconds),
          segments: Array.isArray(timer.segments)
            ? timer.segments
                .filter(
                  (segment) =>
                    segment && typeof segment === "object" && typeof segment.id === "string"
                )
                .map((segment) => ({
                  id: segment.id,
                  type: segment.type === "pause" ? "pause" : "work",
                  startTime: requiredString(segment.startTime),
                  endTime: requiredString(segment.endTime),
                  durationSeconds: nonNegativeInteger(segment.durationSeconds),
                }))
            : [],
          lastStartedAt: optionalString(timer.lastStartedAt),
          pauseStartedAt: optionalString(timer.pauseStartedAt),
          isRunning: Boolean(timer.isRunning),
          isPaused: Boolean(timer.isPaused),
          updatedAt: requiredString(timer.updatedAt),
        }))
    : [];

  const dayNotes = Array.isArray(data.dayNotes)
    ? data.dayNotes
        .filter(
          (note) =>
            note &&
            typeof note === "object" &&
            typeof note.date === "string" &&
            typeof note.content === "string"
        )
        .map((note) => ({
          date: note.date,
          content: note.content,
          updatedAt: requiredString(note.updatedAt),
        }))
    : [];

  const activeTimer =
    data.activeTimer &&
    typeof data.activeTimer === "object" &&
    typeof data.activeTimer.timerId === "string" &&
    typeof data.activeTimer.title === "string" &&
    typeof data.activeTimer.startTime === "string"
      ? {
          timerId: data.activeTimer.timerId,
          title: data.activeTimer.title,
          description: optionalString(data.activeTimer.description),
          startTime: data.activeTimer.startTime,
          elapsedBeforePauseSeconds: nonNegativeInteger(
            data.activeTimer.elapsedBeforePauseSeconds
          ),
          lastStartedAt: optionalString(data.activeTimer.lastStartedAt),
          isPaused: Boolean(data.activeTimer.isPaused),
        }
      : null;

  return { timers, entries, closedDays, dayTimers, dayNotes, activeTimer };
}

function withoutNullDescription(record) {
  if (record.description === null) {
    const { description: _description, ...rest } = record;
    return rest;
  }

  return record;
}

export async function openAppDatabase(options = {}) {
  const dataDirectory = resolve(options.dataDirectory ?? process.env.APP_DATA_DIR ?? "server/data");
  const databasePath = resolve(options.databasePath ?? join(dataDirectory, "timer.sqlite"));
  const legacyDataPath = resolve(
    options.legacyDataPath ?? process.env.LEGACY_DATA_FILE ?? join(dataDirectory, "app-data.json")
  );

  await mkdir(dirname(databasePath), { recursive: true });

  const database = new Database(databasePath);
  database.pragma("foreign_keys = ON");
  database.pragma("journal_mode = WAL");
  database.pragma("synchronous = NORMAL");
  database.pragma("busy_timeout = 5000");

  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timer_templates (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS time_entries (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      timer_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
      date TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_time_entries_date ON time_entries(date);
    CREATE INDEX IF NOT EXISTS idx_time_entries_timer_id ON time_entries(timer_id);

    CREATE TABLE IF NOT EXISTS closed_days (
      date TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      closed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS day_timers (
      date TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      start_time TEXT,
      end_time TEXT,
      elapsed_work_seconds INTEGER NOT NULL CHECK (elapsed_work_seconds >= 0),
      elapsed_pause_seconds INTEGER NOT NULL CHECK (elapsed_pause_seconds >= 0),
      last_started_at TEXT,
      pause_started_at TEXT,
      is_running INTEGER NOT NULL CHECK (is_running IN (0, 1)),
      is_paused INTEGER NOT NULL CHECK (is_paused IN (0, 1)),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS day_timer_segments (
      id TEXT PRIMARY KEY,
      day_date TEXT NOT NULL REFERENCES day_timers(date) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('work', 'pause')),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0)
    );

    CREATE INDEX IF NOT EXISTS idx_day_timer_segments_day_date
      ON day_timer_segments(day_date);

    CREATE TABLE IF NOT EXISTS day_notes (
      date TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      content TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS active_timer (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      timer_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      start_time TEXT NOT NULL,
      elapsed_before_pause_seconds INTEGER NOT NULL
        CHECK (elapsed_before_pause_seconds >= 0),
      last_started_at TEXT,
      is_paused INTEGER NOT NULL CHECK (is_paused IN (0, 1))
    );
  `);

  database
    .prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('schema_version', '2')")
    .run();

  const statements = {
    clearSegments: database.prepare("DELETE FROM day_timer_segments"),
    clearDayTimers: database.prepare("DELETE FROM day_timers"),
    clearDayNotes: database.prepare("DELETE FROM day_notes"),
    clearActiveTimer: database.prepare("DELETE FROM active_timer"),
    clearEntries: database.prepare("DELETE FROM time_entries"),
    clearTimers: database.prepare("DELETE FROM timer_templates"),
    clearClosedDays: database.prepare("DELETE FROM closed_days"),
    insertTimer: database.prepare(`
      INSERT INTO timer_templates
        (id, sort_order, title, description, created_at, updated_at)
      VALUES
        (@id, @sortOrder, @title, @description, @createdAt, @updatedAt)
    `),
    insertEntry: database.prepare(`
      INSERT INTO time_entries
        (id, sort_order, timer_id, title, description, start_time, end_time,
         duration_seconds, date)
      VALUES
        (@id, @sortOrder, @timerId, @title, @description, @startTime, @endTime,
         @durationSeconds, @date)
    `),
    insertClosedDay: database.prepare(`
      INSERT INTO closed_days (date, sort_order, closed_at)
      VALUES (@date, @sortOrder, @closedAt)
    `),
    insertDayTimer: database.prepare(`
      INSERT INTO day_timers
        (date, sort_order, start_time, end_time, elapsed_work_seconds,
         elapsed_pause_seconds, last_started_at, pause_started_at, is_running,
         is_paused, updated_at)
      VALUES
        (@date, @sortOrder, @startTime, @endTime, @elapsedWorkSeconds,
         @elapsedPauseSeconds, @lastStartedAt, @pauseStartedAt, @isRunning,
         @isPaused, @updatedAt)
    `),
    insertSegment: database.prepare(`
      INSERT INTO day_timer_segments
        (id, day_date, sort_order, type, start_time, end_time, duration_seconds)
      VALUES
        (@id, @dayDate, @sortOrder, @type, @startTime, @endTime, @durationSeconds)
    `),
    insertDayNote: database.prepare(`
      INSERT INTO day_notes (date, sort_order, content, updated_at)
      VALUES (@date, @sortOrder, @content, @updatedAt)
    `),
    insertActiveTimer: database.prepare(`
      INSERT INTO active_timer
        (singleton, timer_id, title, description, start_time,
         elapsed_before_pause_seconds, last_started_at, is_paused)
      VALUES
        (1, @timerId, @title, @description, @startTime,
         @elapsedBeforePauseSeconds, @lastStartedAt, @isPaused)
    `),
  };

  const replaceAppData = database.transaction((input) => {
    const data = normalizeAppData(input);

    statements.clearSegments.run();
    statements.clearDayTimers.run();
    statements.clearDayNotes.run();
    statements.clearActiveTimer.run();
    statements.clearEntries.run();
    statements.clearTimers.run();
    statements.clearClosedDays.run();

    data.timers.forEach((timer, sortOrder) =>
      statements.insertTimer.run({ ...timer, sortOrder })
    );
    data.entries.forEach((entry, sortOrder) =>
      statements.insertEntry.run({ ...entry, sortOrder })
    );
    data.closedDays.forEach((day, sortOrder) =>
      statements.insertClosedDay.run({ ...day, sortOrder })
    );
    data.dayTimers.forEach((timer, sortOrder) => {
      const { segments, isRunning, isPaused, ...timerData } = timer;
      statements.insertDayTimer.run({
        ...timerData,
        sortOrder,
        isRunning: Number(isRunning),
        isPaused: Number(isPaused),
      });
      segments.forEach((segment, segmentSortOrder) =>
        statements.insertSegment.run({
          ...segment,
          dayDate: timer.date,
          sortOrder: segmentSortOrder,
        })
      );
    });
    data.dayNotes.forEach((note, sortOrder) =>
      statements.insertDayNote.run({ ...note, sortOrder })
    );

    if (data.activeTimer) {
      statements.insertActiveTimer.run({
        ...data.activeTimer,
        isPaused: Number(data.activeTimer.isPaused),
      });
    }

    return data;
  });

  function readAppData() {
    const timers = database
      .prepare(`
        SELECT id, title, description, created_at AS createdAt, updated_at AS updatedAt
        FROM timer_templates
        ORDER BY sort_order
      `)
      .all()
      .map(withoutNullDescription);

    const entries = database
      .prepare(`
        SELECT id, timer_id AS timerId, title, description, start_time AS startTime,
               end_time AS endTime, duration_seconds AS durationSeconds, date
        FROM time_entries
        ORDER BY sort_order
      `)
      .all()
      .map(withoutNullDescription);

    const closedDays = database
      .prepare(`
        SELECT date, closed_at AS closedAt
        FROM closed_days
        ORDER BY sort_order
      `)
      .all();

    const segmentsByDate = new Map();
    for (const segment of database
      .prepare(`
        SELECT id, day_date AS dayDate, type, start_time AS startTime,
               end_time AS endTime, duration_seconds AS durationSeconds
        FROM day_timer_segments
        ORDER BY day_date, sort_order
      `)
      .all()) {
      const { dayDate, ...segmentData } = segment;
      const segments = segmentsByDate.get(dayDate) ?? [];
      segments.push(segmentData);
      segmentsByDate.set(dayDate, segments);
    }

    const dayTimers = database
      .prepare(`
        SELECT date, start_time AS startTime, end_time AS endTime,
               elapsed_work_seconds AS elapsedWorkSeconds,
               elapsed_pause_seconds AS elapsedPauseSeconds,
               last_started_at AS lastStartedAt, pause_started_at AS pauseStartedAt,
               is_running AS isRunning, is_paused AS isPaused, updated_at AS updatedAt
        FROM day_timers
        ORDER BY sort_order
      `)
      .all()
      .map((timer) => ({
        ...timer,
        segments: segmentsByDate.get(timer.date) ?? [],
        isRunning: Boolean(timer.isRunning),
        isPaused: Boolean(timer.isPaused),
      }));

    const dayNotes = database
      .prepare(`
        SELECT date, content, updated_at AS updatedAt
        FROM day_notes
        ORDER BY sort_order
      `)
      .all();

    const activeTimerRow = database
      .prepare(`
        SELECT timer_id AS timerId, title, description, start_time AS startTime,
               elapsed_before_pause_seconds AS elapsedBeforePauseSeconds,
               last_started_at AS lastStartedAt, is_paused AS isPaused
        FROM active_timer
        WHERE singleton = 1
      `)
      .get();

    const activeTimer = activeTimerRow
      ? withoutNullDescription({ ...activeTimerRow, isPaused: Boolean(activeTimerRow.isPaused) })
      : null;

    return { timers, entries, closedDays, dayTimers, dayNotes, activeTimer };
  }

  const hasApplicationData = () =>
    database
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM timer_templates) +
          (SELECT COUNT(*) FROM time_entries) +
          (SELECT COUNT(*) FROM closed_days) +
          (SELECT COUNT(*) FROM day_timers) +
          (SELECT COUNT(*) FROM day_notes) +
          (SELECT COUNT(*) FROM active_timer) AS count
      `)
      .get().count > 0;

  const legacyImportCompleted = database
    .prepare("SELECT value FROM schema_meta WHERE key = 'legacy_json_imported'")
    .get();

  if (!hasApplicationData() && !legacyImportCompleted && existsSync(legacyDataPath)) {
    try {
      const legacyData = JSON.parse(await readFile(legacyDataPath, "utf8"));
      replaceAppData(legacyData);
      database
        .prepare("INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)")
        .run("legacy_json_imported", new Date().toISOString());

      const importedPath = join(
        dirname(legacyDataPath),
        `${basename(legacyDataPath, ".json")}.imported.json`
      );
      await rename(legacyDataPath, importedPath).catch(() => undefined);
      console.log(`Bestehende JSON-Daten wurden nach SQLite importiert: ${legacyDataPath}`);
    } catch (error) {
      console.error(`JSON-Import aus ${legacyDataPath} fehlgeschlagen.`, error);
      database.close();
      throw error;
    }
  }

  return {
    databasePath,
    readAppData,
    writeAppData: replaceAppData,
    close: () => database.close(),
  };
}

export { emptyAppData, normalizeAppData };
