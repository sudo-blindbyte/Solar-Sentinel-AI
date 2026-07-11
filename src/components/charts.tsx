import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  LineChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { fmtTime } from '../lib/utils';
import type { FeatureRow, SolarEvent } from '../lib/types';

const AXIS = { stroke: 'rgba(255,255,255,0.15)', fontSize: 10 };
const GRID = 'rgba(255,255,255,0.05)';

function chartData(rows: FeatureRow[], window = 120) {
  return rows.slice(-window).map((r) => ({
    time: fmtTime(r.timestamp),
    ts: r.timestamp,
    soft: r.soft_xray_flux,
    hard: r.hard_xray_flux,
    softMa: r.soft_ma15,
    hardMa: r.hard_ma15,
  }));
}

function eventMarkers(events: SolarEvent[], rows: FeatureRow[]) {
  // map event timestamps to chart x positions
  return events
    .map((e) => {
      const row = rows.find((r) => r.timestamp === e.timestamp);
      if (!row) return null;
      return { time: fmtTime(e.timestamp), class: e.class };
    })
    .filter(Boolean) as { time: string; class: string }[];
}

const CLASS_COLOR: Record<string, string> = {
  A: '#67e8f9',
  B: '#4ade80',
  C: '#facc15',
  M: '#fb923c',
  X: '#ef4444',
};

function CustomTooltip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-ink-850/95 px-3 py-2 shadow-xl">
      <div className="text-[10px] text-white/40 mb-1">{label} UTC</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-xs">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: p.color }}
          />
          <span className="text-white/60">{p.name}</span>
          <span className="font-mono text-white">
            {formatSci(p.value)}
          </span>
        </div>
      ))}
      <div className="text-[10px] text-white/30 mt-1">{unit}</div>
    </div>
  );
}

function formatSci(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 0.01 || abs < 1e-9) return v.toExponential(2);
  return v.toExponential(2);
}

/** Soft X-Ray flux chart (SoLEXS). */
export function SoftXRayChart({
  rows,
  events,
  window = 120,
}: {
  rows: FeatureRow[];
  events: SolarEvent[];
  window?: number;
}) {
  const data = chartData(rows, window);
  const markers = eventMarkers(events, rows);
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="softGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffd166" stopOpacity={0.5} />
            <stop offset="100%" stopColor="#ffd166" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="time" tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} />
        <YAxis
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={formatSci}
          domain={['auto', 'auto']}
        />
        <Tooltip content={<CustomTooltip unit="Soft X-Ray Flux (W/m²)" />} />
        {markers.map((m) => (
          <ReferenceLine
            key={m.time + m.class}
            x={m.time}
            stroke={CLASS_COLOR[m.class]}
            strokeDasharray="4 4"
            strokeOpacity={0.6}
            label={{
              value: m.class,
              fill: CLASS_COLOR[m.class],
              fontSize: 10,
              position: 'top',
            }}
          />
        ))}
        <Area
          type="monotone"
          dataKey="soft"
          name="Soft Flux"
          stroke="#ffd166"
          strokeWidth={1.6}
          fill="url(#softGrad)"
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="softMa"
          name="MA(15)"
          stroke="#ff8c42"
          strokeWidth={1.2}
          dot={false}
          strokeDasharray="3 3"
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Hard X-Ray intensity chart (HEL1OS). */
export function HardXRayChart({
  rows,
  events,
  window = 120,
}: {
  rows: FeatureRow[];
  events: SolarEvent[];
  window?: number;
}) {
  const data = chartData(rows, window);
  const markers = eventMarkers(events, rows);
  return (
    <ResponsiveContainer width="100%" height={180}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="time" tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} />
        <YAxis
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={(v) => (Number.isFinite(v) ? v.toFixed(0) : '—')}
        />
        <Tooltip content={<CustomTooltip unit="Hard X-Ray Intensity (counts/s)" />} />
        {markers.map((m) => (
          <ReferenceLine
            key={m.time + m.class}
            x={m.time}
            stroke={CLASS_COLOR[m.class]}
            strokeDasharray="4 4"
            strokeOpacity={0.5}
          />
        ))}
        <Line
          type="monotone"
          dataKey="hard"
          name="Hard Intensity"
          stroke="#67e8f9"
          strokeWidth={1.4}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="hardMa"
          name="MA(15)"
          stroke="#38bdf8"
          strokeWidth={1}
          dot={false}
          strokeDasharray="3 3"
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
