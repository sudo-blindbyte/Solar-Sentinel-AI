import { useState } from 'react';
import { motion } from 'framer-motion';
import { LineChart, Zap, Calendar } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { Panel, PanelHeader, StatPill } from '../components/ui';
import { useStore } from '../components/useStore';
import { fmtFlux, fmtTime, fmtDate, cn } from '../lib/utils';
import type { FlareClass } from '../lib/types';

const CLASS_COLOR_HEX: Record<FlareClass, string> = {
  A: '#67e8f9',
  B: '#4ade80',
  C: '#facc15',
  M: '#fb923c',
  X: '#ef4444',
};

export function HistoricalPage() {
  const state = useStore();
  const { features, events } = state;
  const [range, setRange] = useState<60 | 120 | 360>(120);

  const data = features.slice(-range).map((r) => ({
    time: fmtTime(r.timestamp),
    ts: r.timestamp,
    soft: r.soft_xray_flux,
    hard: r.hard_xray_flux,
    softMa: r.soft_ma15,
    variance: r.variance_soft_15,
  }));

  const classCounts = events.reduce<Record<string, number>>(
    (acc, e) => ({ ...acc, [e.class]: (acc[e.class] ?? 0) + 1 }),
    {}
  );
  const classData = (['A', 'B', 'C', 'M', 'X'] as FlareClass[]).map((c) => ({
    class: c,
    count: classCounts[c] ?? 0,
  }));

  const totalEvents = events.length;
  const maxX = events.filter((e) => e.class === 'X').length;
  const maxFlux = Math.max(...features.map((f) => f.soft_xray_flux), 0);
  const avgFlux =
    features.reduce((a, f) => a + f.soft_xray_flux, 0) / (features.length || 1);

  return (
    <div className="p-5 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Historical Solar Activity</h2>
          <p className="text-xs text-white/45">
            Full observation window · {features.length} synchronized samples
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-white/[0.04] p-1">
          {([60, 120, 360] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium',
                range === r ? 'bg-solar-500/20 text-solar-200' : 'text-white/50'
              )}
            >
              {r} min
            </button>
          ))}
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatPill label="Total Events" value={totalEvents.toString()} tone="flare" />
        <StatPill label="X-Class Flares" value={maxX.toString()} tone="flare" />
        <StatPill label="Peak Soft Flux" value={fmtFlux(maxFlux)} tone="solar" />
        <StatPill label="Avg Soft Flux" value={fmtFlux(avgFlux)} tone="solar" />
      </div>

      {/* Full flux history */}
      <Panel>
        <PanelHeader
          title="X-Ray Flux History"
          subtitle="Soft (SoLEXS) + Hard (HEL1OS) synchronized"
          icon={<LineChart className="h-5 w-5" />}
        />
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="histSoft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffd166" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#ffd166" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
            <XAxis
              dataKey="time"
              tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              minTickGap={40}
            />
            <YAxis
              yAxisId="soft"
              tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={60}
              tickFormatter={(v) => (Number.isFinite(v) ? v.toExponential(1) : '—')}
            />
            <YAxis
              yAxisId="hard"
              orientation="right"
              tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(v) => (Number.isFinite(v) ? v.toFixed(0) : '—')}
            />
            <Tooltip
              contentStyle={{
                background: 'rgba(15,21,36,0.95)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 8,
                fontSize: 12,
              }}
              formatter={((v: any, name: any) => [
                String(name).includes('Soft') || String(name).includes('Variance')
                  ? fmtFlux(Number(v))
                  : Number(v).toFixed(0),
                String(name),
              ]) as any}
            />
            <Area
              yAxisId="soft"
              type="monotone"
              dataKey="soft"
              name="Soft Flux"
              stroke="#ffd166"
              strokeWidth={1.5}
              fill="url(#histSoft)"
              isAnimationActive={false}
            />
            <Line
              yAxisId="hard"
              type="monotone"
              dataKey="hard"
              name="Hard Intensity"
              stroke="#67e8f9"
              strokeWidth={1.2}
              dot={false}
              isAnimationActive={false}
            />
            {events.map((e) => {
              const row = features.find((f) => f.timestamp === e.timestamp);
              if (!row) return null;
              return (
                <ReferenceLine
                  key={e.timestamp + e.class}
                  x={fmtTime(e.timestamp)}
                  yAxisId="soft"
                  stroke={CLASS_COLOR_HEX[e.class as FlareClass]}
                  strokeDasharray="4 4"
                  strokeOpacity={0.5}
                  label={{
                    value: e.class,
                    fill: CLASS_COLOR_HEX[e.class as FlareClass],
                    fontSize: 10,
                    position: 'top',
                  }}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Flare class distribution */}
        <Panel>
          <PanelHeader
            title="Flare Class Distribution"
            subtitle="GOES classification counts"
            icon={<Zap className="h-5 w-5" />}
          />
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={classData}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis
                dataKey="class"
                tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  background: 'rgba(15,21,36,0.95)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 8,
                }}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {classData.map((c) => (
                  <Cell key={c.class} fill={CLASS_COLOR_HEX[c.class as FlareClass]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        {/* Event log */}
        <Panel>
          <PanelHeader
            title="Event Log"
            subtitle="Detected solar flares (newest first)"
            icon={<Calendar className="h-5 w-5" />}
          />
          <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
            {[...events].reverse().map((e, i) => (
              <motion.div
                key={e.timestamp + i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="flex items-center gap-3 rounded-lg bg-white/[0.03] p-3"
              >
                <div
                  className="grid h-10 w-10 place-items-center rounded-lg font-display text-lg font-bold"
                  style={{
                    background: `${CLASS_COLOR_HEX[e.class as FlareClass]}22`,
                    color: CLASS_COLOR_HEX[e.class as FlareClass],
                  }}
                >
                  {e.class}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">
                    {e.class}-Class Flare
                  </div>
                  <div className="text-[11px] text-white/45">
                    {fmtDate(e.timestamp)} · {fmtTime(e.timestamp)} UTC
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xs text-white/70">
                    {fmtFlux(e.peak_flux)}
                  </div>
                  <div className="text-[10px] text-white/35">{e.duration_min} min</div>
                </div>
              </motion.div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
