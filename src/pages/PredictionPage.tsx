import { motion } from 'framer-motion';
import { Radar, Brain, Cpu, TrendingUp } from 'lucide-react';
import { Panel, PanelHeader, StatPill, Badge } from '../components/ui';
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
  riskMeta,
  flareColor,
} from '../lib/utils';
import type { HorizonMin } from '../lib/types';

const HORIZONS: HorizonMin[] = [15, 30, 60];

export function PredictionsPage() {
  const state = useStore();
  const { prediction, predictionHistory, features, events, horizon } = state;

  if (!prediction) {
    return <div className="grid h-full place-items-center text-white/40">Loading…</div>;
  }

  const risk = riskMeta(prediction.risk_level);
  const maxContribution = Math.max(
    ...prediction.top_features.map((f) => Math.abs(f.contribution)),
    0.01
  );

  return (
    <div className="p-5 lg:p-6 space-y-5">
      {/* Horizon selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Live Forecast</h2>
          <p className="text-xs text-white/45">
            Hybrid multi-sensor prediction from synchronized SoLEXS + HEL1OS
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-white/[0.04] p-1">
          {HORIZONS.map((h) => (
            <button
              key={h}
              onClick={() => store.setHorizon(h)}
              className={cn(
                'rounded-lg px-4 py-1.5 text-xs font-medium transition-colors',
                horizon === h
                  ? 'bg-solar-500/20 text-solar-200'
                  : 'text-white/50 hover:text-white'
              )}
            >
              {h} min
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Main prediction */}
        <Panel className="xl:col-span-2">
          <PanelHeader
            title="Current Prediction"
            subtitle={`${ACTIVE_MODEL.name} · v${ACTIVE_MODEL.version}`}
            icon={<Radar className="h-5 w-5" />}
            action={
              <Badge className={cn(risk.bg, risk.border, risk.text)}>
                <span className={cn('h-1.5 w-1.5 rounded-full', risk.dot)} />
                {risk.label}
              </Badge>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="flex flex-col items-center">
              <RadialGauge
                value={prediction.probability * 100}
                label="Flare Probability"
                sublabel={`within ${prediction.horizon_min} min`}
                color="#fb923c"
                size={200}
              />
              <div className="grid grid-cols-2 gap-2 w-full mt-4">
                <StatPill
                  label="Confidence"
                  value={fmtPct(prediction.confidence, 0)}
                  tone="solar"
                />
                <StatPill
                  label="Risk Score"
                  value={`${prediction.risk_score}/100`}
                  tone="flare"
                />
              </div>
            </div>

            <div className="flex flex-col justify-center space-y-4">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/40">
                  Predicted Flare Class
                </div>
                <div className="flex items-baseline gap-3 mt-1">
                  <span
                    className={cn(
                      'font-display text-6xl font-bold',
                      flareColor(prediction.predicted_class)
                    )}
                  >
                    {prediction.predicted_class}
                  </span>
                  <div className="text-xs text-white/45">
                    <div>GOES classification</div>
                    <div className="font-mono text-white/70 mt-0.5">
                      {fmtFlux(features[features.length - 1]?.soft_xray_flux)} W/m²
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Meter
                  value={prediction.confidence * 100}
                  label="Model Confidence"
                  valueLabel={fmtPct(prediction.confidence, 0)}
                  color="#4ade80"
                />
                <Meter
                  value={prediction.risk_score}
                  label="Composite Risk Score"
                  valueLabel={`${prediction.risk_score}/100`}
                  color="#f97316"
                />
                <Meter
                  value={(features[features.length - 1]?.soft_roc ?? 0) * 100}
                  label="Soft Flux Rate of Change"
                  valueLabel={`${((features[features.length - 1]?.soft_roc ?? 0) * 100).toFixed(1)}%`}
                  color="#ffd166"
                />
              </div>
            </div>
          </div>

          {/* AI summary */}
          <div className="rounded-xl border border-solar-500/20 bg-solar-500/5 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Brain className="h-4 w-4 text-solar-300" />
              <span className="text-xs font-semibold text-solar-200">
                AI Observation Summary
              </span>
            </div>
            <p className="text-sm leading-relaxed text-white/80">
              {prediction.explanation}
            </p>
          </div>

          {/* Charts */}
          <div className="mt-5 rounded-xl bg-ink-950/40 p-3">
            <div className="text-xs text-white/55 mb-2">
              SoLEXS · Soft X-Ray with forecast horizon
            </div>
            <SoftXRayChart rows={features} events={events} />
          </div>
          <div className="mt-3 rounded-xl bg-ink-950/40 p-3">
            <div className="text-xs text-white/55 mb-2">
              HEL1OS · Hard X-Ray
            </div>
            <HardXRayChart rows={features} events={events} />
          </div>
        </Panel>

        {/* XAI panel */}
        <Panel>
          <PanelHeader
            title="Explainable AI"
            subtitle="SHAP-style feature contributions"
            icon={<Cpu className="h-5 w-5" />}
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
          <div className="mt-4 rounded-lg bg-white/[0.03] p-3">
            <div className="text-[10px] uppercase tracking-wider text-white/40 mb-1">
              How to read this
            </div>
            <p className="text-[11px] leading-relaxed text-white/55">
              Each bar shows a feature's signed contribution toward the flare
              probability. Orange bars push the model toward predicting a flare;
              cyan bars push against. The largest contributors drive the final
              verdict.
            </p>
          </div>
        </Panel>
      </div>

      {/* Prediction history */}
      <Panel>
        <PanelHeader
          title="Prediction History"
          subtitle={`Stride-6 samples over the observation window · ${predictionHistory.length} forecasts`}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <PredictionHistoryChart history={predictionHistory} />
      </Panel>
    </div>
  );
}

function PredictionHistoryChart({
  history,
}: {
  history: { timestamp: string; probability: number; risk_score: number; predicted_class: string }[];
}) {
  // Lightweight inline sparkline using SVG
  const w = 800;
  const h = 120;
  if (history.length < 2) {
    return <div className="text-xs text-white/40 py-8 text-center">Collecting samples…</div>;
  }
  const probPts = history.map((p, i) => ({
    x: (i / (history.length - 1)) * w,
    y: h - p.probability * h,
  }));
  const riskPts = history.map((p, i) => ({
    x: (i / (history.length - 1)) * w,
    y: h - (p.risk_score / 100) * h,
  }));
  const path = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[500px]" height={h}>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <line
            key={g}
            x1={0}
            x2={w}
            y1={h - g * h}
            y2={h - g * h}
            stroke="rgba(255,255,255,0.05)"
          />
        ))}
        <motion.path
          d={path(probPts)}
          fill="none"
          stroke="#fb923c"
          strokeWidth={2}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1 }}
        />
        <motion.path
          d={path(riskPts)}
          fill="none"
          stroke="#f97316"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1 }}
        />
        {history.map((p, i) => (
          <circle
            key={i}
            cx={(i / (history.length - 1)) * w}
            cy={h - p.probability * h}
            r={2.5}
            className={flareColor(p.predicted_class)}
            fill="currentColor"
          />
        ))}
      </svg>
      <div className="flex items-center justify-between mt-2 text-[10px] text-white/40">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-flare-m" /> Probability
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-risk-warning" /> Risk Score
          </span>
        </span>
        <span>
          {fmtTime(history[0].timestamp)} → {fmtTime(history[history.length - 1].timestamp)}
        </span>
      </div>
    </div>
  );
}
