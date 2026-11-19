export type ISODateString = string;
export type DateKey = string;

export interface TimerTemplate {
  id: string;
  title: string;
  description?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface ActiveTimer {
  timerId: string;
  title: string;
  description?: string;
  startTime: ISODateString;
  elapsedBeforePauseSeconds: number;
  lastStartedAt: ISODateString | null;
  isPaused: boolean;
}

export interface TimeEntry {
  id: string;
  timerId: string;
  title: string;
  description?: string;
  startTime: ISODateString;
  endTime: ISODateString;
  durationSeconds: number;
  date: DateKey;
}

export interface ManualTimeEntryDraft {
  title: string;
  description?: string;
  startTime: ISODateString;
  endTime: ISODateString;
}

export interface ProjectEntryDraft {
  title: string;
  description?: string;
  startTime: ISODateString;
  endTime: ISODateString;
}

export type DayTimerSegmentType = "work" | "pause";

export interface DayTimerSegment {
  id: string;
  type: DayTimerSegmentType;
  startTime: ISODateString;
  endTime: ISODateString;
  durationSeconds: number;
}

export type DayTimerSegmentDraft = Omit<DayTimerSegment, "id">;

export interface DayTimer {
  date: DateKey;
  startTime: ISODateString | null;
  endTime: ISODateString | null;
  elapsedWorkSeconds: number;
  elapsedPauseSeconds: number;
  segments: DayTimerSegment[];
  lastStartedAt: ISODateString | null;
  pauseStartedAt: ISODateString | null;
  isRunning: boolean;
  isPaused: boolean;
  updatedAt: ISODateString;
}

export interface ClosedDay {
  date: DateKey;
  closedAt: ISODateString;
}

export interface DayNote {
  date: DateKey;
  content: string;
  updatedAt: ISODateString;
}

export interface AppData {
  timers: TimerTemplate[];
  entries: TimeEntry[];
  closedDays: ClosedDay[];
  dayTimers: DayTimer[];
  dayNotes: DayNote[];
  activeTimer: ActiveTimer | null;
}

export type TimerDraft = Pick<TimerTemplate, "title" | "description">;
