import type { ChordDefinition, ChordId, ChordPair } from '../types';

export const STRING_NAMES: [string, string, string, string, string, string] = [
  'E',
  'A',
  'D',
  'G',
  'B',
  'e',
];

/** Standard guitar tuning frequencies (Hz): E2, A2, D3, G3, B3, E4 */
export const OPEN_STRING_HZ: [number, number, number, number, number, number] = [
  82.4069,
  110.0,
  146.8324,
  195.9977,
  246.9417,
  329.6276,
];

export const CHORD_ORDER: ChordId[] = ['A', 'D', 'E', 'Em', 'Am', 'G', 'C'];

export const CHORDS: ChordDefinition[] = [
  {
    id: 'A',
    name: 'A',
    fullName: 'A Major',
    quality: 'major',
    isAnchor: true,
    frets: [-1, 0, 2, 2, 2, 0],
    fingers: [0, 0, 1, 2, 3, 0],
    rootString: 1,
    notes: ['A', 'C♯', 'E'],
    difficultyLabel: 'Anchor · Level 1',
    tip: 'Place finger 1 on the G string at fret 2 first, then nest fingers 2 and 3 close beside the fret wire.',
    anchorNote: 'Finger 1 anchors moves between A, D, and E.',
  },
  {
    id: 'D',
    name: 'D',
    fullName: 'D Major',
    quality: 'major',
    isAnchor: true,
    frets: [-1, -1, 0, 2, 3, 2],
    fingers: [0, 0, 0, 1, 3, 2],
    rootString: 2,
    notes: ['D', 'F♯', 'A'],
    difficultyLabel: 'Anchor · Level 1',
    tip: 'Strum only the top four strings from D downward. Curve your ring finger so the high e string rings clearly.',
    anchorNote: 'Keep finger 1 near the G string when switching from A or E.',
  },
  {
    id: 'E',
    name: 'E',
    fullName: 'E Major',
    quality: 'major',
    isAnchor: true,
    frets: [0, 2, 2, 1, 0, 0],
    fingers: [0, 2, 3, 1, 0, 0],
    rootString: 0,
    notes: ['E', 'G♯', 'B'],
    difficultyLabel: 'Anchor · Level 1',
    tip: 'Let all six strings ring out. Slide finger 1 from fret 1 to fret 2 on the G string to pivot smoothly into A or D.',
    anchorNote: 'Finger 1 stays on the G string as your guide rail.',
  },
  {
    id: 'Em',
    name: 'Em',
    fullName: 'E Minor',
    quality: 'minor',
    isAnchor: false,
    frets: [0, 2, 2, 0, 0, 0],
    fingers: [0, 2, 3, 0, 0, 0],
    rootString: 0,
    notes: ['E', 'G', 'B'],
    difficultyLabel: 'Open Minor · Beginner',
    tip: 'Use fingers 2 and 3 so changing to E major takes only one extra finger drop onto fret 1 of the G string.',
  },
  {
    id: 'Am',
    name: 'Am',
    fullName: 'A Minor',
    quality: 'minor',
    isAnchor: false,
    frets: [-1, 0, 2, 2, 1, 0],
    fingers: [0, 0, 2, 3, 1, 0],
    rootString: 1,
    notes: ['A', 'C', 'E'],
    difficultyLabel: 'Open Minor · Beginner',
    tip: 'This uses the exact same finger shape as E major shifted down one string toward the floor. Skip the low E string.',
  },
  {
    id: 'G',
    name: 'G',
    fullName: 'G Major',
    quality: 'major',
    isAnchor: false,
    frets: [3, 2, 0, 0, 0, 3],
    fingers: [2, 1, 0, 0, 0, 3],
    rootString: 0,
    notes: ['G', 'B', 'D'],
    difficultyLabel: 'Open Major · Beginner',
    tip: 'Relax your palm underneath the neck so your middle finger arches over the open A and D strings without muting them.',
  },
  {
    id: 'C',
    name: 'C',
    fullName: 'C Major',
    quality: 'major',
    isAnchor: false,
    frets: [-1, 3, 2, 0, 1, 0],
    fingers: [0, 3, 2, 0, 1, 0],
    rootString: 1,
    notes: ['C', 'E', 'G'],
    difficultyLabel: 'Open Major · Beginner',
    tip: 'Angle your fingertips slightly toward the nut so the open G and high e strings clear cleanly. Keep the low E muted.',
  },
];

export const CHORD_MAP: Record<ChordId, ChordDefinition> = CHORDS.reduce(
  (acc, chord) => {
    acc[chord.id] = chord;
    return acc;
  },
  {} as Record<ChordId, ChordDefinition>
);

export const PRESET_PAIRS: ChordPair[] = [
  { a: 'A', b: 'D', label: 'A ↔ D', isAnchorPair: true },
  { a: 'D', b: 'E', label: 'D ↔ E', isAnchorPair: true },
  { a: 'A', b: 'E', label: 'A ↔ E', isAnchorPair: true },
  { a: 'Em', b: 'G', label: 'Em ↔ G' },
  { a: 'G', b: 'C', label: 'G ↔ C' },
  { a: 'Am', b: 'C', label: 'Am ↔ C' },
  { a: 'Am', b: 'Em', label: 'Am ↔ Em' },
];

export function normalizePairKey(a: ChordId, b: ChordId): string {
  const idxA = CHORD_ORDER.indexOf(a);
  const idxB = CHORD_ORDER.indexOf(b);
  return idxA <= idxB ? `${a}↔${b}` : `${b}↔${a}`;
}

export function formatPairLabel(pairKey: string): string {
  const [a, b] = pairKey.split('↔');
  return `${a} ↔ ${b}`;
}
