import { motion } from 'framer-motion';
import {
  Sun,
  Zap,
  Activity,
  Radar,
  Satellite,
  ShieldAlert,
  Brain,
  Clock,
  Cpu,
} from 'lucide-react';
import { Panel, PanelHeader, StatPill, Badge, Dot } from '../components/ui';
import { Meter, RadialGauge, ContributionBar } from '../components/meters';
import { SoftXRayChart, HardXRayChart } from '../components/charts';
import { useStore } from '../components/useStore';
import { store } from '../lib/store';
import { ACTIVE_MODEL } from '../lib/models';
import {
  cn,
  fmtFlux,
  fmtPct,
  fmtTime,
  fmtAgo,
  riskMeta,
  flareColor,
} from '../lib/utils';
import type { FlareClass } from '../lib/types';

const CLASS_DESC: Record<FlareClass, string> = {
  A: 'Background',
  B: 'Minor',
  C: 'Minor-Mod',
  M: 'Moderate',
  X: 'Extreme',
};

export function DashboardPage() {
  const state = useStore();
  const { prediction, features, events, observations } = state;
  const health = store.sensorHealth();

  if (!prediction) {
    return (
      <div className="grid h-full place-items-center text-white/40">
        Initializing mission pipeline…
      </div>
    );
  }

  const risk = riskMeta(prediction.risk_level);
  const lastRow = features[features.length - 1];
  const softNow = lastRow?.soft_xray_flux ?? 0;
  const hardNow = lastRow?.hard_xray_flux ?? 0;
  const maxContribution = Math.max(
    ...prediction.top_features.map((f) => Math.abs(f.contribution)),
    0.01
  );

  return (
    <div className="p-5 lg:p-6 space-y-5">
      {/* Alert banner */}
      <AlertBanner level={prediction.risk_level} />

      {/* Top row: current activity + prediction */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Current Solar Activity */}
        <Panel className="xl:col-span-2">
          <PanelHeader
            title="Current Solar Activity"
            subtitle="Aditya-L1 · live X-ray flux"
            icon={<Sun className="h-5 w-5" />}
            action={
              <Badge className={cn(risk.bg, risk.border, risk.text)}>
                <span className={cn('h-1.5 w-1.5 rounded-full', risk.dot)} />
                {risk.label}
              </Badge>
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <StatPill
              label="Soft X-Ray"
              value={fmtFlux(softNow)}
              tone="solar"
            />
            <StatPill
              label="Hard X-Ray"
              value={hardNow >= 1000 ? `${(hardNow / 1000).toFixed(1)}k` : hardNow.toFixed(0)}
              tone="flare"
            />
            <StatPill
              label="Class"
              value={prediction.predicted_class}
              tone="flare"
            />
            <StatPill
              label="Horizon"
              value={`${prediction.horizon_min} min`}
            />
          </div>
          <div className="rounded-xl bg-ink-950/40 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-white/55">SoLEXS · Soft X-Ray (1-8 Å)</span>
              <span className="text-[10px] text-white/35">W/m²</span>
            </div>
            <SoftXRayChart rows={features} events={events} />
          </div>
          <div className="rounded-xl bg-ink-950/40 p-3 mt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-white/55">HEL1OS · Hard X-Ray (12-25 keV)</span>
              <span className="text-[10px] text-white/35">counts/s</span>
            </div>
            <HardXRayChart rows={features} events={events} />
          </div>
        </Panel>

        {/* Prediction Card */}
        <Panel className="flex flex-col">
          <PanelHeader
            title="AI Prediction"
            subtitle={ACTIVE_MODEL.name}
            icon={<Radar className="h-5 w-5" />}
          />

          {/* Probability + class */}
          <div className="flex items-center gap-4 mb-5">
            <RadialGauge
              value={prediction.probability * 100}
              label="Flare Probability"
              sublabel={`within ${prediction.horizon_min} min`}
              color="#fb923c"
              size={170}
            />
            <div className="flex-1 space-y-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/40">
                  Predicted Class
                </div>
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      'font-display text-4xl font-bold',
                      flareColor(prediction.predicted_class)
                    )}
                  >
                    {prediction.predicted_class}
                  </span>
                  <span className="text-xs text-white/45">
                    {CLASS_DESC[prediction.predicted_class]}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <Meter
                  value={prediction.confidence * 100}
                  label="Confidence"
                  valueLabel={fmtPct(prediction.confidence, 0)}
                  color="#4ade80"
                />
                <Meter
                  value={prediction.risk_score}
                  label="Risk Score"
                  valueLabel={`${prediction.risk_score}/100`}
                  color="#f97316"
                />
              </div>
            </div>
          </div>

          {/* AI Observation Summary */}
          <div className="rounded-xl border border-solar-500/20 bg-solar-500/5 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Brain className="h-4 w-4 text-solar-300" />
              <span className="text-xs font-semibold text-solar-200">
                AI Observation Summary
              </span>
            </div>
            <p className="text-xs leading-relaxed text-white/75">
              {prediction.explanation}
            </p>
          </div>

          <div className="mt-auto pt-4 flex items-center justify-between text-[10px] text-white/35">
            <span className="flex items-center gap-1">
              <Cpu className="h-3 w-3" /> {prediction.model_name} v{prediction.model_version}
            </span>
            <span>Updated {fmtAgo(prediction.timestamp)}</span>
          </div>
        </Panel>
      </div>

      {/* Second row: XAI + mission timeline + sensor health */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Explainable AI */}
        <Panel className="xl:col-span-1">
          <PanelHeader
            title="Explainable AI"
            subtitle="Top contributing features"
            icon={<Zap className="h-5 w-5" />}
          />
          <div className="space-y-1">
            {prediction.top_features.map((f) => (
              <ContributionBar
                key={f.feature}
                label={f.label}
                contribution={f.contribution}
                max={maxContribution}
              />
            ))}
          </div>
          <div className="mt-4 flex items-center gap-4 text-[10px] text-white/40">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-flare-m" /> Pushes toward flare
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-flare-a" /> Pushes against
            </span>
          </div>
        </Panel>

        {/* Mission Timeline */}
        <Panel className="xl:col-span-1">
          <PanelHeader
            title="Mission Timeline"
            subtitle="Detected solar events"
            icon={<Clock className="h-5 w-5" />}
          />
          <Timeline events={events} />
        </Panel>

        {/* Sensor Health */}
        <Panel className="xl:col-span-1">
          <PanelHeader
            title="Sensor Health"
            subtitle="Aditya-L1 payload status"
            icon={<Satellite className="h-5 w-5" />}
          />
          <div className="space-y-3">
            {health.map((h) => (
              <SensorHealthRow key={h.instrument} h={h} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <StatPill
              label="Observations"
              value={observations.length.toString()}
            />
            <StatPill
              label="Valid Samples"
              value={observations.filter((o) => o.quality === 'valid').length.toString()}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function AlertBanner({ level }: { level: string }) {
  const meta = riskMeta(level);
  if (level === 'normal') return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'flex items-center gap-3 rounded-2xl border px-4 py-3',
        meta.bg,
        meta.border
      )}
    >
      <ShieldAlert className={cn('h-5 w-5', meta.text)} />
      <div className="flex-1">
        <div className={cn('text-sm font-semibold', meta.text)}>
          Space Weather Early Warning · {meta.label}
        </div>
        <div className="text-xs text-white/60">
          Elevated solar activity detected. Mission operators should monitor
          communications, GPS, and spacecraft subsystems.
        </div>
      </div>
      <Badge className={cn(meta.bg, meta.border, meta.text)}>
        <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
        Active
      </Badge>
    </motion.div>
  );
}

function Timeline({ events }: { events: { timestamp: string; class: string; peak_flux: number; duration_min: number }[] }) {
  const reversed = [...events].reverse();
  return (
    <div className="relative max-h-[260px] overflow-y-auto pr-2">
      <div className="absolute left-[7px] top-2 bottom-2 w-px bg-white/10" />
      <div className="space-y-3">
        {reversed.map((e, i) => {
          const meta = riskMeta(
            e.class === 'X' ? 'critical' : e.class === 'M' ? 'warning' : 'watch'
          );
          return (
            <motion.div
              key={e.timestamp + i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="relative flex items-start gap-3 pl-0"
            >
              <span
                className={cn(
                  'relative z-10 mt-1 h-3.5 w-3.5 rounded-full border-2 border-ink-900',
                  meta.dot
                )}
              />
              <div className="flex-1 pb-1">
                <div className="flex items-center gap-2">
                  <span className={cn('font-mono text-sm font-bold', flareColor(e.class))}>
                    {e.class}-Class
                  </span>
                  <span className="text-[10px] text-white/35">
                    {fmtTime(e.timestamp)} · {e.duration_min} min
                  </span>
                </div>
                <div className="text-[11px] text-white/50 mt-0.5">
                  Peak {fmtFlux(e.peak_flux)} W/m²
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function SensorHealthRow({
  h,
}: {
  h: {
    instrument: string;
    status: string;
    uptime_pct: number;
    samples_24h: number;
    data_gap_min: number;
    notes: string;
  };
}) {
  const statusColor =
    h.status === 'nominal'
      ? 'text-risk-normal'
      : h.status === 'degraded'
      ? 'text-risk-warning'
      : 'text-risk-critical';
  const dotColor =
    h.status === 'nominal'
      ? 'bg-risk-normal'
      : h.status === 'degraded'
      ? 'bg-risk-warning'
      : 'bg-risk-critical';
  return (
    <div className="rounded-xl bg-white/[0.03] p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Activity className={cn('h-4 w-4', statusColor)} />
          <span className="text-sm font-medium">{h.instrument}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Dot className={cn(dotColor)} />
          <span className={cn('text-[11px] font-semibold uppercase', statusColor)}>
            {h.status}
          </span>
        </div>
      </div>
      <Meter
        value={h.uptime_pct}
        valueLabel={`${h.uptime_pct.toFixed(1)}%`}
        label="Uptime"
        color={h.status === 'nominal' ? '#22c55e' : '#f97316'}
        height={5}
      />
      <div className="mt-2 flex items-center justify-between text-[10px] text-white/40">
        <span>{h.samples_24h} samples · {h.data_gap_min} gaps</span>
        <span className="truncate ml-2">{h.notes}</span>
      </div>
    </div>
  );
}
