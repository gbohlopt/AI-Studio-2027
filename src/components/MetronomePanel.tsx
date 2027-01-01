import { useEffect, useRef, useState } from 'react';
import { Minus, Play, Plus, Square, Volume2, VolumeX } from 'lucide-react';
import { AcousticMetronome } from '../audio/metronome';

interface MetronomePanelProps {
  bpm: number;
  beatsPerBar: 2 | 3 | 4;
  syncWithDrill: boolean;
  onBpmChange: (bpm: number) => void;
  onBeatsChange: (beats: 2 | 3 | 4) => void;
  onSyncWithDrillChange: (enabled: boolean) => void;
  externalSignal?: { action: 'start' | 'stop'; nonce: number } | null;
}

const TEMPO_HINTS: { max: number; label: string }[] = [
  { max: 56, label: 'Very slow' },
  { max: 72, label: 'Steady beginner' },
  { max: 92, label: 'Comfortable' },
  { max: 112, label: 'Moderate' },
  { max: 140, label: 'Brisk' },
];

export function MetronomePanel({
  bpm,
  beatsPerBar,
  syncWithDrill,
  onBpmChange,
  onBeatsChange,
  onSyncWithDrillChange,
  externalSignal,
}: MetronomePanelProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeBeat, setActiveBeat] = useState<number>(-1);
  const [beatFlashKey, setBeatFlashKey] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [volume, setVolume] = useState(0.75);
  const tapTimesRef = useRef<number[]>([]);
  const metroRef = useRef<AcousticMetronome | null>(null);

  useEffect(() => {
    const metro = new AcousticMetronome({
      onBeat: (beatIndex) => {
        setActiveBeat(beatIndex);
        setBeatFlashKey((k) => k + 1);
      },
    });
    metroRef.current = metro;
    return () => {
      metro.stop();
      metroRef.current = null;
    };
  }, []);

  useEffect(() => {
    metroRef.current?.setBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    metroRef.current?.setBeatsPerBar(beatsPerBar);
  }, [beatsPerBar]);

  useEffect(() => {
    metroRef.current?.setSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    metroRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (!externalSignal || !metroRef.current) return;
    if (externalSignal.action === 'start') {
      metroRef.current.start();
      setIsPlaying(true);
    } else {
      metroRef.current.stop();
      setIsPlaying(false);
      setActiveBeat(-1);
    }
  }, [externalSignal]);

  const togglePlay = () => {
    const metro = metroRef.current;
    if (!metro) return;
    if (isPlaying) {
      metro.stop();
      setIsPlaying(false);
      setActiveBeat(-1);
    } else {
      metro.setBpm(bpm);
      metro.setBeatsPerBar(beatsPerBar);
      metro.setSoundEnabled(soundEnabled);
      metro.setVolume(volume);
      metro.start();
      setIsPlaying(true);
    }
  };

  const adjustBpm = (delta: number) => {
    const next = Math.max(40, Math.min(140, bpm + delta));
    onBpmChange(next);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    if (recent.length > 5) recent.shift();
    tapTimesRef.current = recent;

    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) {
        sum += recent[i] - recent[i - 1];
      }
      const avgMs = sum / (recent.length - 1);
      const calculated = Math.round(60000 / avgMs);
      onBpmChange(Math.max(40, Math.min(140, calculated)));
    }
  };

  const tempoHint = TEMPO_HINTS.find((h) => bpm <= h.max)?.label ?? 'Brisk';

  return (
    <section
      className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6"
      aria-label="Metronome"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#F3F1ED]">Metronome</h2>
          <p className="mt-0.5 text-xs text-[#9A9CA3]">
            Change chords cleanly on beat 1 · {tempoHint}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          aria-label={soundEnabled ? 'Mute metronome click' : 'Enable metronome click'}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/8 bg-[#1D2026] text-[#F3F1ED] transition-colors hover:bg-[#262A32] cursor-pointer"
        >
          {soundEnabled ? (
            <Volume2 className="h-4 w-4 text-[#E59A3D]" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 text-[#9A9CA3]" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Big BPM Readout */}
      <div className="mt-5 flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-5xl font-semibold tracking-tight text-[#F3F1ED] tabular-nums">
            {bpm}
          </span>
          <span className="text-xs font-medium text-[#9A9CA3]">BPM</span>
        </div>

        {/* Beats per bar segmented control */}
        <div
          className="inline-flex items-center gap-1 rounded-lg border border-white/8 bg-[#111317] p-1"
          role="group"
          aria-label="Beats per bar"
        >
          {([2, 3, 4] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onBeatsChange(b)}
              className={`min-h-[32px] min-w-[38px] rounded-md px-2 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                beatsPerBar === b
                  ? 'bg-[#262932] text-[#F3F1ED]'
                  : 'text-[#9A9CA3] hover:text-[#F3F1ED]'
              }`}
            >
              {b}/4
            </button>
          ))}
        </div>
      </div>

      {/* Visual pulsing beat indicator */}
      <div
        className="mt-5 grid gap-2.5"
        style={{ gridTemplateColumns: `repeat(${beatsPerBar}, minmax(0, 1fr))` }}
        aria-live="off"
      >
        {Array.from({ length: beatsPerBar }, (_, idx) => {
          const isCurrent = isPlaying && activeBeat === idx;
          const isAccent = idx === 0;
          return (
            <div
              key={`${idx}-${isCurrent ? beatFlashKey : 'idle'}`}
              className={`flex h-12 items-center justify-center rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors duration-75 ${
                isCurrent
                  ? isAccent
                    ? 'beat-active border-[#E59A3D] bg-[#E59A3D] text-[#0E0F12]'
                    : 'beat-active border-white/40 bg-[#F3F1ED] text-[#0E0F12]'
                  : 'border-white/8 bg-[#111317] text-[#6E717A]'
              }`}
            >
              {idx + 1}
            </div>
          );
        })}
      </div>

      {/* Slider & fine tuning */}
      <div className="mt-5 space-y-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => adjustBpm(-5)}
            aria-label="Decrease BPM by 5"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/8 bg-[#1D2026] text-xs font-medium text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
          >
            -5
          </button>
          <button
            type="button"
            onClick={() => adjustBpm(-1)}
            aria-label="Decrease BPM by 1"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/8 bg-[#1D2026] text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <input
            type="range"
            min={40}
            max={140}
            step={1}
            value={bpm}
            onChange={(e) => onBpmChange(Number(e.target.value))}
            aria-label="Tempo in beats per minute"
            className="fp-slider w-full cursor-pointer"
          />
          <button
            type="button"
            onClick={() => adjustBpm(1)}
            aria-label="Increase BPM by 1"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/8 bg-[#1D2026] text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => adjustBpm(5)}
            aria-label="Increase BPM by 5"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/8 bg-[#1D2026] text-xs font-medium text-[#F3F1ED] hover:bg-[#262A32] cursor-pointer"
          >
            +5
          </button>
        </div>
        <div className="flex items-center justify-between text-[11px] text-[#6E717A] tabular-nums">
          <span>40 BPM</span>
          <span>Switch every {beatsPerBar} beats</span>
          <span>140 BPM</span>
        </div>
      </div>

      {/* Primary controls */}
      <div className="mt-5 grid grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          className={`col-span-3 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
            isPlaying
              ? 'bg-[#E06C65] text-[#0E0F12] hover:bg-[#E8827C]'
              : 'bg-[#F3F1ED] text-[#0E0F12] hover:bg-white'
          }`}
        >
          {isPlaying ? (
            <>
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Start Click</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleTapTempo}
          className="col-span-2 inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/10 bg-[#1D2026] px-3 py-2.5 text-sm font-medium text-[#F3F1ED] transition-colors hover:bg-[#262A32] active:scale-[0.97] cursor-pointer"
        >
          Tap Tempo
        </button>
      </div>

      {/* Volume & sync toggle */}
      <div className="mt-5 space-y-3 border-t border-white/8 pt-4">
        <div className="flex items-center gap-3">
          <span className="w-16 text-xs text-[#9A9CA3]">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={soundEnabled ? volume : 0}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              setSoundEnabled(v > 0);
            }}
            aria-label="Metronome volume"
            className="fp-slider w-full cursor-pointer"
          />
          <span className="w-10 text-right font-mono text-xs text-[#9A9CA3] tabular-nums">
            {soundEnabled ? `${Math.round(volume * 100)}%` : 'Off'}
          </span>
        </div>

        <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3">
          <span className="text-xs text-[#9A9CA3]">Start &amp; stop with drill timer</span>
          <input
            type="checkbox"
            checked={syncWithDrill}
            onChange={(e) => onSyncWithDrillChange(e.target.checked)}
            className="h-4 w-4 rounded accent-[#E59A3D] cursor-pointer"
          />
        </label>
      </div>
    </section>
  );
}
