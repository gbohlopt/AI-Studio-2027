export type ChordId = 'A' | 'D' | 'E' | 'Em' | 'Am' | 'G' | 'C';

export type AppTab = 'chords' | 'drills' | 'progress';

export interface ChordDefinition {
  id: ChordId;
  name: string;
  fullName: string;
  quality: 'major' | 'minor';
  isAnchor: boolean;
  /** Fret per string [E, A, D, G, B, e]. -1 = muted (X), 0 = open (O). */
  frets: [number, number, number, number, number, number];
  /** Finger per string [E, A, D, G, B, e]. 0 = open/muted, 1–4 = index to pinky. */
  fingers: [number, number, number, number, number, number];
  /** Index of the lowest root note string (0 = low E ... 5 = high e). */
  rootString: number;
  notes: string[];
  difficultyLabel: string;
  tip: string;
  anchorNote?: string;
}

export interface ChordPair {
  a: ChordId;
  b: ChordId;
  label: string;
  isAnchorPair?: boolean;
}

export interface DrillRecord {
  id: string;
  date: string; // ISO string
  chordA: ChordId;
  chordB: ChordId;
  count: number;
  durationSec: number; // default 60
  bpm?: number;
}

export interface ChordMasteryChecks {
  formCleanly: boolean;
  zeroBuzz: boolean;
  thirtyPerMin: boolean;
}

export type MasteryMap = Record<ChordId, ChordMasteryChecks>;

export interface AppSettings {
  dailyGoalDrills: number;
  dailyGoalMinutes: number;
  metronomeBpm: number;
  metronomeBeats: 2 | 3 | 4;
  countInEnabled: boolean;
  syncMetronomeWithDrill: boolean;
  driveClientId: string;
  autoSyncAfterDrill: boolean;
  lastSyncedAt: string | null;
}

export interface ProgressStore {
  version: number;
  updatedAt: string;
  drills: DrillRecord[];
  checklist: MasteryMap;
  settings: AppSettings;
}

export interface MilestoneDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  current: number;
  achieved: boolean;
  progressLabel: string;
}

export interface DriveSyncConflict {
  localStore: ProgressStore;
  remoteStore: ProgressStore;
  remoteFileId: string;
}

export type SyncStatus =
  | { state: 'idle'; message?: string }
  | { state: 'syncing'; message: string }
  | { state: 'success'; message: string }
  | { state: 'conflict'; message: string }
  | { state: 'error'; message: string };
