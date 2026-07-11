import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

/** Horizontal progress bar with animated fill. */
export function Meter({
  value,
  max = 100,
  label,
  valueLabel,
  color = '#ffd166',
  height = 8,
}: {
  value: number;
  max?: number;
  label?: string;
  valueLabel?: string;
  color?: string;
  height?: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full">
      {(label || valueLabel) && (
        <div className="flex items-center justify-between mb-1.5">
          {label && (
            <span className="text-xs text-white/55">{label}</span>
          )}
          {valueLabel && (
            <span className="font-mono text-xs font-semibold text-white">
              {valueLabel}
            </span>
          )}
        </div>
      )}
      <div
        className="w-full overflow-hidden rounded-full bg-white/8"
        style={{ height }}
      >
        <motion.div
          className="h-full rounded-full"
          style={{
            background: `linear-gradient(90deg, ${color}88, ${color})`,
            boxShadow: `0 0 12px ${color}55`,
          }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}

/** Radial gauge (semicircle) for confidence / risk. */
export function RadialGauge({
  value,
  max = 100,
  label,
  sublabel,
  color = '#ffd166',
  size = 180,
}: {
  value: number;
  max?: number;
  label: string;
  sublabel?: string;
  color?: string;
  size?: number;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const r = (size - 24) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = Math.PI * r; // semicircle
  const dash = circumference * pct;

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size / 2 + 28 }}>
      <svg width={size} height={size / 2 + 24} className="overflow-visible">
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <motion.path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference - dash }}
          transition={{ duration: 1, ease: 'easeOut' }}
          style={{ filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
        <div className="font-mono text-3xl font-bold" style={{ color }}>
          {Math.round(pct * 100)}
          <span className="text-base font-medium text-white/40">%</span>
        </div>
        <div className="text-xs font-medium text-white/70 mt-0.5">{label}</div>
        {sublabel && (
          <div className="text-[10px] text-white/40 mt-0.5">{sublabel}</div>
        )}
      </div>
    </div>
  );
}

/** Vertical bar list for feature contributions (XAI). */
export function ContributionBar({
  label,
  contribution,
  max,
}: {
  label: string;
  value?: number;
  contribution: number;
  max: number;
}) {
  const pct = Math.max(0, Math.min(1, Math.abs(contribution) / max));
  const positive = contribution >= 0;
  return (
    <div className="flex items-center gap-3 py-1.5">
      <div className="w-40 shrink-0 truncate text-xs text-white/65" title={label}>
        {label}
      </div>
      <div className="relative h-2 flex-1 rounded-full bg-white/5">
        <motion.div
          className={cn('absolute top-0 h-2 rounded-full', positive ? 'left-1/2' : 'right-1/2')}
          style={{
            background: positive ? '#fb923c' : '#67e8f9',
          }}
          initial={{ width: 0 }}
          animate={{ width: `${pct * 50}%` }}
          transition={{ duration: 0.6 }}
        />
        <div className="absolute left-1/2 top-0 h-2 w-px bg-white/20" />
      </div>
      <div
        className={cn(
          'w-12 shrink-0 text-right font-mono text-[11px]',
          positive ? 'text-flare-m' : 'text-flare-a'
        )}
      >
        {positive ? '+' : ''}
        {contribution.toFixed(3)}
      </div>
    </div>
  );
}
