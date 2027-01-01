import { useCallback, useRef, useState } from 'react';
import { ArrowRight, Check, Play, Volume2 } from 'lucide-react';
import { playChord, playSingleString } from '../audio/guitarSynth';
import { CHORD_MAP, CHORDS, STRING_NAMES } from '../data/chords';
import type { ChordId, MasteryMap } from '../types';
import { FretboardDiagram } from './FretboardDiagram';

type ChordFilter = 'all' | 'anchor' | 'major' | 'minor';

interface ChordsTabProps {
  checklist: MasteryMap;
  onPracticeChord: (chordId: ChordId) => void;
}

const FILTERS: { id: ChordFilter; label: string }[] = [
  { id: 'all', label: 'All (7)' },
  { id: 'anchor', label: 'Anchor' },
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor' },
];

export function ChordsTab({ checklist, onPracticeChord }: ChordsTabProps) {
  const [filter, setFilter] = useState<ChordFilter>('all');
  const [selectedId, setSelectedId] = useState<ChordId>('A');
  const [activeStrings, setActiveStrings] = useState<number[]>([]);
  const timersRef = useRef<number[]>([]);

  const clearVibrationTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const flashString = useCallback((stringIndex: number, holdMs = 380) => {
    setActiveStrings((prev) => (prev.includes(stringIndex) ? prev : [...prev, stringIndex]));
    const t = window.setTimeout(() => {
      setActiveStrings((prev) => prev.filter((s) => s !== stringIndex));
    }, holdMs);
    timersRef.current.push(t);
  }, []);

  const handleStrum = useCallback(
    (chordId: ChordId, spreadMs = 28) => {
      const chord = CHORD_MAP[chordId];
      clearVibrationTimers();
      setActiveStrings([]);
      playChord(chord, {
        strumSpreadMs: spreadMs,
        direction: 'down',
        onStringPluck: (sIdx) => flashString(sIdx, 420),
      });
    },
    [clearVibrationTimers, flashString]
  );

  const handlePluckString = useCallback(
    (stringIndex: number, fret: number) => {
      playSingleString(stringIndex, fret, { volume: 0.58, durationSec: 2.6 });
      flashString(stringIndex, 420);
    },
    [flashString]
  );

  const filteredChords = CHORDS.filter((c) => {
    if (filter === 'anchor') return c.isAnchor;
    if (filter === 'major') return c.quality === 'major';
    if (filter === 'minor') return c.quality === 'minor';
    return true;
  });

  const selectedChord = CHORD_MAP[selectedId];
  const selectedChecks = checklist[selectedId];
  const completedCount =
    Number(selectedChecks.formCleanly) +
    Number(selectedChecks.zeroBuzz) +
    Number(selectedChecks.thirtyPerMin);

  const fingerEntries = selectedChord.frets
    .map((fret, idx) => ({
      stringName: STRING_NAMES[idx],
      fret,
      finger: selectedChord.fingers[idx],
    }))
    .filter((item) => item.fret > 0)
    .sort((a, b) => a.finger - b.finger);

  return (
    <div className="space-y-6">
      {/* Header & filter row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F3F1ED] sm:text-3xl">
            Open Chord Library
          </h1>
          <p className="mt-1 text-sm text-[#9A9CA3]">
            Standard tuning · E A D G B e · Tap any string on the diagram to hear its note.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 self-start rounded-xl bg-[#16181D] p-1 border border-white/8"
          role="tablist"
          aria-label="Filter chords"
        >
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFilter(item.id);
                  const nextList = CHORDS.filter((c) => {
                    if (item.id === 'anchor') return c.isAnchor;
                    if (item.id === 'major') return c.quality === 'major';
                    if (item.id === 'minor') return c.quality === 'minor';
                    return true;
                  });
                  if (!nextList.some((c) => c.id === selectedId) && nextList[0]) {
                    setSelectedId(nextList[0].id);
                  }
                }}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#262932] text-[#F3F1ED]'
                    : 'text-[#9A9CA3] hover:text-[#F3F1ED]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-column split on desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Chord card grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7 lg:gap-4">
          {filteredChords.map((chord) => {
            const isSelected = chord.id === selectedId;
            const cChecks = checklist[chord.id];
            const cDone =
              Number(cChecks.formCleanly) +
              Number(cChecks.zeroBuzz) +
              Number(cChecks.thirtyPerMin);

            return (
              <div
                key={chord.id}
                className={`flex flex-col rounded-2xl border transition-colors ${
                  isSelected
                    ? 'border-[#E59A3D]/60 bg-[#1B1D24]'
                    : 'border-white/8 bg-[#16181D] hover:border-white/16 hover:bg-[#191C22]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(chord.id);
                    handleStrum(chord.id, 26);
                  }}
                  className="flex flex-1 flex-col items-center p-4 pb-3 text-left cursor-pointer"
                >
                  <div className="flex w-full items-baseline justify-between gap-2">
                    <span className="font-display text-2xl font-semibold text-[#F3F1ED]">
                      {chord.name}
                    </span>
                    <span className="text-[11px] text-[#9A9CA3]">
                      {chord.isAnchor ? 'Anchor' : chord.quality === 'major' ? 'Major' : 'Minor'}
                    </span>
                  </div>

                  <div className="mt-2 flex w-full justify-center">
                    <FretboardDiagram chord={chord} size="compact" />
                  </div>

                  <div className="mt-2 flex w-full items-center justify-between text-xs text-[#9A9CA3] tabular-nums">
                    <span>{chord.notes.join(' · ')}</span>
                    {cDone === 3 ? (
                      <span className="inline-flex items-center gap-1 text-[#4FB37B]">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        3/3
                      </span>
                    ) : (
                      <span>{cDone}/3</span>
                    )}
                  </div>
                </button>

                <div className="border-t border-white/6 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(chord.id);
                      handleStrum(chord.id, 26);
                    }}
                    className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-[#E59A3D] transition-colors hover:bg-[#E59A3D]/10 cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Play Chord</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Focused Chord Studio Inspector */}
        <aside className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6 lg:sticky lg:top-20 lg:col-span-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-[#9A9CA3]">
                {selectedChord.difficultyLabel}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{completedCount} of 3 mastered</span>
              </div>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#F3F1ED]">
                {selectedChord.fullName}
              </h2>
              <div className="mt-1 text-xs text-[#9A9CA3]">
                Notes: {selectedChord.notes.join(' · ')}
              </div>
            </div>
          </div>

          {/* Large interactive SVG fretboard */}
          <div className="mt-5 flex flex-col items-center rounded-xl bg-[#111317] p-4 sm:p-5">
            <FretboardDiagram
              chord={selectedChord}
              size="large"
              activeStrings={activeStrings}
              interactive
              onStringClick={handlePluckString}
            />
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#9A9CA3]">
              <span>1 Index</span>
              <span aria-hidden="true">·</span>
              <span>2 Middle</span>
              <span aria-hidden="true">·</span>
              <span>3 Ring</span>
              <span aria-hidden="true">·</span>
              <span>4 Pinky</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#E59A3D]">* Root note</span>
            </div>
          </div>

          {/* Audio Playback Controls */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleStrum(selectedChord.id, 26)}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#E59A3D] px-4 py-2.5 text-sm font-semibold text-[#0E0F12] transition-colors hover:bg-[#F0AD56] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Play Chord</span>
            </button>
            <button
              type="button"
              onClick={() => handleStrum(selectedChord.id, 130)}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#1D2026] px-4 py-2.5 text-sm font-medium text-[#F3F1ED] transition-colors hover:bg-[#262A32] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Slow Strum</span>
            </button>
          </div>

          {/* Finger positions & coaching tip */}
          <div className="mt-5 border-t border-white/8 pt-4">
            <div className="text-xs font-medium text-[#F3F1ED]">Finger placement</div>
            <div className="mt-2 space-y-1.5 text-sm text-[#9A9CA3]">
              {fingerEntries.map((entry) => (
                <div
                  key={`${entry.stringName}-${entry.fret}`}
                  className="flex items-center justify-between tabular-nums"
                >
                  <span>
                    Finger <strong className="text-[#F3F1ED]">{entry.finger}</strong>
                  </span>
                  <span>
                    {entry.stringName} string · Fret {entry.fret}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 border-t border-white/8 pt-4">
            <div className="text-xs font-medium text-[#F3F1ED]">Practice tip</div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9A9CA3]">
              {selectedChord.tip}
            </p>
            {selectedChord.anchorNote && (
              <p className="mt-2 text-xs text-[#E59A3D]">{selectedChord.anchorNote}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onPracticeChord(selectedChord.id)}
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-transparent px-4 py-2.5 text-sm font-medium text-[#F3F1ED] transition-colors hover:border-[#E59A3D]/60 hover:text-[#E59A3D] cursor-pointer"
          >
            <span>Practice {selectedChord.name} in Drills</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </aside>
      </div>
    </div>
  );
}
