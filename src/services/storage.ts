import { CHORD_ORDER, normalizePairKey } from '../data/chords';
import type {
  AppSettings,
  ChordId,
  DrillRecord,
  MasteryMap,
  MilestoneDefinition,
  ProgressStore,
} from '../types';

export const STORAGE_KEY = 'fretpulse_data_v1';
export const STORE_VERSION = 1;

export function createDefaultChecklist(): MasteryMap {
  return CHORD_ORDER.reduce((acc, chordId) => {
    acc[chordId] = {
      formCleanly: false,
      zeroBuzz: false,
      thirtyPerMin: false,
    };
    return acc;
  }, {} as MasteryMap);
}

export function createDefaultSettings(): AppSettings {
  return {
    dailyGoalDrills: 3,
    dailyGoalMinutes: 15,
    metronomeBpm: 72,
    metronomeBeats: 4,
    countInEnabled: true,
    syncMetronomeWithDrill: false,
    driveClientId: '',
    autoSyncAfterDrill: false,
    lastSyncedAt: null,
  };
}

export function createDefaultStore(): ProgressStore {
  return {
    version: STORE_VERSION,
    updatedAt: new Date(0).toISOString(),
    drills: [],
    checklist: createDefaultChecklist(),
    settings: createDefaultSettings(),
  };
}

function isChordId(val: unknown): val is ChordId {
  return typeof val === 'string' && CHORD_ORDER.includes(val as ChordId);
}

export function validateAndNormalizeStore(raw: unknown): ProgressStore | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (!Array.isArray(obj.drills)) return null;

  const drills: DrillRecord[] = [];
  for (const item of obj.drills) {
    if (!item || typeof item !== 'object') return null;
    const rec = item as Record<string, unknown>;
    if (!isChordId(rec.chordA) || !isChordId(rec.chordB)) return null;
    if (typeof rec.count !== 'number' || !Number.isFinite(rec.count) || rec.count < 0) {
      return null;
    }
    const dateStr = typeof rec.date === 'string' ? rec.date : '';
    const parsedDate = Date.parse(dateStr);
    if (Number.isNaN(parsedDate)) return null;

    const durationSec =
      typeof rec.durationSec === 'number' && Number.isFinite(rec.durationSec) && rec.durationSec > 0
        ? Math.min(3600, Math.round(rec.durationSec))
        : 60;

    drills.push({
      id:
        typeof rec.id === 'string' && rec.id.trim().length > 0
          ? rec.id.trim()
          : `drill-${parsedDate}-${rec.chordA}-${rec.chordB}-${Math.round(rec.count)}`,
      date: new Date(parsedDate).toISOString(),
      chordA: rec.chordA,
      chordB: rec.chordB,
      count: Math.round(rec.count),
      durationSec,
      bpm:
        typeof rec.bpm === 'number' && Number.isFinite(rec.bpm) && rec.bpm >= 40 && rec.bpm <= 140
          ? Math.round(rec.bpm)
          : undefined,
    });
  }

  drills.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  const checklist = createDefaultChecklist();
  if (obj.checklist && typeof obj.checklist === 'object') {
    const rawChecklist = obj.checklist as Record<string, unknown>;
    for (const chordId of CHORD_ORDER) {
      const entry = rawChecklist[chordId];
      if (entry && typeof entry === 'object') {
        const c = entry as Record<string, unknown>;
        checklist[chordId] = {
          formCleanly: Boolean(c.formCleanly),
          zeroBuzz: Boolean(c.zeroBuzz),
          thirtyPerMin: Boolean(c.thirtyPerMin),
        };
      }
    }
  }

  const defaults = createDefaultSettings();
  const settings: AppSettings = { ...defaults };
  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    if (typeof s.dailyGoalDrills === 'number' && s.dailyGoalDrills >= 1 && s.dailyGoalDrills <= 30) {
      settings.dailyGoalDrills = Math.round(s.dailyGoalDrills);
    }
    if (typeof s.dailyGoalMinutes === 'number' && s.dailyGoalMinutes >= 1 && s.dailyGoalMinutes <= 180) {
      settings.dailyGoalMinutes = Math.round(s.dailyGoalMinutes);
    }
    if (typeof s.metronomeBpm === 'number' && s.metronomeBpm >= 40 && s.metronomeBpm <= 140) {
      settings.metronomeBpm = Math.round(s.metronomeBpm);
    }
    if (s.metronomeBeats === 2 || s.metronomeBeats === 3 || s.metronomeBeats === 4) {
      settings.metronomeBeats = s.metronomeBeats;
    }
    if (typeof s.countInEnabled === 'boolean') settings.countInEnabled = s.countInEnabled;
    if (typeof s.syncMetronomeWithDrill === 'boolean') {
      settings.syncMetronomeWithDrill = s.syncMetronomeWithDrill;
    }
    if (typeof s.driveClientId === 'string') settings.driveClientId = s.driveClientId.trim();
    if (typeof s.autoSyncAfterDrill === 'boolean') {
      settings.autoSyncAfterDrill = s.autoSyncAfterDrill;
    }
    if (typeof s.lastSyncedAt === 'string' && !Number.isNaN(Date.parse(s.lastSyncedAt))) {
      settings.lastSyncedAt = new Date(Date.parse(s.lastSyncedAt)).toISOString();
    }
  }

  const updatedAt =
    typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
      ? new Date(Date.parse(obj.updatedAt)).toISOString()
      : new Date().toISOString();

  return {
    version: STORE_VERSION,
    updatedAt,
    drills,
    checklist,
    settings,
  };
}

export function loadStore(): ProgressStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultStore();
    const parsed = JSON.parse(raw);
    return validateAndNormalizeStore(parsed) ?? createDefaultStore();
  } catch {
    return createDefaultStore();
  }
}

export function saveStore(store: ProgressStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors in restricted sandboxes
  }
}

export function mergeStores(
  primary: ProgressStore,
  secondary: ProgressStore
): ProgressStore {
  const drillMap = new Map<string, DrillRecord>();
  for (const d of secondary.drills) {
    drillMap.set(d.id, d);
  }
  for (const d of primary.drills) {
    drillMap.set(d.id, d);
  }
  const mergedDrills = Array.from(drillMap.values()).sort(
    (a, b) => Date.parse(a.date) - Date.parse(b.date)
  );

  const checklist = createDefaultChecklist();
  for (const chordId of CHORD_ORDER) {
    checklist[chordId] = {
      formCleanly:
        Boolean(primary.checklist[chordId]?.formCleanly) ||
        Boolean(secondary.checklist[chordId]?.formCleanly),
      zeroBuzz:
        Boolean(primary.checklist[chordId]?.zeroBuzz) ||
        Boolean(secondary.checklist[chordId]?.zeroBuzz),
      thirtyPerMin:
        Boolean(primary.checklist[chordId]?.thirtyPerMin) ||
        Boolean(secondary.checklist[chordId]?.thirtyPerMin),
    };
  }

  const primaryNewer = Date.parse(primary.updatedAt) >= Date.parse(secondary.updatedAt);
  const chosenSettings = primaryNewer ? primary.settings : secondary.settings;

  return {
    version: STORE_VERSION,
    updatedAt: new Date().toISOString(),
    drills: mergedDrills,
    checklist,
    settings: {
      ...chosenSettings,
      driveClientId: primary.settings.driveClientId || secondary.settings.driveClientId,
      autoSyncAfterDrill: primary.settings.autoSyncAfterDrill,
    },
  };
}

export function getLocalDayKey(isoDate: string | Date): string {
  const d = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface PairStats {
  pairKey: string;
  chordA: ChordId;
  chordB: ChordId;
  personalBest: number;
  latestCount: number;
  latestDate: string;
  attempts: number;
  averageCount: number;
}

export function computeChangesPerMin(record: DrillRecord): number {
  if (record.durationSec === 60) return record.count;
  return Math.round((record.count / record.durationSec) * 60);
}

export function computePairStats(drills: DrillRecord[]): PairStats[] {
  const map = new Map<string, DrillRecord[]>();
  for (const d of drills) {
    const key = normalizePairKey(d.chordA, d.chordB);
    const list = map.get(key) ?? [];
    list.push(d);
    map.set(key, list);
  }

  const stats: PairStats[] = [];
  for (const [pairKey, list] of map.entries()) {
    list.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    const [a, b] = pairKey.split('↔') as [ChordId, ChordId];
    const rates = list.map(computeChangesPerMin);
    const pb = Math.max(...rates);
    const avg = Math.round(rates.reduce((sum, r) => sum + r, 0) / rates.length);
    const latest = list[list.length - 1];
    stats.push({
      pairKey,
      chordA: a,
      chordB: b,
      personalBest: pb,
      latestCount: computeChangesPerMin(latest),
      latestDate: latest.date,
      attempts: list.length,
      averageCount: avg,
    });
  }

  stats.sort((x, y) => Date.parse(y.latestDate) - Date.parse(x.latestDate));
  return stats;
}

export function computeStreakDays(drills: DrillRecord[]): {
  currentStreak: number;
  longestStreak: number;
  practicedToday: boolean;
} {
  if (drills.length === 0) {
    return { currentStreak: 0, longestStreak: 0, practicedToday: false };
  }

  const daySet = new Set(drills.map((d) => getLocalDayKey(d.date)));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = getLocalDayKey(today);
  const practicedToday = daySet.has(todayKey);

  // Current streak: count backwards from today if practiced today, else from yesterday
  let currentStreak = 0;
  const cursor = new Date(today);
  if (!practicedToday) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySet.has(getLocalDayKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest streak
  const sortedDays = Array.from(daySet).sort();
  let longestStreak = 0;
  let run = 0;
  let prevMs: number | null = null;
  for (const key of sortedDays) {
    const [yy, mm, dd] = key.split('-').map(Number);
    const ms = new Date(yy, mm - 1, dd).getTime();
    if (prevMs !== null && Math.round((ms - prevMs) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevMs = ms;
  }

  return { currentStreak, longestStreak, practicedToday };
}

export function computeTotalMinutes(drills: DrillRecord[]): number {
  const totalSec = drills.reduce((acc, d) => acc + d.durationSec, 0);
  return Math.round(totalSec / 60);
}

export function computeTodayStats(drills: DrillRecord[]): {
  drillsToday: number;
  minutesToday: number;
} {
  const todayKey = getLocalDayKey(new Date());
  const todays = drills.filter((d) => getLocalDayKey(d.date) === todayKey);
  const totalSec = todays.reduce((acc, d) => acc + d.durationSec, 0);
  return {
    drillsToday: todays.length,
    minutesToday: Math.round((totalSec / 60) * 10) / 10,
  };
}

export function computeMasteryCounts(checklist: MasteryMap): {
  checked: number;
  total: number;
  fullyMasteredChords: ChordId[];
} {
  let checked = 0;
  const total = CHORD_ORDER.length * 3;
  const fullyMasteredChords: ChordId[] = [];
  for (const id of CHORD_ORDER) {
    const c = checklist[id];
    const done = Number(c.formCleanly) + Number(c.zeroBuzz) + Number(c.thirtyPerMin);
    checked += done;
    if (done === 3) fullyMasteredChords.push(id);
  }
  return { checked, total, fullyMasteredChords };
}

export function computeMilestones(store: ProgressStore): MilestoneDefinition[] {
  const peakRate =
    store.drills.length > 0 ? Math.max(...store.drills.map(computeChangesPerMin)) : 0;
  const totalDrills = store.drills.length;
  const totalMinutes = computeTotalMinutes(store.drills);
  const { longestStreak } = computeStreakDays(store.drills);
  const anchorIds: ChordId[] = ['A', 'D', 'E'];
  const masteredAnchors = anchorIds.filter((id) => {
    const c = store.checklist[id];
    return c.formCleanly && c.zeroBuzz && c.thirtyPerMin;
  }).length;

  return [
    {
      id: 'first-drill',
      title: 'First Drill Logged',
      description: 'Complete your first One-Minute Changes session.',
      target: 1,
      current: Math.min(1, totalDrills),
      achieved: totalDrills >= 1,
      progressLabel: `${Math.min(1, totalDrills)} / 1 drill`,
    },
    {
      id: 'ten-cpm',
      title: 'First 10 Changes/Min',
      description: 'Reach 10 clean chord changes in one minute.',
      target: 10,
      current: Math.min(10, peakRate),
      achieved: peakRate >= 10,
      progressLabel: `${Math.min(10, peakRate)} / 10 cpm`,
    },
    {
      id: 'thirty-cpm',
      title: '30 Changes/Min Achieved',
      description: 'Hit the beginner milestone of 30 changes per minute.',
      target: 30,
      current: Math.min(30, peakRate),
      achieved: peakRate >= 30,
      progressLabel: `${Math.min(30, peakRate)} / 30 cpm`,
    },
    {
      id: 'streak-3',
      title: '3-Day Practice Streak',
      description: 'Log at least one drill on 3 consecutive days.',
      target: 3,
      current: Math.min(3, longestStreak),
      achieved: longestStreak >= 3,
      progressLabel: `${Math.min(3, longestStreak)} / 3 days`,
    },
    {
      id: 'streak-7',
      title: '7-Day Practice Streak',
      description: 'Build a full week of daily guitar practice.',
      target: 7,
      current: Math.min(7, longestStreak),
      achieved: longestStreak >= 7,
      progressLabel: `${Math.min(7, longestStreak)} / 7 days`,
    },
    {
      id: 'anchor-trio',
      title: 'Anchor Trio Mastered',
      description: 'Complete all 3 mastery checks for A, D, and E.',
      target: 3,
      current: masteredAnchors,
      achieved: masteredAnchors >= 3,
      progressLabel: `${masteredAnchors} / 3 chords`,
    },
    {
      id: 'practice-30',
      title: '30 Minutes Practiced',
      description: 'Accumulate 30 total minutes of drill time.',
      target: 30,
      current: Math.min(30, totalMinutes),
      achieved: totalMinutes >= 30,
      progressLabel: `${Math.min(30, totalMinutes)} / 30 min`,
    },
  ];
}

export function exportStoreToJson(store: ProgressStore): string {
  // Never export sensitive OAuth client token data
  const sanitized: ProgressStore = {
    version: STORE_VERSION,
    updatedAt: store.updatedAt,
    drills: store.drills,
    checklist: store.checklist,
    settings: { ...store.settings },
  };
  return JSON.stringify(sanitized, null, 2);
}

export function downloadJsonBackup(store: ProgressStore): void {
  const json = exportStoreToJson(store);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const day = getLocalDayKey(new Date());
  const a = document.createElement('a');
  a.href = url;
  a.download = `fretpulse-backup-${day}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
