import { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatPairLabel, normalizePairKey } from '../data/chords';
import {
  computeChangesPerMin,
  computeMasteryCounts,
  computeMilestones,
  computePairStats,
  computeStreakDays,
  computeTodayStats,
  computeTotalMinutes,
  downloadJsonBackup,
  validateAndNormalizeStore,
} from '../services/storage';
import type {
  AppSettings,
  ChordId,
  DriveSyncConflict,
  ProgressStore,
  SyncStatus,
} from '../types';
import { GoogleDriveSyncCard } from './GoogleDriveSyncCard';
import { ProgressionChart } from './ProgressionChart';

interface ProgressTabProps {
  store: ProgressStore;
  isDriveConnected: boolean;
  syncStatus: SyncStatus;
  conflict: DriveSyncConflict | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onDrillPair: (a: ChordId, b: ChordId) => void;
  onDeleteDrill: (id: string) => void;
  onImportStore: (imported: ProgressStore, mode: 'merge' | 'overwrite') => void;
  onConnectDrive: () => void;
  onDisconnectDrive: () => void;
  onSyncNow: () => void;
  onResolveConflict: (choice: 'local' | 'remote' | 'merge') => void;
  onDismissConflict: () => void;
}

export function ProgressTab({
  store,
  isDriveConnected,
  syncStatus,
  conflict,
  onUpdateSettings,
  onDrillPair,
  onDeleteDrill,
  onImportStore,
  onConnectDrive,
  onDisconnectDrive,
  onSyncNow,
  onResolveConflict,
  onDismissConflict,
}: ProgressTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    data: ProgressStore;
  } | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pairStats = computePairStats(store.drills);
  const { currentStreak, longestStreak, practicedToday } = computeStreakDays(store.drills);
  const totalMinutes = computeTotalMinutes(store.drills);
  const { drillsToday, minutesToday } = computeTodayStats(store.drills);
  const milestones = computeMilestones(store);
  const peakRate =
    store.drills.length > 0
      ? Math.max(...store.drills.map(computeChangesPerMin))
      : 0;

  const drillGoalPct = Math.min(
    100,
    Math.round((drillsToday / Math.max(1, store.settings.dailyGoalDrills)) * 100)
  );
  const minGoalPct = Math.min(
    100,
    Math.round((minutesToday / Math.max(1, store.settings.dailyGoalMinutes)) * 100)
  );
  const dailyPct = Math.max(drillGoalPct, minGoalPct);

  const recentDrills = [...store.drills]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 15);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportNotice(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const validated = validateAndNormalizeStore(parsed);
        if (!validated) {
          setImportError(
            'This JSON file does not match a valid FretPulse backup format.'
          );
          return;
        }
        setPendingImport({ fileName: file.name, data: validated });
      } catch {
        setImportError('Could not parse JSON file. Please pick a valid .json backup.');
      }
    };
    reader.onerror = () => {
      setImportError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyImport = (mode: 'merge' | 'overwrite') => {
    if (!pendingImport) return;
    onImportStore(pendingImport.data, mode);
    setImportNotice(
      mode === 'merge'
        ? `Merged ${pendingImport.data.drills.length} drills from ${pendingImport.fileName}.`
        : `Replaced local data with ${pendingImport.fileName}.`
    );
    setPendingImport(null);
  };

  const earnedCount = milestones.filter((m) => m.achieved).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F3F1ED] sm:text-3xl">
          Practice Progress
        </h1>
        <p className="mt-1 text-sm text-[#9A9CA3]">
          All drills and mastery checks save automatically to this device first.
        </p>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-2xl border border-white/8 bg-[#16181D] p-4 sm:p-5">
          <div className="text-xs text-[#9A9CA3]">Current Streak</div>
          <div className="mt-1.5 font-mono text-3xl font-semibold text-[#F3F1ED] tabular-nums">
            {currentStreak}
            <span className="ml-1 font-sans text-xs font-normal text-[#9A9CA3]">
              day{currentStreak === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#6E717A] tabular-nums">
            Best: {longestStreak}d · {practicedToday ? 'Active today' : 'Practice today'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#16181D] p-4 sm:p-5">
          <div className="text-xs text-[#9A9CA3]">Practice Time</div>
          <div className="mt-1.5 font-mono text-3xl font-semibold text-[#F3F1ED] tabular-nums">
            {totalMinutes}
            <span className="ml-1 font-sans text-xs font-normal text-[#9A9CA3]">min</span>
          </div>
          <div className="mt-1 text-[11px] text-[#6E717A] tabular-nums">
            Today: {minutesToday} min
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#16181D] p-4 sm:p-5">
          <div className="text-xs text-[#9A9CA3]">Drills Logged</div>
          <div className="mt-1.5 font-mono text-3xl font-semibold text-[#F3F1ED] tabular-nums">
            {store.drills.length}
          </div>
          <div className="mt-1 text-[11px] text-[#6E717A] tabular-nums">
            Today: {drillsToday} drill{drillsToday === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#16181D] p-4 sm:p-5">
          <div className="text-xs text-[#9A9CA3]">Top Speed</div>
          <div className="mt-1.5 font-mono text-3xl font-semibold text-[#E59A3D] tabular-nums">
            {peakRate}
            <span className="ml-1 font-sans text-xs font-normal text-[#9A9CA3]">cpm</span>
          </div>
          <div className="mt-1 text-[11px] text-[#6E717A] tabular-nums">
            {pairStats.length} pair{pairStats.length === 1 ? '' : 's'} practiced
          </div>
        </div>
      </div>

      {/* Daily Goal Bar */}
      <section className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F3F1ED]">Daily Goal</h2>
            <p className="mt-0.5 text-xs text-[#9A9CA3] tabular-nums">
              {drillsToday} / {store.settings.dailyGoalDrills} drills
              <span aria-hidden="true"> · </span>
              {minutesToday} / {store.settings.dailyGoalMinutes} min today
              {dailyPct >= 100 && (
                <span className="ml-2 font-medium text-[#4FB37B]">Goal reached</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#9A9CA3]">
            <label className="flex items-center gap-1.5">
              <span>Drills:</span>
              <select
                value={store.settings.dailyGoalDrills}
                onChange={(e) =>
                  onUpdateSettings({ dailyGoalDrills: Number(e.target.value) })
                }
                className="min-h-[34px] rounded-lg border border-white/10 bg-[#111317] px-2 text-xs text-[#F3F1ED]"
              >
                {[1, 2, 3, 5, 10].map((v) => (
                  <option key={v} value={v}>
                    {v}/day
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span>Min:</span>
              <select
                value={store.settings.dailyGoalMinutes}
                onChange={(e) =>
                  onUpdateSettings({ dailyGoalMinutes: Number(e.target.value) })
                }
                className="min-h-[34px] rounded-lg border border-white/10 bg-[#111317] px-2 text-xs text-[#F3F1ED]"
              >
                {[5, 10, 15, 20, 30].map((v) => (
                  <option key={v} value={v}>
                    {v}m
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/8">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              dailyPct >= 100 ? 'bg-[#4FB37B]' : 'bg-[#E59A3D]'
            }`}
            style={{ width: `${dailyPct}%` }}
          />
        </div>
      </section>

      {/* Chart + Personal Best split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <ProgressionChart drills={store.drills} />
        </div>

        {/* Personal Bests by Chord Pair */}
        <section
          className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6 lg:col-span-5"
          aria-label="Personal bests by chord pair"
        >
          <h2 className="text-lg font-semibold text-[#F3F1ED]">Personal Bests</h2>
          <p className="mt-0.5 text-xs text-[#9A9CA3]">
            Top changes-per-minute score for each pair.
          </p>

          {pairStats.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-[#111317] p-6 text-center">
              <p className="text-xs text-[#9A9CA3]">
                No chord pairs practiced yet. Start with A ↔ D in Drills.
              </p>
              <button
                type="button"
                onClick={() => onDrillPair('A', 'D')}
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#E59A3D] px-3.5 py-2 text-xs font-semibold text-[#0E0F12] hover:bg-[#F0AD56] cursor-pointer"
              >
                <span>Drill A ↔ D</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-white/6">
              {pairStats.map((stat) => (
                <div
                  key={stat.pairKey}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="font-display text-base font-semibold text-[#F3F1ED]">
                      {formatPairLabel(stat.pairKey)}
                    </div>
                    <div className="text-[11px] text-[#6E717A] tabular-nums">
                      {stat.attempts} run{stat.attempts === 1 ? '' : 's'} · Avg {stat.averageCount} cpm
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <div className="font-mono text-lg font-semibold text-[#E59A3D]">
                        {stat.personalBest}
                      </div>
                      <div className="text-[10px] text-[#6E717A]">PB cpm</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDrillPair(stat.chordA, stat.chordB)}
                      aria-label={`Practice ${formatPairLabel(stat.pairKey)}`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-[#1D2026] text-[#F3F1ED] hover:border-[#E59A3D]/60 hover:text-[#E59A3D] cursor-pointer"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Milestones */}
      <section className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#F3F1ED]">Milestones</h2>
          <span className="text-xs text-[#9A9CA3] tabular-nums">
            {earnedCount} / {milestones.length} earned
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {milestones.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl border p-4 ${
                m.achieved
                  ? 'border-[#4FB37B]/35 bg-[#4FB37B]/8'
                  : 'border-white/8 bg-[#111317]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-[#F3F1ED]">
                  {m.title}
                </span>
                {m.achieved && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#4FB37B] text-[#0E0F12]">
                    <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#9A9CA3]">
                {m.description}
              </p>
              <div className="mt-3 flex items-center justify-between text-[11px] tabular-nums">
                <span className={m.achieved ? 'text-[#4FB37B]' : 'text-[#6E717A]'}>
                  {m.achieved ? 'Achieved' : m.progressLabel}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Google Drive Sync + JSON Backup split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <GoogleDriveSyncCard
            clientId={store.settings.driveClientId}
            autoSyncAfterDrill={store.settings.autoSyncAfterDrill}
            lastSyncedAt={store.settings.lastSyncedAt}
            isConnected={isDriveConnected}
            syncStatus={syncStatus}
            conflict={conflict}
            onClientIdChange={(val) => onUpdateSettings({ driveClientId: val })}
            onAutoSyncChange={(val) => onUpdateSettings({ autoSyncAfterDrill: val })}
            onConnect={onConnectDrive}
            onDisconnect={onDisconnectDrive}
            onSyncNow={onSyncNow}
            onResolveConflict={onResolveConflict}
            onDismissConflict={onDismissConflict}
          />
        </div>

        {/* Manual JSON Backup & Restore */}
        <section
          className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6 lg:col-span-5"
          aria-label="Backup and Restore"
        >
          <h2 className="text-lg font-semibold text-[#F3F1ED]">File Backup</h2>
          <p className="mt-0.5 text-xs text-[#9A9CA3]">
            Export a portable JSON backup or import progress saved on another device.
          </p>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => downloadJsonBackup(store)}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#1D2026] px-4 py-2.5 text-sm font-medium text-[#F3F1ED] transition-colors hover:bg-[#262A32] cursor-pointer"
            >
              <Download className="h-4 w-4 text-[#E59A3D]" aria-hidden="true" />
              <span>Export Backup (.json)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-transparent px-4 py-2.5 text-sm font-medium text-[#F3F1ED] transition-colors hover:bg-white/5 cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#9A9CA3]" aria-hidden="true" />
              <span>Import Backup (.json)</span>
            </button>
          </div>

          {importError && (
            <p className="mt-3 text-xs text-[#E06C65]" role="alert">
              {importError}
            </p>
          )}
          {importNotice && (
            <p className="mt-3 text-xs text-[#4FB37B]" role="status">
              {importNotice}
            </p>
          )}
        </section>
      </div>

      {/* Recent Drill History */}
      {recentDrills.length > 0 && (
        <section className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-[#F3F1ED]">Recent History</h2>
          <div className="mt-3 divide-y divide-white/6">
            {recentDrills.map((d) => {
              const pairLbl = formatPairLabel(normalizePairKey(d.chordA, d.chordB));
              const rate = computeChangesPerMin(d);
              return (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-[#F3F1ED]">{pairLbl}</div>
                    <div className="text-xs text-[#6E717A] tabular-nums">
                      {new Date(d.date).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                      <span aria-hidden="true"> · </span>
                      {d.durationSec}s
                      {d.bpm ? ` · ${d.bpm} BPM` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base font-semibold text-[#F3F1ED] tabular-nums">
                      {rate}
                      <span className="ml-1 font-sans text-xs font-normal text-[#9A9CA3]">
                        cpm
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(d.id)}
                      aria-label={`Delete ${pairLbl} drill`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[#6E717A] transition-colors hover:bg-white/5 hover:text-[#E06C65] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Import Merge / Overwrite Confirmation Modal */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
          onClick={() => setPendingImport(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#16181D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="import-modal-title" className="text-lg font-semibold text-[#F3F1ED]">
              Import Backup
            </h3>
            <p className="mt-1.5 text-sm text-[#9A9CA3]">
              Validated <strong className="text-[#F3F1ED]">{pendingImport.fileName}</strong>:
            </p>
            <div className="mt-3 rounded-xl border border-white/8 bg-[#111317] p-3.5 text-xs text-[#9A9CA3] tabular-nums">
              <div>
                Drills found:{' '}
                <strong className="text-[#F3F1ED]">{pendingImport.data.drills.length}</strong>
              </div>
              <div className="mt-1">
                Checklist checks:{' '}
                <strong className="text-[#F3F1ED]">
                  {computeMasteryCounts(pendingImport.data.checklist).checked}
                </strong>{' '}
                / {computeMasteryCounts(pendingImport.data.checklist).total}
              </div>
              <div className="mt-1">
                Last updated:{' '}
                <span className="text-[#F3F1ED]">
                  {new Date(pendingImport.data.updatedAt).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => applyImport('merge')}
                className="min-h-[44px] w-full rounded-xl bg-[#E59A3D] px-4 py-2 text-sm font-semibold text-[#0E0F12] hover:bg-[#F0AD56] cursor-pointer"
              >
                Merge with Current Data
              </button>
              <button
                type="button"
                onClick={() => applyImport('overwrite')}
                className="min-h-[44px] w-full rounded-xl border border-[#E06C65]/40 bg-[#E06C65]/10 px-4 py-2 text-sm font-medium text-[#E06C65] hover:bg-[#E06C65]/18 cursor-pointer"
              >
                Overwrite Local Data
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[40px] w-full rounded-lg text-xs text-[#9A9CA3] hover:text-[#F3F1ED] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Drill Confirmation Modal */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-drill-title"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#16181D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-drill-title" className="text-lg font-semibold text-[#F3F1ED]">
              Remove drill entry?
            </h3>
            <p className="mt-1.5 text-sm text-[#9A9CA3]">
              This will remove the session from your local history and update your averages.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[44px] rounded-xl border border-white/12 bg-[#1D2026] px-4 py-2 text-sm font-medium text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDrill(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="min-h-[44px] rounded-xl bg-[#E06C65] px-4 py-2 text-sm font-semibold text-[#0E0F12] hover:bg-[#E8827C] cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
