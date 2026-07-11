import { motion, AnimatePresence } from 'framer-motion';
import { Bell, ShieldAlert, CheckCircle2, AlertTriangle, Filter } from 'lucide-react';
import { useState } from 'react';
import { Panel, PanelHeader, Badge, StatPill } from '../components/ui';
import { useStore } from '../components/useStore';
import { store } from '../lib/store';
import { cn, fmtTime, fmtDate, riskMeta } from '../lib/utils';

export function AlertsPage() {
  const state = useStore();
  const alerts = store.alerts();
  const [filter, setFilter] = useState<'all' | 'normal' | 'watch' | 'warning' | 'critical'>('all');

  const filtered = alerts.filter((a) => filter === 'all' || a.level === filter);

  const counts = {
    critical: alerts.filter((a) => a.level === 'critical').length,
    warning: alerts.filter((a) => a.level === 'warning').length,
    watch: alerts.filter((a) => a.level === 'watch').length,
    normal: alerts.filter((a) => a.level === 'normal').length,
  };

  void state;

  return (
    <div className="p-5 lg:p-6 space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold">Space Weather Early Warning</h2>
        <p className="text-xs text-white/45">
          Auto-generated alerts from the forecasting engine + detected events
        </p>
      </div>

      {/* Level summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <button
          onClick={() => setFilter('critical')}
          className={cn(
            'rounded-xl border p-4 text-left transition-colors',
            filter === 'critical' ? 'border-risk-critical/40 bg-risk-critical/10' : 'border-white/8 bg-white/[0.03]'
          )}
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-risk-critical" />
            <span className="text-xs text-white/55">Critical</span>
          </div>
          <div className="font-display text-2xl font-bold text-risk-critical mt-2">
            {counts.critical}
          </div>
        </button>
        <button
          onClick={() => setFilter('warning')}
          className={cn(
            'rounded-xl border p-4 text-left transition-colors',
            filter === 'warning' ? 'border-risk-warning/40 bg-risk-warning/10' : 'border-white/8 bg-white/[0.03]'
          )}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-risk-warning" />
            <span className="text-xs text-white/55">Warning</span>
          </div>
          <div className="font-display text-2xl font-bold text-risk-warning mt-2">
            {counts.warning}
          </div>
        </button>
        <button
          onClick={() => setFilter('watch')}
          className={cn(
            'rounded-xl border p-4 text-left transition-colors',
            filter === 'watch' ? 'border-risk-watch/40 bg-risk-watch/10' : 'border-white/8 bg-white/[0.03]'
          )}
        >
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-risk-watch" />
            <span className="text-xs text-white/55">Watch</span>
          </div>
          <div className="font-display text-2xl font-bold text-risk-watch mt-2">
            {counts.watch}
          </div>
        </button>
        <button
          onClick={() => setFilter('normal')}
          className={cn(
            'rounded-xl border p-4 text-left transition-colors',
            filter === 'normal' ? 'border-risk-normal/40 bg-risk-normal/10' : 'border-white/8 bg-white/[0.03]'
          )}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-risk-normal" />
            <span className="text-xs text-white/55">Normal</span>
          </div>
          <div className="font-display text-2xl font-bold text-risk-normal mt-2">
            {counts.normal}
          </div>
        </button>
      </div>

      {/* Alert list */}
      <Panel>
        <PanelHeader
          title="Alert Log"
          subtitle={`${filtered.length} alerts`}
          icon={<Bell className="h-5 w-5" />}
          action={
            filter !== 'all' && (
              <button
                onClick={() => setFilter('all')}
                className="flex items-center gap-1 text-xs text-white/50 hover:text-white"
              >
                <Filter className="h-3 w-3" /> Clear filter
              </button>
            )
          }
        />
        <div className="space-y-3">
          <AnimatePresence>
            {filtered.length === 0 && (
              <div className="py-12 text-center text-white/40">
                <CheckCircle2 className="h-10 w-10 mx-auto text-risk-normal/40 mb-2" />
                No alerts at this level.
              </div>
            )}
            {filtered.map((a, i) => {
              const meta = riskMeta(a.level);
              return (
                <motion.div
                  key={a.timestamp + i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className={cn(
                    'rounded-xl border p-4',
                    meta.bg,
                    meta.border
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span className={cn('mt-1 h-2.5 w-2.5 rounded-full shrink-0', meta.dot)}>
                      <span className={cn('pulse-ring block h-2.5 w-2.5 rounded-full', meta.dot)} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className={cn('text-sm font-semibold', meta.text)}>
                          {a.title}
                        </h4>
                        <span className="text-[10px] text-white/35 shrink-0">
                          {fmtDate(a.timestamp)} · {fmtTime(a.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-white/65 mt-1 leading-relaxed">
                        {a.message}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge className={cn(meta.bg, meta.border, meta.text)}>
                          {meta.label}
                        </Badge>
                        {a.acknowledged ? (
                          <Badge className="bg-white/5 text-white/40">
                            <CheckCircle2 className="h-3 w-3" /> Acknowledged
                          </Badge>
                        ) : (
                          <Badge className="bg-white/5 text-white/50">Unacknowledged</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </Panel>

      {/* Early warning system legend */}
      <Panel>
        <PanelHeader
          title="Early Warning System"
          subtitle="Risk level thresholds"
          icon={<ShieldAlert className="h-5 w-5" />}
        />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {([
            { level: 'normal', desc: 'Background solar activity. No action required.', threshold: 'P < 40%' },
            { level: 'watch', desc: 'Elevated activity. Monitor channels.', threshold: 'P ≥ 40%' },
            { level: 'warning', desc: 'M/X-class flare likely. Prepare mitigation.', threshold: 'P ≥ 60% & M/X' },
            { level: 'critical', desc: 'Imminent M/X flare. Execute protocols.', threshold: 'P ≥ 80% & M/X' },
          ] as const).map((r) => {
            const meta = riskMeta(r.level);
            return (
              <div
                key={r.level}
                className={cn('rounded-xl border p-4', meta.bg, meta.border)}
              >
                <div className="flex items-center gap-2">
                  <span className={cn('h-2.5 w-2.5 rounded-full', meta.dot)} />
                  <span className={cn('text-sm font-semibold', meta.text)}>
                    {meta.label}
                  </span>
                </div>
                <p className="text-xs text-white/60 mt-2">{r.desc}</p>
                <div className="mt-3">
                  <StatPill label="Trigger" value={r.threshold} />
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
