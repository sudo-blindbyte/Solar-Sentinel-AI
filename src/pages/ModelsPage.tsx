import { motion } from 'framer-motion';
import { Cpu, Award, TrendingUp, BarChart3, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from 'recharts';
import { Panel, PanelHeader, Badge, StatPill, Toast } from '../components/ui';
import { useStore } from '../components/useStore';
import { store } from '../lib/store';
import { cn, fmtPct } from '../lib/utils';
import { useState } from 'react';

const TYPE_COLOR: Record<string, string> = {
  Hybrid: '#ffd166',
  RandomForest: '#4ade80',
  XGBoost: '#fb923c',
  LightGBM: '#67e8f9',
  CatBoost: '#facc15',
  LSTM: '#f472b6',
  GRU: '#a78bfa',
};

export function ModelsPage() {
  const state = useStore();
  void state;

  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [statusMsg, setStatusMsg] = useState<string>('');

  const barData = state.models.map((m: any) => ({
    name: m.type,
    accuracy: m.accuracy,
    f1: m.f1,
    auc: m.auc,
  }));

  const activeModel = state.models.find((m: any) => m.name === state.activeModelName) || state.models[0];

  // Radar compares top 4 models across metrics
  const radarModels = state.models.slice(0, 4);
  const radarData = ['accuracy', 'precision', 'recall', 'f1', 'auc'].map((metric) => {
    const row: Record<string, number | string> = { metric };
    radarModels.forEach((m) => {
      row[m.type] = (m as any)[metric] * 100;
    });
    return row;
  });

  return (
    <div className="p-5 lg:p-6 space-y-5">
      <Toast message={statusMsg} />
      <div>
        <h2 className="font-display text-lg font-semibold">Model Performance</h2>
        <p className="text-xs text-white/45">
          Phase 7 · multi-model benchmark · auto-selected active model
        </p>
      </div>

      {/* Active model highlight */}
      <Panel className="border-solar-500/20">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-solar-400 to-solar-700">
              <Award className="h-7 w-7 text-ink-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold">{activeModel.name}</h3>
                <Badge className="bg-risk-normal/15 text-risk-normal">
                  <CheckCircle2 className="h-3 w-3" /> Active
                </Badge>
              </div>
              <p className="text-xs text-white/45 mt-0.5">
                {activeModel.type} · v{activeModel.version} · trained{' '}
                {new Date(activeModel.trained_at).toLocaleDateString('en-CA')}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
            <StatPill label="Accuracy" value={fmtPct(activeModel.accuracy, 1)} tone="solar" />
            <StatPill label="Precision" value={fmtPct(activeModel.precision, 1)} />
            <StatPill label="Recall" value={fmtPct(activeModel.recall, 1)} />
            <StatPill label="F1" value={fmtPct(activeModel.f1, 1)} />
            <StatPill label="AUC" value={fmtPct(activeModel.auc, 1)} tone="flare" />
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Accuracy comparison */}
        <Panel>
          <PanelHeader
            title="Accuracy / F1 / AUC"
            subtitle="All trained models"
            icon={<BarChart3 className="h-5 w-5" />}
          />
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 40 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                angle={-30}
                textAnchor="end"
                height={50}
              />
              <YAxis
                domain={[0.8, 1]}
                tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
              />
              <Tooltip
                contentStyle={{
                  background: 'rgba(15,21,36,0.95)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 8,
                }}
                formatter={((v: any) => fmtPct(Number(v), 1)) as any}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="accuracy" name="Accuracy" fill="#ffd166" radius={[4, 4, 0, 0]} />
              <Bar dataKey="f1" name="F1" fill="#fb923c" radius={[4, 4, 0, 0]} />
              <Bar dataKey="auc" name="AUC" fill="#67e8f9" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        {/* Radar comparison */}
        <Panel>
          <PanelHeader
            title="Multi-Metric Comparison"
            subtitle="Top 4 models across all metrics"
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <ResponsiveContainer width="100%" height={280}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11 }}
              />
              <PolarRadiusAxis
                domain={[80, 100]}
                tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 9 }}
                tickFormatter={(v) => `${v}%`}
              />
              {radarModels.map((m) => (
                <Radar
                  key={m.type}
                  name={m.type}
                  dataKey={m.type}
                  stroke={TYPE_COLOR[m.type]}
                  fill={TYPE_COLOR[m.type]}
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              ))}
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: 'rgba(15,21,36,0.95)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 8,
                }}
                formatter={((v: any) => `${Number(v).toFixed(1)}%`) as any}
              />
            </RadarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      {/* Model registry table */}
      <Panel>
        <PanelHeader
          title="Model Registry"
          subtitle={`${state.models.length} models · saved artifacts (model.pkl, scaler.pkl, feature_columns.json)`}
          icon={<Cpu className="h-5 w-5" />}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-white/40 border-b border-white/8">
                <th className="py-2 pr-4 font-medium">Model</th>
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 pr-4 font-medium">Version</th>
                <th className="py-2 pr-4 font-medium">Accuracy</th>
                <th className="py-2 pr-4 font-medium">Precision</th>
                <th className="py-2 pr-4 font-medium">Recall</th>
                <th className="py-2 pr-4 font-medium">F1</th>
                <th className="py-2 pr-4 font-medium">AUC</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <button
                  className="text-xs text-solar-300 hover:underline"
                  onClick={async () => {
                    setLoading((s) => ({ ...s, [m.name]: true }));
                    try {
                      const res = await fetch(`http://localhost:8000/models/${encodeURIComponent(m.name)}/activate`, { method: 'POST' });
                      if (res.ok) {
                        const data = await res.json();
                        store.updateModels(data.models);
                        setStatusMsg(`Activated ${m.name}`);
                        setTimeout(() => setStatusMsg(''), 3000);
                        setLoading((s) => ({ ...s, [m.name]: false }));
                        return;
                      }
                    } catch { }
                    // fallback
                    store.setActiveModel(m.name, m.version);
                    setStatusMsg(`Activated ${m.name} (local)`);
                    setTimeout(() => setStatusMsg(''), 3000);
                    setLoading((s) => ({ ...s, [m.name]: false }));
                  }}
                >
                  {loading[m.name] ? 'Activating…' : 'Activate'}
                </button>
                style={{
                  background: `${TYPE_COLOR[m.type]}22`,
                  color: TYPE_COLOR[m.type],
                }}
                    >
                {m.type}
              </span>
              <button
                className="text-xs text-white/40 hover:underline"
                onClick={async () => {
                  setLoading((s) => ({ ...s, [m.name]: true }));
                  try {
                    const res = await fetch(`http://localhost:8000/models/${encodeURIComponent(m.name)}/retrain`, { method: 'POST' });
                    if (res.ok) {
                      const data = await res.json();
                      store.updateModels(data.models);
                      setStatusMsg(`Retrained ${m.name}`);
                      setTimeout(() => setStatusMsg(''), 3000);
                      setLoading((s) => ({ ...s, [m.name]: false }));
                      return;
                    }
                  } catch { }
                  // fallback
                  store.retrainModel(m.name);
                  setStatusMsg(`Retrained ${m.name} (local)`);
                  setTimeout(() => setStatusMsg(''), 3000);
                  setLoading((s) => ({ ...s, [m.name]: false }));
                }}
              >
                {loading[m.name] ? 'Retraining…' : 'Retrain'}
              </button>
              try {
                              const res = await fetch(`http://localhost:8000/models/${encodeURIComponent(m.name)}/activate`, {method: 'POST' });
              if (res.ok) {
                                const data = await res.json();
              store.updateModels(data.models);
              <button
                className="text-xs text-white/30 hover:underline"
                onClick={async () => {
                  const ok = confirm(`Delete model ${m.name}? This cannot be undone.`);
                  if (!ok) return;
                  setLoading((s) => ({ ...s, [m.name]: true }));
                  try {
                    const res = await fetch(`http://localhost:8000/models/${encodeURIComponent(m.name)}`, { method: 'DELETE' });
                    if (res.ok) {
                      const data = await res.json();
                      store.updateModels(data.models);
                      setStatusMsg(`Deleted ${m.name}`);
                      setTimeout(() => setStatusMsg(''), 3000);
                      setLoading((s) => ({ ...s, [m.name]: false }));
                      return;
                    }
                  } catch { }
                  // fallback
                  store.deleteModel(m.name);
                  setStatusMsg(`Deleted ${m.name} (local)`);
                  setTimeout(() => setStatusMsg(''), 3000);
                  setLoading((s) => ({ ...s, [m.name]: false }));
                }}
              >
                {loading[m.name] ? 'Deleting…' : 'Delete'}
              </button>
                            } catch { }
                            // fallback
              store.retrainModel(m.name);
                          }}
                        >
              Retrain
            </button>
            <button
              className="text-xs text-white/30 hover:underline"
              onClick={async () => {
                const ok = confirm(`Delete model ${m.name}? This cannot be undone.`);
                if (!ok) return;
                try {
                  const res = await fetch(`http://localhost:8000/models/${encodeURIComponent(m.name)}`, { method: 'DELETE' });
                  if (res.ok) {
                    const data = await res.json();
                    store.updateModels(data.models);
                    return;
                  }
                } catch { }
                // fallback
                store.deleteModel(m.name);
              }}
            >
              Delete
            </button>
            <button
              className="text-xs text-white/30 hover:underline"
              onClick={() => {
                const blob = new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${m.name}-${m.version}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
              }}
            >
              Download
            </button>
        </div>
                    )}
      </td>
    </motion.tr>
  ))
}
            </tbody >
          </table >
        </div >
      </Panel >
    </div >
  );
}
