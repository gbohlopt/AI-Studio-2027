import { STRING_NAMES } from '../data/chords';
import type { ChordDefinition } from '../types';

interface FretboardDiagramProps {
  chord: ChordDefinition;
  size?: 'compact' | 'regular' | 'large';
  activeStrings?: number[];
  interactive?: boolean;
  onStringClick?: (stringIndex: number, fret: number) => void;
}

const STRING_WIDTHS = [2.6, 2.2, 1.85, 1.5, 1.2, 0.95];

export function FretboardDiagram({
  chord,
  size = 'regular',
  activeStrings = [],
  interactive = false,
  onStringClick,
}: FretboardDiagramProps) {
  const numFrets = 4;
  const numStrings = 6;

  // ViewBox geometry designed for sharp scaling at all sizes
  const vbWidth = 220;
  const vbHeight = 256;

  const boardX = 44;
  const boardY = 58;
  const boardW = 148;
  const boardH = 160;
  const stringGap = boardW / (numStrings - 1);
  const fretGap = boardH / numFrets;

  const sizeClass =
    size === 'compact'
      ? 'w-full max-w-[168px]'
      : size === 'large'
        ? 'w-full max-w-[290px]'
        : 'w-full max-w-[220px]';

  const activeSet = new Set(activeStrings);

  return (
    <svg
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      className={`${sizeClass} h-auto select-none`}
      role="img"
      aria-label={`${chord.fullName} guitar chord diagram`}
    >
      {/* String names across top */}
      {STRING_NAMES.map((name, i) => {
        const x = boardX + i * stringGap;
        const isMuted = chord.frets[i] === -1;
        return (
          <text
            key={`lbl-${i}`}
            x={x}
            y={18}
            textAnchor="middle"
            className="font-mono text-[12px] font-medium"
            fill={isMuted ? '#6E717A' : '#B8BAC2'}
          >
            {name}
          </text>
        );
      })}

      {/* Open (O) and Muted (X) markers above the nut */}
      {chord.frets.map((fret, i) => {
        const x = boardX + i * stringGap;
        const y = 39;
        if (fret === -1) {
          return (
            <g key={`mk-${i}`} aria-label={`String ${STRING_NAMES[i]} muted`}>
              <line x1={x - 5.5} y1={y - 5.5} x2={x + 5.5} y2={y + 5.5} stroke="#E06C65" strokeWidth="2.1" strokeLinecap="round" />
              <line x1={x + 5.5} y1={y - 5.5} x2={x - 5.5} y2={y + 5.5} stroke="#E06C65" strokeWidth="2.1" strokeLinecap="round" />
            </g>
          );
        }
        if (fret === 0) {
          const isRoot = i === chord.rootString;
          const isPlaying = activeSet.has(i);
          return (
            <circle
              key={`mk-${i}`}
              cx={x}
              cy={y}
              r={6.5}
              fill={isPlaying ? '#E59A3D' : 'none'}
              stroke={isRoot || isPlaying ? '#E59A3D' : '#E8DEC8'}
              strokeWidth={isRoot ? 2.4 : 2}
            />
          );
        }
        return null;
      })}

      {/* Dark ebony fretboard slab */}
      <rect
        x={boardX - 8}
        y={boardY}
        width={boardW + 16}
        height={boardH + 4}
        rx={6}
        fill="#1D1B18"
        stroke="rgba(232,222,200,0.14)"
        strokeWidth="1"
      />

      {/* Subtle fret position inlay dot on fret 3 */}
      <circle
        cx={boardX + boardW / 2}
        cy={boardY + fretGap * 2.5}
        r={5}
        fill="#E8DEC8"
        fillOpacity={0.09}
      />

      {/* Fret wires */}
      {Array.from({ length: numFrets }, (_, fIdx) => {
        const y = boardY + (fIdx + 1) * fretGap;
        return (
          <line
            key={`fret-${fIdx}`}
            x1={boardX - 6}
            y1={y}
            x2={boardX + boardW + 6}
            y2={y}
            stroke="#5E626B"
            strokeWidth={fIdx === numFrets - 1 ? 1.5 : 2}
          />
        );
      })}

      {/* Fret numbers along the left */}
      {Array.from({ length: numFrets }, (_, fIdx) => {
        const y = boardY + fIdx * fretGap + fretGap / 2 + 4.5;
        return (
          <text
            key={`fnum-${fIdx}`}
            x={21}
            y={y}
            textAnchor="middle"
            className="font-mono text-[12px] font-medium"
            fill="#8D9099"
          >
            {fIdx + 1}
          </text>
        );
      })}

      {/* Bone nut bar */}
      <rect
        x={boardX - 8}
        y={boardY - 5}
        width={boardW + 16}
        height={7}
        rx={2.5}
        fill="#E8DEC8"
      />

      {/* Vertical strings with realistic gauge progression */}
      {chord.frets.map((fret, i) => {
        const x = boardX + i * stringGap;
        const isMuted = fret === -1;
        const isPlaying = activeSet.has(i);
        return (
          <g
            key={`str-${i}`}
            className={isPlaying ? 'string-vibrating' : undefined}
            style={{ transformOrigin: `${x}px ${boardY + boardH / 2}px` }}
          >
            <line
              x1={x}
              y1={boardY + 1}
              x2={x}
              y2={boardY + boardH}
              stroke={isPlaying ? '#E59A3D' : isMuted ? '#4A4C52' : '#B8BAC2'}
              strokeOpacity={isMuted ? 0.45 : isPlaying ? 1 : 0.85}
              strokeWidth={isPlaying ? STRING_WIDTHS[i] + 0.8 : STRING_WIDTHS[i]}
            />
          </g>
        );
      })}

      {/* Finger placement dots numbered 1 (index) to 4 (pinky) */}
      {chord.frets.map((fret, i) => {
        if (fret <= 0) return null;
        const x = boardX + i * stringGap;
        const y = boardY + (fret - 0.5) * fretGap;
        const finger = chord.fingers[i];
        const isRoot = i === chord.rootString;
        const isPlaying = activeSet.has(i);

        return (
          <g key={`dot-${i}`}>
            {(isRoot || isPlaying) && (
              <circle
                cx={x}
                cy={y}
                r={15.5}
                fill="none"
                stroke="#E59A3D"
                strokeWidth={isPlaying ? 2.2 : 1.6}
                strokeOpacity={isPlaying ? 0.95 : 0.65}
              />
            )}
            <circle
              cx={x}
              cy={y}
              r={12}
              fill={isRoot ? '#E59A3D' : '#F3F1ED'}
            />
            {finger > 0 && (
              <text
                x={x}
                y={y + 4.5}
                textAnchor="middle"
                className="font-mono text-[13px] font-bold"
                fill="#0E0F12"
              >
                {finger}
              </text>
            )}
          </g>
        );
      })}

      {/* Bottom string names subtle footer */}
      {STRING_NAMES.map((name, i) => {
        const x = boardX + i * stringGap;
        const isRoot = i === chord.rootString;
        return (
          <text
            key={`bot-${i}`}
            x={x}
            y={boardY + boardH + 22}
            textAnchor="middle"
            className="font-mono text-[10px]"
            fill={isRoot ? '#E59A3D' : '#6E717A'}
          >
            {isRoot ? `${name}*` : name}
          </text>
        );
      })}

      {/* Interactive string pluck hit targets */}
      {interactive &&
        onStringClick &&
        chord.frets.map((fret, i) => {
          if (fret < 0) return null;
          const x = boardX + i * stringGap;
          return (
            <rect
              key={`hit-${i}`}
              x={x - stringGap / 2}
              y={24}
              width={stringGap}
              height={boardH + 38}
              fill="transparent"
              className="cursor-pointer"
              onClick={() => onStringClick(i, fret)}
            >
              <title>{`Pluck ${STRING_NAMES[i]} string${fret > 0 ? ` (fret ${fret})` : ' (open)'}`}</title>
            </rect>
          );
        })}
    </svg>
  );
}
