import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Music, Timer, WifiOff } from 'lucide-react';
import { ChordsTab } from './components/ChordsTab';
import { DrillsTab } from './components/DrillsTab';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ProgressTab } from './components/ProgressTab';
import { normalizePairKey } from './data/chords';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  clearDriveSession,
  hasActiveDriveToken,
  performDriveSync,
  pushResolvedStoreToDrive,
  requestDriveAccessToken,
} from './services/googleDrive';
import {
  computeChangesPerMin,
  computePairStats,
  loadStore,
  mergeStores,
  saveStore,
} from './services/storage';
import type {
  AppSettings,
  AppTab,
  ChordId,
  ChordMasteryChecks,
  DrillRecord,
  DriveSyncConflict,
  ProgressStore,
  SyncStatus,
} from './types';

const NAV_ITEMS: { id: AppTab; label: string; Icon: typeof Music }[] = [
  { id: 'chords', label: 'Chords', Icon: Music },
  { id: 'drills', label: 'Drills', Icon: Timer },
  { id: 'progress', label: 'Progress', Icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('chords');
  const [store, setStore] = useState<ProgressStore>(() => loadStore());
  const [drillPair, setDrillPair] = useState<{ a: ChordId; b: ChordId }>({
    a: 'A',
    b: 'D',
  });

  const [isDriveConnected, setIsDriveConnected] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'idle' });
  const [conflict, setConflict] = useState<DriveSyncConflict | null>(null);

  const isOnline = useOnlineStatus();
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    saveStore(store);
  }, [store]);

  const runDriveSync = useCallback(async (targetStore: ProgressStore) => {
    const clientId = targetStore.settings.driveClientId.trim();
    if (!clientId) {
      setSyncStatus({ state: 'error', message: 'Enter your Google OAuth Client ID first.' });
      return;
    }
    setSyncStatus({ state: 'syncing', message: 'Syncing with Google Drive…' });
    try {
      const outcome = await performDriveSync(clientId, targetStore);
      setIsDriveConnected(hasActiveDriveToken());

      if (outcome.kind === 'pushed') {
        setStore((prev) => ({
          ...prev,
          settings: { ...prev.settings, lastSyncedAt: outcome.syncedAt },
        }));
        setSyncStatus({
          state: 'success',
          message: 'Saved your latest progress to Google Drive.',
        });
      } else if (outcome.kind === 'pulled') {
        setStore({
          ...outcome.store,
          settings: {
            ...outcome.store.settings,
            driveClientId: targetStore.settings.driveClientId,
            autoSyncAfterDrill: targetStore.settings.autoSyncAfterDrill,
            lastSyncedAt: outcome.syncedAt,
          },
        });
        setSyncStatus({
          state: 'success',
          message: 'Downloaded newer progress from Google Drive.',
        });
      } else if (outcome.kind === 'up-to-date') {
        setStore((prev) => ({
          ...prev,
          settings: { ...prev.settings, lastSyncedAt: outcome.syncedAt },
        }));
        setSyncStatus({ state: 'success', message: 'Already up to date with Google Drive.' });
      } else if (outcome.kind === 'conflict') {
        setConflict({
          localStore: targetStore,
          remoteStore: outcome.remoteStore,
          remoteFileId: outcome.fileId,
        });
        setSyncStatus({
          state: 'conflict',
          message: 'Both this device and Google Drive have new changes. Pick how to reconcile.',
        });
      }
    } catch (err) {
      setIsDriveConnected(hasActiveDriveToken());
      setSyncStatus({
        state: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to sync with Google Drive right now.',
      });
    }
  }, []);

  const handleConnectDrive = useCallback(async () => {
    const clientId = storeRef.current.settings.driveClientId.trim();
    if (!clientId) {
      setSyncStatus({ state: 'error', message: 'Paste your Google OAuth Client ID first.' });
      return;
    }
    setSyncStatus({ state: 'syncing', message: 'Requesting Google Drive permission…' });
    try {
      await requestDriveAccessToken(clientId, { prompt: 'consent' });
      setIsDriveConnected(true);
      await runDriveSync(storeRef.current);
    } catch (err) {
      setIsDriveConnected(false);
      setSyncStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Google Drive connection cancelled.',
      });
    }
  }, [runDriveSync]);

  const handleDisconnectDrive = useCallback(() => {
    clearDriveSession();
    setIsDriveConnected(false);
    setConflict(null);
    setSyncStatus({ state: 'idle', message: 'Disconnected from Google Drive.' });
  }, []);

  const handleSyncNow = useCallback(() => {
    runDriveSync(storeRef.current);
  }, [runDriveSync]);

  const handleResolveConflict = useCallback(
    async (choice: 'local' | 'remote' | 'merge') => {
      if (!conflict) return;
      const clientId = storeRef.current.settings.driveClientId.trim();
      setSyncStatus({ state: 'syncing', message: 'Applying conflict resolution…' });
      try {
        if (choice === 'remote') {
          const syncedAt = new Date().toISOString();
          setStore({
            ...conflict.remoteStore,
            settings: {
              ...conflict.remoteStore.settings,
              driveClientId: clientId,
              autoSyncAfterDrill: storeRef.current.settings.autoSyncAfterDrill,
              lastSyncedAt: syncedAt,
            },
          });
          setConflict(null);
          setSyncStatus({ state: 'success', message: 'Loaded progress from Google Drive.' });
          return;
        }

        const nextStore =
          choice === 'merge'
            ? mergeStores(conflict.localStore, conflict.remoteStore)
            : { ...conflict.localStore, updatedAt: new Date().toISOString() };

        const syncedAt = await pushResolvedStoreToDrive(
          clientId,
          nextStore,
          conflict.remoteFileId
        );
        setStore({
          ...nextStore,
          settings: { ...nextStore.settings, lastSyncedAt: syncedAt },
        });
        setConflict(null);
        setSyncStatus({
          state: 'success',
          message:
            choice === 'merge'
              ? 'Merged both devices and updated Google Drive.'
              : 'Kept local progress and updated Google Drive.',
        });
      } catch (err) {
        setSyncStatus({
          state: 'error',
          message: err instanceof Error ? err.message : 'Could not resolve sync conflict.',
        });
      }
    },
    [conflict]
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setStore((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleCompleteDrill = useCallback(
    (payload: Omit<DrillRecord, 'id' | 'date'>): { isNewPb: boolean; autoChecked30: boolean } => {
      const prevStats = computePairStats(storeRef.current.drills);
      const pairKey = normalizePairKey(payload.chordA, payload.chordB);
      const prevPb = prevStats.find((s) => s.pairKey === pairKey)?.personalBest ?? 0;

      const record: DrillRecord = {
        ...payload,
        id: `drill-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: new Date().toISOString(),
      };
      const rate = computeChangesPerMin(record);
      const isNewPb = rate > 0 && rate > prevPb;
      const reached30 = rate >= 30;

      const prevChecklist = storeRef.current.checklist;
      const autoChecked30 =
        reached30 &&
        (!prevChecklist[payload.chordA].thirtyPerMin ||
          !prevChecklist[payload.chordB].thirtyPerMin);

      const nextStore: ProgressStore = {
        ...storeRef.current,
        updatedAt: record.date,
        drills: [...storeRef.current.drills, record],
        checklist: reached30
          ? {
              ...prevChecklist,
              [payload.chordA]: {
                ...prevChecklist[payload.chordA],
                thirtyPerMin: true,
              },
              [payload.chordB]: {
                ...prevChecklist[payload.chordB],
                thirtyPerMin: true,
              },
            }
          : prevChecklist,
      };

      setStore(nextStore);

      if (
        nextStore.settings.autoSyncAfterDrill &&
        nextStore.settings.driveClientId.trim() &&
        hasActiveDriveToken() &&
        isOnline
      ) {
        window.setTimeout(() => {
          runDriveSync(nextStore);
        }, 250);
      }

      return { isNewPb, autoChecked30 };
    },
    [isOnline, runDriveSync]
  );

  const handleToggleChecklist = useCallback(
    (chordId: ChordId, key: keyof ChordMasteryChecks) => {
      setStore((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        checklist: {
          ...prev.checklist,
          [chordId]: {
            ...prev.checklist[chordId],
            [key]: !prev.checklist[chordId][key],
          },
        },
      }));
    },
    []
  );

  const handleDeleteDrill = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      drills: prev.drills.filter((d) => d.id !== id),
    }));
  }, []);

  const handleImportStore = useCallback(
    (imported: ProgressStore, mode: 'merge' | 'overwrite') => {
      setStore((prev) => {
        if (mode === 'merge') {
          return mergeStores(prev, imported);
        }
        return {
          ...imported,
          updatedAt: new Date().toISOString(),
          settings: {
            ...imported.settings,
            driveClientId: imported.settings.driveClientId || prev.settings.driveClientId,
          },
        };
      });
    },
    []
  );

  const handlePracticeChordFromLibrary = useCallback((chordId: ChordId) => {
    const partnerMap: Record<ChordId, ChordId> = {
      A: 'D',
      D: 'E',
      E: 'A',
      Em: 'G',
      Am: 'C',
      G: 'C',
      C: 'G',
    };
    setDrillPair({ a: chordId, b: partnerMap[chordId] });
    setActiveTab('drills');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleDrillPairFromProgress = useCallback((a: ChordId, b: ChordId) => {
    setDrillPair({ a, b });
    setActiveTab('drills');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="min-h-dvh bg-[#0E0F12] text-[#F3F1ED]">
      {/* Sticky Top Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0E0F12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('chords');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-semibold tracking-tight text-[#F3F1ED] whitespace-nowrap shrink-0"
          >
            FretPulse
          </a>

          <nav
            className="hidden items-center gap-7 md:flex"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative min-h-[56px] px-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#F3F1ED]' : 'text-[#9A9CA3] hover:text-[#F3F1ED]'
                  }`}
                >
                  {label}
                  {active && (
                    <span
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#E59A3D]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 md:pb-14 md:pt-8">
        {!isOnline && (
          <div
            className="mb-5 flex items-center gap-2 rounded-xl border border-[#E59A3D]/30 bg-[#E59A3D]/10 px-3.5 py-2.5 text-xs text-[#F3F1ED]"
            role="status"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-[#E59A3D]" aria-hidden="true" />
            <span>Offline mode — chords, audio playback, drills, and local progress remain fully available.</span>
          </div>
        )}

        {activeTab === 'chords' && (
          <ChordsTab
            checklist={store.checklist}
            onPracticeChord={handlePracticeChordFromLibrary}
          />
        )}

        {activeTab === 'drills' && (
          <DrillsTab
            chordA={drillPair.a}
            chordB={drillPair.b}
            onChangePair={(a, b) => setDrillPair({ a, b })}
            drills={store.drills}
            checklist={store.checklist}
            settings={store.settings}
            onUpdateSettings={handleUpdateSettings}
            onCompleteDrill={handleCompleteDrill}
            onToggleChecklist={handleToggleChecklist}
            onViewProgress={() => {
              setActiveTab('progress');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressTab
            store={store}
            isDriveConnected={isDriveConnected}
            syncStatus={syncStatus}
            conflict={conflict}
            onUpdateSettings={handleUpdateSettings}
            onDrillPair={handleDrillPairFromProgress}
            onDeleteDrill={handleDeleteDrill}
            onImportStore={handleImportStore}
            onConnectDrive={handleConnectDrive}
            onDisconnectDrive={handleDisconnectDrive}
            onSyncNow={handleSyncNow}
            onResolveConflict={handleResolveConflict}
            onDismissConflict={() => setConflict(null)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (thumb-zone) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/8 bg-[#0E0F12]/95 backdrop-blur-md pb-safe md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid h-16 grid-cols-3 items-center">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#E59A3D]' : 'text-[#9A9CA3]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
