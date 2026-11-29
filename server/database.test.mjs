import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { openAppDatabase } from "./database.mjs";

const execFileAsync = promisify(execFile);

const sampleData = {
  timers: [
    {
      id: "timer-1",
      title: "Projekt",
      description: "Beschreibung",
      createdAt: "2026-08-09T08:00:00.000Z",
      updatedAt: "2026-08-09T08:00:00.000Z",
    },
  ],
  entries: [
    {
      id: "entry-1",
      timerId: "timer-1",
      title: "Projekt",
      description: "Beschreibung",
      startTime: "2026-08-09T08:00:00.000Z",
      endTime: "2026-08-09T09:00:00.000Z",
      durationSeconds: 3600,
      date: "2026-08-09",
    },
    {
      id: "entry-2",
      timerId: "timer-1",
      title: "Projekt",
      description: "Zweiter Arbeitsabschnitt",
      startTime: "2026-08-09T09:05:00.000Z",
      endTime: "2026-08-09T09:07:00.000Z",
      durationSeconds: 120,
      date: "2026-08-09",
    },
  ],
  closedDays: [{ date: "2026-08-08", closedAt: "2026-08-08T17:00:00.000Z" }],
  dayTimers: [
    {
      date: "2026-08-09",
      startTime: "2026-08-09T08:00:00.000Z",
      endTime: null,
      elapsedWorkSeconds: 3600,
      elapsedPauseSeconds: 600,
      segments: [
        {
          id: "segment-1",
          type: "work",
          startTime: "2026-08-09T08:00:00.000Z",
          endTime: "2026-08-09T09:00:00.000Z",
          durationSeconds: 3600,
        },
      ],
      lastStartedAt: "2026-08-09T09:10:00.000Z",
      pauseStartedAt: null,
      isRunning: true,
      isPaused: false,
      updatedAt: "2026-08-09T09:10:00.000Z",
    },
  ],
  dayNotes: [
    {
      date: "2026-08-09",
      content: "Kundentermin vorbereiten\nRückruf nicht vergessen",
      updatedAt: "2026-08-09T09:15:00.000Z",
    },
  ],
  activeTimer: {
    timerId: "timer-1",
    title: "Projekt",
    description: "Beschreibung",
    startTime: "2026-08-09T09:10:00.000Z",
    elapsedBeforePauseSeconds: 120,
    lastStartedAt: "2026-08-09T09:10:00.000Z",
    isPaused: false,
  },
};

async function withTemporaryDirectory(run) {
  const directory = await mkdtemp(join(tmpdir(), "arbeitszeit-timer-"));

  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("SQLite round-trip erhält den vollständigen App-Zustand", async () => {
  await withTemporaryDirectory(async (directory) => {
    const appDatabase = await openAppDatabase({ dataDirectory: directory });

    try {
      appDatabase.writeAppData(sampleData);
      assert.deepEqual(appDatabase.readAppData(), sampleData);
    } finally {
      appDatabase.close();
    }
  });
});

test("ein fehlgeschlagener Schreibvorgang wird vollständig zurückgerollt", async () => {
  await withTemporaryDirectory(async (directory) => {
    const appDatabase = await openAppDatabase({ dataDirectory: directory });

    try {
      appDatabase.writeAppData(sampleData);
      assert.throws(() =>
        appDatabase.writeAppData({
          ...sampleData,
          timers: [...sampleData.timers, sampleData.timers[0]],
        })
      );
      assert.deepEqual(appDatabase.readAppData(), sampleData);
    } finally {
      appDatabase.close();
    }
  });
});

test("eine vorhandene app-data.json wird beim ersten Start importiert", async () => {
  await withTemporaryDirectory(async (directory) => {
    const legacyPath = join(directory, "app-data.json");
    await writeFile(legacyPath, JSON.stringify(sampleData), "utf8");

    const appDatabase = await openAppDatabase({ dataDirectory: directory });

    try {
      assert.deepEqual(appDatabase.readAppData(), sampleData);
    } finally {
      appDatabase.close();
    }
  });
});

test("das Backup-Skript erzeugt eine lesbare, konsistente SQLite-Datei", async () => {
  await withTemporaryDirectory(async (directory) => {
    const appDatabase = await openAppDatabase({ dataDirectory: directory });

    try {
      appDatabase.writeAppData(sampleData);
      await execFileAsync(process.execPath, [join(import.meta.dirname, "backup.mjs")], {
        env: {
          ...process.env,
          APP_DATA_DIR: directory,
          BACKUP_DIR: join(directory, "backups"),
        },
      });

      const backupFiles = (await readdir(join(directory, "backups"))).filter((file) =>
        file.endsWith(".sqlite")
      );
      assert.equal(backupFiles.length, 1);

      const backupDatabase = await openAppDatabase({
        databasePath: join(directory, "backups", backupFiles[0]),
        legacyDataPath: join(directory, "nicht-vorhanden.json"),
      });

      try {
        assert.deepEqual(backupDatabase.readAppData(), sampleData);
      } finally {
        backupDatabase.close();
      }
    } finally {
      appDatabase.close();
    }
  });
});
