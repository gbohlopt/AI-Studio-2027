import { Check } from 'lucide-react';
import { CHORDS } from '../data/chords';
import { computeMasteryCounts } from '../services/storage';
import type { ChordId, ChordMasteryChecks, MasteryMap } from '../types';

interface MasteryChecklistProps {
  checklist: MasteryMap;
  onToggle: (chordId: ChordId, key: keyof ChordMasteryChecks) => void;
}

const CRITERIA: { key: keyof ChordMasteryChecks; label: string; shortLabel: string }[] = [
  { key: 'formCleanly', label: 'Can form cleanly', shortLabel: 'Form cleanly' },
  { key: 'zeroBuzz', label: 'Zero muted/buzzing strings', shortLabel: 'No buzz/mutes' },
  { key: 'thirtyPerMin', label: '30+ changes/min', shortLabel: '30+ changes/min' },
];

export function MasteryChecklist({ checklist, onToggle }: MasteryChecklistProps) {
  const { checked, total, fullyMasteredChords } = computeMasteryCounts(checklist);
  const pct = total > 0 ? Math.round((checked / total) * 100) : 0;

  return (
    <section
      className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6"
      aria-label="Chord Mastery Checklist"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#F3F1ED]">Chord Mastery Checklist</h2>
          <p className="mt-0.5 text-xs text-[#9A9CA3]">
            Track clean finger shape, ring clarity, and change speed for each chord.
          </p>
        </div>
        <div className="text-xs text-[#9A9CA3] tabular-nums">
          <strong className="text-[#F3F1ED]">{checked}</strong> / {total} checks
          <span aria-hidden="true"> · </span>
          {fullyMasteredChords.length} chord{fullyMasteredChords.length === 1 ? '' : 's'} mastered
        </div>
      </div>

      {/* Subtle mastery bar */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
        <div
          className="h-full rounded-full bg-[#4FB37B] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Desktop column headers */}
      <div className="mt-5 hidden grid-cols-[120px_1fr_1fr_1fr] items-center gap-4 border-b border-white/8 pb-2.5 text-xs text-[#6E717A] md:grid">
        <span>Chord</span>
        {CRITERIA.map((item) => (
          <span key={item.key}>{item.label}</span>
        ))}
      </div>

      {/* Rows */}
      <div className="divide-y divide-white/6">
        {CHORDS.map((chord) => {
          const entry = checklist[chord.id];
          const doneCount =
            Number(entry.formCleanly) + Number(entry.zeroBuzz) + Number(entry.thirtyPerMin);
          const allDone = doneCount === 3;

          return (
            <div
              key={chord.id}
              className="py-3.5 md:grid md:grid-cols-[120px_1fr_1fr_1fr] md:items-center md:gap-4"
            >
              <div className="mb-2.5 flex items-baseline justify-between md:mb-0 md:flex-col">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-lg font-semibold text-[#F3F1ED]">
                    {chord.name}
                  </span>
                  <span className="text-xs text-[#9A9CA3]">
                    {chord.isAnchor ? 'Anchor' : chord.quality === 'major' ? 'Major' : 'Minor'}
                  </span>
                </div>
                <span
                  className={`text-xs tabular-nums ${
                    allDone ? 'text-[#4FB37B]' : 'text-[#6E717A]'
                  }`}
                >
                  {allDone ? 'Mastered' : `${doneCount}/3`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:contents">
                {CRITERIA.map((crit) => {
                  const isChecked = entry[crit.key];
                  return (
                    <button
                      key={crit.key}
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => onToggle(chord.id, crit.key)}
                      className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                        isChecked
                          ? 'border-[#4FB37B]/40 bg-[#4FB37B]/10 text-[#F3F1ED]'
                          : 'border-white/8 bg-[#111317] text-[#9A9CA3] hover:border-white/16 hover:text-[#F3F1ED]'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          isChecked
                            ? 'border-[#4FB37B] bg-[#4FB37B] text-[#0E0F12]'
                            : 'border-white/25 bg-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span className="md:hidden">{crit.label}</span>
                      <span className="hidden md:inline">{crit.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
