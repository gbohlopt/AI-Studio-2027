import { useEffect, useMemo, useRef, useState } from 'react';
import { formatPairLabel, normalizePairKey } from '../data/chords';
import { computeChangesPerMin } from '../services/storage';
import type { DrillRecord } from '../types';

interface ProgressionChartProps {
  drills: DrillRecord[];
}

interface ChartPoint {
  record: DrillRecord;
  pairKey: string;
  rate: number;
  x: number;
  y: number;
}

export function ProgressionChart({ drills }: ProgressionChartProps) {
  const [selectedPair, setSelectedPair] = useState<string>('all');
  const [chartMode, setChartMode] = useState<'line' | 'bar'>('line');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(640);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointsRef = useRef<ChartPoint[]>([]);

  const pairOptions = useMemo(() => {
    const set = new Set<string>();
    drills.forEach((d) => set.add(normalizePairKey(d.chordA, d.chordB)));
    return Array.from(set);
  }, [drills]);

  const filteredDrills = useMemo(() => {
    const sorted = [...drills].sort(
      (a, b) => Date.parse(a.date) - Date.parse(b.date)
    );
    const matches =
      selectedPair === 'all'
        ? sorted
        : sorted.filter((d) => normalizePairKey(d.chordA, d.chordB) === selectedPair);
    return matches.slice(-24);
  }, [drills, selectedPair]);

  useEffect(() => {
    if (selectedPair !== 'all' && !pairOptions.includes(selectedPair)) {
      setSelectedPair('all');
    }
  }, [pairOptions, selectedPair]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const width = Math.floor(entries[0]?.contentRect.width ?? 640);
      if (width > 0) setCanvasWidth(width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const height = 240;
    const width = Math.max(260, canvasWidth);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear
    ctx.clearRect(0, 0, width, height);

    const padLeft = 40;
    const padRight = 16;
    const padTop = 20;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    if (filteredDrills.length === 0) {
      pointsRef.current = [];
      return;
    }

    const rates = filteredDrills.map(computeChangesPerMin);
    const maxData = Math.max(...rates, 32);
    const yMax = Math.ceil((maxData + 6) / 10) * 10;

    const yFor = (val: number) => padTop + plotH - (val / yMax) * plotH;

    // Horizontal grid lines
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const val = Math.round((yMax / ticks) * i);
      const y = yFor(val);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();

      ctx.fillStyle = '#6E717A';
      ctx.fillText(String(val), padLeft - 8, y);
    }

    // 30 changes/min target dashed line
    if (yMax >= 30) {
      const targetY = yFor(30);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(229, 154, 61, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padLeft, targetY);
      ctx.lineTo(width - padRight, targetY);
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#E59A3D';
      ctx.font = '10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Goal 30', width - padRight, targetY - 4);
    }

    const n = filteredDrills.length;
    const pts: ChartPoint[] = filteredDrills.map((record, i) => {
      const rate = computeChangesPerMin(record);
      const x =
        chartMode === 'bar'
          ? padLeft + ((i + 0.5) / n) * plotW
          : n === 1
            ? padLeft + plotW / 2
            : padLeft + (i / (n - 1)) * plotW;
      const y = yFor(rate);
      return {
        record,
        pairKey: normalizePairKey(record.chordA, record.chordB),
        rate,
        x,
        y,
      };
    });
    pointsRef.current = pts;

    if (chartMode === 'bar') {
      const barW = Math.max(8, Math.min(34, (plotW / n) * 0.62));
      pts.forEach((pt, idx) => {
        const isHovered = hoveredIdx === idx;
        const barH = Math.max(2, padTop + plotH - pt.y);
        const rx = pt.x - barW / 2;
        ctx.fillStyle = isHovered
          ? '#F0AD56'
          : pt.rate >= 30
            ? '#4FB37B'
            : '#E59A3D';
        ctx.globalAlpha = isHovered ? 1 : 0.85;
        ctx.beginPath();
        ctx.roundRect(rx, pt.y, barW, barH, [4, 4, 0, 0]);
        ctx.fill();
        ctx.globalAlpha = 1;
      });
    } else {
      // Subtle area gradient beneath line
      if (pts.length > 1) {
        const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
        grad.addColorStop(0, 'rgba(229, 154, 61, 0.24)');
        grad.addColorStop(1, 'rgba(229, 154, 61, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, padTop + plotH);
        pts.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(pts[pts.length - 1].x, padTop + plotH);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#E59A3D';
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }

      // Data points
      pts.forEach((pt, idx) => {
        const isHovered = hoveredIdx === idx;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isHovered ? 5.5 : 3.8, 0, Math.PI * 2);
        ctx.fillStyle = pt.rate >= 30 ? '#4FB37B' : '#E59A3D';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#16181D';
        ctx.stroke();
      });
    }

    // X-axis date labels (first, middle, last or up to 5 evenly spaced)
    ctx.fillStyle = '#6E717A';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelStep = Math.max(1, Math.ceil(n / 5));
    for (let i = 0; i < n; i += labelStep) {
      const d = new Date(pts[i].record.date);
      const lbl = `${d.getMonth() + 1}/${d.getDate()}`;
      ctx.fillText(lbl, pts[i].x, padTop + plotH + 10);
    }
    if ((n - 1) % labelStep !== 0 && n > 1) {
      const last = pts[n - 1];
      const d = new Date(last.record.date);
      ctx.fillText(`${d.getMonth() + 1}/${d.getDate()}`, last.x, padTop + plotH + 10);
    }
  }, [filteredDrills, chartMode, canvasWidth, hoveredIdx]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pts = pointsRef.current;
    if (pts.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    let closest = 0;
    let minDist = Infinity;
    pts.forEach((pt, idx) => {
      const d = Math.abs(pt.x - x);
      if (d < minDist) {
        minDist = d;
        closest = idx;
      }
    });
    setHoveredIdx(minDist < 42 ? closest : null);
  };

  const activePoint =
    hoveredIdx !== null ? pointsRef.current[hoveredIdx] ?? null : null;

  return (
    <section
      className="rounded-2xl border border-white/8 bg-[#16181D] p-5 sm:p-6"
      aria-label="Score progression chart"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#F3F1ED]">Score Progression</h2>
          <p className="mt-0.5 text-xs text-[#9A9CA3]">
            Changes per minute across your last {Math.min(24, filteredDrills.length || 0)} sessions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedPair}
            onChange={(e) => setSelectedPair(e.target.value)}
            aria-label="Filter chart by chord pair"
            className="min-h-[38px] rounded-lg border border-white/10 bg-[#111317] px-3 text-xs font-medium text-[#F3F1ED]"
          >
            <option value="all">All chord pairs</option>
            {pairOptions.map((pk) => (
              <option key={pk} value={pk}>
                {formatPairLabel(pk)}
              </option>
            ))}
          </select>

          <div
            className="inline-flex rounded-lg border border-white/8 bg-[#111317] p-0.5"
            role="group"
            aria-label="Chart display mode"
          >
            {(['line', 'bar'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setChartMode(m)}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  chartMode === m
                    ? 'bg-[#262932] text-[#F3F1ED]'
                    : 'text-[#9A9CA3] hover:text-[#F3F1ED]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Hover readout line */}
      <div className="mt-3 min-h-[20px] text-xs text-[#9A9CA3] tabular-nums">
        {activePoint ? (
          <span>
            <strong className="text-[#F3F1ED]">
              {formatPairLabel(activePoint.pairKey)}
            </strong>
            <span aria-hidden="true"> · </span>
            <strong className="text-[#E59A3D]">{activePoint.rate} cpm</strong>
            <span aria-hidden="true"> · </span>
            {new Date(activePoint.record.date).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        ) : (
          <span>{filteredDrills.length > 0 ? 'Tap or hover a point for session details.' : ''}</span>
        )}
      </div>

      <div ref={containerRef} className="mt-2 w-full">
        {filteredDrills.length === 0 ? (
          <div className="flex h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#111317] px-6 text-center">
            <p className="text-sm font-medium text-[#F3F1ED]">No drills recorded yet</p>
            <p className="mt-1 text-xs text-[#9A9CA3]">
              Complete a One-Minute Changes drill to see your score progression plotted here.
            </p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerMove}
            onPointerLeave={() => setHoveredIdx(null)}
            className="block w-full touch-pan-y rounded-xl bg-[#111317]"
            role="img"
            aria-label="Chart showing chord changes per minute over time"
          />
        )}
      </div>
    </section>
  );
}
