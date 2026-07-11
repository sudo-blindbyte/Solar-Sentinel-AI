import { useEffect, useState, type ReactNode } from 'react';
import {
    LayoutDashboard,
    Radar,
    LineChart,
    Database,
    Cpu,
    Bell,
    Settings,
    Sun,
    Activity,
    ShieldAlert,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoute, type RouteId } from './router';
import { store } from '../lib/store';
import { riskMeta, fmtTime } from '../lib/utils';
import { cn } from '../lib/utils';

const NAV: { id: RouteId; label: string; icon: typeof LayoutDashboard; desc: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Mission Control' },
    { id: 'predictions', label: 'Predictions', icon: Radar, desc: 'Live Forecast' },
    { id: 'historical', label: 'Historical', icon: LineChart, desc: 'Activity Log' },
    { id: 'explorer', label: 'Data Explorer', icon: Database, desc: 'Raw Observations' },
    { id: 'models', label: 'Model Performance', icon: Cpu, desc: 'AI Benchmark' },
    { id: 'alerts', label: 'Alerts', icon: Bell, desc: 'Early Warning' },
    { id: 'settings', label: 'Settings', icon: Settings, desc: 'Configuration' },
];

export function AppShell({ children }: { children: ReactNode }) {
    const [route, navigate] = useRoute();
    const [now, setNow] = useState(new Date());

    useEffect(() => {
        store.initialize(30);
        const t = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    // live clock + current risk badge
    const state = store.getState();
    const pred = state.prediction;
    const risk = pred ? riskMeta(pred.risk_level) : riskMeta('normal');

    return (
        <div className="flex h-screen w-full overflow-hidden bg-ink-950 text-white">
            {/* Sidebar */}
            <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-white/8 bg-ink-900/60">
                <div className="flex items-center gap-3 px-5 h-16 border-b border-white/8">
                    <div className="relative grid h-10 w-10 place-items-center">
                        <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-solar-400 to-solar-700 opacity-90" />
                        <Sun className="relative h-5 w-5 text-ink-950" strokeWidth={2.4} />
                    </div>
                    <div>
                        <div className="font-display text-sm font-bold tracking-wide">
                            SOLAR SENTINEL
                        </div>
                        <div className="text-[10px] uppercase tracking-[0.2em] text-solar-300/70">
                            AI · Aditya-L1
                        </div>
                    </div>
                </div>

                <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
                    {NAV.map((item) => {
                        const Icon = item.icon;
                        const active = route === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => navigate(item.id)}
                                className={cn(
                                    'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                                    active
                                        ? 'bg-white/[0.06] text-white'
                                        : 'text-white/55 hover:text-white hover:bg-white/[0.03]'
                                )}
                            >
                                {active && (
                                    <motion.div
                                        layoutId="nav-active"
                                        className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-solar-400"
                                    />
                                )}
                                <Icon className="h-[18px] w-[18px] shrink-0" />
                                <div className="flex-1">
                                    <div className="text-sm font-medium">{item.label}</div>
                                    <div className="text-[10px] text-white/35">{item.desc}</div>
                                </div>
                            </button>
                        );
                    })}
                </nav>

                <div className="px-3 py-4 border-t border-white/8">
                    <div className="rounded-xl bg-white/[0.03] p-3">
                        <div className="flex items-center gap-2 text-xs text-white/55">
                            <ShieldAlert className="h-4 w-4 text-solar-300" />
                            <span>Mission Status</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                            <span className={cn('text-sm font-semibold', risk.text)}>
                                {risk.label}
                            </span>
                            <span className={cn('h-2.5 w-2.5 rounded-full', risk.dot)}>
                                <span className={cn('pulse-ring block h-2.5 w-2.5 rounded-full', risk.dot)} />
                            </span>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Main */}
            <div className="flex flex-1 flex-col overflow-hidden">
                {/* Top bar */}
                <header className="flex items-center justify-between h-16 px-5 border-b border-white/8 bg-ink-900/40 backdrop-blur">
                    <div className="flex items-center gap-3">
                        {/* Mobile logo */}
                        <div className="md:hidden grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-solar-400 to-solar-700">
                            <Sun className="h-5 w-5 text-ink-950" strokeWidth={2.4} />
                        </div>
                        <div>
                            <h1 className="font-display text-base font-semibold capitalize">
                                {NAV.find((n) => n.id === route)?.label ?? 'Dashboard'}
                            </h1>
                            <p className="text-[11px] text-white/40">
                                Aditya-L1 · SoLEXS + HEL1OS · Hybrid Multi-Sensor AI
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="hidden sm:flex items-center gap-2 rounded-lg bg-white/[0.04] px-3 py-1.5">
                            <Activity className="h-4 w-4 text-risk-normal" />
                            <span className="text-xs text-white/60">Live</span>
                            <span className="font-mono text-sm font-semibold text-white">
                                {fmtTime(now)}
                            </span>
                            <span className="text-[10px] text-white/35">UTC{getOffset(now)}</span>
                        </div>
                        <div
                            className={cn(
                                'flex items-center gap-2 rounded-lg border px-3 py-1.5',
                                risk.bg,
                                risk.border
                            )}
                        >
                            <span className={cn('h-2 w-2 rounded-full', risk.dot)} />
                            <span className={cn('text-xs font-semibold', risk.text)}>
                                {risk.label}
                            </span>
                        </div>
                    </div>
                </header>

                {/* Mobile nav */}
                <div className="md:hidden flex overflow-x-auto gap-1 px-3 py-2 border-b border-white/8 bg-ink-900/40">
                    {NAV.map((item) => {
                        const Icon = item.icon;
                        const active = route === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => navigate(item.id)}
                                className={cn(
                                    'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs whitespace-nowrap',
                                    active ? 'bg-white/10 text-white' : 'text-white/50'
                                )}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {item.label}
                            </button>
                        );
                    })}
                </div>

                {/* Content */}
                <main className="flex-1 overflow-y-auto grid-bg">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={route}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8, pointerEvents: "none" }}
                            transition={{ duration: 0.25 }}
                            className="min-h-full"
                            style={{ pointerEvents: "auto" }}
                        >
                            {children}
                        </motion.div>
                    </AnimatePresence>
                </main>
            </div>
        </div>
    );
}

function getOffset(d: Date): string {
    const off = -d.getTimezoneOffset() / 60;
    if (off === 0) return '';
    return `${off > 0 ? '+' : ''}${off}`;
}
