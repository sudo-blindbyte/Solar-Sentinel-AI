import { Settings, Sliders, Database, Cpu, Info, RotateCcw } from 'lucide-react';
import { Panel, PanelHeader, Badge, StatPill } from '../components/ui';
import { useStore } from '../components/useStore';
import { store } from '../lib/store';
import { ACTIVE_MODEL } from '../lib/models';
import { supabaseEnabled } from '../lib/supabase';
import { cn } from '../lib/utils';
import { generateAdityaDataset } from '../lib/generator';
import type { HorizonMin } from '../lib/types';

const HORIZONS: HorizonMin[] = [15, 30, 60];

export function SettingsPage() {
  const state = useStore();

  const regenerate = (seed: number) => {
    const { observations, events } = generateAdityaDataset(360, seed);
    store.runPipeline(observations, events, state.horizon);
  };

  return (
    <div className="p-5 lg:p-6 space-y-5 max-w-4xl">
      <div>
        <h2 className="font-display text-lg font-semibold">Settings</h2>
        <p className="text-xs text-white/45">
          Mission configuration · forecast parameters · system status
        </p>
      </div>

      {/* Forecast parameters */}
      <Panel>
        <PanelHeader
          title="Forecast Parameters"
          subtitle="Hybrid multi-sensor engine configuration"
          icon={<Sliders className="h-5 w-5" />}
        />
        <div className="space-y-4">
          <div>
            <label className="text-xs text-white/55 mb-2 block">
              Forecast Horizon
            </label>
            <div className="flex items-center gap-2">
              {HORIZONS.map((h) => (
                <button
                  key={h}
                  onClick={() => store.setHorizon(h)}
                  className={cn(
                    'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                    state.horizon === h
                      ? 'bg-solar-500/20 text-solar-200'
                      : 'bg-white/5 text-white/55 hover:text-white'
                  )}
                >
                  {h} min
                </button>
              ))}
            </div>
            <p className="text-[11px] text-white/35 mt-2">
              Time window for flare probability prediction. Shorter horizons
              yield higher-precision near-term forecasts.
            </p>
          </div>
        </div>
      </Panel>

      {/* Active model */}
      <Panel>
        <PanelHeader
          title="Active Model"
          subtitle="Currently selected for live inference"
          icon={<Cpu className="h-5 w-5" />}
        />
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">{ACTIVE_MODEL.name}</div>
            <div className="text-xs text-white/45 mt-0.5">
              {ACTIVE_MODEL.type} · v{ACTIVE_MODEL.version}
            </div>
          </div>
          <Badge className="bg-risk-normal/15 text-risk-normal">
            Active
          </Badge>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-4">
          <StatPill label="Accuracy" value={`${(ACTIVE_MODEL.accuracy * 100).toFixed(1)}%`} tone="solar" />
          <StatPill label="F1" value={`${(ACTIVE_MODEL.f1 * 100).toFixed(1)}%`} />
          <StatPill label="AUC" value={`${(ACTIVE_MODEL.auc * 100).toFixed(1)}%`} tone="flare" />
          <StatPill label="Precision" value={`${(ACTIVE_MODEL.precision * 100).toFixed(1)}%`} />
          <StatPill label="Recall" value={`${(ACTIVE_MODEL.recall * 100).toFixed(1)}%`} />
        </div>
      </Panel>

      {/* Data source */}
      <Panel>
        <PanelHeader
          title="Data Source"
          subtitle="Synthetic Aditya-L1 generator + ingestion"
          icon={<Database className="h-5 w-5" />}
        />
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Synthetic Dataset</div>
              <div className="text-xs text-white/45 mt-0.5">
                Scientifically-grounded generator with embedded A/B/C/M/X flares
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => regenerate(Math.floor(Math.random() * 9999))}
              className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-white/70 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Regenerate Dataset
            </button>
            <span className="text-[11px] text-white/35">
              Generates a fresh observation window with new flares
            </span>
          </div>
        </div>
      </Panel>

      {/* System status */}
      <Panel>
        <PanelHeader
          title="System Status"
          subtitle="Backend & storage connectivity"
          icon={<Info className="h-5 w-5" />}
        />
        <div className="space-y-2">
          <StatusRow
            label="Supabase Database"
            value={supabaseEnabled ? 'Connected' : 'Not configured'}
            ok={supabaseEnabled}
          />
          <StatusRow
            label="Observations cached"
            value={`${state.observations.length} rows`}
            ok={state.observations.length > 0}
          />
          <StatusRow
            label="Feature matrix"
            value={`${state.features.length} rows`}
            ok={state.features.length > 0}
          />
          <StatusRow
            label="Active prediction"
            value={state.prediction ? 'Live' : 'None'}
            ok={!!state.prediction}
          />
        </div>
      </Panel>

      {/* About */}
      <Panel>
        <PanelHeader
          title="About Solar Sentinel AI"
          icon={<Settings className="h-5 w-5" />}
        />
        <div className="text-xs text-white/55 leading-relaxed space-y-2">
          <p>
            <span className="text-white/75 font-medium">Solar Sentinel AI</span> is an
            end-to-end solar flare forecasting platform for ISRO's Aditya-L1 mission,
            fusing SoLEXS (soft X-ray) and HEL1OS (hard X-ray) observations through a
            hybrid multi-sensor AI engine.
          </p>
          <p>
            The pipeline implements: automatic dataset scanning, scientific file
            reading, data cleaning, time synchronization, feature engineering,
            hybrid forecasting (probability + class + horizon + confidence + risk),
            explainable AI with natural-language summaries, and a mission control
            dashboard with a space-weather early warning system.
          </p>
          <p className="text-white/35">
            Built for the ISRO Hackathon · Aditya-L1 · {new Date().getFullYear()}
          </p>
        </div>
      </Panel>
    </div>
  );
}

function StatusRow({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5">
      <span className="text-xs text-white/55">{label}</span>
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'h-2 w-2 rounded-full',
            ok ? 'bg-risk-normal' : 'bg-risk-critical'
          )}
        />
        <span className={cn('text-xs font-medium', ok ? 'text-white/80' : 'text-risk-critical')}>
          {value}
        </span>
      </div>
    </div>
  );
}
