import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  Volume2,
} from 'lucide-react';
import { playChord, playCountInBeep, playDrillChime } from '../audio/guitarSynth';
import {
  CHORD_MAP,
  CHORD_ORDER,
  PRESET_PAIRS,
  normalizePairKey,
} from '../data/chords';
import { computePairStats } from '../services/storage';
import type {
  AppSettings,
  ChordId,
  ChordMasteryChecks,
  DrillRecord,
  MasteryMap,
} from '../types';
import { FretboardDiagram } from './FretboardDiagram';
import { MasteryChecklist } from './MasteryChecklist';
import { MetronomePanel } from './MetronomePanel';

interface DrillsTabProps {
  chordA: ChordId;
  chordB: ChordId;
  onChangePair: (a: ChordId, b: ChordId) => void;
  drills: DrillRecord[];
  checklist: MasteryMap;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCompleteDrill: (record: Omit<DrillRecord, 'id' | 'date'>) => { isNewPb: boolean; autoChecked30: boolean };
  onToggleChecklist: (chordId: ChordId, key: keyof ChordMasteryChecks) => void;
  onViewProgress: () => void;
}

type DrillPhase = 'idle' | 'countdown' | 'running' | 'paused' | 'finished';

export function DrillsTab({
  chordA,
  chordB,
  onChangePair,
  drills,
  checklist,
  settings,
  onUpdateSettings,
  onCompleteDrill,
  onToggleChecklist,
  onViewProgress,
}: DrillsTabProps) {
  const [durationSec, setDurationSec] = useState<60 | 30>(60);
  const [phase, setPhase] = useState<DrillPhase>('idle');
  const [countInSec, setCountInSec] = useState(3);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [changeCount, setChangeCount] = useState(0);
  const [lastResult, setLastResult] = useState<{
    count: number;
    durationSec: number;
    isNewPb: boolean;
    autoChecked30: boolean;
    pairLabel: string;
  } | null>(null);
  const [metroSignal, setMetroSignal] = useState<{
    action: 'start' | 'stop';
    nonce: number;
  } | null>(null);

  const countRef = useRef(0);
  const secondsLeftRef = useRef(60);
  const hasSavedCurrentRef = useRef(false);

  useEffect(() => {
    countRef.current = changeCount;
  }, [changeCount]);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  // Reset idle timer when duration changes
  useEffect(() => {
    if (phase === 'idle') {
      setSecondsLeft(durationSec);
    }
  }, [durationSec, phase]);

  const sendMetroSignal = useCallback(
    (action: 'start' | 'stop') => {
      if (!settings.syncMetronomeWithDrill) return;
      setMetroSignal({ action, nonce: Date.now() + Math.random() });
    },
    [settings.syncMetronomeWithDrill]
  );

  const finalizeDrill = useCallback(
    (completedDurationSec: number) => {
      if (hasSavedCurrentRef.current) return;
      hasSavedCurrentRef.current = true;
      setPhase('finished');
      sendMetroSignal('stop');
      playDrillChime();

      const finalCount = countRef.current;
      const result = onCompleteDrill({
        chordA,
        chordB,
        count: finalCount,
        durationSec: Math.max(1, completedDurationSec),
        bpm: settings.syncMetronomeWithDrill ? settings.metronomeBpm : undefined,
      });

      setLastResult({
        count: finalCount,
        durationSec: Math.max(1, completedDurationSec),
        isNewPb: result.isNewPb,
        autoChecked30: result.autoChecked30,
        pairLabel: `${chordA} ↔ ${chordB}`,
      });
    },
    [chordA, chordB, onCompleteDrill, sendMetroSignal, settings.metronomeBpm, settings.syncMetronomeWithDrill]
  );

  // 3-2-1 Count-in timer
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countInSec <= 0) {
      playCountInBeep(true);
      setPhase('running');
      sendMetroSignal('start');
      return;
    }
    playCountInBeep(false);
    const id = window.setTimeout(() => {
      setCountInSec((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(id);
  }, [phase, countInSec, sendMetroSignal]);

  // Main drill countdown timer
  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          window.setTimeout(() => finalizeDrill(durationSec), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, durationSec, finalizeDrill]);

  const registerTap = useCallback(() => {
    if (phase !== 'running') return;
    setChangeCount((c) => c + 1);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore vibration unsupported
      }
    }
  }, [phase]);

  // Spacebar listener for rapid chord change tallying
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (phase === 'running') {
        e.preventDefault();
        if (!e.repeat) {
          registerTap();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, registerTap]);

  const handleStart = () => {
    hasSavedCurrentRef.current = false;
    setLastResult(null);
    setChangeCount(0);
    setSecondsLeft(durationSec);
    if (settings.countInEnabled) {
      setCountInSec(3);
      setPhase('countdown');
    } else {
      playCountInBeep(true);
      setPhase('running');
      sendMetroSignal('start');
    }
  };

  const handlePauseResume = () => {
    if (phase === 'running') {
      setPhase('paused');
      sendMetroSignal('stop');
    } else if (phase === 'paused') {
      setPhase('running');
      sendMetroSignal('start');
    }
  };

  const handleReset = () => {
    hasSavedCurrentRef.current = false;
    setPhase('idle');
    setSecondsLeft(durationSec);
    setChangeCount(0);
    setLastResult(null);
    sendMetroSignal('stop');
  };

  const handleSaveEarly = () => {
    const elapsed = durationSec - secondsLeftRef.current;
    finalizeDrill(Math.max(1, elapsed));
  };

  const handleSwapChords = () => {
    if (phase === 'running' || phase === 'countdown') return;
    onChangePair(chordB, chordA);
  };

  const selectChordA = (nextA: ChordId) => {
    if (nextA === chordB) {
      onChangePair(nextA, chordA);
    } else {
      onChangePair(nextA, chordB);
    }
    setLastResult(null);
  };

  const selectChordB = (nextB: ChordId) => {
    if (nextB === chordA) {
      onChangePair(chordB, nextB);
    } else {
      onChangePair(chordA, nextB);
    }
    setLastResult(null);
  };

  const pairStatsList = computePairStats(drills);
  const currentPairKey = normalizePairKey(chordA, chordB);
  const currentPairStat = pairStatsList.find((s) => s.pairKey === currentPairKey);

  const defA = CHORD_MAP[chordA];
  const defB = CHORD_MAP[chordB];

  // Progress ring math
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringFraction = durationSec > 0 ? secondsLeft / durationSec : 0;
  const ringOffset = ringCircumference * (1 - ringFraction);

  const activeTurn: 'A' | 'B' = changeCount % 2 === 0 ? 'A' : 'B';

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const pairIsLocked = phase === 'running' || phase === 'countdown' || phase === 'paused';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F3F1ED] sm:text-3xl">
          One-Minute Changes
        </h1>
        <p className="mt-1 text-sm text-[#9A9CA3]">
          Pick two chords, start the timer, and tap the counter or press Spacebar for every clean switch.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Drill Workbench */}
        <section className="space-y-5 rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6 lg:col-span-7">
          {/* Quick preset pairs */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-[#9A9CA3]">
              <span>Quick pairs</span>
              {currentPairStat ? (
                <span className="tabular-nums">
                  PB: <strong className="text-[#E59A3D]">{currentPairStat.personalBest}</strong> cpm
                </span>
              ) : (
                <span>No score yet</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESET_PAIRS.map((pair) => {
                const isActive =
                  normalizePairKey(pair.a, pair.b) === currentPairKey;
                return (
                  <button
                    key={pair.label}
                    type="button"
                    disabled={pairIsLocked}
                    onClick={() => {
                      onChangePair(pair.a, pair.b);
                      setLastResult(null);
                    }}
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isActive
                        ? 'border-[#E59A3D]/60 bg-[#E59A3D]/14 text-[#E59A3D]'
                        : 'border-white/8 bg-[#111317] text-[#9A9CA3] hover:border-white/16 hover:text-[#F3F1ED]'
                    }`}
                  >
                    {pair.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chord A ↔ Chord B selectors */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#9A9CA3]">First chord</span>
              <select
                value={chordA}
                disabled={pairIsLocked}
                onChange={(e) => selectChordA(e.target.value as ChordId)}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111317] px-3 text-sm font-semibold text-[#F3F1ED] disabled:opacity-60"
              >
                {CHORD_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {CHORD_MAP[id].name} — {CHORD_MAP[id].fullName}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={pairIsLocked}
              onClick={handleSwapChords}
              aria-label="Swap chords"
              className="mt-5 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#1D2026] text-[#F3F1ED] transition-colors hover:bg-[#262A32] disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <label className="block">
              <span className="mb-1 block text-[11px] text-[#9A9CA3]">Second chord</span>
              <select
                value={chordB}
                disabled={pairIsLocked}
                onChange={(e) => selectChordB(e.target.value as ChordId)}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#111317] px-3 text-sm font-semibold text-[#F3F1ED] disabled:opacity-60"
              >
                {CHORD_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {CHORD_MAP[id].name} — {CHORD_MAP[id].fullName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Side-by-side chord diagrams with active alternation cue */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { side: 'A' as const, def: defA },
              { side: 'B' as const, def: defB },
            ].map(({ side, def }) => {
              const isTurn = phase === 'running' && activeTurn === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => playChord(def, { strumSpreadMs: 26 })}
                  className={`flex flex-col items-center rounded-xl border p-3 text-center transition-colors cursor-pointer ${
                    isTurn
                      ? 'border-[#E59A3D] bg-[#E59A3D]/8'
                      : 'border-white/8 bg-[#111317] hover:border-white/18'
                  }`}
                >
                  <div className="flex w-full items-center justify-between px-1">
                    <span className="font-display text-lg font-semibold text-[#F3F1ED]">
                      {def.name}
                    </span>
                    <Volume2
                      className={`h-3.5 w-3.5 ${isTurn ? 'text-[#E59A3D]' : 'text-[#6E717A]'}`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-1 flex w-full justify-center">
                    <FretboardDiagram chord={def} size="compact" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Countdown Ring & Controls */}
          <div className="flex flex-col gap-4 border-t border-white/8 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke={
                      phase === 'countdown'
                        ? '#9A9CA3'
                        : secondsLeft <= 10 && phase === 'running'
                          ? '#E06C65'
                          : '#E59A3D'
                    }
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-2xl font-semibold text-[#F3F1ED] tabular-nums">
                    {phase === 'countdown' ? countInSec : formatTimer(secondsLeft)}
                  </span>
                  <span className="text-[10px] text-[#9A9CA3]">
                    {phase === 'countdown'
                      ? 'Get ready'
                      : phase === 'paused'
                        ? 'Paused'
                        : phase === 'finished'
                          ? 'Done'
                          : `${durationSec}s`}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1 rounded-lg border border-white/8 bg-[#111317] p-1">
                  {([60, 30] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={pairIsLocked}
                      onClick={() => {
                        setDurationSec(sec);
                        setSecondsLeft(sec);
                      }}
                      className={`min-h-[32px] rounded-md px-3 text-xs font-medium tabular-nums cursor-pointer disabled:opacity-50 ${
                        durationSec === sec
                          ? 'bg-[#262932] text-[#F3F1ED]'
                          : 'text-[#9A9CA3] hover:text-[#F3F1ED]'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#9A9CA3]">
                  <input
                    type="checkbox"
                    checked={settings.countInEnabled}
                    disabled={pairIsLocked}
                    onChange={(e) =>
                      onUpdateSettings({ countInEnabled: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-[#E59A3D]"
                  />
                  <span>3s count-in</span>
                </label>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {phase === 'idle' || phase === 'finished' ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#E59A3D] px-6 py-2.5 text-sm font-semibold text-[#0E0F12] transition-colors hover:bg-[#F0AD56] active:scale-[0.98] sm:flex-none cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{phase === 'finished' ? 'Run Again' : 'Start Drill'}</span>
                </button>
              ) : (
                <>
                  {phase !== 'countdown' && (
                    <button
                      type="button"
                      onClick={handlePauseResume}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#F3F1ED] px-4 py-2 text-sm font-semibold text-[#0E0F12] hover:bg-white cursor-pointer"
                    >
                      {phase === 'running' ? (
                        <>
                          <Pause className="h-4 w-4" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveEarly}
                    disabled={phase === 'countdown' || changeCount === 0}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-white/12 bg-[#1D2026] px-4 py-2 text-xs font-medium text-[#F3F1ED] hover:bg-[#262A32] disabled:opacity-40 cursor-pointer"
                  >
                    Finish &amp; Save
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    aria-label="Reset drill"
                    className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-xl border border-white/10 bg-[#111317] text-[#9A9CA3] hover:text-[#F3F1ED] cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Large easily tappable counter pad */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={registerTap}
              disabled={phase !== 'running'}
              className={`flex min-h-[152px] w-full flex-col items-center justify-center rounded-2xl border-2 px-6 py-6 transition-all select-none ${
                phase === 'running'
                  ? 'border-[#E59A3D] bg-[#E59A3D]/12 text-[#F3F1ED] active:scale-[0.985] active:bg-[#E59A3D]/22 cursor-pointer'
                  : 'border-dashed border-white/14 bg-[#111317] text-[#9A9CA3] cursor-default'
              }`}
            >
              <span className="font-mono text-6xl font-bold leading-none tracking-tight text-[#F3F1ED] tabular-nums sm:text-7xl">
                {changeCount}
              </span>
              <span className="mt-2.5 text-sm font-medium text-[#9A9CA3]">
                {phase === 'running'
                  ? 'Tap anywhere here or press Spacebar'
                  : phase === 'countdown'
                    ? 'Starting in a moment…'
                    : phase === 'paused'
                      ? 'Resume timer to continue counting'
                      : 'Press Start Drill to begin counting changes'}
              </span>
            </button>

            <div className="flex items-center justify-between text-xs text-[#9A9CA3]">
              <button
                type="button"
                disabled={changeCount === 0 || (phase !== 'running' && phase !== 'paused')}
                onClick={() => setChangeCount((c) => Math.max(0, c - 1))}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-[#9A9CA3] transition-colors hover:bg-white/5 hover:text-[#F3F1ED] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo tap (-1)</span>
              </button>
              <span className="tabular-nums">
                Pace:{' '}
                <strong className="text-[#F3F1ED]">
                  {phase === 'running' || phase === 'paused'
                    ? (() => {
                        const elapsed = durationSec - secondsLeft;
                        return elapsed > 0 ? Math.round((changeCount / elapsed) * 60) : 0;
                      })()
                    : durationSec === 60
                      ? changeCount
                      : Math.round(changeCount * 2)}
                </strong>{' '}
                / min
              </span>
            </div>
          </div>

          {/* Post-drill saved banner */}
          {lastResult && (
            <div className="rounded-xl border border-[#4FB37B]/40 bg-[#4FB37B]/10 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-[#F3F1ED]">
                    Drill saved · {lastResult.pairLabel} ·{' '}
                    <span className="tabular-nums">{lastResult.count}</span> changes
                    {lastResult.durationSec !== 60 && ` in ${lastResult.durationSec}s`}
                  </div>
                  <p className="mt-0.5 text-xs text-[#9A9CA3]">
                    {lastResult.isNewPb
                      ? 'New personal best for this chord pair.'
                      : 'Added to your local practice history.'}
                    {lastResult.autoChecked30
                      ? ' Marked 30+ changes/min on your checklist.'
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onViewProgress}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#16181D] px-3.5 py-2 text-xs font-medium text-[#F3F1ED] hover:bg-[#1D2026] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View Progress</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Built-in Metronome */}
        <div className="lg:col-span-5">
          <MetronomePanel
            bpm={settings.metronomeBpm}
            beatsPerBar={settings.metronomeBeats}
            syncWithDrill={settings.syncMetronomeWithDrill}
            onBpmChange={(bpm) => onUpdateSettings({ metronomeBpm: bpm })}
            onBeatsChange={(beats) => onUpdateSettings({ metronomeBeats: beats })}
            onSyncWithDrillChange={(enabled) =>
              onUpdateSettings({ syncMetronomeWithDrill: enabled })
            }
            externalSignal={metroSignal}
          />
        </div>
      </div>

      {/* Full-width Mastery Checklist */}
      <MasteryChecklist checklist={checklist} onToggle={onToggleChecklist} />
    </div>
  );
}
